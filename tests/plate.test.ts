import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";

// Recipe files go to a temporary folder, never to the household's own.
process.env.MEALPLANNER_DB_PATH = ":memory:";
process.env.MEAL_HISTORY_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "meal-history-"));
process.env.RECIPES_DIR = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "meal-recipes-")), "recipes");

import { buildEstimateMessage, cleanEstimates, joinedNutrition } from "@/lib/estimate";
import { PLATE_MIN_GRAMS, computedPlate, missingParts, partsNamed, plateFailures, plateGrams, plateKnown, plateLabel, plateOf } from "@/lib/plate";
import { allFromRecipes, hasOwnIngredients, planDishes } from "@/lib/plan-dishes";
import { ratedAs } from "@/lib/rating-key";
import { recipesInMeal, recipesInPlan } from "@/lib/recipe-match";
import { INDIVIDUAL_DIR, createRecipe, listRecipes, updateRecipe } from "@/lib/recipes";
import { SLOT_KEYS, type Attendance, type Meals, type PlatePart, type Recipe } from "@/lib/types";

let nextId = 1;
const recipe = (name: string, ingredients: string, more: Partial<Recipe> = {}): Recipe => ({
  id: nextId++, name, tags: null, serves: 4, ingredients, recipe: "", active: 1, ...more,
});

// One-sided recipes, as a household has them.
const chicken = recipe("Tarragon Chicken", "4 chicken breasts\n1 tbsp dried tarragon\n2 garlic cloves, crushed\n1/2 lemon, juice only\n2 tbsp olive oil");
const peppers = recipe("Roast Peppers and Courgette", "4 red peppers, sliced\n2 courgettes\n2 tbsp olive oil\nsalt and black pepper");
const rice = recipe("Saffron Pilau", "300 g basmati rice\n1 pinch saffron\n25 g butter");
const paella = recipe("Mum's Paella", "400 g chicken thighs\n300 g paella rice\n2 red peppers\n150 g peas\n1 onion\n1 litre chicken stock");

const week = (meal: string): Meals => Object.fromEntries(SLOT_KEYS.map((slot) => [slot, slot === "fri_dinner" ? meal : "—"])) as Meals;

