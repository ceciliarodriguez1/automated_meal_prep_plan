import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

// In-memory database, and never the real history or recipe folders.
process.env.MEALPLANNER_DB_PATH = ":memory:";
process.env.MEAL_HISTORY_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "meal-history-"));
process.env.RECIPES_DIR = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "meal-recipes-")), "recipes");
delete process.env.USER_PERSON_ID;
process.env.ANTHROPIC_API_KEY = "test-key";
delete process.env.AI_BACKEND;

const { create } = vi.hoisted(() => ({ create: vi.fn() }));

vi.mock("@anthropic-ai/sdk", () => {
  class APIError extends Error {
    status?: number;
  }
  class Anthropic {
    static APIError = APIError;
    static AuthenticationError = class extends APIError {};
    static RateLimitError = class extends APIError {};
    static APIConnectionError = class extends APIError {};
    beta = { messages: { create } };
  }
  return { default: Anthropic };
});

import { fillDbForTests, resetDbForTests } from "@/lib/db";
import { exampleHousehold } from "./example-household";

fillDbForTests(exampleHousehold);

import { buildEstimateMessage, cleanEstimates, useRecipeValues } from "@/lib/estimate";
import { createRow } from "@/lib/household";
import { formatMinutes, totalMinutes } from "@/lib/types";
import { ingredientLine, planDishes } from "@/lib/plan-dishes";
import { createPlan, parseAttendance } from "@/lib/service";
import { DAILY_DEFICIT, MIN_MEAL_KCAL, TOLERANCE, mealTarget, missScore, solveWeek, type SolverDish } from "@/lib/solver";
import { EXERCISE_LEVELS, GOALS, MAX_SOLVER_ROUNDS, type Attendance, type Meals } from "@/lib/types";

const everyone: Attendance = { mon: [1, 2, 3], tue: [1, 2, 3], wed: [1, 2, 3], thu: [1, 2, 3], fri: [1, 2, 3] };

const base: Meals = {
  mon_lunch: "Chicken rice bowl with broccoli",
  mon_dinner: "Beef chilli with rice and peppers",
  tue_lunch: "Chicken rice bowl with broccoli",
  tue_dinner: "Beef chilli with rice and peppers",
  wed_lunch: "Lentil soup with potatoes and carrots",
  wed_dinner: "Aubergine and chickpea curry with rice",
  thu_lunch: "Lentil soup with potatoes and carrots",
  thu_dinner: "Aubergine and chickpea curry with rice",
  fri_lunch: "Tortilla española with tomato salad",
  fri_dinner: "Roast chicken with potatoes and courgette",
};

function reply(json: unknown) {
  create.mockResolvedValueOnce({ stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify(json) }] });
}
const sent = (n: number) => create.mock.calls[n][0] as { system: string; messages: { content: string }[] };

beforeEach(() => {
  fs.rmSync(process.env.RECIPES_DIR!, { recursive: true, force: true });
  create.mockReset();
  resetDbForTests();
});

const creamyPasta: SolverDish = {
  text: "Creamy chicken pasta",
  portions: 6,
  recipe: false,
  ingredients: [
    { name: "chicken breast", role: "protein", grams: 900, kcal100: 106, fat100: 1.1 },
    { name: "pasta", role: "starch", grams: 600, kcal100: 355, fat100: 1.5 },
    { name: "double cream", role: "fat", grams: 300, kcal100: 467, fat100: 50 },
    { name: "olive oil", role: "fat", grams: 45, kcal100: 884, fat100: 100 },
    { name: "broccoli", role: "vegetable", grams: 600, kcal100: 34, fat100: 0.4 },
  ],
};

