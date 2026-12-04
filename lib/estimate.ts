// What goes into each dish of a plan, and the energy and fat it carries. Used only when
// the solver is switched on (see lib/solve-plan.ts).
//
// A dish that is one of the household's recipes uses the ingredients written in that
// recipe. A dish that joins two of them uses both lists together. Any other dish gets a temporary ingredient list from the model, for the number
// of portions the week needs. The temporary list is kept with the plan and nowhere else:
// it never becomes a recipe.
//
// The energy and fat figures come from what the model knows of food composition tables.
// Nothing is looked up, so they are estimates. The sums are done in code, not by the model.
import { AiError, callModel, parseJsonReply } from "./ai";
import { allFromRecipes, type PlanDish } from "./plan-dishes";
import { scaleIngredients } from "./scale";
import type { SolverDish, SolverIngredient } from "./solver";
import { FOOD_ROLES, type FoodRole, type Recipe } from "./types";

/** A dish to estimate: the plan's dish, and the foods that must not be in it. */
export interface DishToEstimate {
  dish: PlanDish;
  /** Disliked items of the people who eat this dish. */
  never: string[];
}

export const ESTIMATE_PROMPT = `You work out what goes into home-cooked dishes, and how much energy and fat those ingredients carry. You output JSON only.

Each dish is given as its line in a weekly meal plan, with the number of portions cooked (one portion per adult per meal).
- If the dish comes with an ingredient list from the household's own recipe, use that list. Keep every ingredient that carries energy, in the amount given, converted to grams. Do not add, remove or replace a food. Leave out water, salt, and herbs and spices used by the pinch.
- If the dish comes with two or more such lists, it joins that many of the household's recipes on one plate: give the ingredients of all the lists together, as one dish.
- If the dish has no list, write a temporary ingredient list for that number of portions: a normal home-cooked version of the dish as it is named, in normal adult portions, with the oil or fat it is cooked in and its sauce or dressing. Use 5 to 12 ingredients. Never use a food listed under "Never include" for that dish.

For every ingredient give:
- "name": the food in lowercase, as it is bought ("chicken thigh fillets, skinless", "brown rice", "olive oil").
- "grams": the total weight for ALL the portions together, as bought and before cooking: dry weight for rice, pasta, grains and dried pulses, drained weight for tins. Give liquids in grams too.
- "kcal_100g" and "fat_100g": the energy (kcal) and the fat (g) in 100 g of the food in that same state, as in standard food composition tables.
- "role": exactly one of
  - "vegetable": vegetables, salad, fruit, tinned tomatoes, herbs used by the handful
  - "protein": meat, poultry, fish, eggs, tofu, beans, lentils, chickpeas, yoghurt
  - "starch": rice, pasta, potatoes, bread, tortillas, grains, noodles, flour
  - "fat": oils, butter, cream, cheese, nuts, seeds, coconut milk, mayonnaise, pesto
  - "other": stock, low-fat sauces and pastes, sugar, honey, wine, anything else
- "each_g": for a food bought and counted in pieces (eggs, tortillas, peppers), the weight of one piece in grams. Otherwise null.

Return exactly this shape, with one entry for every dish id you were given:
{"dishes": [{"id": 1, "ingredients": [{"name": "chicken breast, skinless", "grams": 600, "kcal_100g": 106, "fat_100g": 1.1, "role": "protein", "each_g": null}]}]}
No prose, no markdown fences.`;

export function buildEstimateMessage(dishes: readonly DishToEstimate[]): string {
  const blocks = dishes.map(({ dish, never }, i) => {
    const lines = [`Dish ${i + 1}: ${dish.text}`, `Portions: ${dish.serves}`];
    // A dish that joins two recipes gets both lists. If one of its recipes has no list, the lists
    // would not be the whole dish, so the dish gets a temporary list like any other.
    if (allFromRecipes(dish)) {
      for (const recipe of dish.recipes) {
        const serves = recipe.serves;
        lines.push(
          serves
            ? `Ingredient list from the household's recipe "${recipe.name}", already scaled to ${dish.serves} portions:`
            : `Ingredient list from the household's recipe "${recipe.name}". The recipe does not say how many it serves: scale the amounts to ${dish.serves} portions.`,
          scaleIngredients(recipe.ingredients.trim(), serves, dish.serves),
        );
      }
    } else {
      lines.push("No ingredient list: write a temporary one.");
      if (never.length > 0) lines.push(`Never include: ${never.join(", ")}`);
    }
    return lines.join("\n");
  });
  return `${blocks.join("\n\n")}\n\nReturn the JSON now.`;
}

/**
 * When the recipe says what one serving holds, that is taken in place of the model's sum.
 * The ingredients keep their shares, and their figures are scaled so that a serving of the
 * dish as written comes to the recipe's energy, and to its fat when that is given too.
 * (The solver still needs a figure per ingredient to know what changing an amount does.)
 * Returns false, and changes nothing, when the recipe gives no energy value.
 */