describe("the parts of the plate a recipe covers", () => {
  it("gives a clear label to a complete recipe and to each one-sided kind", () => {
    expect(plateLabel(computedPlate(paella))).toBe("complete");
    expect(plateLabel(computedPlate(chicken))).toBe("protein, missing vegetables + starch");
    expect(plateLabel(computedPlate(peppers))).toBe("vegetables, missing protein + starch");
    expect(plateLabel(computedPlate(rice))).toBe("starch, missing protein + vegetables");
    expect(plateLabel(computedPlate(recipe("Steak Night", "2 sirloin steaks\n500 g potatoes", { serves: 2 })))).toBe("protein + starch, missing vegetables");
    expect(plateLabel(computedPlate(recipe("Jumbo Hot Dip", "2 red chillies\n3 garlic cloves\n100 ml vinegar")))).toBe("none, missing protein + vegetables + starch");
    expect(missingParts(["protein"])).toEqual(["vegetables", "starch"]);
  });

  it("does not count trace amounts as a part", () => {
    const traces = recipe(
      "Supper",
      "600 g cod loin\n1 garlic clove\n1 squeeze of lemon\n1 tbsp plain flour\na few basil leaves\n1 handful spinach\n1 tbsp tomato puree\n200 ml vegetable stock\nsalt and pepper, to taste\nplain flour, for dusting",
    );
    expect(computedPlate(traces)).toEqual(["protein"]);
    const grams = plateGrams(traces);
    expect(grams.starch).toBeLessThan(PLATE_MIN_GRAMS.starch); // a spoon of flour for four
    expect(grams.vegetables).toBeLessThan(PLATE_MIN_GRAMS.vegetables); // a handful of spinach for four
    // The same foods in real amounts do make the parts.
    expect(computedPlate(recipe("Supper", "600 g cod loin\n2 red peppers\n1 courgette\n300 g rice"))).toEqual(["protein", "vegetables", "starch"]);
    expect(computedPlate(recipe("Supper", "2 x 400 g tins chopped tomatoes\n4 eggs\n8 corn tortillas"))).toEqual(["protein", "vegetables", "starch"]);
  });

  it("reads amounts per serving", () => {
    // 300 g of chicken is a part for two people and a trace for ten.
    expect(computedPlate(recipe("Supper", "300 g chicken thigh", { serves: 2 }))).toEqual(["protein"]);
    expect(computedPlate(recipe("Supper", "300 g chicken thigh\n1 jar mayonnaise", { serves: 10 }))).toEqual([]);
    expect(plateGrams(recipe("Supper", "1 1/2 kg potatoes\n½ cucumber", { serves: 5 }))).toEqual({ protein: 0, vegetables: 30, starch: 300 });
  });

  it("counts pulses as protein, and green beans as a vegetable", () => {
    expect(computedPlate(recipe("Supper", "1 tin kidney beans\n1 onion"))).toEqual(["protein"]);
    expect(computedPlate(recipe("Supper", "250 g dried red lentils"))).toEqual(["protein"]);
    expect(computedPlate(recipe("Supper", "2 x 400 g tins chickpeas, drained"))).toEqual(["protein"]);
    expect(computedPlate(recipe("Supper", "400 g green beans"))).toEqual(["vegetables"]);
  });

  it("is not fooled by a food word in the name of something else", () => {
    const sauces = "500 ml chicken stock\n4 tbsp fish sauce\n100 ml rice vinegar\n200 ml vegetable oil\n1 tsp black pepper\n3 tbsp potato starch\n100 g tomato puree";
    expect(computedPlate(recipe("Supper", sauces, { serves: 1 }))).toEqual([]);
    expect(partsNamed("Salt and pepper squid in black bean sauce")).toEqual(["protein"]);
  });

  it("also takes the name and the tags as signs, and treats a recipe with nothing written as complete", () => {
    expect(computedPlate(recipe("Salmon Poke Bowls", "1 lime"))).toEqual(["protein"]);
    expect(computedPlate(recipe("Friday Special", "1 lime", { tags: "fish, pasta" }))).toEqual(["protein", "starch"]);
    expect(computedPlate(recipe("Friday Special", "1 lime", { tags: "salad" }))).toEqual(["vegetables"]);
    const blank = recipe("Friday Special", "");
    expect(computedPlate(blank)).toEqual(["protein", "vegetables", "starch"]);
    expect(plateKnown(blank)).toBe(false);
    expect(plateKnown({ ...blank, plate: [] })).toBe(true);
  });

  it("lets the parts set by hand win", () => {
    expect(plateOf(chicken)).toEqual(["protein"]);
    expect(plateOf({ ...chicken, plate: ["starch", "protein"] })).toEqual(["protein", "starch"]);
    expect(plateOf({ ...paella, plate: [] })).toEqual([]);
    expect(plateOf({ ...paella, plate: null })).toEqual(["protein", "vegetables", "starch"]);
  });

  it("finds the parts a meal line names", () => {
    expect(partsNamed("Grilled chicken with green beans and new potatoes")).toEqual(["protein", "vegetables", "starch"]);
    expect(partsNamed("Lentil dal with rice (1 portion gluten-free, 2 portions regular)")).toEqual(["protein", "starch"]);
    expect(partsNamed("Something with seasonal greens")).toEqual(["vegetables"]);
    expect(partsNamed("Egg noodles with pak choi")).toEqual(["vegetables", "starch"]);
  });
});

describe("a meal that joins two household recipes", () => {
  const all = [chicken, peppers, rice, paella];

  it("finds both recipes of a meal, and does not count a name inside a longer one twice", () => {
    expect(recipesInMeal("Tarragon Chicken with Roast Peppers and Courgette", all).map((r) => r.name)).toEqual(["Roast Peppers and Courgette", "Tarragon Chicken"]);
    const curries = [recipe("Chicken curry", ""), recipe("Thai chicken curry", ""), recipe("Saffron Pilau", "")];
    expect(recipesInMeal("Thai chicken curry with Saffron Pilau", curries).map((r) => r.name)).toEqual(["Thai chicken curry", "Saffron Pilau"]);
    expect(recipesInMeal("Chicken curry with rice", curries).map((r) => r.name)).toEqual(["Chicken curry"]);
    expect(recipesInMeal("—", curries)).toEqual([]);

    const meals = week("Tarragon Chicken with Roast Peppers and Courgette");
    meals.mon_dinner = "Tarragon Chicken with rice and peas";
    expect(recipesInPlan(meals, all).map((found) => [found.recipe.name, found.slots])).toEqual([
      ["Tarragon Chicken", ["mon_dinner", "fri_dinner"]],
      ["Roast Peppers and Courgette", ["fri_dinner"]],
    ]);
  });

  it("gives the dish of the plan both recipes", () => {
    const attendance: Attendance = { mon: [], tue: [], wed: [], thu: [], fri: [1, 2] };
    const [dish] = planDishes({ meals: week("Tarragon Chicken with Roast Peppers and Courgette"), attendance }, [{ id: 1, eats_lunch: 1 }, { id: 2, eats_lunch: 1 }], all);
    expect(dish.recipes.map((r) => r.name)).toEqual(["Roast Peppers and Courgette", "Tarragon Chicken"]);
    expect(dish.serves).toBe(2);
    expect(hasOwnIngredients(dish)).toBe(true);
    expect(allFromRecipes(dish)).toBe(true);
  });

  it("is rated under its own line, since the stars are for the two together", () => {
    expect(ratedAs("Tarragon Chicken with green beans", all)).toBe("Tarragon Chicken");
    expect(ratedAs("Tarragon Chicken with Roast Peppers and Courgette", all)).toBe("Tarragon Chicken with Roast Peppers and Courgette");
  });
});