describe("the week's target", () => {
  it("is lower the more weight is to be lost, and higher the more exercise there is", () => {
    expect(mealTarget("maintain", "moderate").kcal).toBeGreaterThan(mealTarget("lose_gently", "moderate").kcal);
    expect(mealTarget("lose_gently", "moderate").kcal).toBeGreaterThan(mealTarget("lose_steadily", "moderate").kcal);
    expect(mealTarget("lose_steadily", "moderate").kcal).toBeGreaterThan(mealTarget("lose_steadily", "little").kcal);
    expect(DAILY_DEFICIT.lose_steadily).toBe(500);
  });

  it("plans losing steadily with a lot of exercise as losing gently, and is never extreme", () => {
    expect(mealTarget("lose_steadily", "high")).toEqual(mealTarget("lose_gently", "high"));
    for (const goal of GOALS) for (const exercise of EXERCISE_LEVELS) expect(mealTarget(goal, exercise).kcal).toBeGreaterThanOrEqual(MIN_MEAL_KCAL);
  });
});

describe("the solver", () => {
  it("brings a rich dish to the target by trimming fat and starch, and never cuts vegetables", () => {
    const { target, dishes } = solveWeek([creamyPasta], "lose_steadily", "little");
    const [dish] = dishes;
    expect(dish.onTarget).toBe(true);
    expect(Math.abs(dish.kcal - target.kcal)).toBeLessThanOrEqual(target.kcal * TOLERANCE);
    expect(dish.fat).toBeLessThanOrEqual(target.fat * (1 + TOLERANCE) + 0.5);
    const grams = Object.fromEntries(dish.ingredients.map((item) => [item.name, item]));
    expect(grams["double cream"].grams).toBeLessThan(grams["double cream"].base);
    expect(grams["pasta"].grams).toBeLessThan(grams["pasta"].base);
    expect(grams["broccoli"].grams).toBeGreaterThanOrEqual(grams["broccoli"].base);
    // Protein is cut last, and never by more than 15%.
    expect(grams["chicken breast"].grams).toBeGreaterThanOrEqual(900 * 0.85 - 5);
    expect(missScore({ target, dishes })).toBe(0);
  });

  it("keeps every amount inside its limits, and says so when a dish cannot reach the target", () => {
    const cheesy: SolverDish = {
      text: "Cheese bake",
      portions: 2,
      recipe: false,
      ingredients: [{ name: "cheddar", role: "fat", grams: 600, kcal100: 410, fat100: 34 }],
    };
    const result = solveWeek([cheesy], "lose_steadily", "little");
    expect(result.dishes[0].ingredients[0].grams).toBe(240); // 40% of 600: the least a fat may be cut to
    expect(result.dishes[0].onTarget).toBe(false);
    expect(missScore(result)).toBeGreaterThan(0);
  });

  it("does not cut the starchy part when there is a lot of exercise", () => {
    const { dishes } = solveWeek([creamyPasta], "lose_gently", "high");
    const pasta = dishes[0].ingredients.find((item) => item.name === "pasta")!;
    expect(pasta.grams).toBeGreaterThanOrEqual(pasta.base);
  });

  it("gives the same answer every time, and leaves out a dish with nothing in it", () => {
    const empty: SolverDish = { text: "Nothing", portions: 2, recipe: false, ingredients: [] };
    const a = solveWeek([creamyPasta, empty], "maintain", "moderate");
    expect(solveWeek([creamyPasta, empty], "maintain", "moderate")).toEqual(a);
    expect(a.dishes.map((dish) => dish.text)).toEqual(["Creamy chicken pasta"]);
  });

  it("writes an ingredient as a cook would weigh it", () => {
    expect(ingredientLine({ name: "brown rice", grams: 482 })).toBe("480 g brown rice");
    expect(ingredientLine({ name: "eggs", grams: 240, each: 60 })).toBe("240 g eggs (about 4)");
    expect(ingredientLine({ name: "eggs", grams: 240, each: 60 }, 0.5)).toBe("120 g eggs (about 2)");
  });
});

