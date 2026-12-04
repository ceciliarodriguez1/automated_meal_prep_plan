import { describe, expect, it } from "vitest";
import { renderPlan } from "@/lib/render";
import type { Meals } from "@/lib/types";

const meals: Meals = {
  mon_lunch: "A",
  mon_dinner: "Spaghetti bolognese with side salad (1 portion gluten-free, 2 portions regular)",
  tue_lunch: "A",
  tue_dinner: "Spaghetti bolognese with side salad (1 portion gluten-free, 2 portions regular)",
  wed_lunch: "C",
  wed_dinner: "D",
  thu_lunch: "C",
  thu_dinner: "D",
  fri_lunch: "E",
  fri_dinner: "F",
};

describe("renderPlan", () => {
  it("produces exactly the spec format", () => {
    expect(renderPlan(meals)).toBe(
      [
        "*Monday lunch:* A",
        "*Monday dinner:* Spaghetti bolognese with side salad (1 portion gluten-free, 2 portions regular)",
        "",
        "*Tuesday lunch:* A",
        "*Tuesday dinner:* Spaghetti bolognese with side salad (1 portion gluten-free, 2 portions regular)",
        "",
        "*Wednesday lunch:* C",
        "*Wednesday dinner:* D",
        "",
        "*Thursday lunch:* C",
        "*Thursday dinner:* D",
        "",
        "*Friday lunch:* E",
        "*Friday dinner:* F",
      ].join("\n"),
    );
  });

  it("has 10 meal lines and keeps each meal on one line", () => {
    const text = renderPlan({ ...meals, fri_dinner: "Fish\n  and   chips " });
    expect(text.split("\n").filter(Boolean)).toHaveLength(10);
    expect(text.endsWith("*Friday dinner:* Fish and chips")).toBe(true);
  });
});
