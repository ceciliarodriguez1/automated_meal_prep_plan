import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// In-memory database, filled with an example household (tests/example-household.ts).
process.env.MEALPLANNER_DB_PATH = ":memory:";
// Never read or write the real history folder from tests.
process.env.MEAL_HISTORY_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "meal-history-"));
process.env.RECIPES_DIR = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "meal-recipes-")), "recipes");
delete process.env.USER_PERSON_ID;
process.env.ANTHROPIC_API_KEY = "test-key"; // most tests exercise the SDK path
delete process.env.AI_BACKEND;

const { create, runClaudeCode } = vi.hoisted(() => ({ create: vi.fn(), runClaudeCode: vi.fn() }));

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

vi.mock("@/lib/claude-code", () => ({ ClaudeCodeError: class extends Error {}, runClaudeCode }));

import { dishesTooRecent, dislikesBySlot, describeDislikesBySlot, planPairs } from "@/lib/ai";
import { MODEL, PLATE_INSTRUCTION, aiBackend, regeneratePlan, buildGenerateMessage, buildSystemPrompt, expandPairs, loadContext, parseJsonReply } from "@/lib/ai";
import { acceptPlan, addDislike, fillDbForTests, getDb, getPlan, listDislikes, resetDbForTests } from "@/lib/db";
import { EXAMPLE_RULES, exampleHousehold } from "./example-household";

fillDbForTests(exampleHousehold);

import { AI_HISTORY_FILE, MANUAL_HISTORY_FILE, UNIQUE_RECIPES_FILE } from "@/lib/history";
import { createRow, deleteRow, everyonePhoto, listRows, setEveryonePhoto, updateRow } from "@/lib/household";
import { addFavourite } from "@/lib/db";
import { acceptAndRecord, applyFeedback, createPlan, deleteAndForget, editMeal, rejectAndRecord, swapMeals } from "@/lib/service";
import { listPeople, listRules } from "@/lib/db";
import { accompanimentsIn, recipesInPlan } from "@/lib/recipe-match";
import { DEFAULT_MIX, EXERCISE_LEVELS, GOALS, SLOT_KEYS, adjustMix, effectiveGoal, isAccompaniment, parseMix } from "@/lib/types";
import { describeWeekGoal } from "@/lib/nutrition";
import { parseAttendance } from "@/lib/service";
import type { Attendance, Meals, Recipe } from "@/lib/types";
import { needsGlutenNote, neverAgainFailures, sharedIngredients, validatePlan, varietyFailures } from "@/lib/validate";
import { drawShortlist, starWeight, starsOf } from "@/lib/rotation";
import { dishFit, similarDishes } from "@/lib/similar";
import { ingredientOfLine, knownDishes, knownIngredients } from "@/lib/dishes";
import { getPicture, setPicture } from "@/lib/pictures";
import { cleanSorted, describeKitchen, foodWords, kitchenUse, mustUseAll, namesIngredient, parseKitchen, unusedFailures } from "@/lib/kitchen";
import { hasOwnIngredients, planDishes } from "@/lib/plan-dishes";
import { buildSuggestPrompt, cleanRecipe, madeBefore, suggestRecipes } from "@/lib/suggest";
import { listRecipes } from "@/lib/recipes";
import { scaleIngredients, scaleLine } from "@/lib/scale";
import { ratedAs, ratingKey } from "@/lib/rating-key";
import { estimatePrevious } from "@/lib/previous-estimate";
import { listRatings, setRating } from "@/lib/ratings";
import { MEAL_TYPES, PROTEINS, chooseDish, closePicker, pickerOptions, proposeDishes } from "@/lib/picker";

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

/** A second week with no dish in common with `base`: a dish may not come back within two weeks. */
const other: Meals = {
  mon_lunch: "Tuna and bean salad with tomatoes",
  mon_dinner: "Turkey meatballs with courgette and quinoa",
  tue_lunch: "Tuna and bean salad with tomatoes",
  tue_dinner: "Turkey meatballs with courgette and quinoa",
  wed_lunch: "Egg fried rice with peas and spring onion",
  wed_dinner: "Baked salmon with green beans and new potatoes",
  thu_lunch: "Egg fried rice with peas and spring onion",
  thu_dinner: "Baked salmon with green beans and new potatoes",
  fri_lunch: "Greek salad with chickpeas and feta",
  fri_dinner: "Prawn stir-fry with pak choi and rice",
};

/** Queue a model reply. */
function reply(json: unknown) {
  create.mockResolvedValueOnce({
    stop_reason: "end_turn",
    content: [{ type: "text", text: typeof json === "string" ? json : JSON.stringify(json) }],
  });
}
const call = (n: number) => create.mock.calls[n][0] as { model: string; system: string; messages: { content: string }[] };

const historyFile = (name: string) => path.join(process.env.MEAL_HISTORY_DIR!, name);

beforeEach(() => {
  fs.rmSync(historyFile(AI_HISTORY_FILE), { force: true });
  fs.rmSync(historyFile(MANUAL_HISTORY_FILE), { force: true });
  fs.rmSync(historyFile(UNIQUE_RECIPES_FILE), { force: true });
  fs.rmSync(process.env.RECIPES_DIR!, { recursive: true, force: true });
  create.mockReset();
  runClaudeCode.mockReset();
  resetDbForTests();
});

describe("system prompt", () => {
  it("contains the seven parts in order", () => {
    getDb();
    addDislike({ person_id: 2, item: "aubergine", source: "manual" });
    addDislike({ person_id: null, item: "liver", source: "manual" });
    const prompt = buildSystemPrompt(loadContext());
    const order = [
      "You are the meal planner for one household. You output plans only.",
      "## People",
      "## Rules",
      "## Household recipe list",
      "These are forbidden. Never include them as an ingredient, component, or dish, in any form.",
      "## Batch rule (cook once, eat twice)",
      "Respond with JSON only",
    ].map((part) => prompt.indexOf(part));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(prompt).toContain("- Person2: aubergine");
    expect(prompt).toContain("- Household (everyone): liver");
    expect(prompt).toContain("Person1 (id 1): does NOT eat lunch at home");
    // The pairs themselves are listed per request, because they depend on who is home.
    expect(prompt).toContain("The pairs are NOT fixed to particular days");
    const request = buildGenerateMessage(loadContext(), "2026-11-16", everyone, []);
    for (const eq of ["mon_lunch == tue_lunch", "wed_lunch == thu_lunch", "mon_dinner == tue_dinner", "wed_dinner == thu_dinner"]) {
      expect(request).toContain(`- ${eq} (same dish)`);
    }
    expect(request).toContain("- fri_lunch: own dish");
  });

  it("leaves out inactive rules", () => {
    const db = getDb();
    db.prepare("UPDATE rules SET active = 0 WHERE text LIKE 'Only Monday%'").run();
    expect(buildSystemPrompt(loadContext())).not.toContain("Only Monday to Friday");
  });
});

describe("generate message", () => {
  it("states who is home for each dinner and lists recent dishes", () => {
    getDb();
    const message = buildGenerateMessage(loadContext(), "2026-11-16", { ...everyone, wed: [2, 3] }, [base]);
    expect(message).toContain("Wednesday dinner: Person2 and Person3 only (2 people)");
    expect(message).toContain("Monday dinner: Person1, Person2 and Person3 (3 people)");
    expect(message).toContain("Lunches (every day): Person2 and Person3 (2 people)");
    expect(message).toContain("- Beef chilli with rice and peppers");
  });
});