describe("ingredients and their figures", () => {
  const dishes = planDishes({ meals: base, attendance: everyone }, [{ id: 1, eats_lunch: 0 }, { id: 2, eats_lunch: 1 }, { id: 3, eats_lunch: 1 }]).map((dish) => ({ dish, never: ["mushroom"] }));

  it("asks for a temporary list in proportion to who is home", () => {
    const message = buildEstimateMessage(dishes);
    // Lunch for two people on two days is four portions; dinner for three on two days is six.
    expect(message).toContain("Dish 1: Chicken rice bowl with broccoli\nPortions: 4");
    expect(message).toContain("Dish 2: Beef chilli with rice and peppers\nPortions: 6");
    expect(message).toContain("Never include: mushroom");
  });

  it("drops figures that cannot be true", () => {
    const [dish] = cleanEstimates(
      {
        dishes: [
          {
            id: 1,
            ingredients: [
              { name: "Olive  oil", grams: 30, kcal_100g: 5000, fat_100g: 400, role: "fat", each_g: null },
              { name: "rice", grams: 300, kcal_100g: 350, fat_100g: 1, role: "grain" },
              { name: "", grams: 100, kcal_100g: 100, fat_100g: 1, role: "protein" },
              { name: "air", grams: -5, kcal_100g: 100, fat_100g: 1, role: "other" },
            ],
          },
        ],
      },
      dishes,
    );
    expect(dish.portions).toBe(4);
    expect(dish.ingredients).toEqual([
      { name: "Olive oil", role: "fat", grams: 30, kcal100: 900, fat100: 100 },
      { name: "rice", role: "other", grams: 300, kcal100: 350, fat100: 1 },
    ]);
    expect(cleanEstimates("nonsense", dishes)).toEqual([]);
  });
});