describe("the check that a meal from one-sided recipes is completed", () => {
  const all = [chicken, peppers, rice, paella];

  it("fails a protein-only recipe by itself, in the words of the other checks", () => {
    expect(plateFailures(week("Tarragon Chicken"), all)).toEqual([
      'Plate: fri_dinner ("Tarragon Chicken") uses the household recipe "Tarragon Chicken", which has no vegetables or starch. Keep the recipe and complete the plate: add a second recipe from the list that covers the missing part, or name plain sides for it in the meal line.',
    ]);
    expect(plateFailures(week("Tarragon Chicken with rice"), all)[0]).toContain("which has no vegetables.");
  });

  it("passes the same recipe with a vegetable and a starch named", () => {
    expect(plateFailures(week("Tarragon Chicken with green beans and new potatoes"), all)).toEqual([]);
  });

  it("passes two recipes that are complete together, and says what two recipes still miss", () => {
    expect(plateFailures(week("Tarragon Chicken with Roast Peppers and Courgette and Saffron Pilau"), all)).toEqual([]);
    expect(plateFailures(week("Tarragon Chicken with Roast Peppers and Courgette"), all)).toEqual([
      'Plate: fri_dinner ("Tarragon Chicken with Roast Peppers and Courgette") uses the household recipes "Roast Peppers and Courgette" and "Tarragon Chicken", which have no starch. Keep the recipe and complete the plate: add a second recipe from the list that covers the missing part, or name plain sides for it in the meal line.',
    ]);
  });

  it("leaves alone a complete recipe, a meal with no household recipe, and a meal it is not asked about", () => {
    expect(plateFailures(week("Mum's Paella"), all)).toEqual([]);
    expect(plateFailures(week("Plain grilled fish"), all)).toEqual([]);
    expect(plateFailures(week("Tarragon Chicken"), all, (slot) => slot !== "fri_dinner")).toEqual([]);
    // The parts set by hand are the ones that count.
    const byHand = all.map((r) => (r === chicken ? { ...r, plate: ["protein", "vegetables", "starch"] as PlatePart[] } : r));
    expect(plateFailures(week("Tarragon Chicken"), byHand)).toEqual([]);
  });
});