describe("helpers", () => {
  it("parses JSON even inside fences or prose", () => {
    expect(parseJsonReply('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(parseJsonReply('Here you go: {"a":1} enjoy')).toEqual({ a: 1 });
    expect(parseJsonReply("not json")).toBeNull();
  });

  it("expands slots to the meals that currently share their dish", () => {
    expect(expandPairs(["tue_dinner", "wed_dinner"], base)).toEqual(["mon_dinner", "tue_dinner", "wed_dinner", "thu_dinner"]);
    expect(expandPairs(["fri_lunch"], base)).toEqual(["fri_lunch"]);
    // Once two days hold different dishes they are no longer partners.
    expect(expandPairs(["tue_dinner"], { ...base, mon_dinner: "Something else with rice and peas" })).toEqual(["tue_dinner"]);
    // A lunch and a dinner made the same on request are partners too.
    expect(expandPairs(["fri_lunch"], { ...base, fri_dinner: base.fri_lunch })).toEqual(["fri_lunch", "fri_dinner"]);
  });
});

describe("createPlan", () => {
  it("saves a valid plan as a draft and renders it", async () => {
    reply({ meals: base, components: { fri_dinner: { veg: true, protein: true, carb: false } } });
    const result = await createPlan("2026-11-16", everyone);
    expect(create).toHaveBeenCalledTimes(1);
    expect(call(0).model).toBe(MODEL);
    expect(result.plan.status).toBe("draft");
    expect(result.failures).toEqual([]);
    expect(result.warnings).toEqual(["Friday dinner may be missing a carbohydrate."]);
    expect(result.text.startsWith("*Monday lunch:* Chicken rice bowl with broccoli\n*Monday dinner:*")).toBe(true);
    expect(getPlan(result.plan.id)?.meals).toEqual(base);
  });

  it("retries once with the specific failures, then succeeds", async () => {
    reply({ meals: { ...base, tue_lunch: "Ham omelette with potatoes and salad" } });
    reply({ meals: base });
    const result = await createPlan("2026-11-16", everyone);
    expect(create).toHaveBeenCalledTimes(2);
    expect(call(1).messages[0].content).toContain("Batch rule: mon_lunch and tue_lunch");
    expect(result.failures).toEqual([]);
  });

  it("returns the plan with failures after a second bad attempt instead of looping", async () => {
    const bad = { ...base, fri_lunch: "Cheese sandwich with salad" };
    reply({ meals: bad });
    reply({ meals: bad });
    const result = await createPlan("2026-11-16", everyone);
    expect(create).toHaveBeenCalledTimes(2);
    expect(result.failures).toHaveLength(1);
    expect(result.failures[0]).toContain("Gluten note");
    expect(result.plan.meals.fri_lunch).toBe("Cheese sandwich with salad");
  });

  it("hard-fails a plan containing a stored dislike, whatever the model says", async () => {
    getDb();
    addDislike({ person_id: 2, item: "aubergine", source: "manual" });
    reply({ meals: base });
    reply({ meals: base });
    const result = await createPlan("2026-11-16", everyone);
    expect(result.failures.filter((f) => f.startsWith("Dislike"))).toHaveLength(2);
  });

  it("passes the last accepted plans for variety", async () => {
    reply({ meals: base });
    const first = await createPlan("2026-11-09", everyone);
    acceptPlan(first.plan.id);
    reply({ meals: other });
    await createPlan("2026-11-16", everyone);
    expect(call(1).messages[0].content).toContain("- Roast chicken with potatoes and courgette");
  });

  it("does not bring a dish back within two weeks, and says so to the planner", async () => {
    reply({ meals: base });
    acceptPlan((await createPlan("2026-11-09", everyone)).plan.id);
    // The planner repeats last week's Friday dinner: it is sent back once with the reason.
    reply({ meals: { ...other, fri_dinner: "roast chicken with potatoes, and courgette" } });
    reply({ meals: other });
    const second = await createPlan("2026-11-16", everyone);
    expect(call(1).messages[0].content).toContain("Not within 2 weeks.");
    expect(call(1).messages[0].content).toContain("- Beef chilli with rice and peppers");
    expect(call(2).messages[0].content).toContain("Too soon: fri_dinner");
    expect(second.failures).toEqual([]);
    expect(second.plan.meals).toEqual(other);
    acceptPlan(second.plan.id);
    // The week after: both weeks count.
    expect(dishesTooRecent("2026-11-23")).toEqual(expect.arrayContaining([base.fri_dinner, other.fri_dinner]));
    // Three weeks after the first plan its dishes may come back.
    expect(dishesTooRecent("2026-11-30")).toEqual([...new Set(Object.values(other))]);
    reply({ meals: base });
    const later = await createPlan("2026-11-30", everyone);
    expect(later.failures).toEqual([]);
    expect(call(3).messages[0].content).not.toContain("- Beef chilli with rice and peppers\n- Aubergine");
  });

  it("keeps which dishes are previous meals, checking the planner's word against the past dishes", async () => {
    // Week one is accepted, so its dishes are in the history. Three weeks later they may come back.
    reply({ meals: base });
    const first = await createPlan("2026-11-09", everyone);
    expect(first.plan.attendance.previous).toEqual([]); // nothing to come from yet
    acceptAndRecord(first.plan.id);
    reply({
      meals: { ...other, mon_dinner: "Beef chilli with rice, peppers and black beans", tue_dinner: "Beef chilli with rice, peppers and black beans", fri_lunch: base.fri_lunch },
      // One true claim (on one meal of a pair), one claim of a dish that does not exist, and one past dish not claimed at all.
      previous: { mon_dinner: "Beef chilli with rice and peppers", wed_dinner: "Grandma's secret stew" },
    });
    const { plan } = await createPlan("2026-11-30", everyone);
    expect(call(1).messages[0].content).toContain('Add "previous" to the JSON');
    expect(plan.attendance.previous).toEqual(["Beef chilli with rice, peppers and black beans", base.fri_lunch]);

    // Changing a meal: the new dish takes the planner's answer, the kept dishes keep theirs.
    reply({ meals: { ...plan.meals, fri_lunch: "Lentil soup with potatoes and carrots" }, previous: { fri_lunch: "Lentil soup with potatoes and carrots" } });
    const changed = await applyFeedback(plan.id, "", { slots: ["fri_lunch"] });
    expect(changed.plan.attendance.previous).toEqual(["Beef chilli with rice, peppers and black beans", "Lentil soup with potatoes and carrots"]);
    reply({ meals: { ...changed.plan.meals, fri_lunch: "Halloumi and mango salad with quinoa" } });
    const again = await applyFeedback(plan.id, "", { slots: ["fri_lunch"] });
    expect(again.plan.attendance.previous).toEqual(["Beef chilli with rice, peppers and black beans"]);
  });

  it("applies the two weeks to meals that are changed, but not to the meals that are kept", async () => {
    reply({ meals: base });
    acceptPlan((await createPlan("2026-11-09", everyone)).plan.id);
    reply({ meals: other });
    const { plan } = await createPlan("2026-11-16", everyone);
    reply({ meals: { ...other, fri_dinner: base.fri_dinner } });
    reply({ meals: { ...other, fri_dinner: "Lamb koftas with cucumber salad and lentils" } });
    const result = await applyFeedback(plan.id, "", { slots: ["fri_dinner"] });
    expect(call(3).messages[0].content).toContain("Too soon: fri_dinner");
    expect(result.plan.meals.fri_dinner).toContain("Lamb koftas");
  });

  it("rejects a week_start that is not a Monday", async () => {
    await expect(createPlan("2026-11-17", everyone)).rejects.toThrow("Monday");
    expect(create).not.toHaveBeenCalled();
  });
});

describe("star ratings", () => {
  it("keeps one rating per dish, whatever the capitals, accents or spacing", () => {
    expect(listRatings()).toEqual({});
    expect(setRating("Salmon Orzo", 4)).toEqual({ "salmon orzo": 4 });
    expect(setRating("  salmon   ORZO ", 5)).toEqual({ "salmon orzo": 5 });
    setRating("Crème brûlée (1 portion gluten-free, 2 portions regular)", 3);
    expect(listRatings()).toEqual({ "salmon orzo": 5, "creme brulee": 3 });
  });

  it("leaves a dish not rated with null, and refuses 0, anything else outside 1 to 5, and things that are not dishes", () => {
    setRating("Lentil soup", 2);
    expect(setRating("Lentil soup", null)).toEqual({});
    expect(() => setRating("Lentil soup", 0)).toThrow("whole number from 1 to 5");
    expect(() => setRating("Lentil soup", 6)).toThrow("whole number from 1 to 5");
    expect(() => setRating("Lentil soup", 2.5)).toThrow("whole number");
    expect(() => setRating("—", 3)).toThrow("Nothing to rate.");
    expect(() => setRating(null, 3)).toThrow("Nothing to rate.");
  });

  it("rates a meal made from one of the household's recipes as that recipe", () => {
    const recipes = [{ name: "Salmon Orzo" }, { name: "Salmon Orzo Bake" }, { name: "Chilli" }];
    expect(ratedAs("Salmon orzo with green beans (1 portion gluten-free, 2 portions regular)", recipes)).toBe("Salmon Orzo");
    // The longest recipe name that fits wins.
    expect(ratedAs("Salmon orzo bake with salad", recipes)).toBe("Salmon Orzo Bake");
    // Whole words only, and any other meal is rated under its own line.
    expect(ratedAs("Chillies with rice", recipes)).toBe("Chillies with rice");
    expect(ratingKey(ratedAs("Beef chilli with rice and peppers", []))).toBe("beef chilli with rice and peppers");
  });
});

describe("ratings decide how often a past dish comes back", () => {
  const past =
    "WEEKLY MEAL PLANS\n\nWeek of 1 June 2026\nMonday\n  Lunch: Pasta Salad\n  Dinner: Fajitas\nTuesday\n  Lunch: Burgers\n  Dinner: Chicken Pho\n";
  // Three later weeks, so the week above is not one of the "most recent" ones.
  const later = [8, 15, 22].map((d) => `\nWeek of ${d} June 2026\nMonday\n  Lunch: Soup ${d}\n  Dinner: Stew ${d}\n`).join("");

  it("weighs five stars and not rated the same, fewer stars less, and one star not at all", () => {
    expect([null, 5, 4, 3, 2, 1].map(starWeight)).toEqual([5, 5, 4, 3, 2, 0]);
    expect(starsOf("Fajitas", { fajitas: 4 })).toBe(4);
    expect(starsOf("Fajitas", {})).toBeNull();
  });

  it("draws dishes at a rate that follows their stars", () => {
    // A fixed sequence of numbers instead of chance, so the test always gives the same answer.
    let seed = 7;
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    const ratings = { loved: 5, fine: 2, hated: 1 };
    const drawn = { Loved: 0, Unrated: 0, Fine: 0, Hated: 0 };
    for (let i = 0; i < 4000; i += 1) {
      const [dish] = drawShortlist(["Loved", "Unrated", "Fine", "Hated"], ratings, [], new Set(), random, 1);
      drawn[dish as keyof typeof drawn] += 1;
    }
    expect(drawn.Hated).toBe(0);
    // Weights 5 : 5 : 2, so about 1667, 1667 and 667 of 4000.
    expect(drawn.Loved / drawn.Fine).toBeGreaterThan(2);
    expect(drawn.Loved / drawn.Fine).toBeLessThan(3);
    expect(Math.abs(drawn.Loved - drawn.Unrated)).toBeLessThan(200);
    // Dishes to skip (the most recent weeks) are never drawn, and nothing is drawn twice.
    expect(drawShortlist(["Loved", "loved", "Fine"], ratings, [], new Set(["fine"]), random)).toEqual(["Loved"]);
  });

  it("offers a weekly shortlist without one-star dishes or the most recent weeks", () => {
    fs.writeFileSync(historyFile(MANUAL_HISTORY_FILE), past + later);
    getDb();
    setRating("Burgers", 1);
    setRating("Fajitas", 4);
    const message = buildGenerateMessage(loadContext(), "2026-11-16", everyone, [], () => 0.5);
    const shortlist = message.slice(message.indexOf("This week's shortlist"), message.indexOf("If too few of these"));
    expect(shortlist).toContain("Lunches:\n- Pasta Salad\nDinners:");
    expect(shortlist).toContain("- Fajitas (4 of 5 stars)");
    expect(shortlist).toContain("- Chicken Pho\n");
    expect(shortlist).not.toContain("Burgers");
    expect(shortlist).not.toContain("Soup 22");
    // A week of only new dishes has no shortlist.
    const allNew = buildGenerateMessage(loadContext(), "2026-11-16", { ...everyone, mix: { previous: 0, fresh: 100 } }, []);
    expect(allNew).not.toContain("This week's shortlist");
  });

  it("tells the planner the ratings and never lists a one-star dish as something to cook", () => {
    fs.writeFileSync(historyFile(MANUAL_HISTORY_FILE), past);
    getDb();
    createRow("recipes", { name: "Salmon Orzo" });
    createRow("recipes", { name: "Liver and Onions" });
    setRating("Burgers", 1);
    setRating("Liver and Onions", 1);
    setRating("Salmon Orzo", 5);
    setRating("Fajitas", 2);
    const prompt = buildSystemPrompt(loadContext());
    expect(prompt).toContain("- Salmon Orzo (5 of 5 stars)");
    expect(prompt).toContain("- Fajitas (2 of 5 stars)");
    expect(prompt).not.toContain("- Liver and Onions");
    expect(prompt).not.toContain("- Burgers");
    expect(prompt).toMatch(/One star means never again[^\n]*\n- (burgers\n- liver and onions|liver and onions\n- burgers)\n/);
    expect(prompt).toContain("treat it like a five-star dish");
  });

  it("sends a plan back when it brings a one-star dish again", async () => {
    getDb();
    setRating("Beef chilli", 1);
    expect(neverAgainFailures(base, ["beef chilli"])).toHaveLength(2);
    expect(neverAgainFailures(base, ["beef chilli"], (slot) => slot === "fri_dinner")).toEqual([]);
    expect(neverAgainFailures(base, ["chill"])).toEqual([]); // whole words only
    const fixed = { ...base, mon_dinner: "Turkey meatballs with courgette and polenta", tue_dinner: "Turkey meatballs with courgette and polenta" };
    reply({ meals: base });
    reply({ meals: fixed });
    const { plan } = await createPlan("2026-11-16", everyone);
    expect(create).toHaveBeenCalledTimes(2);
    expect(call(1).messages[0].content).toContain("One star: mon_dinner");
    expect(plan.meals.mon_dinner).toBe(fixed.mon_dinner);
  });
});

describe("ingredients to use up", () => {
  const sorted = { items: [{ n: 1, roles: ["main"], fresh: true }, { n: 2, roles: ["supporting"], fresh: false }, { n: 3, roles: ["sauce", "supporting"], fresh: true }] };
  const typed = "chicken thighs, a tin of sweetcorn\n- Greek yoghurt";

  it("reads the box as a clean list", () => {
    expect(parseKitchen(typed)).toEqual(["chicken thighs", "a tin of sweetcorn", "Greek yoghurt"]);
    expect(parseKitchen(" Spinach ,, spinach;  feta. ")).toEqual(["Spinach", "feta"]);
    expect(parseKitchen(undefined)).toEqual([]);
    expect(parseKitchen(Array.from({ length: 40 }, (_, i) => `thing ${i}`).join(","))).toHaveLength(20);
  });

  it("knows the food from its packaging, and finds it in a meal line", () => {
    expect(foodWords("a tin of sweetcorn")).toEqual(["sweetcorn"]);
    expect(foodWords("half a jar of pesto")).toEqual(["pesto"]);
    expect(namesIngredient("Chicken burrito bowl with sweetcorn, peppers and rice", "a tin of sweetcorn")).toBe(true);
    expect(namesIngredient("Roast chicken thigh with potatoes", "chicken thighs")).toBe(true);
    expect(namesIngredient("Roast chicken with potatoes", "chicken thighs")).toBe(false);
  });

  it("keeps the sorter's answer, and passes an ingredient on unsorted when the answer is no good", () => {
    const items = parseKitchen(typed);
    expect(cleanSorted(sorted, items)).toEqual([
      { name: "chicken thighs", roles: ["main"], fresh: true },
      { name: "a tin of sweetcorn", roles: ["supporting"], fresh: false },
      { name: "Greek yoghurt", roles: ["supporting", "sauce"], fresh: true },
    ]);
    const broken = cleanSorted({ items: [{ n: 1, roles: ["dessert"] }] }, items);
    expect(broken.map((item) => item.roles.length)).toEqual([3, 3, 3]);
    expect(broken[0].fresh).toBeNull();
  });

  it("tells the planner each ingredient's use, and that using them is a wish", () => {
    const block = describeKitchen(cleanSorted(sorted, parseKitchen(typed)), [{ name: "Corn Fritters", ingredients: "200 g sweetcorn\n2 eggs" }]);
    expect(block).toContain("- chicken thighs: fresh; can be the centre of a dish");
    expect(block).toMatch(/- a tin of sweetcorn: store cupboard; an addition to a dish[^\n]*never what a dish is built on/);
    expect(block).toContain("- Greek yoghurt: fresh; an addition");
    expect(block).toContain("- Corn Fritters: a tin of sweetcorn");
    expect(block).toContain("This is a wish, not a rule.");
    expect(block).toContain("Fresh ingredients first");
    expect(describeKitchen([])).toBe("");
  });

  it("makes a short list a rule: fewer ingredients than different dishes means every one is used", () => {
    expect(mustUseAll(3, 6)).toBe(true);
    expect(mustUseAll(6, 6)).toBe(false);
    expect(mustUseAll(0, 6)).toBe(false);
    const items = cleanSorted(sorted, parseKitchen(typed));
    const few = describeKitchen(items, [], 6);
    expect(few).toContain("only 3 listed ingredients and 6 different dishes");
    expect(few).toContain("EVERY listed ingredient must be used in at least one dish");
    expect(few).toContain("They do not have to be in the same dish.");
    expect(few).not.toContain("This is a wish, not a rule.");
    expect(few).not.toContain("You do not have to use them all");
    // As many ingredients as dishes, or more: still a wish.
    expect(describeKitchen(items, [], 3)).toContain("This is a wish, not a rule.");
    // The check: an ingredient no meal line names is a failure.
    const meals = { ...base, mon_dinner: "Chicken thigh fajitas with sweetcorn salsa" };
    expect(unusedFailures(meals, ["chicken thighs", "a tin of sweetcorn"])).toEqual([]);
    expect(unusedFailures(meals, ["chicken thighs", "Greek yoghurt"])).toEqual([expect.stringContaining('Use up: "Greek yoghurt" is not in any meal.')]);
    expect(unusedFailures(meals, [])).toEqual([]);
  });

  it("asks once more when a short list was not used in full, and warns if it still is not", async () => {
    getDb();
    const partly = { ...base, mon_dinner: "Chicken thigh fajitas with sweetcorn salsa", tue_dinner: "Chicken thigh fajitas with sweetcorn salsa" };
    const fully = { ...partly, fri_dinner: "Baked salmon with Greek yoghurt and dill sauce, potatoes and green beans" };
    reply(sorted);
    reply({ meals: partly });
    reply({ meals: fully });
    const fixed = await createPlan("2026-11-16", everyone, typed);
    expect(create).toHaveBeenCalledTimes(3);
    expect(call(2).messages[0].content).toContain('Use up: "Greek yoghurt" is not in any meal.');
    expect(fixed.plan.meals.fri_dinner).toBe(fully.fri_dinner);
    expect(fixed.failures.filter((failure) => failure.startsWith("Use up:"))).toEqual([]);
    create.mockReset();
    reply(sorted);
    reply({ meals: partly });
    reply({ meals: partly });
    const still = await createPlan("2026-11-23", everyone, typed);
    expect(create).toHaveBeenCalledTimes(3); // never a third try
    expect(still.failures.filter((failure) => failure.startsWith("Use up:"))).toHaveLength(1);
    // A long list is a wish: nothing is checked and nothing is asked again.
    create.mockReset();
    reply({ items: [] });
    reply({ meals: base });
    const long = await createPlan("2026-11-30", everyone, "leeks, feta, olives, pesto, spinach, eggs");
    expect(create).toHaveBeenCalledTimes(2);
    expect(long.failures.filter((failure) => failure.startsWith("Use up:"))).toEqual([]);
  });

  it("shows an ingredient on a meal only when the meal line names it, and on both meals of a pair", () => {
    const items = [{ name: "chicken thighs" }, { name: "a tin of sweetcorn" }];
    const meals = { ...base, mon_dinner: "Chicken thigh burrito bowl with sweetcorn and rice", tue_dinner: "Chicken thigh burrito bowl with sweetcorn and rice" };
    const report = { mon_dinner: ["chicken thighs", "A tin of sweetcorn", "caviar"], wed_lunch: ["chicken thighs"], nonsense: ["x"] };
    expect(kitchenUse(report, meals, items)).toEqual({
      mon_dinner: ["chicken thighs", "a tin of sweetcorn"],
      tue_dinner: ["chicken thighs", "a tin of sweetcorn"],
    });
    expect(kitchenUse(null, meals, items)).toEqual({});
  });

  it("sorts the list, then asks for the plan with it, and saves nothing about it", async () => {
    getDb();
    const meals = {
      ...base,
      mon_dinner: "Chicken thigh fajitas with sweetcorn salsa",
      tue_dinner: "Chicken thigh fajitas with sweetcorn salsa",
      fri_dinner: "Baked salmon with Greek yoghurt and dill sauce, potatoes and green beans",
    };
    reply(sorted);
    reply({ meals, kitchen: { mon_dinner: ["chicken thighs", "a tin of sweetcorn"] } });
    const result = await createPlan("2026-11-16", everyone, typed);
    expect(create).toHaveBeenCalledTimes(2);
    expect(call(0).system).toContain("You sort ingredients");
    expect(call(0).messages[0].content).toContain("1. chicken thighs\n2. a tin of sweetcorn\n3. Greek yoghurt");
    expect(call(1).messages[0].content).toContain("Ingredients already in the kitchen.");
    expect(result.kitchen).toEqual({ mon_dinner: ["chicken thighs", "a tin of sweetcorn"], tue_dinner: ["chicken thighs", "a tin of sweetcorn"] });
    expect(JSON.stringify(result.plan.attendance)).not.toContain("yoghurt");
  });

  it("makes one call and adds nothing when the box is empty, and still plans when sorting fails", async () => {
    getDb();
    reply({ meals: base });
    const plain = await createPlan("2026-11-16", everyone, "  ");
    expect(create).toHaveBeenCalledTimes(1);
    expect(call(0).messages[0].content).not.toContain("already in the kitchen");
    expect(plain.kitchen).toEqual({});
    create.mockReset();
    reply("sorry, no");
    reply({ meals: { ...base, fri_lunch: "Leek and potato tortilla with tomato salad" } });
    await createPlan("2026-11-23", everyone, "leeks");
    expect(call(1).messages[0].content).toContain("- leeks: use it as suits it best");
  });
});

describe("swapping two meals by dragging", () => {
  it("makes the two dishes change places, word for word, and takes the Edited mark along", async () => {
    getDb();
    reply({ meals: base });
    const { plan } = await createPlan("2026-11-16", everyone);
    editMeal(plan.id, "fri_dinner", "Mum's paella", []);
    const result = swapMeals(plan.id, "fri_dinner", "mon_lunch");
    expect(result.plan.meals.mon_lunch).toBe("Mum's paella");
    expect(result.plan.meals.fri_dinner).toBe(base.mon_lunch);
    expect(result.plan.meals.tue_lunch).toBe(base.tue_lunch);
    expect(result.plan.attendance.manual).toEqual(["mon_lunch"]);
    expect(result.notes).toEqual(["Friday dinner and Monday lunch changed places."]);
    expect(result.changed_slots).toEqual([]);
    expect(create).toHaveBeenCalledTimes(1); // the planner is not asked
    // Swapping back undoes it.
    expect(swapMeals(plan.id, "mon_lunch", "fri_dinner").plan.meals).toEqual({ ...base, fri_dinner: "Mum's paella" });
  });

  it("warns when a dish lands on a meal eaten by someone who dislikes it, and keeps the history file in step", async () => {
    getDb();
    addDislike({ person_id: 1, item: "lentil", source: "manual" });
    reply({ meals: base });
    // Person1 (1) eats dinners only, so lentil soup at lunch is fine until it is moved to a dinner.
    const { plan } = await createPlan("2026-11-16", { ...everyone, lunch: { mon: [2, 3], tue: [2, 3], wed: [2, 3], thu: [2, 3], fri: [2, 3] } });
    acceptAndRecord(plan.id);
    const result = swapMeals(plan.id, "wed_lunch", "fri_dinner");
    expect(result.warnings.join(" ")).toContain("lentil");
    expect(fs.readFileSync(historyFile(AI_HISTORY_FILE), "utf8")).toContain("Friday\n  Lunch: Tortilla española with tomato salad\n  Dinner: Lentil soup with potatoes and carrots");
  });

  it("refuses a meal nobody is home for, the same meal twice, and anything that is not a meal", async () => {
    getDb();
    reply({ meals: { ...base, fri_dinner: "—" } });
    const { plan } = await createPlan("2026-11-16", { ...everyone, fri: [] });
    expect(() => swapMeals(plan.id, "mon_lunch", "fri_dinner")).toThrow("cannot be swapped");
    expect(() => swapMeals(plan.id, "mon_lunch", "mon_lunch")).toThrow("cannot be swapped");
    expect(() => swapMeals(plan.id, "mon_lunch", "sat_lunch")).toThrow("cannot be swapped");
    expect(() => swapMeals(9999, "mon_lunch", "tue_lunch")).toThrow("Plan not found.");
  });
});

describe("no gluten reminder for a meal written by hand", () => {
  it("says nothing about the gluten note on an edit or a swap, and does not send a later change back for it", async () => {
    getDb();
    reply({ meals: base });
    const { plan } = await createPlan("2026-11-16", everyone);
    const edited = editMeal(plan.id, "wed_lunch", "Tomato pasta with chorizo", ["thu_lunch"]);
    expect(edited.plan.meals.wed_lunch).toBe("Tomato pasta with chorizo");
    expect(edited.warnings).toEqual([]);
    expect(swapMeals(plan.id, "wed_lunch", "fri_lunch").warnings).toEqual([]);
    // Changing another meal afterwards: one call, no retry, no failure about the pasta that was kept.
    create.mockReset();
    reply({ meals: { ...edited.plan.meals, fri_dinner: "Baked cod with leeks and mash" } });
    const changed = await regeneratePlan(edited.plan.meals, ["fri_dinner"], "", "", edited.plan.attendance);
    expect(create).toHaveBeenCalledTimes(1);
    expect(changed.failures).toEqual([]);
    // A dish the planner writes still needs the note.
    create.mockReset();
    reply({ meals: { ...edited.plan.meals, fri_dinner: "Prawn linguine pasta with courgette" } });
    reply({ meals: { ...edited.plan.meals, fri_dinner: "Prawn linguine pasta with courgette" } });
    const lazy = await regeneratePlan(edited.plan.meals, ["fri_dinner"], "", "", edited.plan.attendance);
    expect(lazy.failures.join(" ")).toContain("Gluten note: fri_dinner");
  });
});

describe("finding a dish from a few typed words", () => {
  const dishes = [
    "Sticky Pork and Beans with cole slaw",
    "Caesar Salad",
    "Chickpea Salad with Feta",
    "Bacon-Mushroom Salad",
    "Chicken curry",
    "Crème brûlée",
  ];

  it("finds the dish from part of its name, with typing slips, capitals and accents ignored", () => {
    expect(similarDishes("sticky pork and beans", dishes)).toEqual(["Sticky Pork and Beans with cole slaw"]);
    expect(similarDishes("stiky pork and beens", dishes)).toEqual(["Sticky Pork and Beans with cole slaw"]);
    expect(similarDishes("PORK  beans", dishes)).toEqual(["Sticky Pork and Beans with cole slaw"]);
    expect(similarDishes("creme brulee", dishes)).toEqual(["Crème brûlée"]);
    expect(similarDishes("chiken cury", dishes)).toEqual(["Chicken curry"]);
    expect(similarDishes("chcik", dishes)).toEqual(["Chicken curry", "Chickpea Salad with Feta"]); // half typed, with a slip
  });

  it("offers every dish that fits, the closest first, and narrows as more is typed", () => {
    expect(similarDishes("salad", dishes)).toEqual(["Caesar Salad", "Bacon-Mushroom Salad", "Chickpea Salad with Feta"]);
    expect(similarDishes("salad fe", dishes)).toEqual(["Chickpea Salad with Feta"]);
    expect(similarDishes("sal", dishes)).toHaveLength(3);
  });

  it("finds nothing for a dish the household never had, so it is added as typed", () => {
    expect(similarDishes("beef wellington", dishes)).toEqual([]);
    expect(similarDishes("pork pie", dishes)).toEqual([]); // every typed word must fit
    expect(similarDishes("and with", dishes)).toEqual([]);
    expect(dishFit("salad", "Caesar Salad")).toBeGreaterThan(dishFit("salad", "Chickpea Salad with Feta"));
  });

  it("gathers the dishes from the history files, the recipes, every plan, the favourites and the ratings, each once", async () => {
    fs.writeFileSync(historyFile(MANUAL_HISTORY_FILE), "WEEKLY MEAL PLANS\n\nWeek of 1 June 2026\nMonday\n  Lunch: Pasta Salad\n  Dinner: Fajitas\n");
    getDb();
    createRow("recipes", { name: "Salmon Orzo" });
    addFavourite(3, "Lemon caper chicken");
    setRating("fajitas", 4); // the same dish as in the file
    setRating("Miso aubergine", 2);
    reply({ meals: { ...base, fri_dinner: "Prawn linguine with courgette (1 portion gluten-free, 2 portions regular)" } });
    await createPlan("2026-11-16", everyone);
    const known = knownDishes();
    for (const dish of ["Pasta Salad", "Fajitas", "Salmon Orzo", "Lemon caper chicken", "Miso aubergine", "Prawn linguine with courgette", "Chicken rice bowl with broccoli"]) {
      expect(known).toContain(dish);
    }
    expect(known.filter((dish) => dish.toLowerCase() === "fajitas")).toHaveLength(1);
    expect(known.join("|")).not.toContain("gluten-free");
    expect(known).not.toContain("—");
  });
});

describe("ingredients to choose a dislike from", () => {
  it("reads the ingredient out of a recipe line", () => {
    expect(ingredientOfLine("2 x 400 g tins chopped tomatoes, drained")).toBe("tomatoes");
    expect(ingredientOfLine("250 g orzo")).toBe("orzo");
    expect(ingredientOfLine("3 skinless salmon fillets (about 400 g)")).toBe("salmon");
    expect(ingredientOfLine("Salt, to taste")).toBe("salt");
  });

  it("offers any ingredient, not only the household's: a general list, the recipes' own and earlier dislikes, each once", () => {
    getDb();
    createRow("recipes", { name: "Odd Stew", ingredients: "200 g samphire\n2 carrots\n1 tin jackfruit, drained" });
    addDislike({ person_id: 2, item: "pok choi", source: "manual" });
    const known = knownIngredients();
    for (const name of ["aubergine", "pak choi", "sweetcorn", "samphire", "jackfruit", "pok choi"]) expect(known).toContain(name);
    expect(known.filter((name) => /^carrots?$/.test(name))).toEqual(["carrot"]); // singular and plural are one
    expect(similarDishes("aubergines", known)[0]).toBe("aubergine");
    expect(similarDishes("corriander", known)).toEqual(["coriander"]);
    expect(similarDishes("pep", known)).toEqual(expect.arrayContaining(["peppers", "red pepper", "pepperoni"]));
    expect(similarDishes("dragon fruit", known)).toEqual([]);
  });
});

describe("capitals on the Household page", () => {
  it("saves what is added there starting with a capital, and never lets capitals make two of one thing", () => {
    getDb();
    createRow("dislikes", { person_id: 2, kind: "ingredient", item: "bok choi" });
    createRow("dislikes", { person_id: 2, kind: "recipe", item: "sticky pork and beans" });
    createRow("favourites", { person_id: 2, meal: "lemon caper chicken" });
    expect(listRows("dislikes").map((d) => (d as { item: string }).item)).toEqual(expect.arrayContaining(["Bok choi", "Sticky pork and beans"]));
    expect(listRows("favourites").map((f) => (f as { meal: string }).meal)).toEqual(["Lemon caper chicken"]);
    // The same thing again in other capitals is refused, not saved twice.
    expect(() => createRow("dislikes", { person_id: 2, kind: "ingredient", item: "BOK CHOI" })).toThrow();
    expect(() => createRow("favourites", { person_id: 2, meal: "LEMON CAPER CHICKEN" })).toThrow();
    // Capitals make no difference to finding it in a meal, or to the similarity list.
    expect(validatePlan({ ...base, fri_dinner: "Stir-fried BOK CHOI with rice" }, [{ item: "Bok choi" }]).join(" ")).toContain("Bok choi");
    expect(similarDishes("CAESAR sal", ["caesar salad", "Caesar Salad With Chicken"])).toEqual(["caesar salad", "Caesar Salad With Chicken"]);
    expect(dishFit("Sticky PORK", "sticky pork")).toBe(1);
  });
});

describe("a person's picture", () => {
  const tiny = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
  const photoOf = (id: number) => (listRows("people") as Array<{ id: number; photo?: string | null }>).find((p) => p.id === id)?.photo;

  it("is kept with the person, and taking it away brings the initial back", () => {
    getDb();
    expect(photoOf(3)).toBeNull();
    updateRow("people", 3, { photo: tiny });
    expect(photoOf(3)).toBe(tiny);
    expect(photoOf(2)).toBeNull();
    updateRow("people", 3, { name: "Person3" }); // changing something else leaves the picture alone
    expect(photoOf(3)).toBe(tiny);
    updateRow("people", 3, { photo: null });
    expect(photoOf(3)).toBeNull();
  });

  it("is not needed to add a person", () => {
    getDb();
    createRow("people", { name: "Nina" });
    const nina = (listRows("people") as Array<{ id: number; name: string; photo?: string | null }>).find((p) => p.name === "Nina");
    expect(nina?.photo).toBeNull();
  });

  it("can be given to the Everyone card too, and taken away again", () => {
    getDb();
    expect(everyonePhoto()).toBeNull();
    expect(setEveryonePhoto(tiny)).toBe(tiny);
    expect(everyonePhoto()).toBe(tiny);
    expect(() => setEveryonePhoto("not a picture")).toThrow("PNG, JPEG or WebP");
    expect(everyonePhoto()).toBe(tiny);
    expect(setEveryonePhoto(null)).toBeNull();
    expect(everyonePhoto()).toBeNull();
  });

  it("keeps the image it was cut from and how it was placed, so it can be adjusted again", () => {
    getDb();
    expect(getPicture("3")).toEqual({ photo: null, source: null, crop: null });
    const saved = setPicture("3", { photo: tiny, source: tiny, crop: { zoom: 2.5, x: 0.4, y: 9 } });
    expect(saved).toEqual({ photo: tiny, source: tiny, crop: { zoom: 2.5, x: 0.4, y: 1 } }); // y kept inside the image
    expect(photoOf(3)).toBe(tiny);
    setPicture("everyone", { photo: tiny, source: tiny, crop: {} });
    expect(getPicture("everyone").crop).toEqual({ zoom: 1, x: 0.5, y: 0.5 });
    // A picture saved before it could be adjusted has only its square.
    updateRow("people", 2, { photo: tiny });
    expect(getPicture("2")).toEqual({ photo: tiny, source: null, crop: null });
    // Removing takes both away; so does removing the person.
    expect(setPicture("everyone", { photo: null })).toEqual({ photo: null, source: null, crop: null });
    expect(everyonePhoto()).toBeNull();
    deleteRow("people", 3);
    expect(getDb().prepare("SELECT count(*) AS n FROM pictures").get()).toEqual({ n: 0 });
    // Nothing is saved when a part is refused, or the owner is not known.
    expect(() => setPicture("2", { photo: tiny, source: "nope", crop: {} })).toThrow("PNG, JPEG or WebP");
    expect(() => setPicture("99", { photo: tiny, source: tiny })).toThrow("Unknown person.");
    expect(() => getPicture("admin")).toThrow("Unknown person.");
  });

  it("refuses anything that is not a small image, and never reaches the planner", () => {
    getDb();
    expect(() => updateRow("people", 3, { photo: "https://example.com/me.png" })).toThrow("PNG, JPEG or WebP");
    expect(() => updateRow("people", 3, { photo: "data:text/html;base64,PGI+" })).toThrow("PNG, JPEG or WebP");
    expect(() => updateRow("people", 3, { photo: `data:image/png;base64,${"A".repeat(400_000)}` })).toThrow("too large");
    updateRow("people", 3, { photo: tiny });
    expect(buildSystemPrompt(loadContext())).not.toContain("base64");
  });
});

describe("scaling ingredients", () => {
  it("scales the quantity at the start of a line and writes it the way a cook measures", () => {
    expect(scaleLine("2 tbsp olive oil", 2)).toBe("4 tbsp olive oil");
    expect(scaleLine("1 large onion, finely chopped", 1.5)).toBe("1½ large onion, finely chopped");
    expect(scaleLine("1 1/2 tsp ground cumin", 2)).toBe("3 tsp ground cumin");
    expect(scaleLine("½ lemon", 3)).toBe("1½ lemon");
    expect(scaleLine("1 tsp salt", 1 / 3)).toBe("⅓ tsp salt");
    expect(scaleLine("150 g baby spinach", 4 / 3)).toBe("200 g baby spinach");
    expect(scaleLine("750 ml gluten-free vegetable stock", 2 / 3)).toBe("500 ml gluten-free vegetable stock");
    expect(scaleLine("1.5 kg potatoes", 2)).toBe("3 kg potatoes");
    expect(scaleLine("1-2 carrots, diced", 2)).toBe("2-4 carrots, diced");
    expect(scaleLine("6 bone-in chicken thighs, skin on", 0.5)).toBe("3 bone-in chicken thighs, skin on");
  });

  it("keeps a pack size, scales an amount later in the line, and leaves lines with no number alone", () => {
    expect(scaleLine("2 x 400 g tins chickpeas, drained and rinsed", 2)).toBe("4 x 400 g tins chickpeas, drained and rinsed");
    expect(scaleLine("Cooked basmati rice, to serve (about 225 g uncooked)", 2)).toBe("Cooked basmati rice, to serve (about 450 g uncooked)");
    expect(scaleLine("Salt and black pepper, to taste", 2)).toBe("Salt and black pepper, to taste");
    expect(scaleLine("1 tbsp mild curry powder (check it is gluten-free)", 2)).toBe("2 tbsp mild curry powder (check it is gluten-free)");
    expect(scaleLine("Small handful of fresh parsley, chopped", 3)).toBe("Small handful of fresh parsley, chopped");
  });

  it("scales a whole list from one number of people to another, and changes nothing when they match", () => {
    const list = "2 tbsp olive oil\n400 g tin chopped tomatoes\nSalt, to taste";
    expect(scaleIngredients(list, 3, 6)).toBe("4 tbsp olive oil\n800 g tin chopped tomatoes\nSalt, to taste");
    expect(scaleIngredients(list, 3, 3)).toBe(list);
    expect(scaleIngredients(list, null, 4)).toBe(list);
    expect(scaleIngredients("1 1/2 tsp cumin", 2, 2)).toBe("1 1/2 tsp cumin");
  });
});

describe("find a recipe", () => {
  const messy = {
    name: '  "CHICKPEA  AND SPINACH CURRY."  ',
    tags: ["#Curry", "vegetarian ", "curry", "Quick."],
    serves: "3",
    ingredients: "- 1 tbsp. olive oil\n\u2022 400g chickpeas , drained.\n\n2) 200G spinach;\n250ml coconut milk",
    recipe: ["Step 1: fry the onion for 5 minutes", "2. add the chickpeas .", "- simmer for 10 minutes!", "   "],
  };

  it("cleans a recipe into one uniform layout", () => {
    expect(cleanRecipe(messy)).toEqual({
      name: "Chickpea and spinach curry",
      tags: "curry, vegetarian, quick",
      serves: 3,
      ingredients: "1 tbsp olive oil\n400 g chickpeas, drained\n200 g spinach\n250 ml coconut milk",
      recipe: "1. Fry the onion for 5 minutes.\n2. Add the chickpeas.\n3. Simmer for 10 minutes!",
    });
    // Nothing to cook from: left out.
    expect(cleanRecipe({ name: "Soup", ingredients: [], recipe: ["Boil."] })).toBeNull();
    expect(cleanRecipe("soup")).toBeNull();
  });

  it("returns three cleaned recipes, drops a repeat, and touches no plan or recipe", async () => {
    getDb();
    addDislike({ person_id: 2, item: "aubergine", source: "manual" });
    const other = (name: string) => ({ name, tags: ["quick"], serves: 3, ingredients: ["1 onion"], recipe: ["Fry the onion"] });
    reply({ recipes: [messy, other("Lentil soup"), other("lentil soup"), other("Bean stew"), other("One too many")] });
    const result = await suggestRecipes("  smth warm with  chikpeas ");
    expect(result.recipes.map((r) => r.name)).toEqual(["Chickpea and spinach curry", "Lentil soup", "Bean stew"]);
    expect(result.recipes[1].recipe).toBe("1. Fry the onion.");
    expect(call(0).messages[0].content).toContain("smth warm with chikpeas");
    expect(call(0).system).toContain("unless the request itself asks for one of them: aubergine.");
    expect(call(0).system).toContain("Gluten: One person eats gluten-free");
    expect(listRecipes()).toEqual([]);
    expect(getPlan(1)).toBeNull();
  });

  it("asks for different recipes when some were already shown, and drops any it repeats", async () => {
    const other = (name: string) => ({ name, tags: ["quick"], serves: 3, ingredients: ["1 onion"], recipe: ["Fry the onion"] });
    reply({ recipes: [other("Lentil soup"), other("Bean stew"), other("Pea risotto")] });
    const result = await suggestRecipes("something warm", ["Lentil soup", "Chickpea curry"]);
    expect(call(0).messages[0].content).toContain("Do not repeat them or give a near copy: Lentil soup; Chickpea curry.");
    expect(result.recipes.map((r) => r.name)).toEqual(["Bean stew", "Pea risotto"]);
    // A first request says nothing about earlier recipes.
    reply({ recipes: [other("Lentil soup")] });
    await suggestRecipes("something warm");
    expect(call(1).messages[0].content).not.toContain("already been shown");
  });

  it("old recipes: only dishes made before, as saved, whatever their stars (one star aside)", async () => {
    const other = (name: string) => ({ name, tags: ["quick"], serves: 3, ingredients: ["1 onion"], recipe: ["Fry the onion"] });
    createRow("recipes", { name: "Salmon Orzo", tags: "pasta", serves: 2, ingredients: "200 g orzo\n2 salmon fillets", recipe: "1. Boil the orzo.\n2. Flake in the salmon." });
    createRow("recipes", { name: "Leek pie" });
    createRow("recipes", { name: "Burnt stew" });
    setRating("Leek pie", 2);
    setRating("Burnt stew", 1);
    // Two stars is as welcome as any other; one star is never offered. No stars are shown to the planner.
    expect([...madeBefore()].sort()).toEqual(["Leek pie", "Salmon Orzo"]);
    reply({ recipes: [other("salmon orzo"), other("Leek pie"), other("Something invented")] });
    const result = await suggestRecipes("something with fish", [], "old");
    expect(call(0).system).toContain("OLD RECIPES ONLY");
    expect(call(0).system).toContain("  - Leek pie");
    expect(call(0).system).not.toContain("Burnt stew");
    expect(call(0).system).not.toContain("stars");
    // The saved recipe is shown as it was saved; a dish that was never made is dropped.
    expect(result.recipes.map((r) => r.name)).toEqual(["Salmon Orzo", "Leek pie"]);
    expect(result.recipes[0].ingredients).toBe("200 g orzo\n2 salmon fillets");
    reply({ recipes: [] });
    await expect(suggestRecipes("ice cream", [], "old")).rejects.toThrow("Nothing you have made before fits that");
  });

  it("new recipes: never a dish made before", async () => {
    const other = (name: string) => ({ name, tags: ["quick"], serves: 3, ingredients: ["1 onion"], recipe: ["Fry the onion"] });
    createRow("recipes", { name: "Salmon Orzo" });
    reply({ recipes: [other("Salmon orzo"), other("Miso cod with sesame greens")] });
    const result = await suggestRecipes("something with fish", [], "new");
    expect(call(0).system).toContain("NEW RECIPES ONLY, and be creative");
    expect(call(0).system).toContain("none of them, and no near copy of one: Salmon Orzo.");
    expect(result.recipes.map((r) => r.name)).toEqual(["Miso cod with sesame greens"]);
  });

  it("lists the recipes already saved so they are not repeated, and refuses an empty or non-food request", async () => {
    createRow("recipes", { name: "Salmon Orzo", tags: "pasta, quick" });
    const prompt = buildSuggestPrompt();
    expect(prompt).toContain("do not repeat them: Salmon Orzo.");
    expect(prompt).toContain("Use these existing tags where they fit: pasta, quick.");
    await expect(suggestRecipes("   ")).rejects.toThrow("Say what you feel like first.");
    reply({ recipes: [] });
    await expect(suggestRecipes("fix my bike")).rejects.toThrow("does not look like food");
  });
});

describe("ingredients for the dishes of a plan", () => {
  it("lists each dish once with its meals and portions, and knows which have a recipe with ingredients", async () => {
    createRow("recipes", { name: "Beef chilli", serves: 3, ingredients: "500 g beef mince\\n1 tin kidney beans", recipe: "1. Brown the mince." });
    createRow("recipes", { name: "Lentil soup" }); // a recipe with nothing written in it
    reply({ meals: base });
    const { plan } = await createPlan("2026-11-16", everyone);
    const dishes = planDishes(plan, listPeople(), listRecipes());
    expect(dishes.map((d) => d.text)).toEqual([...new Set(SLOT_KEYS.map((slot) => base[slot]))]);
    const chilli = dishes.find((d) => d.text === base.mon_dinner)!;
    expect(chilli.slots).toEqual(["mon_dinner", "tue_dinner"]);
    expect(chilli.serves).toBe(2 * listPeople().length); // everyone, twice
    // Only the dish whose recipe has ingredients is shown in the Ingredients card.
    expect(dishes.filter(hasOwnIngredients).map((d) => d.text)).toEqual([base.mon_dinner]);
    expect(create).toHaveBeenCalledTimes(1); // nothing is asked of the planner for this
  });
});

describe("variety within a week", () => {
  it("finds two different dishes that share most of their ingredients", () => {
    expect(sharedIngredients("Chicken with rice, broccoli and peppers", "Chicken rice bowl with broccoli")).toEqual(["chicken", "rice", "broccoli"]);
    // Every ingredient of the smaller dish is in the other one.
    expect(sharedIngredients("Salmon with rice", "Rice with salmon and peas")).toEqual(["salmon", "rice"]);
    // A shared protein and carbohydrate alone is fine, and so are ways of cooking.
    expect(sharedIngredients("Chicken with rice and broccoli", "Chicken curry with rice and spinach")).toEqual([]);
    expect(sharedIngredients("Roast chicken with roasted peppers", "Roast cod with roasted potatoes")).toEqual([]);
    expect(varietyFailures(base)).toEqual([]);
  });

  it("does not count the two meals that share one dish, and can be limited to the meals being changed", () => {
    const meals = { ...base, fri_lunch: "Beef chilli with peppers, rice and beans" };
    const failures = varietyFailures(meals);
    expect(failures).toHaveLength(1);
    expect(failures[0]).toContain('mon_dinner ("Beef chilli with rice and peppers") and fri_lunch');
    expect(failures[0]).toContain("(beef, chilli, rice, pepper)");
    expect(varietyFailures(meals, (slot) => slot === "wed_lunch")).toEqual([]);
  });

  it("tells the planner, and asks again when a plan repeats itself", async () => {
    const samey = { ...base, fri_dinner: "Beef chilli with peppers, rice and beans" };
    reply({ meals: samey });
    reply({ meals: base });
    const result = await createPlan("2026-11-16", everyone);
    expect(call(0).system).toContain("## Variety");
    expect(create).toHaveBeenCalledTimes(2);
    expect(call(1).messages[0].content).toContain("share most of their ingredients (beef, chilli, rice, pepper)");
    expect(result.failures).toEqual([]);
    expect(result.plan.meals).toEqual(base);
  });
});

describe("meals written by hand", () => {
  async function draft() {
    reply({ meals: base });
    const { plan } = await createPlan("2026-11-16", everyone);
    create.mockClear();
    return plan;
  }
  const read = (name: string) => fs.readFileSync(historyFile(name), "utf8");

  it("saves an edited meal exactly as typed, without calling the planner", async () => {
    const plan = await draft();
    const result = editMeal(plan.id, "fri_dinner", "  Grilled chicken with   roast potatoes and green beans ");
    expect(create).not.toHaveBeenCalled();
    expect(result.plan.meals.fri_dinner).toBe("Grilled chicken with roast potatoes and green beans");
    expect(result.changed_slots).toEqual(["fri_dinner"]);
    expect(result.plan.attendance.manual).toEqual(["fri_dinner"]);
    expect(result.plan.meals.mon_dinner).toBe(base.mon_dinner);
  });

  it("gives the same dish to the meals passed along, and refuses an empty dish or a nobody-home meal", async () => {
    const plan = await draft();
    const result = editMeal(plan.id, "mon_dinner", "Omelette with salad and potatoes", ["tue_dinner"]);
    expect(result.plan.meals.tue_dinner).toBe("Omelette with salad and potatoes");
    expect(result.plan.attendance.manual).toEqual(["mon_dinner", "tue_dinner"]);
    expect(() => editMeal(plan.id, "mon_dinner", "   ")).toThrow("Write the dish first.");
    expect(() => editMeal(plan.id, "nope", "Soup")).toThrow("cannot be edited");
  });

  it("keeps the words but warns when they contain a disliked food", async () => {
    const plan = await draft();
    addDislike({ person_id: 2, item: "mushroom", source: "manual" });
    const result = editMeal(plan.id, "fri_dinner", "Mushroom omelette with potatoes");
    expect(result.plan.meals.fri_dinner).toBe("Mushroom omelette with potatoes");
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toContain('contains "mushroom"');
  });

  it("uses a dish written out in the feedback word for word, and does not ask the planner to write it", async () => {
    const plan = await draft();
    reply({
      requested_slots: ["fri_dinner"],
      slots_to_change: ["fri_dinner"],
      new_dislikes: [],
      this_week_only: [],
      replacements: [{ slot: "fri_dinner", text: "Grilled chicken with roast potatoes and green beans" }],
      other_constraints: "",
    });
    const result = await applyFeedback(plan.id, "", {
      thisWeek: "change it to grilled chicken with roast potatoes and green beans",
      slots: ["fri_dinner"],
    });
    expect(create).toHaveBeenCalledTimes(1); // the reading of the feedback only
    expect(call(0).messages[0].content).toContain("Meals the user ticked for changing: fri_dinner.");
    expect(result.plan.meals.fri_dinner).toBe("Grilled chicken with roast potatoes and green beans");
    expect(result.changed_slots).toEqual(["fri_dinner"]);
    expect(result.plan.attendance.manual).toEqual(["fri_dinner"]);
    expect(result.notes).toContain("Friday dinner: written as you gave it, with nothing added");
  });

  it("still asks the planner for the other ticked meals, and forgets a hand-written meal the planner rewrites", async () => {
    const plan = await draft();
    editMeal(plan.id, "fri_lunch", "Tuna salad with potatoes and egg");
    reply({
      requested_slots: ["fri_dinner"],
      slots_to_change: ["fri_dinner"],
      new_dislikes: [],
      this_week_only: [],
      replacements: [{ slot: "fri_dinner", text: "Grilled chicken with roast potatoes and green beans" }],
      other_constraints: "",
    });
    const current = getPlan(plan.id)!.meals;
    reply({ meals: { ...current, fri_lunch: "Baked cod with peas and new potatoes", fri_dinner: "Something invented" } });
    const result = await applyFeedback(plan.id, "", {
      thisWeek: "Friday dinner: grilled chicken with roast potatoes and green beans",
      slots: ["fri_lunch", "fri_dinner"],
    });
    expect(call(1).messages[0].content).toContain("ONLY these slots changed to new, different dishes: fri_lunch.");
    // The planner's own idea for Friday dinner is thrown away.
    expect(result.plan.meals.fri_dinner).toBe("Grilled chicken with roast potatoes and green beans");
    expect(result.plan.meals.fri_lunch).toBe("Baked cod with peas and new potatoes");
    expect(result.plan.attendance.manual).toEqual(["fri_dinner"]);
  });

  it("adds hand-written dishes to the hand-written list on accept, once each", async () => {
    fs.writeFileSync(
      historyFile(MANUAL_HISTORY_FILE),
      "WEEKLY MEAL PLANS\n\nWeek of 29 September 2025\nMonday\n  Lunch: Ratatouille\n  Dinner: Omelette with Salad and Potatoes\n",
    );
    const plan = await draft();
    editMeal(plan.id, "mon_dinner", "Omelette with salad and potatoes", ["tue_dinner"]); // already in the list
    editMeal(plan.id, "wed_lunch", "Tuna salad with potatoes and egg", ["thu_lunch"]); // new, shared by two meals
    const accepted = acceptAndRecord(plan.id);
    expect(accepted.note).toContain(`Your own dish was added to ${MANUAL_HISTORY_FILE}: Tuna salad with potatoes and egg`);
    const manual = read(MANUAL_HISTORY_FILE);
    expect(manual).toContain("Week of 29 September 2025\nMonday\n  Lunch: Ratatouille");
    expect(manual).toContain("Week of 16 November 2026\nWednesday\n  Lunch: Tuna salad with potatoes and egg\n");
    expect(manual.match(/Tuna salad/g)).toHaveLength(1);
    expect(manual.match(/Omelette/g)).toHaveLength(1);
    // The planner's own dishes do not go into the hand-written list.
    expect(manual).not.toContain("Beef chilli");
    // The list of unique recipes has each dish once.
    expect(read(UNIQUE_RECIPES_FILE).match(/Tuna salad with potatoes and egg/g)).toHaveLength(1);

    // Accepting again (or editing after accepting) adds nothing twice.
    acceptAndRecord(plan.id);
    editMeal(plan.id, "fri_lunch", "Leek and potato soup");
    const again = read(MANUAL_HISTORY_FILE);
    expect(again.match(/Tuna salad/g)).toHaveLength(1);
    expect(again).toContain("  Lunch: Tuna salad with potatoes and egg\nFriday\n  Lunch: Leek and potato soup\n");
    expect(again.match(/Week of 16 November 2026/g)).toHaveLength(1);
  });
});

describe("replacing a disliked ingredient", () => {
  async function draft() {
    reply({ meals: base });
    const { plan } = await createPlan("2026-11-16", everyone);
    create.mockClear();
    return plan;
  }
  /** One round of "not X this week": the interpreter's reading, then the planner's answer. */
  async function avoid(planId: number, item: string, curry: string, substituted?: string[]) {
    create.mockClear();
    reply({ requested_slots: [], slots_to_change: [], new_dislikes: [], this_week_only: [{ person: null, item }], other_constraints: "" });
    const current = getPlan(planId)!.meals;
    reply({ meals: { ...current, wed_dinner: curry, thu_dinner: curry }, ...(substituted ? { substituted } : {}) });
    return applyFeedback(planId, `no ${item} this week`);
  }
  const both = ["wed_dinner", "thu_dinner"];

  it("keeps the dish and asks for a close replacement, not a new dish", async () => {
    const plan = await draft();
    const result = await avoid(plan.id, "aubergine", "Courgette and chickpea curry with rice", both);
    const request = call(1).messages[0].content;
    expect(request).toContain("- wed_dinner == thu_dinner: KEEP THE DISH and replace only: aubergine (replacement 1 of 3), the same text in both");
    expect(request).toContain("it must NOT become lettuce");
    expect(request).not.toContain("changed to new, different dishes");
    expect(result.changed_slots).toEqual(both);
    expect(result.plan.attendance.swaps).toEqual({
      wed_dinner: { count: 1, tried: ["aubergine"] },
      thu_dinner: { count: 1, tried: ["aubergine"] },
    });
    expect(result.notes).toContain("Wednesday dinner: same dish, with aubergine replaced");
  });

  it("gives a new dish once three replacements have been tried", async () => {
    const plan = await draft();
    await avoid(plan.id, "aubergine", "Courgette and chickpea curry with rice", both);
    await avoid(plan.id, "courgette", "Squash and chickpea curry with rice", both);
    expect(call(1).messages[0].content).toContain(
      "replace only: courgette (replacement 2 of 3; already tried in this dish and not wanted: aubergine)",
    );
    await avoid(plan.id, "squash", "Spinach and chickpea curry with rice", both);
    expect(getPlan(plan.id)!.attendance.swaps?.wed_dinner).toEqual({ count: 3, tried: ["aubergine", "courgette", "squash"] });

    const result = await avoid(plan.id, "spinach", "Cod with potatoes and peas");
    const request = call(1).messages[0].content;
    expect(request).not.toContain("KEEP THE DISH");
    expect(request).toContain("- wed_dinner == thu_dinner: one new dish, the same text in both");
    expect(result.notes).toContain("Wednesday dinner: 3 replacements were already tried, so this is a new dish");
    // The new dish starts again from nothing.
    expect(result.plan.attendance.swaps).toBeUndefined();
  });

  it("starts again when the planner finds nothing close and writes a new dish", async () => {
    const plan = await draft();
    const result = await avoid(plan.id, "aubergine", "Cod with potatoes and peas", []);
    expect(result.plan.attendance.swaps).toBeUndefined();
    expect(result.notes).toContain("Wednesday dinner: nothing close enough to aubergine, so this is a new dish");
  });

  it("still gives a new dish when a meal is ticked with no ingredient named", async () => {
    const plan = await draft();
    reply({ meals: { ...base, fri_dinner: "Baked cod with potatoes and peas" } });
    await applyFeedback(plan.id, "", { slots: ["fri_dinner"] });
    expect(call(0).messages[0].content).toContain("ONLY these slots changed to new, different dishes: fri_dinner");
    expect(call(0).messages[0].content).not.toContain("KEEP THE DISH");
  });
});

describe("applyFeedback", () => {
  async function draft() {
    reply({ meals: base });
    const { plan } = await createPlan("2026-11-16", everyone);
    create.mockClear();
    return plan;
  }

  it("changes only the requested pairs and learns nothing from a bare 'change it'", async () => {
    const plan = await draft();
    reply({
      requested_slots: ["tue_dinner", "wed_dinner"],
      slots_to_change: ["mon_dinner", "tue_dinner", "wed_dinner", "thu_dinner"],
      new_dislikes: [],
      other_constraints: "",
    });
    // The model also (wrongly) rewrites Friday dinner: code must restore it.
    reply({
      meals: {
        ...base,
        mon_dinner: "Turkey meatballs with rice and courgette",
        tue_dinner: "Turkey meatballs with rice and courgette",
        wed_dinner: "Cod with potatoes and peas",
        thu_dinner: "Cod with potatoes and peas",
        fri_dinner: "Something the user never asked for",
      },
    });
    const result = await applyFeedback(plan.id, "I don't like Tuesday and Wednesday's dinner, please change.");
    expect(result.changed_slots).toEqual(["mon_dinner", "tue_dinner", "wed_dinner", "thu_dinner"]);
    expect(result.plan.meals.fri_dinner).toBe(base.fri_dinner);
    expect(result.plan.meals.mon_lunch).toBe(base.mon_lunch);
    expect(result.learned).toEqual([]);
    expect(listDislikes()).toEqual([]);
    expect(result.notes).toEqual([
      "Monday dinner also changed because it is the same dish",
      "Thursday dinner also changed because it is the same dish",
    ]);
    expect(result.failures).toEqual([]);
  });

  it("learns a named person's dislike and replaces the dishes that contain it", async () => {
    const plan = await draft();
    reply({
      requested_slots: [],
      slots_to_change: [],
      new_dislikes: [{ person: "Person2", item: "Aubergine", reason: "user said Person2 doesn't like it" }],
      other_constraints: "",
    });
    reply({ meals: { ...base, wed_dinner: "Chickpea and spinach curry with rice", thu_dinner: "Chickpea and spinach curry with rice" } });
    const result = await applyFeedback(plan.id, "Person2 doesn't like aubergine.");
    expect(result.learned).toEqual([{ id: 1, text: "Learned: Person2 dislikes aubergine" }]);
    expect(listDislikes()).toMatchObject([{ person_id: 2, item: "aubergine", source: "feedback" }]);
    expect(result.changed_slots).toEqual(["wed_dinner", "thu_dinner"]);
    // The regenerate call's system prompt was rebuilt and already contains the new dislike.
    expect(call(1).system).toContain("- Person2: aubergine");
    expect(call(0).system).not.toContain("- Person2: aubergine");
  });

  it("attributes a dislike with no person to the user (person 3) and makes no second call if nothing changes", async () => {
    const plan = await draft();
    reply({
      requested_slots: [],
      slots_to_change: [],
      new_dislikes: [{ person: null, item: "mushroom", reason: "user said no more mushrooms" }],
      other_constraints: "",
    });
    const result = await applyFeedback(plan.id, "No more mushrooms.");
    expect(create).toHaveBeenCalledTimes(1);
    expect(result.learned.map((l) => l.text)).toEqual(["Learned: Person3 dislikes mushroom"]);
    expect(listDislikes()).toMatchObject([{ person_id: 3, item: "mushroom" }]);
    expect(result.changed_slots).toEqual([]);
    expect(result.plan.meals).toEqual(base);
  });

  it("skips exact duplicate dislikes for the same person", async () => {
    const plan = await draft();
    addDislike({ person_id: 3, item: "mushroom", source: "manual" });
    reply({ requested_slots: [], slots_to_change: [], new_dislikes: [{ person: "Person3", item: "mushroom", reason: null }], other_constraints: "" });
    const result = await applyFeedback(plan.id, "No more mushrooms.");
    expect(listDislikes()).toHaveLength(1);
    expect(result.learned).toEqual([]);
  });

  it("expands a single slot to its pair even if the model forgets to", async () => {
    const plan = await draft();
    reply({ requested_slots: ["tue_lunch"], slots_to_change: ["tue_lunch"], new_dislikes: [], other_constraints: "" });
    reply({ meals: { ...base, mon_lunch: "Tuna and bean salad with potatoes", tue_lunch: "Tuna and bean salad with potatoes" } });
    const result = await applyFeedback(plan.id, "Change Tuesday lunch");
    expect(result.changed_slots).toEqual(["mon_lunch", "tue_lunch"]);
    expect(result.notes).toEqual(["Monday lunch also changed because it is the same dish"]);
    expect(call(1).messages[0].content).toContain("ONLY these slots changed to new, different dishes: mon_lunch, tue_lunch.");
  });
});

describe("permanent dislikes vs this week only", () => {
  const salmon: Meals = {
    ...base,
    fri_dinner: "Baked salmon with broccoli and new potatoes",
  };
  async function draftWith(meals: Meals) {
    reply({ meals });
    const { plan } = await createPlan("2026-11-16", everyone);
    create.mockClear();
    return plan;
  }

  it("does not save a this-week-only item, but still replaces the dish and tells the model to avoid it", async () => {
    const plan = await draftWith(salmon);
    reply({
      requested_slots: [],
      slots_to_change: [],
      new_dislikes: [],
      this_week_only: [{ person: null, item: "Salmon" }],
      other_constraints: "",
    });
    reply({ meals: { ...salmon, fri_dinner: "Baked cod with broccoli and new potatoes" } });
    const result = await applyFeedback(plan.id, "Not in the mood for salmon this week");
    expect(listDislikes()).toEqual([]);
    expect(result.learned).toEqual([]);
    expect(result.this_week_only).toEqual([
      { person_id: 3, kind: "ingredient", item: "salmon", text: "This week only: no salmon (not remembered)" },
    ]);
    expect(result.changed_slots).toEqual(["fri_dinner"]);
    expect(call(1).messages[0].content).toContain("Do not use in the new dishes: salmon.");
    expect(call(1).system).not.toContain("salmon");
  });

  it("saves nothing when 'this week only' is ticked, even for permanent wording", async () => {
    const plan = await draftWith(salmon);
    reply({
      requested_slots: [],
      slots_to_change: [],
      new_dislikes: [{ person: "Person2", item: "salmon", reason: "user said Person2 doesn't like it" }],
      this_week_only: [],
      other_constraints: "",
    });
    reply({ meals: { ...salmon, fri_dinner: "Baked cod with broccoli and new potatoes" } });
    const result = await applyFeedback(plan.id, "Person2 doesn't like salmon", { remember: false });
    expect(listDislikes()).toEqual([]);
    expect(result.learned).toEqual([]);
    expect(result.this_week_only).toMatchObject([{ person_id: 2, item: "salmon" }]);
    expect(result.changed_slots).toEqual(["fri_dinner"]);
  });

  it("keeps a permanent dislike if the model lists the same item in both lists", async () => {
    const plan = await draftWith(base);
    reply({
      requested_slots: [],
      slots_to_change: [],
      new_dislikes: [{ person: "Person3", item: "mushroom", reason: null }],
      this_week_only: [{ person: "Person3", item: "mushroom" }],
      other_constraints: "",
    });
    const result = await applyFeedback(plan.id, "No more mushrooms.");
    expect(result.learned).toHaveLength(1);
    expect(result.this_week_only).toEqual([]);
    expect(listDislikes()).toHaveLength(1);
  });

  it("tells the interpreter to prefer this-week-only when unsure", async () => {
    const plan = await draftWith(base);
    reply({ requested_slots: [], slots_to_change: [], new_dislikes: [], this_week_only: [], other_constraints: "" });
    await applyFeedback(plan.id, "hmm");
    expect(call(0).system).toContain('If it is not clear which kind it is, choose "this_week_only"');
  });
});

describe("dislikes apply only to the people eating the meal", () => {
  it("skips a person's dislike at meals they do not eat, and respects batch pairs", () => {
    getDb();
    addDislike({ person_id: 1, item: "olive", source: "manual" }); // Person1: no lunches
    addDislike({ person_id: 2, item: "aubergine", source: "manual" }); // Person2
    addDislike({ person_id: null, item: "liver", source: "manual" }); // household
    // Person1 is away on Wednesday (but home Thursday) and away on Friday.
    const bySlot = dislikesBySlot(loadContext(), { ...everyone, wed: [2, 3], fri: [2, 3] });
    const items = (slot: keyof typeof bySlot) => bySlot[slot].map((d) => d.item).sort();
    expect(items("mon_lunch")).toEqual(["aubergine", "liver"]);
    expect(items("mon_dinner")).toEqual(["aubergine", "liver", "olive"]);
    // Wed dinner is the same dish as Thu dinner, which Person1 eats.
    expect(items("wed_dinner")).toEqual(["aubergine", "liver", "olive"]);
    expect(items("fri_dinner")).toEqual(["aubergine", "liver"]);
    const text = describeDislikesBySlot(bySlot);
    expect(text).toContain("fri_lunch, fri_dinner: aubergine, liver");
  });

  it("accepts olives at lunch but fails them at a dinner Person1 eats", async () => {
    getDb();
    addDislike({ person_id: 1, item: "olive", source: "manual" });
    const withOlives = { ...base, fri_lunch: "Greek salad with olives, chicken and potatoes" };
    reply({ meals: withOlives });
    const ok = await createPlan("2026-11-16", everyone);
    expect(ok.failures).toEqual([]);
    expect(call(0).messages[0].content).toContain("Forbidden items per meal this week");

    const dinner = { ...base, fri_dinner: "Chicken with olives, peppers and rice" };
    reply({ meals: dinner });
    reply({ meals: dinner });
    const bad = await createPlan("2026-11-23", everyone);
    expect(bad.failures).toHaveLength(1);
    expect(bad.failures[0]).toContain("fri_dinner");
  });

  it("a newly learned dislike only forces changes in meals its owner eats", async () => {
    const olives = { ...base, fri_lunch: "Greek salad with olives, chicken and potatoes", fri_dinner: "Chicken with olives, peppers and rice" };
    reply({ meals: olives });
    const { plan } = await createPlan("2026-11-16", everyone);
    create.mockClear();
    reply({ requested_slots: [], slots_to_change: [], new_dislikes: [{ person: "Person1", item: "olive", reason: null }], this_week_only: [], other_constraints: "" });
    reply({ meals: { ...olives, fri_dinner: "Chicken with peppers, courgette and rice" } });
    const result = await applyFeedback(plan.id, "Person1 hates olives");
    expect(result.changed_slots).toEqual(["fri_dinner"]);
    expect(result.plan.meals.fri_lunch).toContain("olives");
    expect(result.failures).toEqual([]);
  });
});

describe("changing ticked meals", () => {
  async function draft() {
    reply({ meals: base });
    const { plan } = await createPlan("2026-11-16", everyone);
    create.mockClear();
    return plan;
  }

  it("with no comment: one model call, only the ticked meal changes", async () => {
    const plan = await draft();
    // The model also rewrites Monday lunch: code must restore it.
    reply({ meals: { ...base, fri_dinner: "Baked cod with potatoes and peas", mon_lunch: "Something else", tue_lunch: "Something else" } });
    const result = await applyFeedback(plan.id, "", { slots: ["fri_dinner"] });
    expect(create).toHaveBeenCalledTimes(1);
    expect(result.changed_slots).toEqual(["fri_dinner"]);
    expect(result.plan.meals.mon_lunch).toBe(base.mon_lunch);
    expect(call(0).messages[0].content).toContain("ONLY these slots changed to new, different dishes: fri_dinner.");
    expect(call(0).messages[0].content).toContain("The user gave no reason");
  });

  it("ticking both meals of a pair gives them one new dish between them", async () => {
    const plan = await draft();
    reply({ meals: { ...base, wed_lunch: "Tuna and bean salad with potatoes", thu_lunch: "Tuna and bean salad with potatoes" } });
    const result = await applyFeedback(plan.id, "", { slots: ["wed_lunch", "thu_lunch"] });
    expect(result.changed_slots).toEqual(["wed_lunch", "thu_lunch"]);
    expect(result.failures).toEqual([]);
    expect(call(0).messages[0].content).toContain("- wed_lunch == thu_lunch: one new dish, the same text in both");
  });

  it("a pair that is both ticked must stay the same dish", async () => {
    const plan = await draft();
    const split = { ...base, wed_lunch: "Tuna and bean salad with potatoes", thu_lunch: "Egg fried rice with peas and prawns" };
    reply({ meals: split });
    reply({ meals: split });
    const result = await applyFeedback(plan.id, "", { slots: ["wed_lunch", "thu_lunch"] });
    expect(result.failures).toHaveLength(1);
    expect(result.failures[0]).toContain("Batch rule: wed_lunch and thu_lunch");
  });

  it("ticking only one meal of a pair changes just that meal", async () => {
    const plan = await draft();
    // The model also changes Wednesday: code must put it back.
    reply({ meals: { ...base, wed_lunch: "Tuna and bean salad with potatoes", thu_lunch: "Tuna and bean salad with potatoes" } });
    const result = await applyFeedback(plan.id, "", { slots: ["thu_lunch"] });
    expect(result.changed_slots).toEqual(["thu_lunch"]);
    expect(result.plan.meals.wed_lunch).toBe(base.wed_lunch);
    expect(result.plan.meals.thu_lunch).toBe("Tuna and bean salad with potatoes");
    expect(result.failures).toEqual([]); // the two days no longer have to match
    expect(result.notes).toEqual([]);
    const prompt = call(0).messages[0].content;
    expect(prompt).toContain("ONLY these slots changed to new, different dishes: thu_lunch.");
    expect(prompt).toContain("- thu_lunch: its own new dish, different from every other slot");
    // From now on Wednesday and Thursday lunch are separate: ticking one no longer implies the other.
    expect(expandPairs(["wed_lunch"], result.plan.meals)).toEqual(["wed_lunch"]);
  });

  it("with a comment: the ticks decide which meals change, and the comment steers the new dishes", async () => {
    const plan = await draft();
    // The interpreter thinks the comment is about Friday dinner, but the user ticked Monday dinner.
    reply({ requested_slots: ["fri_dinner"], slots_to_change: ["fri_dinner"], new_dislikes: [], this_week_only: [], other_constraints: "something quicker with fish" });
    reply({ meals: { ...base, mon_dinner: "Quick baked cod with peas and potatoes", tue_dinner: "Quick baked cod with peas and potatoes" } });
    const result = await applyFeedback(plan.id, "something quicker with fish", { slots: ["mon_dinner", "tue_dinner"] });
    expect(result.changed_slots).toEqual(["mon_dinner", "tue_dinner"]);
    expect(result.plan.meals.fri_dinner).toBe(base.fri_dinner);
    const regen = call(1).messages[0].content;
    expect(regen).toContain("ONLY these slots changed to new, different dishes: mon_dinner, tue_dinner.");
    expect(regen).toContain("The new dishes must follow it");
    expect(regen).toContain("something quicker with fish");
  });

  it("two separate meals asked to be the same become a pair, even when the wording differs a little", async () => {
    const plan = await draft();
    reply({ requested_slots: [], slots_to_change: [], new_dislikes: [], this_week_only: [], other_constraints: "the same dish in both" });
    // The planner wrote one dish twice, with a capital and a comma of difference.
    reply({ meals: { ...base, tue_dinner: "Baked cod with peas and new potatoes", fri_dinner: "Baked Cod with peas, and new potatoes" } });
    const result = await applyFeedback(plan.id, "make these two the same", { slots: ["tue_dinner", "fri_dinner"] });
    expect(call(1).messages[0].content).toContain("if the feedback asks for some of these meals to be the same dish");
    expect(result.plan.meals.fri_dinner).toBe("Baked cod with peas and new potatoes");
    expect(result.plan.meals.tue_dinner).toBe(result.plan.meals.fri_dinner);
    // Ticking one now ticks the other.
    expect(expandPairs(["tue_dinner"], result.plan.meals)).toEqual(["tue_dinner", "fri_dinner"]);
  });

  it("still saves a hard no from the comment, and replaces any other meal that breaks it", async () => {
    const plan = await draft(); // Wed/Thu dinner contain aubergine
    reply({ requested_slots: [], slots_to_change: [], new_dislikes: [{ person: "Person2", item: "aubergine", reason: null }], this_week_only: [], other_constraints: "" });
    reply({ meals: { ...base, fri_dinner: "Baked cod with potatoes and peas", wed_dinner: "Chickpea curry with spinach and rice", thu_dinner: "Chickpea curry with spinach and rice" } });
    const result = await applyFeedback(plan.id, "Person2 doesn't like aubergine", { slots: ["fri_dinner"] });
    expect(result.learned.map((l) => l.text)).toEqual(["Learned: Person2 dislikes aubergine"]);
    expect(result.changed_slots).toEqual(["wed_dinner", "thu_dinner", "fri_dinner"]);
    expect(result.notes[0]).toContain("Wednesday dinner also changed because it contains something just added to the dislikes list");
  });

  it("rejects an empty request", async () => {
    const plan = await draft();
    await expect(applyFeedback(plan.id, "  ", { slots: [] })).rejects.toThrow("Tick the meals");
  });
});

describe("two feedback boxes: always vs this week only", () => {
  const salmon: Meals = { ...base, fri_dinner: "Baked salmon with broccoli and new potatoes" };
  async function draftWith(meals: Meals) {
    reply({ meals });
    const { plan } = await createPlan("2026-11-16", everyone);
    create.mockClear();
    return plan;
  }
  const empty = { requested_slots: [], slots_to_change: [], new_dislikes: [], this_week_only: [], other_constraints: "" };
  /** Answer each model call according to which box (or step) it is. */
  function route(answers: { permanent?: unknown; week?: unknown; regenerate?: unknown }) {
    create.mockImplementation(async (req: { messages: { content: string }[] }) => {
      const content = req.messages[0].content;
      const json = content.includes('"ALWAYS – remember" box')
        ? answers.permanent
        : content.includes('"THIS WEEK ONLY – do not remember" box')
          ? answers.week
          : answers.regenerate;
      return { stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify(json) }] };
    });
  }

  it("saves what is in the always box and only uses what is in the this-week box", async () => {
    const plan = await draftWith(salmon); // aubergine in Wed/Thu dinner, salmon on Friday
    route({
      permanent: { ...empty, new_dislikes: [{ person: "Person2", item: "aubergine", reason: null }] },
      week: { ...empty, this_week_only: [{ person: null, item: "salmon" }], other_constraints: "quick dinners" },
      regenerate: {
        meals: {
          ...salmon,
          wed_dinner: "Chickpea curry with spinach and rice",
          thu_dinner: "Chickpea curry with spinach and rice",
          fri_dinner: "Quick prawn stir-fry with peppers and rice",
        },
      },
    });
    const result = await applyFeedback(plan.id, "", {
      permanent: "Person2 doesn't like aubergine",
      thisWeek: "no salmon, and keep dinners quick",
    });
    expect(create).toHaveBeenCalledTimes(3);
    expect(listDislikes().map((d) => [d.person_id, d.item])).toEqual([[2, "aubergine"]]);
    expect(result.learned.map((l) => l.text)).toEqual(["Learned: Person2 dislikes aubergine"]);
    expect(result.this_week_only.map((t) => t.item)).toEqual(["salmon"]);
    expect(result.changed_slots).toEqual(["wed_dinner", "thu_dinner", "fri_dinner"]);
    const regen = (create.mock.calls[2][0] as { messages: { content: string }[] }).messages[0].content;
    expect(regen).toContain("Always: Person2 doesn't like aubergine");
    expect(regen).toContain("This week only: no salmon, and keep dinners quick");
    expect(regen).toContain("Do not use in the new dishes: salmon.");
    expect(regen).toContain("quick dinners");
  });

  it("the this-week box never saves, even with permanent wording", async () => {
    const plan = await draftWith(salmon);
    route({
      week: { ...empty, new_dislikes: [{ person: "Person3", item: "salmon", reason: null }] },
      regenerate: { meals: { ...salmon, fri_dinner: "Baked cod with broccoli and new potatoes" } },
    });
    const result = await applyFeedback(plan.id, "", { thisWeek: "I hate salmon, never again" });
    expect(listDislikes()).toEqual([]);
    expect(result.learned).toEqual([]);
    expect(result.this_week_only.map((t) => t.item)).toEqual(["salmon"]);
    expect(result.changed_slots).toEqual(["fri_dinner"]);
  });

  it("the always box saves, even with mild wording the model read as temporary", async () => {
    const plan = await draftWith(base);
    route({ permanent: { ...empty, this_week_only: [{ person: null, item: "mushroom" }] } });
    const result = await applyFeedback(plan.id, "", { permanent: "mushrooms" });
    expect(listDislikes().map((d) => [d.person_id, d.item])).toEqual([[3, "mushroom"]]);
    expect(result.learned.map((l) => l.text)).toEqual(["Learned: Person3 dislikes mushroom"]);
    expect(result.this_week_only).toEqual([]);
  });

  it("says so when the always box names nothing that can be saved", async () => {
    const plan = await draftWith(base);
    route({
      permanent: { ...empty, requested_slots: ["fri_dinner"], other_constraints: "quicker" },
      regenerate: { meals: { ...base, fri_dinner: "Quick omelette with potatoes and salad" } },
    });
    const result = await applyFeedback(plan.id, "", { permanent: "Friday dinner should be quicker" });
    expect(listDislikes()).toEqual([]);
    expect(result.notes[0]).toContain("Nothing was saved from the \"always\" box");
    expect(result.changed_slots).toEqual(["fri_dinner"]);
  });

  it("works together with ticked meals: only the ticked meal changes", async () => {
    const plan = await draftWith(salmon);
    route({
      week: { ...empty, requested_slots: ["fri_dinner"], other_constraints: "vegetarian" },
      regenerate: { meals: { ...salmon, mon_lunch: "Veggie bean bowl with rice and peppers", tue_lunch: "Veggie bean bowl with rice and peppers" } },
    });
    const result = await applyFeedback(plan.id, "", { thisWeek: "make it vegetarian", slots: ["mon_lunch", "tue_lunch"] });
    expect(result.changed_slots).toEqual(["mon_lunch", "tue_lunch"]);
    expect(result.plan.meals.fri_dinner).toBe(salmon.fri_dinner);
  });
});

