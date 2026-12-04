import { describe, expect, it } from "vitest";
import { OTHER, settleLayout, categoryOf, defaultLayout, groupRules, guessCategory, parseLayout } from "@/lib/rule-categories";

const rules = [
  { id: 1, text: "One person is celiac. Every meal must be gluten-free except pasta and bread dishes." },
  { id: 2, text: "Every meal must contain vegetables + protein + a carbohydrate." },
  { id: 3, text: "Lunches are for the people who eat lunch at home (default: 2 people)." },
  { id: 4, text: "Only Monday to Friday. No weekends." },
  { id: 5, text: "Batch rule: cook once, eat twice." },
  { id: 6, text: "Never use any ingredient or dish on anyone's dislikes list." },
  { id: 7, text: "Prefer recipes from the household recipe list, but use imagination." },
  { id: 9, text: "Weight loss / maintenance: follow well-established nutrition evidence." },
  { id: 10, text: "Nothing greasy: no deep-fried food. Cream sauces once a week." },
  { id: 11, text: "Easy but tasty: weeknight cooking with about 40 minutes of hands-on time. Frying is fine." },
  { id: 12, text: "Soups should only be added for dinner, not lunches." },
  { id: 14, text: "Play music." },
];

describe("rule categories", () => {
  it("sorts a rule by its words", () => {
    expect(rules.map((rule) => guessCategory(rule.text))).toEqual([
      "needs", "nutrition", "planning", "planning", "planning", "needs", "cooking", "nutrition", "nutrition", "cooking", "cooking", OTHER,
    ]);
  });

  it("groups the rules in the order of the categories, with Other last", () => {
    const groups = groupRules(defaultLayout(), rules);
    expect(groups.map((group) => [group.cat?.name ?? "Other", group.rules.map((rule) => rule.id)])).toEqual([
      ["Dietary needs", [1, 6]],
      ["Nutrition", [2, 9, 10]],
      ["Planning the week", [3, 4, 5]],
      ["Cooking", [7, 11, 12]],
      ["Other", [14]],
    ]);
  });

  it("keeps a rule where it was put, and sends it to Other when its category is removed", () => {
    const layout = defaultLayout();
    layout.cats.push({ id: "mine", name: "Mine" });
    layout.of[2] = "mine";
    expect(categoryOf(layout, rules[1])).toBe("mine");
    layout.cats = layout.cats.filter((cat) => cat.id !== "mine");
    expect(categoryOf(layout, rules[1])).toBe(OTHER);
    // A rule that was only guessed into a category goes to Other with it, too.
    layout.cats = layout.cats.filter((cat) => cat.id !== "needs");
    expect(categoryOf(layout, rules[0])).toBe(OTHER);
  });

  it("shows an empty category, and no Other when nothing is left over", () => {
    const groups = groupRules({ cats: [{ id: "a", name: "A" }], of: { 4: "a" } }, [rules[3]]);
    expect(groups).toEqual([{ cat: { id: "a", name: "A" }, rules: [rules[3]] }]);
    expect(groupRules({ cats: [{ id: "a", name: "A" }], of: {} }, [])).toEqual([{ cat: { id: "a", name: "A" }, rules: [] }]);
  });

  it("starts from the usual categories when nothing usable was kept", () => {
    expect(parseLayout(null)).toEqual(defaultLayout());
    expect(parseLayout("{oops")).toEqual(defaultLayout());
    expect(parseLayout(JSON.stringify({ cats: [], of: { 3: "x" } }))).toEqual({ cats: [], of: { 3: "x" } });
  });

  it("writes every rule's category down and drops a category with no rule", () => {
    const settled = settleLayout(defaultLayout(), [rules[0], rules[3], rules[11]]);
    expect(settled.cats.map((cat) => cat.id)).toEqual(["needs", "planning"]);
    expect(settled.of).toEqual({ 1: "needs", 4: "planning", 14: OTHER });
    // Reworded so that it would be guessed elsewhere: it stays where it is.
    expect(categoryOf(settled, { id: 4, text: "No gluten at weekends" })).toBe("planning");
  });
});
