import { describe, expect, it } from "vitest";
import type { Meals } from "@/lib/types";
import { componentWarnings, mentions, slotsMentioning, validatePlan } from "@/lib/validate";

const good: Meals = {
  mon_lunch: "Chicken rice bowl with broccoli",
  mon_dinner: "Beef chilli with rice and peppers",
  tue_lunch: "Chicken rice bowl with broccoli",
  tue_dinner: "Beef chilli with rice and peppers",
  wed_lunch: "Lentil soup with potatoes and carrots",
  wed_dinner: "Salmon with new potatoes and green beans",
  thu_lunch: "Lentil soup with potatoes and carrots",
  thu_dinner: "Salmon with new potatoes and green beans",
  fri_lunch: "Tortilla española with tomato salad",
  fri_dinner: "Roast chicken with potatoes and courgette",
};

describe("validatePlan: shape", () => {
  it("accepts a valid plan", () => {
    expect(validatePlan(good)).toEqual([]);
  });

  it("rejects non-objects", () => {
    expect(validatePlan(null)).toHaveLength(1);
    expect(validatePlan("nope")).toHaveLength(1);
    expect(validatePlan([])).toHaveLength(1);
  });

  it("flags missing, empty and extra keys", () => {
    const { fri_dinner: _dropped, ...rest } = good;
    void _dropped;
    const failures = validatePlan({ ...rest, mon_lunch: "  ", tue_lunch: "  ", sat_lunch: "Paella" });
    expect(failures.some((f) => f.includes('"fri_dinner"'))).toBe(true);
    expect(failures.some((f) => f.includes('"mon_lunch"'))).toBe(true);
    expect(failures.some((f) => f.includes('"sat_lunch"'))).toBe(true);
  });
});

describe("validatePlan: batch rule", () => {
  it.each([
    ["mon_lunch", "tue_lunch"],
    ["wed_lunch", "thu_lunch"],
    ["mon_dinner", "tue_dinner"],
    ["wed_dinner", "thu_dinner"],
  ] as const)("requires %s === %s", (a, b) => {
    const failures = validatePlan({ ...good, [b]: "Something else with rice and peas and egg" }, [], [[a, b]]);
    expect(failures).toHaveLength(1);
    expect(failures[0]).toContain("Batch rule");
    expect(failures[0]).toContain(a);
    expect(failures[0]).toContain(b);
  });

  it("only checks the pairs it is given: pairs are not tied to particular days", () => {
    const moved = { ...good, tue_dinner: "—", wed_dinner: good.mon_dinner, thu_dinner: "Cod with potatoes and peas", fri_dinner: "Cod with potatoes and peas" };
    // Nobody home Tuesday evening: Monday pairs with Wednesday, Thursday with Friday.
    expect(validatePlan(moved, [], [["mon_dinner", "wed_dinner"], ["thu_dinner", "fri_dinner"]])).toEqual([]);
    // With no pairs given, nothing is required to match.
    expect(validatePlan({ ...good, tue_lunch: "Something else with rice and peas and egg" })).toEqual([]);
  });

  it("lets Friday be its own dish", () => {
    expect(validatePlan({ ...good, fri_lunch: "Omelette with potatoes and salad" })).toEqual([]);
  });
});

describe("validatePlan: dislikes", () => {
  it("detects a dislike, case-insensitively", () => {
    const failures = validatePlan(
      { ...good, fri_dinner: "Grilled AUBERGINE with rice and chickpeas" },
      [{ item: "aubergine", owner: "Person2" }],
    );
    expect(failures).toHaveLength(1);
    expect(failures[0]).toContain("fri_dinner");
    expect(failures[0]).toContain("aubergine");
    expect(failures[0]).toContain("Person2");
  });

  it("matches plurals in the meal text", () => {
    expect(mentions("Creamy mushrooms with rice and chicken", "mushroom")).toBe(true);
    expect(mentions("Roast tomatoes with rice", "tomato")).toBe(true);
    expect(mentions("Mixed berries", "berry")).toBe(true);
  });

  it("matches when the dislike itself was stored as a plural", () => {
    expect(mentions("Aubergine parmigiana with rice", "aubergines")).toBe(true);
  });

  it("matches multi-word dislikes", () => {
    expect(mentions("Rice with Brussels sprouts and chicken", "brussels sprout")).toBe(true);
  });

  it("does not flag clean plans", () => {
    expect(validatePlan(good, [{ item: "aubergine" }, { item: "mushroom" }])).toEqual([]);
  });

  it("reports both slots of a batch pair", () => {
    expect(slotsMentioning(good, ["salmon"])).toEqual(["wed_dinner", "thu_dinner"]);
  });
});

describe("validatePlan: gluten note", () => {
  it("fails a pasta dish without the note", () => {
    const dish = "Spaghetti bolognese with side salad";
    const failures = validatePlan({ ...good, mon_dinner: dish, tue_dinner: dish });
    expect(failures).toHaveLength(2);
    expect(failures.every((f) => f.startsWith("Gluten note"))).toBe(true);
  });

  it("passes a pasta dish with the note", () => {
    const dish = "Spaghetti bolognese with side salad (1 portion gluten-free, 2 portions regular)";
    expect(validatePlan({ ...good, mon_dinner: dish, tue_dinner: dish })).toEqual([]);
  });

  it.each(["pasta", "penne", "lasagne", "bread", "toast", "sandwich", "wrap", "pizza", "noodles"])(
    "treats %s as needing the note",
    (word) => {
      const failures = validatePlan({ ...good, fri_lunch: `Chicken ${word} with salad` });
      expect(failures).toHaveLength(1);
      expect(failures[0]).toContain(word);
    },
  );
});

describe("componentWarnings (soft check)", () => {
  it("warns about missing components without failing", () => {
    const warnings = componentWarnings({
      mon_lunch: { veg: true, protein: true, carb: true },
      fri_dinner: { veg: false, protein: true, carb: false },
    });
    expect(warnings).toEqual(["Friday dinner may be missing vegetables and a carbohydrate."]);
  });

  it("ignores missing or malformed reports", () => {
    expect(componentWarnings(null)).toEqual([]);
    expect(componentWarnings({})).toEqual([]);
  });
});
