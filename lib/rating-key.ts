// What a star rating belongs to. Used on the server and in the browser, so it
// must not import the database.
//
// A rating belongs to a dish by NAME, not to a row in a table, because dishes
// turn up in places that have no row: a meal in a plan, a recipe on the Find a
// recipe page that has not been saved. Two spellings count as the same dish
// when only capitals, accents, punctuation or spacing differ.
import { NO_MEAL, type Recipe } from "./types";

/** Kept in step with GLUTEN_NOTE in lib/validate.ts: the note is not part of the dish's name. */
const GLUTEN_NOTE = "(1 portion gluten-free, 2 portions regular)";

export const MAX_STARS = 5;

/** "Mum’s Veggie-Soup " -> "mum s veggie soup". Empty for something that is not a dish. */
export function ratingKey(name: string): string {
  const text = name.replace(GLUTEN_NOTE, " ").trim();
  if (text === NO_MEAL) return "";
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** The dish as shown to the user, without the gluten note. */
export function ratingName(name: string): string {
  return name.replace(GLUTEN_NOTE, " ").replace(/\s+/g, " ").trim();
}

/**
 * The name a meal line is rated under. A meal made from one of the household's
 * recipes ("Salmon orzo with green beans") is rated as that recipe ("Salmon Orzo"),
 * so the stars are the same on the Plan, History and Recipes pages. The longest
 * matching recipe name wins, as in lib/recipe-match.ts. Any other meal is rated
 * under its own line.
 */
export function ratedAs(text: string, recipes: readonly Pick<Recipe, "name">[]): string {
  const line = ` ${ratingKey(text)} `;
  let best = "";
  for (const recipe of recipes) {
    const key = ratingKey(recipe.name);
    if (key && line.includes(` ${key} `) && key.length > ratingKey(best).length) best = recipe.name;
  }
  return best || ratingName(text);
}
