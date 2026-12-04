// Categories on the Rules page. They only help you read the rules: they are kept in this browser,
// never sent to the app's server, in no database and no file, and the planner never sees them.

export type Category = { id: string; name: string };

/** The categories in the order shown, and which category each rule (by its id) was put in. */
export type Layout = { cats: Category[]; of: Record<string, string> };

/** Rules in no category are shown last, under "Other". */
export const OTHER = "";

export const LAYOUT_KEY = "rule-categories";

/** What the page starts from until you change something. */
export const DEFAULT_CATEGORIES: Category[] = [
  { id: "needs", name: "Dietary needs" },
  { id: "nutrition", name: "Nutrition" },
  { id: "planning", name: "Planning the week" },
  { id: "cooking", name: "Cooking" },
];

// The first that matches wins, so a rule about gluten that also names vegetables is a dietary need.
const GUESSES: [string, RegExp][] = [
  ["needs", /c(o)?eliac|gluten|allerg|intoleran|dislike|vegetarian|vegan|lactose/i],
  ["nutrition", /vegetable|protein|carbohydrate|balanced|weight|greasy|deep-fried|processed|sugar|fibre|calorie|nutrition|healthy/i],
  ["planning", /monday|friday|weekend|batch|cook once|at home|home that|leftover|portion/i],
  ["cooking", /recipe|easy|quick|minutes|soup|tasty|oven|cook/i],
];

/** A first sorting of a rule by its words, used until you move the rule yourself. */
export function guessCategory(text: string): string {
  return GUESSES.find(([, words]) => words.test(text))?.[0] ?? OTHER;
}

export const defaultLayout = (): Layout => ({ cats: DEFAULT_CATEGORIES.map((cat) => ({ ...cat })), of: {} });

/** What was kept in the browser, or the starting layout if there is nothing usable. */
export function parseLayout(raw: string | null): Layout {
  try {
    const saved = JSON.parse(raw ?? "null");
    if (!saved || !Array.isArray(saved.cats) || typeof saved.of !== "object" || saved.of === null) return defaultLayout();
    const cats = saved.cats.filter((cat: Category) => typeof cat?.id === "string" && cat.id && typeof cat?.name === "string");
    const of: Record<string, string> = {};
    for (const [rule, cat] of Object.entries(saved.of)) if (typeof cat === "string") of[rule] = cat;
    return { cats, of };
  } catch {
    return defaultLayout();
  }
}

/** The category a rule is shown in: where you put it, else the guess, else "Other". */
export function categoryOf(layout: Layout, rule: { id: number; text: string }): string {
  const id = layout.of[rule.id] ?? guessCategory(rule.text);
  return layout.cats.some((cat) => cat.id === id) ? id : OTHER;
}

/**
 * The rules in sections, in the order of the categories, each keeping the order of the rules.
 * "Other" (cat: null) comes last and only when it has rules.
 */
export function groupRules<R extends { id: number; text: string }>(layout: Layout, rules: R[]): { cat: Category | null; rules: R[] }[] {
  const groups: { cat: Category | null; rules: R[] }[] = layout.cats.map((cat) => ({ cat, rules: [] }));
  const other: R[] = [];
  for (const rule of rules) {
    const id = categoryOf(layout, rule);
    (groups.find((group) => group.cat?.id === id)?.rules ?? other).push(rule);
  }
  if (other.length > 0) groups.push({ cat: null, rules: other });
  return groups;
}

/**
 * The layout as it is kept: every rule's category written down (so rewording a rule never moves
 * it), and no category left without a rule.
 */
export function settleLayout(layout: Layout, rules: { id: number; text: string }[]): Layout {
  const of: Record<string, string> = {};
  for (const rule of rules) of[rule.id] = categoryOf(layout, rule);
  const used = new Set(Object.values(of));
  return { cats: layout.cats.filter((cat) => used.has(cat.id)), of };
}