export function useRecipeValues(
  ingredients: SolverIngredient[],
  portions: number,
  nutrition: Pick<NonNullable<Recipe["nutrition"]>, "kcal" | "fat_g"> | undefined,
): boolean {
  const kcal = nutrition?.kcal;
  if (!kcal || portions <= 0) return false;
  const total = (pick: (item: SolverIngredient) => number) => ingredients.reduce((sum, item) => sum + (item.grams * pick(item)) / 100, 0);
  const energyNow = total((item) => item.kcal100);
  if (energyNow <= 0) return false;
  const energyFactor = (kcal * portions) / energyNow;
  const fatNow = total((item) => item.fat100);
  const fat = nutrition?.fat_g;
  // With no fat value in the recipe, the fat keeps its share of the energy.
  const fatFactor = fat !== null && fat !== undefined && fatNow > 0 ? (fat * portions) / fatNow : energyFactor;
  for (const item of ingredients) {
    item.kcal100 *= energyFactor;
    item.fat100 = Math.min(item.fat100 * fatFactor, item.kcal100 / 9);
  }
  return true;
}

/**
 * What one serving of a dish holds when the dish is one serving of each of its recipes: the sum of
 * their energy, and of their fat when every one gives it. Undefined when a recipe gives no energy,
 * since the sum would then be less than the dish.
 */
export function joinedNutrition(recipes: readonly Pick<Recipe, "nutrition">[]): Pick<NonNullable<Recipe["nutrition"]>, "kcal" | "fat_g"> | undefined {
  if (recipes.length === 0 || recipes.some((recipe) => !recipe.nutrition?.kcal)) return undefined;
  const sum = (key: "kcal" | "fat_g") => recipes.reduce((total, recipe) => total + (recipe.nutrition?.[key] ?? 0), 0);
  const fatKnown = recipes.every((recipe) => recipe.nutrition?.fat_g !== null && recipe.nutrition?.fat_g !== undefined);
  return { kcal: sum("kcal"), fat_g: fatKnown ? sum("fat_g") : null };
}

const number = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) ? value : Number.NaN);

/**
 * The model's reply, checked. Figures that cannot be true are put right or dropped:
 * energy is kept between 0 and 900 kcal per 100 g, and fat cannot account for more
 * energy than the food has. A dish the reply left out, or left empty, is not returned.
 * A dish whose recipe has nutrition values written in it uses those (see useRecipeValues).
 */
export function cleanEstimates(reply: unknown, dishes: readonly DishToEstimate[]): SolverDish[] {
  const entries = typeof reply === "object" && reply !== null && Array.isArray((reply as { dishes?: unknown }).dishes)
    ? ((reply as { dishes: unknown[] }).dishes)
    : [];
  const out: SolverDish[] = [];
  dishes.forEach(({ dish }, i) => {
    const entry = entries.find((e) => typeof e === "object" && e !== null && Number((e as { id?: unknown }).id) === i + 1) as
      | { ingredients?: unknown }
      | undefined;
    if (!entry || !Array.isArray(entry.ingredients)) return;
    const ingredients: SolverIngredient[] = [];
    for (const raw of entry.ingredients.slice(0, 30)) {
      if (typeof raw !== "object" || raw === null) continue;
      const item = raw as Record<string, unknown>;
      const name = typeof item.name === "string" ? item.name.replace(/\s+/g, " ").trim().slice(0, 80) : "";
      const grams = number(item.grams);
      const kcal = number(item.kcal_100g);
      if (!name || !(grams > 0) || grams > 20000 || !(kcal >= 0)) continue;
      const kcal100 = Math.min(900, kcal);
      const fat = number(item.fat_100g);
      const fat100 = Math.min(100, kcal100 / 9, fat >= 0 ? fat : 0);
      const role: FoodRole = (FOOD_ROLES as readonly unknown[]).includes(item.role) ? (item.role as FoodRole) : "other";
      const each = number(item.each_g);
      ingredients.push({ name, role, grams, kcal100, fat100, ...(each > 0 && each <= grams ? { each } : {}) });
    }
    if (ingredients.some((item) => item.kcal100 > 0)) {
      const recipe = allFromRecipes(dish);
      const labelled = recipe && useRecipeValues(ingredients, dish.serves, joinedNutrition(dish.recipes));
      out.push({ text: dish.text, portions: dish.serves, recipe, ...(labelled ? { labelled } : {}), ingredients });
    }
  });
  return out;
}

/** One call for all the dishes given. Throws AiError when the model's answer cannot be used. */
export async function estimateDishes(dishes: readonly DishToEstimate[]): Promise<SolverDish[]> {
  if (dishes.length === 0) return [];
  const estimates = cleanEstimates(parseJsonReply(await callModel(ESTIMATE_PROMPT, buildEstimateMessage(dishes))), dishes);
  if (estimates.length === 0) throw new AiError("The model did not return ingredients for the dishes.");
  return estimates;
}