describe("lunch attendance per day", () => {
  it("uses the week's lunch ticks in the prompt and for dislikes", async () => {
    getDb();
    addDislike({ person_id: 1, item: "olive", source: "manual" }); // Person1 normally eats no lunches
    const lunch = { mon: [1, 2, 3], tue: [2, 3], wed: [2, 3], thu: [2, 3], fri: [] };
    const attendance = { ...everyone, lunch };
    const ctx = loadContext();
    const message = buildGenerateMessage(ctx, "2026-11-16", attendance, []);
    expect(message).toContain("Lunch attendance:");
    expect(message).toContain("Monday lunch: Person1, Person2 and Person3 (3 people)");
    expect(message).toContain("Tuesday lunch: Person2 and Person3 (2 people)");
    expect(message).toContain("Friday lunch: nobody is home");
    const bySlot = dislikesBySlot(ctx, attendance);
    // Person1 is home for Monday lunch, and Tuesday lunch is the same dish.
    expect(bySlot.mon_lunch.map((d) => d.item)).toEqual(["olive"]);
    expect(bySlot.tue_lunch.map((d) => d.item)).toEqual(["olive"]);
    expect(bySlot.wed_lunch).toEqual([]);
    expect(bySlot.fri_lunch).toEqual([]);
  });

  it("stores lunch attendance with the plan, and still accepts plans without it", async () => {
    reply({ meals: base });
    const lunch = { mon: [2], tue: [2], wed: [2, 3], thu: [2, 3], fri: [9, 3] };
    const withLunch = await createPlan("2026-11-16", { ...everyone, lunch });
    expect(getPlan(withLunch.plan.id)?.attendance.lunch).toEqual({ ...lunch, fri: [3] }); // unknown id 9 dropped
    reply({ meals: base });
    const without = await createPlan("2026-11-23", everyone);
    expect(getPlan(without.plan.id)?.attendance.lunch).toBeUndefined();
    expect(call(1).messages[0].content).toContain("Lunches (every day): Person2 and Person3 (2 people)");
  });
});