describe("the solver's ingredients for a meal of two recipes", () => {
  const people = [{ id: 1, eats_lunch: 1 }, { id: 2, eats_lunch: 1 }];
  const attendance: Attendance = { mon: [], tue: [], wed: [], thu: [], fri: [1, 2] };
  const dishOf = (meal: string, recipes: Recipe[]) => planDishes({ meals: week(meal), attendance }, people, recipes)[0];
  const item = (name: string, grams: number, kcal: number) => ({ name, grams, kcal_100g: kcal, fat_100g: 2, role: "other", each_g: null });

  it("sends both ingredient lists, each scaled to the portions", () => {
    const dish = dishOf("Tarragon Chicken with Roast Peppers and Courgette", [chicken, peppers]);
    const message = buildEstimateMessage([{ dish, never: ["mushroom"] }]);
    expect(message).toContain(`Ingredient list from the household's recipe "Tarragon Chicken", already scaled to 2 portions:\n2 chicken breasts`);
    expect(message).toContain(`Ingredient list from the household's recipe "Roast Peppers and Courgette", already scaled to 2 portions:\n2 red peppers, sliced`);
    expect(message).not.toContain("No ingredient list");
  });

  it("asks for a list of the whole meal when one of the two recipes has no ingredients", () => {
    const bare = recipe("Green Slaw", "");
    const dish = dishOf("Tarragon Chicken with Green Slaw", [chicken, bare]);
    expect(allFromRecipes(dish)).toBe(false);
    const message = buildEstimateMessage([{ dish, never: [] }]);
    expect(message).toContain("No ingredient list: write a temporary one.");
    expect(message).not.toContain("Ingredient list from the household's recipe");
    const [estimate] = cleanEstimates({ dishes: [{ id: 1, ingredients: [item("chicken", 300, 110)] }] }, [{ dish, never: [] }]);
    expect(estimate.recipe).toBe(false);
    expect(estimate.labelled).toBeUndefined();
  });

  it("adds up the nutrition values of the two recipes, and uses none when one has no energy value", () => {
    const values = (kcal: number | null, fat_g: number | null) => ({ kcal, fat_g, saturated_fat_g: null, carbs_g: null, sugar_g: null, fibre_g: null, protein_g: null, salt_g: null });
    const a = { ...chicken, nutrition: values(300, 10) };
    const b = { ...peppers, nutrition: values(150, 6) };
    expect(joinedNutrition([a, b])).toEqual({ kcal: 450, fat_g: 16 });
    expect(joinedNutrition([a, { ...b, nutrition: values(150, null) }])).toEqual({ kcal: 450, fat_g: null });
    expect(joinedNutrition([a, peppers])).toBeUndefined();

    // The model's figures say 200 kcal a portion; the two recipes together say 450.
    const reply = { dishes: [{ id: 1, ingredients: [item("chicken breast", 300, 100), item("red pepper", 200, 50)] }] };
    const [joined] = cleanEstimates(reply, [{ dish: dishOf("Tarragon Chicken with Roast Peppers and Courgette", [a, b]), never: [] }]);
    const perPortion = joined.ingredients.reduce((sum, one) => sum + (one.grams * one.kcal100) / 100, 0) / joined.portions;
    expect(joined.labelled).toBe(true);
    expect(perPortion).toBeCloseTo(450, 5);
    // One recipe without an energy value: the sum would not be the whole meal, so the model's figures stay.
    const [unlabelled] = cleanEstimates(reply, [{ dish: dishOf("Tarragon Chicken with Roast Peppers and Courgette", [a, peppers]), never: [] }]);
    expect(unlabelled.recipe).toBe(true);
    expect(unlabelled.labelled).toBeUndefined();
    expect(unlabelled.ingredients.reduce((sum, one) => sum + (one.grams * one.kcal100) / 100, 0) / unlabelled.portions).toBeCloseTo(200, 5);
  });
});

describe("the parts of the plate in a recipe file", () => {
  const file = (name: string) => JSON.parse(fs.readFileSync(path.join(process.env.RECIPES_DIR!, INDIVIDUAL_DIR, name), "utf8"));
  const saved = () => listRecipes().find((r) => r.name === "Tarragon Chicken")!;

  beforeEach(() => {
    fs.rmSync(process.env.RECIPES_DIR!, { recursive: true, force: true });
  });

  it("writes the field only when it is set, and only when it differs from what is worked out", () => {
    createRecipe({ name: "Tarragon Chicken", serves: 4, ingredients: chicken.ingredients });
    expect(Object.keys(file("tarragon-chicken.json"))).not.toContain("plate");
    expect(saved().plate).toBeUndefined();

    updateRecipe(saved().id, { plate: ["vegetables", "protein"] });
    expect(file("tarragon-chicken.json").plate).toEqual(["protein", "vegetables"]);
    expect(Object.keys(file("tarragon-chicken.json")).at(-1)).toBe("plate");
    expect(saved().plate).toEqual(["protein", "vegetables"]);
    expect(plateOf(saved())).toEqual(["protein", "vegetables"]);

    // Another save that does not speak of the parts leaves them.
    updateRecipe(saved().id, { active: false });
    expect(saved().plate).toEqual(["protein", "vegetables"]);

    // The same parts as the recipe's own words give: nothing to keep.
    updateRecipe(saved().id, { plate: ["protein"] });
    expect(Object.keys(file("tarragon-chicken.json"))).not.toContain("plate");
    updateRecipe(saved().id, { plate: [] });
    expect(file("tarragon-chicken.json").plate).toEqual([]);
    updateRecipe(saved().id, { plate: null });
    expect(Object.keys(file("tarragon-chicken.json"))).not.toContain("plate");
  });

  it("reads the field from a file written by hand, and drops it when the recipe gets a category", () => {
    const dir = path.join(process.env.RECIPES_DIR!, INDIVIDUAL_DIR);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "tarragon-chicken.json"), JSON.stringify({ name: "Tarragon Chicken", ingredients: chicken.ingredients, plate: ["starch", "nonsense", "protein"] }));
    expect(saved().plate).toEqual(["protein", "starch"]);
    updateRecipe(saved().id, { category: "Snacks" });
    expect(saved().plate).toBeUndefined();
  });
});
