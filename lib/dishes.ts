// Every dish the app knows by name, from every place one is kept: the two
// meal-history files, the household's recipes, every plan in the database
// (drafts and rejected ones too), favourite meals and anything that was rated.
import { getDb, listDislikes, listFavourites, listPlans } from "./db";
import { COMMON_INGREDIENTS } from "./ingredient-list";
import { loadHistory, uniqueRecipes } from "./history";
import { ratingKey, ratingName } from "./rating-key";
import { listMealRecipes, listRecipes } from "./recipes";

/** One name per dish (capitals, accents and the gluten note do not make a new dish), A to Z. */
export function knownDishes(): string[] {
  const { lunch, dinner } = uniqueRecipes(loadHistory());
  const rated = getDb().prepare("SELECT name FROM ratings").all() as Array<{ name: string }>;
  const names = [
    ...listMealRecipes().map((recipe) => recipe.name),
    ...lunch,
    ...dinner,
    ...listPlans().flatMap((plan) => Object.values(plan.meals)),
    ...listFavourites().map((favourite) => favourite.meal),
    ...rated.map((row) => row.name),
  ];
  const seen = new Map<string, string>();
  for (const raw of names) {
    const name = ratingName(raw);
    const key = ratingKey(name);
    if (key && !seen.has(key)) seen.set(key, name);
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
}

// Words in a recipe's ingredient line that are not the ingredient: amounts, packs and how it is cut or cooked.
const NOT_THE_INGREDIENT = new Set(
  (
    "g kg ml l tsp tbsp cup cups teaspoon tablespoon pinch handful bunch clove cloves slice slices piece pieces tin tins can cans " +
    "jar jars pack packs packet bag pot tub stick sticks sprig sprigs fillet fillets rasher rashers " +
    "a an of the and or to for x about small medium large big fresh dried frozen cooked raw ripe whole skinless boneless " +
    "chopped diced sliced grated crushed minced peeled trimmed halved quartered shredded cubed drained rinsed finely roughly thinly " +
    "plus extra optional taste serve serving"
  ).split(" "),
);

/** "2 x 400 g tins chopped tomatoes, drained" -> "tomatoes". Empty when the line names nothing. */
export function ingredientOfLine(line: string): string {
  return line
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .split(/[,;:]/)[0]
    .replace(/[^\p{L}\s'’-]/gu, " ")
    .split(/\s+/)
    .filter((word) => word.length > 1 && !NOT_THE_INGREDIENT.has(word))
    .join(" ")
    .trim();
}

/**
 * Ingredients to choose a dislike from: a general list of cooking ingredients, so
 * that anything can be found, plus whatever the household's own recipes use and
 * what has been disliked before. One name each, A to Z.
 */
export function knownIngredients(): string[] {
  const names = [
    ...COMMON_INGREDIENTS,
    ...listRecipes().flatMap((recipe) => (recipe.ingredients ?? "").split("\n").map(ingredientOfLine)),
    ...listDislikes().filter((dislike) => (dislike.kind ?? "ingredient") === "ingredient").map((dislike) => dislike.item),
  ];
  const seen = new Map<string, string>();
  for (const name of names) {
    // Singular and plural are one ingredient; the first spelling met is kept.
    const key = ratingKey(name).replace(/(?<=[a-z]{3})(es|s)\b/g, "");
    if (key && name.split(" ").length <= 4 && !seen.has(key)) seen.set(key, name);
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
}