describe("rejecting a whole plan", () => {
  it("marks the plan rejected and keeps its dishes out of the next plan for that week", async () => {
    reply({ meals: base });
    const { plan } = await createPlan("2026-11-16", everyone);
    const result = rejectAndRecord(plan.id);
    expect(result.plan.status).toBe("rejected");
    expect(getPlan(plan.id)?.status).toBe("rejected");
    reply({ meals: { ...base, fri_dinner: "Baked cod with potatoes and peas" } });
    const next = await createPlan("2026-11-16", everyone);
    expect(next.plan.status).toBe("draft");
    const prompt = call(1).messages[0].content;
    expect(prompt).toContain("REJECTED an earlier plan for this week");
    expect(prompt).toContain("- Roast chicken with potatoes and courgette");
    // A different week is not affected.
    reply({ meals: base });
    await createPlan("2026-11-23", everyone);
    expect(call(2).messages[0].content).not.toContain("REJECTED");
  });

  it("removes an accepted plan from the history file when it is rejected afterwards", async () => {
    reply({ meals: base });
    const first = await createPlan("2026-11-16", everyone);
    acceptAndRecord(first.plan.id);
    reply({ meals: { ...other, fri_dinner: "Baked cod with potatoes and peas" } });
    const second = await createPlan("2026-11-23", everyone);
    acceptAndRecord(second.plan.id);
    const result = rejectAndRecord(first.plan.id);
    expect(result.note).toContain("removed from past_week_plans_AI.txt");
    const text = fs.readFileSync(historyFile(AI_HISTORY_FILE), "utf8");
    expect(text).not.toContain("Week of 16 November 2026");
    expect(text).toContain("Week of 23 November 2026");
    // Rejected plans do not count as accepted history for variety.
    reply({ meals: base });
    await createPlan("2026-11-30", everyone);
    expect(call(2).messages[0].content).toContain("last 1 accepted plan(s)");
  });

  it("can be accepted again after being rejected", async () => {
    reply({ meals: base });
    const { plan } = await createPlan("2026-11-16", everyone);
    rejectAndRecord(plan.id);
    expect(acceptAndRecord(plan.id).plan.status).toBe("accepted");
  });

  it("the table rebuild keeps existing plans and their feedback log", () => {
    const db = getDb();
    // All migrations have run; the rebuilt table accepts the new status and kept its index.
    db.prepare("INSERT INTO plans (week_start, status, attendance_json, meals_json) VALUES ('2026-11-16', 'rejected', '{}', '{}')").run();
    db.prepare("INSERT INTO feedback_log (plan_id, message) VALUES (1, 'hello')").run();
    expect(() => db.prepare("INSERT INTO plans (week_start, status, attendance_json, meals_json) VALUES ('2026-11-16', 'bogus', '{}', '{}')").run()).toThrow();
    expect(db.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'plans_week'").get()).toBeTruthy();
    expect(db.pragma("foreign_keys", { simple: true })).toBe(1);
    expect(() => db.prepare("INSERT INTO feedback_log (plan_id, message) VALUES (999, 'orphan')").run()).toThrow();
  });
});

describe("what is saved: dislikes by kind, favourites, recipes as files, unique recipe list", () => {
  it("keeps ingredient and recipe dislikes apart, in the database and in the prompt", async () => {
    getDb();
    addDislike({ person_id: 2, item: "aubergine", source: "manual" });
    addDislike({ person_id: 3, item: "Fish Pie", kind: "recipe", source: "manual" });
    expect(listDislikes().map((d) => [d.kind, d.item]).sort()).toEqual([["ingredient", "aubergine"], ["recipe", "fish pie"]]);
    const prompt = buildSystemPrompt(loadContext());
    const ingredients = prompt.indexOf("Disliked ingredients");
    const recipes = prompt.indexOf("Disliked recipes");
    expect(ingredients).toBeGreaterThan(-1);
    expect(recipes).toBeGreaterThan(ingredients);
    expect(prompt.slice(ingredients, recipes)).toContain("- Person2: aubergine");
    expect(prompt.slice(ingredients, recipes)).not.toContain("fish pie");
    expect(prompt.slice(recipes)).toContain("- Person3: fish pie");
    // A disliked recipe is still a hard check on the plan.
    const bad = { ...base, fri_dinner: "Fish pie with peas and carrots" };
    reply({ meals: bad });
    reply({ meals: bad });
    const result = await createPlan("2026-11-16", everyone);
    expect(result.failures.some((f) => f.includes("fish pie"))).toBe(true);
  });

  it("saves the kind the feedback reader gives, and words the note accordingly", async () => {
    reply({ meals: base });
    const { plan } = await createPlan("2026-11-16", everyone);
    create.mockClear();
    reply({
      requested_slots: [],
      slots_to_change: [],
      new_dislikes: [
        { person: "Person3", item: "pad thai", kind: "recipe", reason: null },
        { person: "Person3", item: "coriander", kind: "ingredient", reason: null },
      ],
      this_week_only: [],
      other_constraints: "",
    });
    const result = await applyFeedback(plan.id, "", { permanent: "we don't like pad thai, and I hate coriander" });
    expect(result.learned.map((l) => l.text)).toEqual([
      'Learned: Person3 dislikes the recipe "pad thai"',
      "Learned: Person3 dislikes coriander",
    ]);
    expect(listDislikes().map((d) => [d.kind, d.item]).sort()).toEqual([["ingredient", "coriander"], ["recipe", "pad thai"]]);
    expect(call(0).system).toContain('"kind": "ingredient"');
  });

  it("no longer keeps a log of feedback messages", async () => {
    reply({ meals: base });
    const { plan } = await createPlan("2026-11-16", everyone);
    reply({ meals: { ...base, fri_dinner: "Baked cod with potatoes and peas" } });
    await applyFeedback(plan.id, "", { slots: ["fri_dinner"] });
    expect(getDb().prepare("SELECT COUNT(*) AS n FROM feedback_log").get()).toEqual({ n: 0 });
  });

  it("lists favourite meals per person and tells the planner to use them more often", () => {
    getDb();
    expect(buildSystemPrompt(loadContext())).not.toContain("## Favourite meals");
    expect(addFavourite(2, "Lemon caper chicken")).toBe(true);
    expect(addFavourite(2, "lemon caper chicken")).toBe(false); // no duplicates
    createRow("favourites", { person_id: 1, meal: "Fajitas" });
    const prompt = buildSystemPrompt(loadContext());
    expect(prompt).toContain("## Favourite meals");
    expect(prompt).toContain("Include them more often than any other dish");
    expect(prompt).toContain("- Person2: Lemon caper chicken");
    expect(prompt).toContain("- Person1: Fajitas");
    expect(() => createRow("favourites", { person_id: 99, meal: "X" })).toThrow();
    deleteRow("favourites", (listRows("favourites") as { id: number }[])[0].id);
    expect(listRows("favourites")).toHaveLength(1);
  });

  it("keeps a recipe with a category away from the planner and in its own folder, and deletes a recipe's file", () => {
    const dir = process.env.RECIPES_DIR!;
    const meals = path.join(dir, "individual_recepies");
    const others = path.join(dir, "other_recipes");
    const category = (id: number) => (listRows("recipes") as unknown as Array<{ id: number; category: string | null }>).find((r) => r.id === id)?.category;
    const derived = (file: string) => (JSON.parse(fs.readFileSync(path.join(dir, file), "utf8")).recipes as Array<{ name: string }>).map((r) => r.name);
    createRow("recipes", { name: "Leek Tart", tags: "bake" });
    createRow("recipes", { name: "Lemon Posset", category: "  Desserts " });
    // The category is in the file, tidied, and the file is in the folder of the other recipes.
    expect(JSON.parse(fs.readFileSync(path.join(others, "lemon-posset.json"), "utf8")).category).toBe("Desserts");
    expect(fs.readdirSync(meals)).toEqual(["leek-tart.json"]);
    expect(category(1)).toBeNull();
    expect(category(2)).toBe("Desserts");
    // The two files made for the planner hold the lunch and dinner recipes only.
    expect(derived("index.json")).toEqual(["Leek Tart"]);
    expect(derived("all_recipes.json")).toEqual(["Leek Tart"]);
    // The planner, the old recipes it draws from, the dishes offered by name and "Old recipes" know the meal recipe only.
    expect(buildSystemPrompt(loadContext())).toContain("- Leek Tart");
    expect(buildSystemPrompt(loadContext())).not.toContain("Lemon Posset");
    expect(loadContext().recipes.map((r) => r.name)).toEqual(["Leek Tart"]);
    expect(knownDishes()).toContain("Leek Tart");
    expect(knownDishes()).not.toContain("Lemon Posset");
    expect(madeBefore()).not.toContain("Lemon Posset");
    // Moved to a category, a meal recipe leaves the planner and its file changes folder.
    updateRow("recipes", 1, { category: "Puddings" });
    expect(category(1)).toBe("Puddings");
    expect(fs.readdirSync(meals)).toEqual([]);
    expect(fs.readdirSync(others).sort()).toEqual(["leek-tart.json", "lemon-posset.json"]);
    expect(buildSystemPrompt(loadContext())).not.toContain("- Leek Tart");
    // A change that says nothing about the category leaves it, and the file, where they are.
    updateRow("recipes", 1, { tags: "bake, leeks" });
    expect(category(1)).toBe("Puddings");
    expect(fs.existsSync(path.join(others, "leek-tart.json"))).toBe(true);
    // Moved back (null), it returns to the planner and to the folder of the meals.
    updateRow("recipes", 1, { category: null });
    expect(category(1)).toBeNull();
    expect(fs.readdirSync(meals)).toEqual(["leek-tart.json"]);
    expect(fs.readdirSync(others)).toEqual(["lemon-posset.json"]);
    expect(buildSystemPrompt(loadContext())).toContain("- Leek Tart");
    // By hand: a category written into a meal file moves the file; a file put with the others gets "Other" and its own id.
    fs.writeFileSync(path.join(meals, "leek-tart.json"), JSON.stringify({ id: 1, name: "Leek Tart", category: "Snacks" }));
    fs.writeFileSync(path.join(others, "negroni.json"), JSON.stringify({ id: 1, name: "Negroni" }));
    const rows = listRows("recipes") as unknown as Array<{ id: number; name: string; category: string | null }>;
    expect(rows.map((r) => [r.name, r.category])).toEqual([["Leek Tart", "Snacks"], ["Lemon Posset", "Desserts"], ["Negroni", "Other"]]);
    expect(new Set(rows.map((r) => r.id)).size).toBe(3);
    expect(fs.readdirSync(meals)).toEqual([]);
    expect(fs.readdirSync(others).sort()).toEqual(["leek-tart.json", "lemon-posset.json", "negroni.json"]);
    // Deleting removes the file and the recipe.
    deleteRow("recipes", 2);
    expect(fs.existsSync(path.join(others, "lemon-posset.json"))).toBe(false);
    expect((listRows("recipes") as unknown[]).length).toBe(2);
  });

  it("offers the sides, dips and sauces of Other recipes to the planner as something to serve with a meal, never as the meal", () => {
    createRow("recipes", { name: "Lamb Koftas", tags: "grill" });
    createRow("recipes", { name: "Tzatziki", category: "Dips", ingredients: "yoghurt\ncucumber\nmint" });
    createRow("recipes", { name: "Beetroot Tzatziki", category: "Dips", ingredients: "yoghurt\nbeetroot" });
    createRow("recipes", { name: "Chimichurri", category: "Sauces", ingredients: "parsley\ncoriander\noil" });
    createRow("recipes", { name: "Lemon Posset", category: "Desserts" });
    createRow("recipes", { name: "Negroni", category: "Cocktails" });
    createRow("recipes", { name: "Spiced Nuts", category: "Snacks" });
    const section = (prompt: string) => prompt.split("## Sides, dips and sauces of the household")[1]?.split("\n## ")[0] ?? "";
    let prompt = buildSystemPrompt(loadContext());
    // After the recipe list, under their categories; sweet things, drinks and snacks are not offered.
    expect(prompt.indexOf("## Household recipe list")).toBeLessThan(prompt.indexOf("## Sides, dips and sauces of the household"));
    expect(section(prompt)).toContain("Dips:\n- Beetroot Tzatziki\n- Tzatziki");
    expect(section(prompt)).toContain("Sauces:\n- Chimichurri");
    expect(section(prompt)).toContain("never plan one as the dish itself");
    expect(section(prompt)).toContain('", with <its name exactly as written here>"');
    for (const name of ["Lemon Posset", "Negroni", "Spiced Nuts", "Lamb Koftas"]) expect(section(prompt)).not.toContain(name);
    // They are not in the list of dishes to plan, nor among the old recipes to draw from.
    expect(prompt.split("## Sides, dips and sauces of the household")[0]).not.toContain("Tzatziki");
    expect(loadContext().recipes.map((r) => r.name)).toEqual(["Lamb Koftas"]);
    // One with a disliked ingredient, of anyone, is not offered; nor is a one-star one.
    addDislike({ person_id: 2, item: "coriander", source: "manual" });
    setRating("Tzatziki", 1);
    prompt = buildSystemPrompt(loadContext());
    expect(section(prompt)).not.toContain("Chimichurri");
    expect(section(prompt)).toContain("Dips:\n- Beetroot Tzatziki\n");
    expect(section(prompt)).not.toContain("- Tzatziki");
    // A salad names its dressing: with no household dressing, the planner creates one.
    expect(prompt).toContain("## Salads and their dressing");
    expect(prompt).toContain("The household has no dressing recipes that can be used here, so create a dressing yourself");
    expect(prompt).toContain('", with a <short name> dressing (<its 3 to 5 ingredients>)"');
    // With a dressing category, the planner looks there first and creates one only if none suits.
    createRow("recipes", { name: "Creamy Parmesan Dressing", category: "Salad dressing" });
    prompt = buildSystemPrompt(loadContext());
    expect(section(prompt)).toContain("Salad dressing:\n- Creamy Parmesan Dressing");
    expect(prompt).toContain('First look through the household\'s own dressings, listed above under "Salad dressing".');
    expect(prompt).toContain("If none of them suits the salad, create a dressing yourself that does.");
    expect(prompt.indexOf("## Sides, dips and sauces of the household")).toBeLessThan(prompt.indexOf("## Salads and their dressing"));
    deleteRow("recipes", 8);
    // The quick request of the dish picker leaves them out, as it does the recipes.
    expect(buildSystemPrompt(loadContext(), { listRecipes: false })).not.toContain("## Sides, dips and sauces");
    // With none, there is no section at all.
    for (const id of [2, 3, 4]) deleteRow("recipes", id);
    expect(buildSystemPrompt(loadContext())).not.toContain("## Sides, dips and sauces");
    // In a meal line: every side named, and the longer name when one is inside another.
    const sides = [{ id: 2, name: "Tzatziki" }, { id: 3, name: "Beetroot Tzatziki" }, { id: 4, name: "Chimichurri" }] as Recipe[];
    expect(accompanimentsIn("Lamb Koftas with rice and salad, with Beetroot Tzatziki", sides).map((r) => r.name)).toEqual(["Beetroot Tzatziki"]);
    expect(accompanimentsIn("Steak, with Chimichurri and tzatziki", sides).map((r) => r.name).sort()).toEqual(["Chimichurri", "Tzatziki"]);
    expect(accompanimentsIn("Chicken traybake", sides)).toEqual([]);
    expect(isAccompaniment({ category: "Desserts" })).toBe(false);
    for (const category of ["Bread", "Breads", "Jams", "Starters", "Cocktails", "Snacks", "Besides", "Something new"]) expect(isAccompaniment({ category })).toBe(false);
    for (const category of ["Sides", "Side dishes", "Dips", "Sauces", "Salad dressing", "Salsas", "Marinades"]) expect(isAccompaniment({ category })).toBe(true);
    expect(isAccompaniment({ category: null })).toBe(false);
  });

  it("saves each recipe as its own file, with an index of names and tags and one file of everything", () => {
    const dir = process.env.RECIPES_DIR!;
    // The recipe files are in their own folder; the two files made from them are beside it.
    const files = path.join(dir, "individual_recepies");
    const read = (name: string) => JSON.parse(fs.readFileSync(path.join(dir, name), "utf8"));
    const readRecipe = (name: string) => read(path.join("individual_recepies", name));
    createRow("recipes", {
      name: "Chicken Fajitas",
      tags: "quick, mexican",
      serves: "3",
      ingredients: "chicken\npeppers\ncorn tortillas",
      recipe: "1. Fry the chicken.\n2. Add the peppers.",
    });
    createRow("recipes", { name: "Mum’s Veggie Soup" });
    expect(fs.readdirSync(dir).sort()).toEqual(["all_recipes.json", "index.json", "individual_recepies", "other_recipes"]);
    expect(fs.readdirSync(files).sort()).toEqual(["chicken-fajitas.json", "mum-s-veggie-soup.json"]);
    // Times and nutrition values are always in the file, empty (null) until filled in.
    const empty = {
      // No category: a lunch or dinner recipe.
      category: null,
      prep_minutes: null,
      cook_minutes: null,
      total_minutes: null,
      nutrition: { kcal: null, fat_g: null, saturated_fat_g: null, carbs_g: null, sugar_g: null, fibre_g: null, protein_g: null, salt_g: null },
    };
    const fajitas = {
      source: "",
      id: 1,
      name: "Chicken Fajitas",
      tags: ["quick", "mexican"],
      serves: 3,
      ingredients: "chicken\npeppers\ncorn tortillas",
      recipe: "1. Fry the chicken.\n2. Add the peppers.",
      active: true,
      ...empty,
    };
    // A recipe added with empty boxes keeps every field, empty.
    const soupFile = { source: "", id: 2, name: "Mum’s Veggie Soup", tags: [], serves: null, ingredients: "", recipe: "", active: true, ...empty };
    expect(readRecipe("chicken-fajitas.json")).toEqual(fajitas);
    expect(readRecipe("mum-s-veggie-soup.json")).toEqual(soupFile);
    expect(Object.keys(readRecipe("mum-s-veggie-soup.json"))).toEqual(Object.keys(readRecipe("chicken-fajitas.json")));
    expect(read("index.json").recipes).toEqual([
      { name: "Chicken Fajitas", tags: ["quick", "mexican"], active: true, file: "individual_recepies/chicken-fajitas.json" },
      { name: "Mum’s Veggie Soup", tags: [], active: true, file: "individual_recepies/mum-s-veggie-soup.json" },
    ]);
    expect(read("all_recipes.json").recipes).toEqual([fajitas, soupFile]);
    expect(listRows("recipes")).toEqual([
      { id: 1, name: "Chicken Fajitas", tags: "quick, mexican", serves: 3, ingredients: fajitas.ingredients, recipe: fajitas.recipe, active: 1, ...empty },
      { id: 2, name: "Mum’s Veggie Soup", tags: null, serves: null, ingredients: "", recipe: "", active: 1, ...empty },
    ]);
    // The planner sees active recipes only, by name and tags (not the full text).
    const prompt = buildSystemPrompt(loadContext());
    expect(prompt).toContain("- Chicken Fajitas (tags: quick, mexican; serves 3; plate: complete)");
    // A recipe with nothing written in it gives nothing to judge from: no note.
    expect(prompt).toContain("- Mum’s Veggie Soup\n");
    expect(prompt).not.toContain("Fry the chicken");
    updateRow("recipes", 1, { active: false });
    expect(buildSystemPrompt(loadContext())).not.toContain("- Chicken Fajitas");
    // Renaming renames the file; a file written by hand is brought into the standard format.
    const soup = path.join(files, "mum-s-veggie-soup.json");
    fs.writeFileSync(soup, JSON.stringify({ id: 2, name: "Mum’s Veggie Soup", source: "paprika_2_dec_26", ingredients: ["leeks", "carrots"], notes: "old field" }));
    updateRow("recipes", 2, { name: "Veggie Soup", tags: "soup", serves: "" });
    expect(fs.existsSync(soup)).toBe(false);
    // The source written in the file is kept, and is the first field of every file.
    expect(Object.keys(readRecipe("veggie-soup.json"))[0]).toBe("source");
    expect(readRecipe("veggie-soup.json")).toEqual({
      source: "paprika_2_dec_26", id: 2, name: "Veggie Soup", tags: ["soup"], serves: null, ingredients: "leeks\ncarrots", recipe: "", active: true, ...empty,
    });
    // Times, servings and nutrition values: saved from the page, and read from a file written by hand under other names.
    updateRow("recipes", 2, { prep_minutes: "10", cook_minutes: 25, nutrition: { kcal: "310", fat_g: "8.25", salt_g: "" } });
    expect(readRecipe("veggie-soup.json")).toMatchObject({ prep_minutes: 10, cook_minutes: 25, total_minutes: null, nutrition: { ...empty.nutrition, kcal: 310, fat_g: 8.3 } });
    fs.writeFileSync(
      path.join(files, "veggie-soup.json"),
      JSON.stringify({ id: 2, name: "Veggie Soup", servings: 4, prep_time: "15 min", cooking_time: 30, total_time: 45, nutrition: { calories: 280, fat: 6, protein: "12 g", fiber: 9 } }),
    );
    expect((listRows("recipes") as unknown as Array<Record<string, unknown>>).find((r) => r.id === 2)).toMatchObject({
      serves: 4, prep_minutes: 15, cook_minutes: 30, total_minutes: 45,
      nutrition: { ...empty.nutrition, kcal: 280, fat_g: 6, protein_g: 12, fibre_g: 9 },
    });
    updateRow("recipes", 2, { name: "Veggie Soup", serves: "", prep_minutes: "", cook_minutes: "", total_minutes: "", nutrition: {} });
    // A file dropped into the recipes folder by hand is moved in with the others, given an id and the same fields.
    fs.writeFileSync(path.join(dir, "hand-made.json"), JSON.stringify({ name: "Hand Made Stew", tags: ["slow"] }));
    expect((listRows("recipes") as { name: string; id: number }[]).find((r) => r.name === "Hand Made Stew")?.id).toBe(3);
    expect(fs.existsSync(path.join(dir, "hand-made.json"))).toBe(false);
    expect(Object.keys(readRecipe("hand-made-stew.json"))).toEqual(Object.keys(readRecipe("chicken-fajitas.json")));
    // A recipe called "Index" cannot overwrite the index.
    createRow("recipes", { name: "Index" });
    expect(fs.existsSync(path.join(files, "index-recipe.json"))).toBe(true);
    deleteRow("recipes", 4);
    deleteRow("recipes", 1);
    expect(read("index.json").recipes.map((r: { name: string }) => r.name)).toEqual(["Hand Made Stew", "Veggie Soup"]);
    expect(read("all_recipes.json").recipes.map((r: { name: string }) => r.name)).toEqual(["Hand Made Stew", "Veggie Soup"]);
  });

  it("tells the planner this week's weight goal and exercise, always balanced and never extreme", () => {
    const everyDay = { mon: [1, 2, 3], tue: [1, 2, 3], wed: [1, 2, 3], thu: [1, 2, 3], fri: [1, 2, 3] };
    const message = (extra: object) => buildGenerateMessage(loadContext(), "2026-11-16", { ...everyDay, ...extra }, []);
    // With nothing chosen: maintain, moderate exercise.
    expect(message({})).toContain("Weight goal: MAINTAIN");
    expect(message({})).toContain("Exercise this week: MODERATE");
    // The balanced plate and the guard-rails are in every request, whatever is chosen.
    for (const goal of GOALS) {
      for (const exercise of EXERCISE_LEVELS) {
        const text = describeWeekGoal(goal, exercise);
        expect(text).toContain("vegetables or salad (about half the plate), a protein food (about a quarter) and a starchy carbohydrate (about a quarter)");
        expect(text).toContain("never remove a whole food group");
        expect(text).toContain("No skipped meals");
        expect(text).toContain("The dislikes and the household rules always come first");
      }
    }
    const steady = message({ goal: "lose_steadily", exercise: "little" });
    expect(steady).toContain("Weight goal: LOSE STEADILY");
    expect(steady).toContain("still a gentle, healthy plan of normal-sized dishes");
    expect(steady).toContain("Exercise this week: LITTLE");
    expect(steady).toContain("let the starchy side be the smaller part and keep the protein");
    // A lot of exercise: more fuel, and "lose steadily" is planned as "lose gently".
    expect(effectiveGoal("lose_steadily", "high")).toBe("lose_gently");
    expect(effectiveGoal("lose_steadily", "moderate")).toBe("lose_steadily");
    const active = message({ goal: "lose_steadily", exercise: "high" });
    expect(active).toContain("Weight goal: LOSE GENTLY");
    expect(active).not.toContain("Weight goal: LOSE STEADILY");
    expect(active).toContain('the plan is made as "lose gently"');
    expect(active).toContain("do NOT cut the starchy carbohydrate this week");
    // Maintaining never gets weight-loss wording.
    expect(message({ goal: "maintain", exercise: "high" })).not.toContain("Because the goal is to lose weight");
    // The choices travel with the week's attendance; anything unknown falls back to the defaults.
    expect(parseAttendance({ ...everyDay, goal: "lose_gently", exercise: "high" })).toMatchObject({ goal: "lose_gently", exercise: "high" });
    expect(parseAttendance({ ...everyDay, goal: "crash diet", exercise: 9 })).toMatchObject({ goal: "maintain", exercise: "moderate" });
    expect(parseAttendance(everyDay).goal).toBeUndefined();
  });

  it("asks for this week's mix of previous meals and new meals", () => {
    const everyDay = { mon: [1, 2, 3], tue: [1, 2, 3], wed: [1, 2, 3], thu: [1, 2, 3], fri: [1, 2, 3] };
    // Default: 55% previous meals, 45% new.
    expect(DEFAULT_MIX).toEqual({ previous: 55, fresh: 45 });
    const usual = buildGenerateMessage(loadContext(), "2026-11-16", everyDay, []);
    expect(usual).toContain("about 55% previous meals");
    expect(usual).toContain("about 45% new meals");
    const chosen = buildGenerateMessage(loadContext(), "2026-11-16", { ...everyDay, mix: { previous: 0, fresh: 100 } }, []);
    expect(chosen).toContain("- none previous meals");
    expect(chosen).toContain("about 100% new meals");
    // The mix travels with the week's attendance; a broken one falls back to the default.
    expect(parseAttendance({ ...everyDay, mix: { previous: 20, fresh: 80 } }).mix).toEqual({ previous: 20, fresh: 80 });
    expect(parseAttendance({ ...everyDay, mix: { previous: 90, fresh: 80 } }).mix).toEqual(DEFAULT_MIX);
    expect(parseAttendance(everyDay).mix).toBeUndefined();
    expect(parseMix("x")).toEqual(DEFAULT_MIX);
    // A plan saved when the bar had three parts: its two history parts are added together.
    expect(parseMix({ handmade: 10, ai: 10, fresh: 80 })).toEqual({ previous: 20, fresh: 80 });
    expect(parseMix({ handmade: 90, ai: 90, fresh: 80 })).toEqual(DEFAULT_MIX);
    // Moving one slider moves the other the opposite way, and they always add up to 100.
    expect(adjustMix(DEFAULT_MIX, "fresh", 100)).toEqual({ previous: 0, fresh: 100 });
    expect(adjustMix(DEFAULT_MIX, "previous", 72)).toEqual({ previous: 70, fresh: 30 });
    for (const key of ["previous", "fresh"] as const) {
      for (let v = 0; v <= 100; v += 5) {
        const m = adjustMix(DEFAULT_MIX, key, v);
        expect(m.previous + m.fresh).toBe(100);
        expect(Math.min(m.previous, m.fresh)).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it("finds the household recipes used in a plan", () => {
    const recipe = (id: number, name: string) => ({ id, name, tags: null, serves: null, ingredients: "", recipe: "", active: 1 });
    const meals = Object.fromEntries(SLOT_KEYS.map((s) => [s, "Lentil dal with rice"])) as Meals;
    meals.mon_dinner = "Thai chicken curry with rice and green beans";
    meals.tue_dinner = "Thai Chicken Curry with rice and green beans";
    meals.wed_lunch = "Chicken curry with rice";
    meals.thu_lunch = "—";
    meals.fri_lunch = "Curried chicken";
    const found = recipesInPlan(meals, [recipe(1, "Chicken curry"), recipe(2, "Thai chicken curry"), recipe(3, "Fish pie")]);
    expect(found.map((f) => [f.recipe.name, f.slots])).toEqual([
      ["Thai chicken curry", ["mon_dinner", "tue_dinner"]],
      ["Chicken curry", ["wed_lunch"]],
    ]);
  });

  it("writes every unique recipe ever cooked or accepted, split into lunch and dinner", async () => {
    fs.writeFileSync(
      historyFile(MANUAL_HISTORY_FILE),
      "WEEKLY MEAL PLANS\n\nWeek of 1 June 2026\nMonday\n  Lunch: Pasta Salad\n  Dinner: Fajitas\nTuesday\n  Lunch: pasta salad\n  Dinner: —\nWednesday\n  Lunch: Fajitas\n  Dinner: Chicken Pho\n",
    );
    getDb();
    loadContext();
    const file = historyFile(UNIQUE_RECIPES_FILE);
    expect(fs.readFileSync(file, "utf8")).toContain("LUNCH (2)\nFajitas\nPasta Salad\n\nDINNER (2)\nChicken Pho\nFajitas\n");
    // Accepting a plan adds its dishes (without the gluten note); rejecting it takes them out again.
    const dish = "Prawn linguine with courgette (1 portion gluten-free, 2 portions regular)";
    reply({ meals: { ...base, fri_dinner: dish } });
    const { plan } = await createPlan("2026-11-16", everyone);
    expect(fs.readFileSync(file, "utf8")).not.toContain("Prawn linguine");
    acceptAndRecord(plan.id);
    const after = fs.readFileSync(file, "utf8");
    expect(after).toContain("\nPrawn linguine with courgette\n");
    expect(after).not.toContain("gluten-free");
    expect(after).toContain("LUNCH (5)");
    rejectAndRecord(plan.id);
    expect(fs.readFileSync(file, "utf8")).toContain("LUNCH (2)");
    // The prompt gives the planner the same lunch / dinner split.
    const prompt = buildSystemPrompt(loadContext());
    expect(prompt).toMatch(/Lunches:\n- Fajitas\n- Pasta Salad\nDinners:\n- Chicken Pho\n- Fajitas/);
  });
});

describe("pairs follow who is home, not fixed days", () => {
  it("pairs consecutive at-home meals and skips a meal nobody is home for", () => {
    getDb();
    const ctx = loadContext();
    // Everyone home: the familiar Mon+Tue, Wed+Thu, Friday alone.
    expect(planPairs(ctx, everyone)).toEqual({
      pairs: [["mon_lunch", "tue_lunch"], ["wed_lunch", "thu_lunch"], ["mon_dinner", "tue_dinner"], ["wed_dinner", "thu_dinner"]],
      empty: [],
      single: ["fri_lunch", "fri_dinner"],
    });
    // Nobody home Tuesday evening: Monday's dinner is eaten again on Wednesday, Thursday's on Friday.
    const week = planPairs(ctx, { ...everyone, tue: [] });
    expect(week.pairs).toContainEqual(["mon_dinner", "wed_dinner"]);
    expect(week.pairs).toContainEqual(["thu_dinner", "fri_dinner"]);
    expect(week.empty).toEqual(["tue_dinner"]);
    expect(week.single).toEqual(["fri_lunch"]);
    // Lunch on Monday only for nobody: Tue+Wed, Thu+Fri.
    const lunch = { mon: [], tue: [2, 3], wed: [2, 3], thu: [2, 3], fri: [2, 3] };
    expect(planPairs(ctx, { ...everyone, lunch }).pairs.slice(0, 2)).toEqual([["tue_lunch", "wed_lunch"], ["thu_lunch", "fri_lunch"]]);
  });

  it("tells the model the week's pairs, blanks the skipped meal, and checks the moved pair", async () => {
    const moved = {
      ...base,
      tue_dinner: "Something the model made up anyway",
      wed_dinner: base.mon_dinner,
      thu_dinner: "Cod with potatoes and peas",
      fri_dinner: "Cod with potatoes and peas",
    };
    reply({ meals: moved, components: { tue_dinner: { veg: false, protein: false, carb: false } } });
    const result = await createPlan("2026-11-16", { ...everyone, tue: [] });
    const prompt = call(0).messages[0].content;
    expect(prompt).toContain("Tuesday dinner: nobody is home, no meal");
    expect(prompt).toContain("- mon_dinner == wed_dinner (same dish)");
    expect(prompt).toContain("- thu_dinner == fri_dinner (same dish)");
    expect(prompt).toContain('- tue_dinner: nobody is home, set it to exactly "—"');
    expect(create).toHaveBeenCalledTimes(1);
    expect(result.failures).toEqual([]);
    expect(result.warnings).toEqual([]); // no "missing vegetables" warning for a skipped meal
    expect(result.plan.meals.tue_dinner).toBe("—");
    expect(result.text).toContain("*Tuesday dinner:* —");

    // The old fixed pairing (Mon == Tue) is no longer what is checked.
    create.mockClear();
    const fixedDays = { ...base, tue_dinner: base.mon_dinner };
    reply({ meals: fixedDays });
    reply({ meals: fixedDays });
    const wrong = await createPlan("2026-11-23", { ...everyone, tue: [] });
    expect(wrong.failures.some((f) => f.includes("Batch rule: mon_dinner and wed_dinner"))).toBe(true);
  });

  it("a skipped meal cannot be ticked or changed, and is left out of the recipe list", async () => {
    reply({ meals: { ...base, tue_dinner: "x", wed_dinner: base.mon_dinner, thu_dinner: "Cod with potatoes and peas", fri_dinner: "Cod with potatoes and peas" } });
    const { plan } = await createPlan("2026-11-16", { ...everyone, tue: [] });
    await expect(applyFeedback(plan.id, "", { slots: ["tue_dinner"] })).rejects.toThrow("Tick the meals");
    acceptAndRecord(plan.id);
    expect(fs.readFileSync(historyFile(AI_HISTORY_FILE), "utf8")).toContain("Tuesday\n  Lunch: Chicken rice bowl with broccoli\n  Dinner: —\n");
    expect(fs.readFileSync(historyFile(UNIQUE_RECIPES_FILE), "utf8")).not.toContain("—");
  });

});

describe("a household with no people and no rules", () => {
  const nobody: Attendance = { mon: [], tue: [], wed: [], thu: [], fri: [] };
  const empty = () => {
    fillDbForTests(() => {});
    resetDbForTests();
  };
  afterEach(() => fillDbForTests(exampleHousehold));

  it("starts with an empty database", () => {
    empty();
    expect(listPeople()).toEqual([]);
    expect(listRules()).toEqual([]);
    expect(listDislikes()).toEqual([]);
  });

  it("still makes a full plan: each meal is for the household, in the usual pairs", async () => {
    empty();
    // With no rule about gluten, a pasta dish needs no note.
    const meals = { ...base, fri_lunch: "Spaghetti with tomato sauce, courgette and peas" };
    reply({ meals });
    const result = await createPlan("2026-11-16", nobody);
    expect(create).toHaveBeenCalledTimes(1);
    expect(result.failures).toEqual([]);
    expect(getPlan(result.plan.id)?.meals).toEqual(meals);
    expect(call(0).system).toContain("(none listed: every meal is for the household)");
    expect(call(0).system).toContain("## Rules\n(none yet)");
    expect(call(0).system).not.toContain("1 portion gluten-free");
    expect(call(0).messages[0].content).toContain("Monday dinner: the household");
    expect(call(0).messages[0].content).toContain("mon_lunch == tue_lunch");
  });

  it("asks for the gluten note only when a rule that is on asks for gluten-free food", () => {
    const dish = { ...base, fri_lunch: "Spaghetti with tomato sauce, courgette and peas" };
    expect(validatePlan(dish, [], [], false)).toEqual([]);
    expect(validatePlan(dish, [], [], true).join(" ")).toContain("Gluten note");
    expect(needsGlutenNote([{ text: "One person is coeliac.", active: 1 }])).toBe(true);
    expect(needsGlutenNote([{ text: "One person is coeliac.", active: 0 }])).toBe(false);
    expect(needsGlutenNote([{ text: "Soups are for dinner only.", active: 1 }])).toBe(false);
    expect(needsGlutenNote([])).toBe(false);
  });
});

describe("Claude Code backend (no API key)", () => {
  it("is chosen when there is no API key, and generates through the CLI instead of the SDK", async () => {
    const saved = process.env.ANTHROPIC_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
    try {
      expect(aiBackend()).toBe("claude-code");
      runClaudeCode.mockResolvedValueOnce(JSON.stringify({ meals: base }));
      const result = await createPlan("2026-11-16", everyone);
      expect(create).not.toHaveBeenCalled();
      expect(runClaudeCode).toHaveBeenCalledTimes(1);
      const args = runClaudeCode.mock.calls[0][0] as { model: string; system: string; user: string };
      expect(args.model).toBe(MODEL);
      expect(args.system).toContain("You are the meal planner for one household.");
      expect(args.user).toContain("week starting Monday 2026-11-16");
      expect(result.plan.meals).toEqual(base);
    } finally {
      process.env.ANTHROPIC_API_KEY = saved;
    }
  });

  it("can be forced with AI_BACKEND", () => {
    process.env.AI_BACKEND = "claude-code";
    expect(aiBackend()).toBe("claude-code");
    process.env.AI_BACKEND = "api";
    expect(aiBackend()).toBe("api");
    delete process.env.AI_BACKEND;
  });
});

describe("health rules and meal history", () => {
  it("starts each test with the example household", () => {
    getDb();
    expect(listPeople().map((p) => p.name)).toEqual(["Person1", "Person2", "Person3"]);
    expect(listRules().map((r) => r.text)).toEqual(EXAMPLE_RULES);
  });

  it("puts past meals in the system prompt, between the recipe list and the dislikes", () => {
    fs.writeFileSync(
      historyFile(MANUAL_HISTORY_FILE),
      "WEEKLY MEAL PLANS\n\nWeek of 1 June 2026\nMonday\n  Lunch: Fajitas\n  Dinner: —\nTuesday\n  Lunch: Fajitas\n  Dinner: Hot Dogs\n\nWeek of 8 June 2026\nMonday\n  Lunch: fajitas\n  Dinner: Chicken Pho\n",
    );
    getDb();
    const prompt = buildSystemPrompt(loadContext());
    expect(prompt).toContain("## Past meals (taste reference)");
    expect(prompt).toContain("- Fajitas (2 weeks)");
    expect(prompt).toContain("- Chicken Pho");
    expect(prompt).not.toContain("- —");
    expect(prompt).toContain("Do NOT copy the nutritional balance");
    expect(prompt).toContain("- Week of 8 June 2026: fajitas; Chicken Pho");
    expect(prompt.indexOf("## Household recipe list")).toBeLessThan(prompt.indexOf("## Past meals"));
    expect(prompt.indexOf("## Past meals")).toBeLessThan(prompt.indexOf("## Dislikes"));
  });

  it("leaves the section out when there is no history", () => {
    getDb();
    expect(buildSystemPrompt(loadContext())).not.toContain("## Past meals");
  });

  it("appends an accepted plan to past_week_plans_AI.txt in the hand-written style", async () => {
    reply({ meals: base });
    const { plan } = await createPlan("2026-11-16", everyone);
    const result = acceptAndRecord(plan.id);
    expect(result.plan.status).toBe("accepted");
    expect(result.note).toBe("Saved to past_week_plans_AI.txt");
    const text = fs.readFileSync(historyFile(AI_HISTORY_FILE), "utf8");
    expect(text.startsWith(
      "WEEKLY MEAL PLANS\n\nWeek of 16 November 2026\nMonday\n  Lunch: Chicken rice bowl with broccoli\n  Dinner: Beef chilli with rice and peppers\nTuesday\n",
    )).toBe(true);
    expect(text.endsWith("Friday\n  Lunch: Tortilla española with tomato salad\n  Dinner: Roast chicken with potatoes and courgette\n")).toBe(true);
    // The approved plan now feeds the next prompt.
    expect(buildSystemPrompt(loadContext())).toContain("the household approved (1 weeks)");
  });

  it("adds further weeks after the first and never duplicates a week", async () => {
    reply({ meals: base });
    const first = await createPlan("2026-11-16", everyone);
    acceptAndRecord(first.plan.id);
    reply({ meals: { ...other, fri_dinner: "Baked cod with potatoes and peas" } });
    const second = await createPlan("2026-11-23", everyone);
    acceptAndRecord(second.plan.id);
    acceptAndRecord(second.plan.id); // accepting twice changes nothing
    const text = fs.readFileSync(historyFile(AI_HISTORY_FILE), "utf8");
    expect(text.match(/^Week of /gm)).toHaveLength(2);
    expect(text.indexOf("Week of 16 November 2026")).toBeLessThan(text.indexOf("Week of 23 November 2026"));
    expect(text.match(/^WEEKLY MEAL PLANS$/gm)).toHaveLength(1);
  });

  it("updates the file when an accepted plan is changed by feedback", async () => {
    reply({ meals: base });
    const { plan } = await createPlan("2026-11-16", everyone);
    acceptAndRecord(plan.id);
    reply({ requested_slots: ["fri_dinner"], slots_to_change: ["fri_dinner"], new_dislikes: [], other_constraints: "" });
    reply({ meals: { ...base, fri_dinner: "Baked cod with potatoes and peas" } });
    const result = await applyFeedback(plan.id, "Change Friday dinner");
    const text = fs.readFileSync(historyFile(AI_HISTORY_FILE), "utf8");
    expect(text).toContain("  Dinner: Baked cod with potatoes and peas");
    expect(text).not.toContain("Roast chicken with potatoes and courgette");
    expect(text.match(/^Week of /gm)).toHaveLength(1);
    expect(result.notes).toContain("Saved to past_week_plans_AI.txt");
  });
});

describe("estimating the previous meals of an older plan", () => {
  it("finds the dishes that carry the name of a past dish, whatever the capitals", () => {
    const meals = Object.fromEntries(SLOT_KEYS.map((slot) => [slot, "Harissa cod with chickpeas"])) as Meals;
    meals.mon_lunch = meals.tue_lunch = "burrito bowl";
    meals.fri_dinner = "Nobody home";
    expect(estimatePrevious(meals, ["Burrito Bowl", "Fajitas"])).toEqual(["burrito bowl"]);
    // The whole name of a past dish inside a longer line counts; a one-word name does not.
    meals.wed_dinner = "Chicken burrito bowl with peppers and brown rice";
    meals.thu_dinner = "Tomato pasta with chorizo";
    expect(estimatePrevious(meals, ["Burrito Bowl", "Pasta", "Cod"])).toEqual(["burrito bowl", "Chicken burrito bowl with peppers and brown rice"]);
    expect(estimatePrevious(meals, [])).toEqual([]);
  });
});

describe("deleting a plan for good", () => {
  it("takes the plan out of the database, and its week out of the history file if it was accepted", async () => {
    reply({ meals: base });
    const draft = await createPlan("2026-11-09", everyone);
    reply({ meals: base });
    const first = await createPlan("2026-11-16", everyone);
    acceptAndRecord(first.plan.id);
    reply({ meals: { ...other, fri_dinner: "Baked cod with potatoes and peas" } });
    const second = await createPlan("2026-11-23", everyone);
    acceptAndRecord(second.plan.id);

    // A draft: only the plan goes.
    expect(deleteAndForget(draft.plan.id)).toEqual({ deleted: draft.plan.id });
    expect(getPlan(draft.plan.id)).toBeNull();
    expect(fs.readFileSync(historyFile(AI_HISTORY_FILE), "utf8")).toContain("Week of 16 November 2026");

    // An accepted plan: its week leaves the history file, and the other week stays.
    deleteAndForget(first.plan.id);
    expect(getPlan(first.plan.id)).toBeNull();
    const text = fs.readFileSync(historyFile(AI_HISTORY_FILE), "utf8");
    expect(text).not.toContain("Week of 16 November 2026");
    expect(text).toContain("Week of 23 November 2026");
    expect(() => deleteAndForget(first.plan.id)).toThrow("Plan not found.");
  });
});

describe("this week's wishes, the count of changes and the dish picker", () => {
  async function draft() {
    reply({ meals: base });
    const { plan } = await createPlan("2026-11-16", everyone);
    create.mockClear();
    return plan;
  }
  const reading = (extra: Record<string, unknown> = {}) => ({ requested_slots: [], slots_to_change: [], new_dislikes: [], this_week_only: [], other_constraints: "", ...extra });
  const none = { refused: [], proteins: [], types: [] };
  /** Change Friday dinner once, with nothing written. */
  async function change(planId: number, dish: string) {
    create.mockClear();
    reply({ meals: { ...base, ...getPlan(planId)!.meals, fri_dinner: dish } });
    return applyFeedback(planId, "", { slots: ["fri_dinner"] });
  }

  it("keeps this week's wishes as key words, for the ticked meals only, and uses them the next time", async () => {
    const plan = await draft();
    reply(reading({ this_week_only: [{ person: null, item: "Curry", kind: "recipe" }], other_constraints: "lighter, with fish", this_week_wants: ["Lighter", "fish", "fish"] }));
    reply({ meals: { ...base, fri_dinner: "Baked cod with green beans and new potatoes" } });
    const first = await applyFeedback(plan.id, "", { thisWeek: "something lighter with fish, no curry", slots: ["fri_dinner"] });
    expect(create).toHaveBeenCalledTimes(2);
    expect(first.pick).toEqual([]);
    expect(first.plan.attendance.wishes).toEqual({ fri_dinner: { changes: 1, want: ["lighter", "fish"], avoid: ["curry"], ...none } });
    // Nothing of it is saved for good.
    expect(listDislikes()).toEqual([]);

    const second = await change(plan.id, "Grilled salmon with asparagus and quinoa");
    expect(call(0).messages[0].content).toContain("- fri_dinner: wanted: lighter, fish; not wanted: curry");
    expect(second.plan.attendance.wishes?.fri_dinner?.changes).toBe(2);
    // Another meal is told nothing about them.
    create.mockClear();
    reply({ meals: { ...second.plan.meals, fri_lunch: "Tuna and bean salad with sweetcorn" } });
    await applyFeedback(plan.id, "", { slots: ["fri_lunch"] });
    expect(call(0).messages[0].content).not.toContain("wanted: lighter");
  });

  it("changes a meal twice, and the third time hands it to the dish picker without changing it", async () => {
    const plan = await draft();
    await change(plan.id, "Baked cod with green beans and new potatoes");
    const second = await change(plan.id, "Grilled salmon with asparagus and quinoa");
    expect(second.pick).toEqual([]);
    // Third request, with another meal ticked too: that one still changes.
    create.mockClear();
    reply({ meals: { ...second.plan.meals, fri_lunch: "Tuna and bean salad with sweetcorn", fri_dinner: "Something the planner must not write" } });
    const third = await applyFeedback(plan.id, "", { slots: ["fri_lunch", "fri_dinner"] });
    expect(create).toHaveBeenCalledTimes(1);
    expect(call(0).messages[0].content).toContain("changed to new, different dishes: fri_lunch.");
    expect(third.pick).toEqual(["fri_dinner"]);
    expect(third.changed_slots).toEqual(["fri_lunch"]);
    expect(third.plan.meals.fri_dinner).toBe("Grilled salmon with asparagus and quinoa");
    // On its own: no planner call at all, and what was written is kept as key words for the card.
    create.mockClear();
    reply(reading({ this_week_wants: ["spicy"] }));
    const fourth = await applyFeedback(plan.id, "", { thisWeek: "something spicy", slots: ["fri_dinner"] });
    expect(create).toHaveBeenCalledTimes(1); // the reading of the text only
    expect(fourth.pick).toEqual(["fri_dinner"]);
    expect(fourth.changed_slots).toEqual([]);
    expect(fourth.notes).toEqual([]);
    expect(getPlan(plan.id)!.attendance.wishes?.fri_dinner).toMatchObject({ changes: 2, want: ["spicy"] });
  });

  it("offers the proteins and kinds of dish, without what an eater dislikes or what is not wanted this week", async () => {
    const plan = await draft();
    const all = pickerOptions(plan.id, "mon_dinner");
    expect(all).toMatchObject({ slot: "mon_dinner", slots: ["mon_dinner", "tue_dinner"], dish: base.mon_dinner, ticked: { proteins: [], types: [] } });
    expect(all.proteins).toEqual(PROTEINS.map((option) => option.name));
    expect(all.types).toEqual(MEAL_TYPES.map((option) => option.name));
    expect(all.proteins.length).toBeGreaterThanOrEqual(5);
    expect(all.proteins.length).toBeLessThanOrEqual(10);
    addDislike({ person_id: 1, item: "fish", kind: "ingredient", reason: null, source: "manual" });
    addDislike({ person_id: 2, item: "curry", kind: "recipe", reason: null, source: "manual" });
    const fewer = pickerOptions(plan.id, "mon_dinner");
    expect(fewer.proteins).not.toContain("White fish");
    expect(fewer.proteins).not.toContain("Salmon or oily fish");
    expect(fewer.proteins).toContain("Chicken");
    expect(fewer.types).not.toContain("Curry");
    expect(() => pickerOptions(plan.id, "nonsense")).toThrow();
  });

  it("asks for dishes with the ticks, keeps only the ones that fit, and remembers ticks and refusals for the week", async () => {
    const plan = await draft();
    await expect(proposeDishes(plan.id, "mon_dinner", { proteins: [], types: [] })).rejects.toThrow("Tick at least one box");
    addDislike({ person_id: 1, item: "mushroom", kind: "ingredient", reason: null, source: "manual" });
    reply({
      dishes: [
        "Chicken and leek traybake with new potatoes",
        "Chicken pie with peas and mash", // refused before
        base.wed_lunch, // in the plan already
        "Chicken and mushroom stew with potatoes", // a dislike of someone eating it
        "chicken and leek traybake with new potatoes", // twice
        42,
        "Chicken fajita bowl with sweetcorn and black beans",
      ],
    });
    const { dishes } = await proposeDishes(plan.id, "mon_dinner", { proteins: ["Chicken", "Unicorn"], types: [], refused: ["Chicken pie with peas and mash"] });
    expect(dishes).toEqual(["Chicken and leek traybake with new potatoes", "Chicken fajita bowl with sweetcorn and black beans"]);
    const asked = call(0).messages[0].content;
    expect(asked).toContain("Do NOT return a plan");
    // Made quick: the fast model, low effort, and the recipe names are not sent.
    expect(call(0).model).toBe("claude-haiku-5-5");
    expect((create.mock.calls[0][0] as { output_config: { effort: string } }).output_config.effort).toBe("low");
    expect(call(0).system).toContain("Not listed for this request");
    expect(asked).toContain("Monday dinner and Tuesday dinner");
    expect(asked).toContain("Main protein: Chicken. The main protein of EVERY dish must be one of these.");
    expect(asked).toContain("- Chicken pie with peas and mash");
    expect(asked).toContain(`- ${base.mon_dinner}`); // the dish in the plan is not wanted either
    expect(asked).toContain("mushroom");
    const kept = { changes: 0, want: [], avoid: [], refused: ["Chicken pie with peas and mash"], proteins: ["Chicken"], types: [] };
    expect(getPlan(plan.id)!.attendance.wishes).toEqual({ mon_dinner: kept, tue_dinner: kept });
    expect(pickerOptions(plan.id, "tue_dinner").ticked.proteins).toEqual(["Chicken"]);
    // Closing the card keeps what was refused in it; nothing fits: an error, not an empty card.
    closePicker(plan.id, "mon_dinner", ["Chicken and leek traybake with new potatoes", "Chicken pie with peas and mash"]);
    expect(getPlan(plan.id)!.attendance.wishes?.tue_dinner?.refused).toEqual(["Chicken pie with peas and mash", "Chicken and leek traybake with new potatoes"]);
    reply({ dishes: ["Chicken pie with peas and mash"] });
    await expect(proposeDishes(plan.id, "mon_dinner", { proteins: ["Chicken"], types: ["Soup"] })).rejects.toThrow("no dish that fits");
  });

  it("puts the chosen dish in the meal and its partner, and deletes everything temporary about them", async () => {
    const plan = await draft();
    reply({ dishes: ["Chicken and leek traybake with new potatoes"] });
    await proposeDishes(plan.id, "mon_dinner", { proteins: ["Chicken"], types: [], refused: ["Chicken pie with peas and mash"] });
    await change(plan.id, "Baked cod with green beans and new potatoes");
    create.mockClear();
    const result = chooseDish(plan.id, "tue_dinner", "  Chicken and leek traybake   with new potatoes ");
    expect(create).not.toHaveBeenCalled();
    expect(result.plan.meals.mon_dinner).toBe("Chicken and leek traybake with new potatoes");
    expect(result.plan.meals.tue_dinner).toBe("Chicken and leek traybake with new potatoes");
    expect(result.changed_slots).toEqual(["mon_dinner", "tue_dinner"]);
    // Friday dinner's count is another meal's business and stays.
    expect(result.plan.attendance.wishes).toEqual({ fri_dinner: { changes: 1, want: [], avoid: [], ...none } });
    // Nothing was learned for good from the card.
    expect(listDislikes()).toEqual([]);
    expect(listRatings()).toEqual({});
    expect(getDb().prepare("SELECT COUNT(*) AS n FROM feedback_log").get()).toEqual({ n: 0 });
    expect(() => chooseDish(plan.id, "mon_dinner", " ")).toThrow();
  });

  it("forgets the wishes when the plan is accepted or rejected, when a meal is written by hand, and moves them with a dish", async () => {
    const plan = await draft();
    await change(plan.id, "Baked cod with green beans and new potatoes");
    const moved = swapMeals(plan.id, "fri_dinner", "fri_lunch");
    expect(Object.keys(moved.plan.attendance.wishes ?? {})).toEqual(["fri_lunch"]);
    const edited = editMeal(plan.id, "fri_lunch", "Mum's paella", []);
    expect(edited.plan.attendance.wishes).toBeUndefined();

    await change(plan.id, "Grilled salmon with asparagus and quinoa");
    expect(getPlan(plan.id)!.attendance.wishes).toBeDefined();
    expect(acceptAndRecord(plan.id).plan.attendance.wishes).toBeUndefined();
    expect(getPlan(plan.id)!.attendance.wishes).toBeUndefined();

    await change(plan.id, "Pork and apple traybake with cabbage and potatoes");
    expect(getPlan(plan.id)!.attendance.wishes).toBeDefined();
    expect(rejectAndRecord(plan.id).plan.attendance.wishes).toBeUndefined();
  });
});

describe("household recipes that are only part of a meal", () => {
  const CHICKEN = { name: "Tarragon Chicken", serves: 3, ingredients: "3 chicken breasts\n1 tbsp dried tarragon\n1 garlic clove" };
  const PEPPERS = { name: "Roast Peppers and Courgette", serves: 3, ingredients: "3 red peppers\n2 courgettes\n1 tbsp olive oil" };

  it("tells the planner which parts each recipe covers, and to complete a one-sided recipe and not skip it", () => {
    getDb();
    createRow("recipes", CHICKEN);
    createRow("recipes", PEPPERS);
    createRow("recipes", { name: "Mum's Paella", serves: 4, ingredients: "400 g chicken thighs\n300 g paella rice\n2 red peppers\n150 g peas" });
    const prompt = buildSystemPrompt(loadContext());
    expect(prompt).toContain("- Tarragon Chicken (serves 3; plate: protein, missing vegetables + starch)");
    expect(prompt).toContain("- Roast Peppers and Courgette (serves 3; plate: vegetables, missing protein + starch)");
    expect(prompt).toContain("- Mum's Paella (serves 4; plate: complete)");
    expect(prompt).toContain(PLATE_INSTRUCTION);
    expect(PLATE_INSTRUCTION).toContain("A recipe that is not complete is still welcome: never skip it for that reason.");
    expect(PLATE_INSTRUCTION).toContain("join it with a second recipe from this list that covers the missing part, or add plain sides");
    expect(PLATE_INSTRUCTION).toContain("write both names in the meal line exactly as written here");
    // The parts set by hand are the ones the planner is told.
    updateRow("recipes", 1, { plate: ["protein", "vegetables"] });
    expect(buildSystemPrompt(loadContext())).toContain("- Tarragon Chicken (serves 3; plate: protein + vegetables, missing starch)");
    // The dish picker asks without the recipe list, so it gets neither the notes nor the instruction.
    const short = buildSystemPrompt(loadContext(), { listRecipes: false });
    expect(short).not.toContain("plate:");
    expect(short).not.toContain(PLATE_INSTRUCTION);
  });

  it("sends a one-sided recipe by itself back to the planner once, and accepts it completed", async () => {
    getDb();
    createRow("recipes", CHICKEN);
    createRow("recipes", PEPPERS);
    reply({ meals: { ...base, fri_dinner: "Tarragon Chicken" } });
    reply({ meals: { ...base, fri_dinner: "Tarragon Chicken with Roast Peppers and Courgette and rice" } });
    const result = await createPlan("2026-11-16", everyone);
    expect(create).toHaveBeenCalledTimes(2);
    expect(call(1).messages[0].content).toContain(
      '- Plate: fri_dinner ("Tarragon Chicken") uses the household recipe "Tarragon Chicken", which has no vegetables or starch.',
    );
    expect(result.plan.meals.fri_dinner).toBe("Tarragon Chicken with Roast Peppers and Courgette and rice");
    expect(result.failures).toEqual([]);
    // Both recipes of the meal are shown with the plan.
    const dish = planDishes(result.plan, listPeople(), listRecipes()).find((d) => d.text === result.plan.meals.fri_dinner)!;
    expect(dish.recipes.map((r) => r.name)).toEqual(["Roast Peppers and Courgette", "Tarragon Chicken"]);
  });

  it("does not check a meal written by hand, or a meal that is kept", async () => {
    getDb();
    createRow("recipes", CHICKEN);
    reply({ meals: base });
    const { plan } = await createPlan("2026-11-16", everyone);
    create.mockReset();
    // Written by hand: saved as it is, with no call and no warning.
    const edited = editMeal(plan.id, "fri_dinner", "Tarragon Chicken");
    expect(edited.plan.meals.fri_dinner).toBe("Tarragon Chicken");
    expect(edited.warnings).toEqual([]);
    expect(create).not.toHaveBeenCalled();
    // Another meal is changed: the chicken is kept, so nothing is said about it. One call, no retry.
    reply({ meals: { ...edited.plan.meals, fri_lunch: "Baked cod with leeks and mash" } });
    const changed = await regeneratePlan(edited.plan.meals, ["fri_lunch"], "", "", edited.plan.attendance);
    expect(create).toHaveBeenCalledTimes(1);
    expect(changed.failures).toEqual([]);
    // The same line written by the planner is checked.
    create.mockReset();
    reply({ meals: { ...edited.plan.meals, fri_lunch: "Tarragon Chicken" } });
    reply({ meals: { ...edited.plan.meals, fri_lunch: "Tarragon Chicken" } });
    const lazy = await regeneratePlan(edited.plan.meals, ["fri_lunch"], "", "", edited.plan.attendance);
    expect(create).toHaveBeenCalledTimes(2);
    expect(lazy.failures.join(" ")).toContain("Plate: fri_lunch");
    expect(lazy.failures.join(" ")).not.toContain("Plate: fri_dinner");
  });
});
