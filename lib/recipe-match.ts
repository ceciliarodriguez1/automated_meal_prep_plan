// Which of the household's own recipes appear in a plan, so the Plan page can show them in full.
import { NO_MEAL, SLOT_KEYS, type Meals, type Recipe, type SlotKey } from "./types";

/** Lowercase words only: "Mum’s Veggie-Soup" -> "mum s veggie soup". */
function words(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * A meal uses a recipe when the recipe's name appears in the meal line as whole words
 * ("Salmon orzo with green beans" uses "Salmon Orzo"). If several recipes fit one meal,
 * the longest name wins. Each recipe is listed once, with every meal it is used for.
 */
export function recipesInPlan(meals: Meals, recipes: Recipe[]): Array<{ recipe: Recipe; slots: SlotKey[] }> {
  const named = recipes
    .map((recipe) => ({ recipe, key: words(recipe.name) }))
    .filter((r) => r.key)
    .sort((a, b) => b.key.length - a.key.length);
  const found = new Map<number, { recipe: Recipe; slots: SlotKey[] }>();
  for (const slot of SLOT_KEYS) {
    const meal = meals[slot];
    if (!meal || meal === NO_MEAL) continue;
    const line = ` ${words(meal)} `;
    const match = named.find((r) => line.includes(` ${r.key} `));
    if (!match) continue;
    const entry = found.get(match.recipe.id) ?? { recipe: match.recipe, slots: [] };
    entry.slots.push(slot);
    found.set(match.recipe.id, entry);
  }
  return [...found.values()];
}

/**
 * The accompaniments (sides, dips, sauces) named in one meal line, as whole words. Unlike the
 * dish itself, a meal may name several. A name that is part of a longer one also found is left
 * out ("Tzatziki" when the line has "Beetroot Tzatziki").
 */
export function accompanimentsIn(meal: string, accompaniments: Recipe[]): Recipe[] {
  if (!meal || meal === NO_MEAL) return [];
  const line = ` ${words(meal)} `;
  const found = accompaniments
    .map((recipe) => ({ recipe, key: words(recipe.name) }))
    .filter((r) => r.key && line.includes(` ${r.key} `))
    .sort((a, b) => b.key.length - a.key.length);
  return found.filter((r, i) => !found.slice(0, i).some((longer) => ` ${longer.key} `.includes(` ${r.key} `))).map((r) => r.recipe);
}
