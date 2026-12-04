// The dishes of a plan, one entry per dish, with the meals it is eaten at and how
// many portions that makes. No database and no model call: used by the server and the page.
import { DAYS, SLOT_KEYS, hasDish, type Attendance, type Meals, type Person, type Recipe, type SlotKey } from "./types";
import { recipesInMeal } from "./recipe-match";

export interface PlanDish {
  /** The meal line, as written. */
  text: string;
  slots: SlotKey[];
  /** One portion per person per meal: a dish for three people eaten twice is six. At least 1. */
  serves: number;
  /**
   * The household's own recipes named in this dish, the longest name first. Usually none or one;
   * two when the planner joined a recipe with a second one that completes the plate.
   */
  recipes: Recipe[];
}

/** How many people are home for each meal. */
function eatersBySlot(attendance: Attendance, people: readonly Pick<Person, "id" | "eats_lunch">[]): Record<SlotKey, number> {
  const usualLunch = people.filter((person) => person.eats_lunch).length;
  const out = {} as Record<SlotKey, number>;
  for (const day of DAYS) {
    out[`${day}_lunch`] = attendance.lunch?.[day]?.length ?? usualLunch;
    out[`${day}_dinner`] = attendance[day]?.length ?? 0;
  }
  return out;
}

/** Every dish of the plan in the order of the week, each once. */
export function planDishes(
  plan: { meals: Meals; attendance: Attendance },
  people: readonly Pick<Person, "id" | "eats_lunch">[],
  recipes: Recipe[] = [],
): PlanDish[] {
  const eaters = eatersBySlot(plan.attendance, people);
  const dishes = new Map<string, PlanDish>();
  for (const slot of SLOT_KEYS) {
    if (!hasDish(plan.meals, slot)) continue;
    const text = plan.meals[slot];
    const dish = dishes.get(text) ?? { text, slots: [], serves: 0, recipes: recipesInMeal(text, recipes) };
    dish.slots.push(slot);
    dish.serves += eaters[slot];
    dishes.set(text, dish);
  }
  return [...dishes.values()].map((dish) => ({ ...dish, serves: Math.max(1, dish.serves) }));
}

/** The recipes of a dish that say what goes in them. */
export const recipesWithIngredients = (dish: PlanDish): Recipe[] => dish.recipes.filter((recipe) => (recipe.ingredients ?? "").trim() !== "");

/** True when the dish uses one of the household's recipes and that recipe says what goes in it. */
export const hasOwnIngredients = (dish: PlanDish): boolean => recipesWithIngredients(dish).length > 0;

/**
 * True when the whole dish can be cooked from the household's recipes: it names at least one, and
 * every recipe it names says what goes in it. The solver then uses those lists, added together.
 */
export const allFromRecipes = (dish: PlanDish): boolean => dish.recipes.length > 0 && recipesWithIngredients(dish).length === dish.recipes.length;

/** Grams as a cook would weigh them: to the nearest 5 from 100 g, else to the gram. */
export const roundGrams = (grams: number): number => (grams >= 100 ? Math.round(grams / 5) * 5 : Math.max(1, Math.round(grams)));

/**
 * One ingredient of a dish the solver worked on: "480 g chicken breast", or
 * "240 g eggs (about 4)" for a food counted in pieces. `factor` cooks for more or fewer people.
 */
export function ingredientLine(item: { name: string; grams: number; each?: number }, factor = 1): string {
  const pieces = item.each && item.each > 0 ? Math.round((item.grams * factor) / item.each) : 0;
  return `${roundGrams(item.grams * factor)} g ${item.name}${pieces > 0 ? ` (about ${pieces})` : ""}`;
}