describe("a recipe with its own nutrition values", () => {
  const list = () => [
    { name: "rice", role: "starch" as const, grams: 300, kcal100: 350, fat100: 1 }, // 1050 kcal, 3 g fat
    { name: "olive oil", role: "fat" as const, grams: 30, kcal100: 900, fat100: 100 }, // 270 kcal, 30 g fat
  ];
  const nutrition = { kcal: 440, fat_g: 5.5, saturated_fat_g: null, carbs_g: null, sugar_g: null, fibre_g: null, protein_g: null, salt_g: null };
  const perPortion = (items: ReturnType<typeof list>, portions: number, pick: "kcal100" | "fat100") =>
    items.reduce((sum, item) => sum + (item.grams * item[pick]) / 100, 0) / portions;

  it("is used in place of the model's sum, for energy and for fat", () => {
    const items = list();
    expect(useRecipeValues(items, 4, nutrition)).toBe(true);
    expect(perPortion(items, 4, "kcal100")).toBeCloseTo(440, 5);
    expect(perPortion(items, 4, "fat100")).toBeCloseTo(5.5, 5);
    // The amounts are not touched: only what the ingredients are taken to carry.
    expect(items.map((item) => item.grams)).toEqual([300, 30]);
  });

  it("keeps the fat's share of the energy when only the energy is given, and does nothing without energy", () => {
    const items = list();
    const share = perPortion(items, 4, "fat100") / perPortion(items, 4, "kcal100");
    expect(useRecipeValues(items, 4, { ...nutrition, fat_g: null })).toBe(true);
    expect(perPortion(items, 4, "fat100") / perPortion(items, 4, "kcal100")).toBeCloseTo(share, 5);
    const untouched = list();
    expect(useRecipeValues(untouched, 4, { ...nutrition, kcal: null })).toBe(false);
    expect(useRecipeValues(untouched, 4, undefined)).toBe(false);
    expect(untouched).toEqual(list());
  });

  it("reaches the solver through a saved recipe, and is marked in the plan", async () => {
    createRow("recipes", { name: "Beef chilli", serves: 3, ingredients: "500 g beef mince\n300 g rice", recipe: "1. Cook.", nutrition: { kcal: 900, fat_g: 20 } });
    reply({ meals: base });
    // The model's figures would make the chilli 300 kcal a portion; the recipe says 900.
    reply({ dishes: PORTIONS.map((portions, i) => estimate(i + 1, portions, i === 1 ? 300 : mealTarget("maintain", "moderate").kcal)) });
    const result = await createPlan("2026-11-16", { ...everyone, solver: true });
    expect(sent(1).messages[0].content).toContain(`Ingredient list from the household's recipe "Beef chilli", already scaled to 6 portions:\n1000 g beef mince`);
    const chilli = result.plan.attendance.nutrition!.dishes.find((dish) => dish.text.startsWith("Beef chilli"))!;
    expect(chilli.labelled).toBe(true);
    expect(chilli.recipe).toBe(true);
    // The solver starts from the recipe's 900 kcal, so it cuts the amount to reach the target.
    // From the model's 300 kcal it would have added to it.
    expect(chilli.onTarget).toBe(true);
    expect(chilli.ingredients[0].grams).toBeLessThan(chilli.ingredients[0].base);
    expect(result.plan.attendance.nutrition!.dishes.filter((dish) => dish.labelled)).toHaveLength(1);
  });

  it("uses both ingredient lists, and the nutrition values added up, for a meal that joins two recipes", async () => {
    createRow("recipes", { name: "Tarragon Chicken", serves: 3, ingredients: "3 chicken breasts\n1 tbsp dried tarragon", nutrition: { kcal: 650, fat_g: 12 } });
    createRow("recipes", { name: "Saffron Potatoes", serves: 3, ingredients: "600 g potatoes\n1 pinch saffron", nutrition: { kcal: 450, fat_g: 6 } });
    const joined = "Tarragon Chicken with Saffron Potatoes and green beans";
    reply({ meals: { ...base, fri_dinner: joined } });
    // The model's figures would make every dish sit on the target; the two recipes together say 1,100 kcal.
    reply({ dishes: PORTIONS.map((portions, i) => estimate(i + 1, portions, mealTarget("maintain", "moderate").kcal)) });
    const result = await createPlan("2026-11-16", { ...everyone, solver: true });
    expect(create).toHaveBeenCalledTimes(2);
    const asked = sent(1).messages[0].content;
    expect(asked).toContain(`Dish 6: ${joined}\nPortions: 3`);
    expect(asked).toContain(`Ingredient list from the household's recipe "Tarragon Chicken", already scaled to 3 portions:\n3 chicken breasts`);
    expect(asked).toContain(`Ingredient list from the household's recipe "Saffron Potatoes", already scaled to 3 portions:\n600 g potatoes`);
    expect(sent(1).system).toContain("If the dish comes with two or more such lists");
    const dish = result.plan.attendance.nutrition!.dishes.find((one) => one.text === joined)!;
    expect(dish.recipe).toBe(true);
    expect(dish.labelled).toBe(true);
    // From 1,100 kcal a portion the solver has to cut the amount; from the model's figures it would not.
    expect(dish.ingredients[0].grams).toBeLessThan(dish.ingredients[0].base);
  });

  it("writes times for people", () => {
    expect([formatMinutes(45), formatMinutes(60), formatMinutes(80)]).toEqual(["45 min", "1 h", "1 h 20 min"]);
    expect(totalMinutes({ prep_minutes: 10, cook_minutes: 25, total_minutes: null })).toBe(35);
    expect(totalMinutes({ prep_minutes: 10, cook_minutes: 25, total_minutes: 50 })).toBe(50);
    expect(totalMinutes({ prep_minutes: 10, cook_minutes: null, total_minutes: null })).toBeNull();
  });
});

/** An ingredient list that puts a portion exactly on `kcal`, or far over it when `fixed` (nothing the solver may change). */
const estimate = (id: number, portions: number, kcal: number, fixed = false) => ({
  id,
  ingredients: [{ name: fixed ? "stock" : "brown rice", grams: (portions * kcal) / 2, kcal_100g: 200, fat_100g: 1, role: fixed ? "other" : "starch", each_g: null }],
});
// The six dishes of `base`, in the order of the week, with their portions.
const PORTIONS = [4, 6, 4, 6, 2, 3];

