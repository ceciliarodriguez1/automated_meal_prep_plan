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
 * The household recipes one meal line names, the longest name first. A meal uses a recipe when the
 * recipe's name appears in the line as whole words ("Salmon orzo with green beans" uses "Salmon
 * Orzo"). A meal may join two recipes ("Tarragon Chicken with Roast Peppers and Courgette"): both
 * are returned. A name that is part of a longer one also found is left out ("Chicken curry" when
 * the line has "Thai chicken curry").
 */
export function recipesInMeal<R extends Pick<Recipe, "name">>(meal: string, recipes: readonly R[]): R[] {
  if (!meal || meal === NO_MEAL) return [];
  const line = ` ${words(meal)} `;
  const found = recipes
    .map((recipe) => ({ recipe, key: words(recipe.name) }))
    .filter((r) => r.key && line.includes(` ${r.key} `))
    .sort((a, b) => b.key.length - a.key.length);
  return found.filter((r, i) => !found.slice(0, i).some((longer) => ` ${longer.key} `.includes(` ${r.key} `))).map((r) => r.recipe);
}

/**
 * Every household recipe used in a plan, each once, with every meal it is used for.
 * A meal that names two recipes is listed under both.
 */
export function recipesInPlan(meals: Meals, recipes: Recipe[]): Array<{ recipe: Recipe; slots: SlotKey[] }> {
  const found = new Map<number, { recipe: Recipe; slots: SlotKey[] }>();
  for (const slot of SLOT_KEYS) {
    for (const recipe of recipesInMeal(meals[slot], recipes)) {
      const entry = found.get(recipe.id) ?? { recipe, slots: [] };
      entry.slots.push(slot);
      found.set(recipe.id, entry);
    }
  }
  return [...found.values()];
}

/**
 * The accompaniments (sides, dips, sauces) named in one meal line, as whole words. A meal may
 * name several. A name that is part of a longer one also found is left out ("Tzatziki" when the
 * line has "Beetroot Tzatziki").
 */
export function accompanimentsIn(meal: string, accompaniments: Recipe[]): Recipe[] {
  return recipesInMeal(meal, accompaniments);
}