describe("making a plan with the solver", () => {
  const target = mealTarget("maintain", "moderate").kcal;

  it("does nothing unless the switch is on", async () => {
    expect(parseAttendance({ ...everyone, solver: "yes" }).solver).toBeUndefined();
    reply({ meals: base });
    const result = await createPlan("2026-11-16", everyone);
    expect(create).toHaveBeenCalledTimes(1);
    expect(result.plan.attendance.nutrition).toBeUndefined();
  });

  it("keeps the amounts and figures with the plan", async () => {
    reply({ meals: base });
    reply({ dishes: PORTIONS.map((portions, i) => estimate(i + 1, portions, target + 60)) });
    const result = await createPlan("2026-11-16", { ...everyone, solver: true });
    expect(create).toHaveBeenCalledTimes(2);
    const nutrition = result.plan.attendance.nutrition!;
    expect(nutrition.rounds).toBe(0);
    expect(nutrition.dishes).toHaveLength(6);
    expect(nutrition.dishes.every((dish) => dish.onTarget && Math.abs(dish.kcal - target) <= 10)).toBe(true);
    expect(result.plan.meals).toEqual(base);
  });

  it("sends a dish that cannot reach the target back, and keeps the better dish", async () => {
    reply({ meals: base });
    reply({ dishes: PORTIONS.map((portions, i) => estimate(i + 1, portions, i === 1 ? 1500 : target, i === 1)) });
    const better = { ...base, mon_dinner: "Baked cod with green beans and new potatoes", tue_dinner: "Baked cod with green beans and new potatoes" };
    reply({ meals: better });
    reply({ dishes: [estimate(1, 6, target)] });
    const result = await createPlan("2026-11-16", { ...everyone, solver: true });
    expect(create).toHaveBeenCalledTimes(4);
    expect(sent(2).messages[0].content).toContain("mon_dinner, tue_dinner");
    expect(sent(2).messages[0].content).toContain("too much energy");
    // Only the new dish is asked about the second time.
    expect(sent(3).messages[0].content).toContain("Dish 1: Baked cod");
    expect(sent(3).messages[0].content).not.toContain("Dish 2");
    expect(result.plan.meals).toEqual(better);
    expect(result.plan.attendance.nutrition!.rounds).toBe(1);
    expect(result.plan.attendance.nutrition!.dishes.every((dish) => dish.onTarget)).toBe(true);
  });

  it("stops after two rounds and keeps the plan it has", async () => {
    reply({ meals: base });
    reply({ dishes: PORTIONS.map((portions, i) => estimate(i + 1, portions, i === 1 ? 1500 : target, i === 1)) });
    for (const dish of ["Baked cod with green beans and new potatoes", "Prawn stir-fry with pak choi and noodle-free greens"]) {
      reply({ meals: { ...base, mon_dinner: dish, tue_dinner: dish } });
      reply({ dishes: [estimate(1, 6, 1500, true)] }); // no better than the dish it replaced
    }
    const result = await createPlan("2026-11-16", { ...everyone, solver: true });
    expect(MAX_SOLVER_ROUNDS).toBe(2);
    expect(create).toHaveBeenCalledTimes(2 + 2 * MAX_SOLVER_ROUNDS);
    expect(result.plan.meals).toEqual(base);
    const nutrition = result.plan.attendance.nutrition!;
    expect(nutrition.rounds).toBe(2);
    expect(nutrition.dishes.filter((dish) => !dish.onTarget).map((dish) => dish.text)).toEqual(["Beef chilli with rice and peppers"]);
  });

  it("still makes the plan when the ingredients cannot be worked out", async () => {
    reply({ meals: base });
    reply("I cannot do that.");
    const result = await createPlan("2026-11-16", { ...everyone, solver: true });
    expect(result.plan.meals).toEqual(base);
    expect(result.plan.attendance.nutrition!.dishes).toEqual([]);
    expect(result.plan.attendance.nutrition!.note).toContain("could not");
  });
});
