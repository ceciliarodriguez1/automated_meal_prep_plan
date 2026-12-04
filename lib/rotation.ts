// How star ratings decide how often a dish the household has had before comes back.
//
// Every week the app draws a shortlist of past dishes for the planner to choose
// from. The draw is weighted by stars, so over the weeks a dish with more stars
// is offered more often. Used on the server only, but has no database in it, so
// it can be tested on its own.
import { ratedAs, ratingKey } from "./rating-key";
import type { Recipe } from "./types";

/** { "dish key": stars }, as stored. A dish with no entry has not been rated. */
export type RatingMap = Record<string, number>;

/** A dish with this many stars is never suggested again. */
export const NEVER_AGAIN_STARS = 1;

/**
 * A dish that has not been rated is not a dish that is disliked: it is offered
 * as often as a five-star dish. Change this one number to treat it differently.
 */
export const UNRATED_WEIGHT = 5;

/** How many past dishes are offered each week, per list. */
export const SHORTLIST_SIZE = 8;

/**
 * The chance of a dish being offered, relative to the others:
 * 5 stars 5, 4 stars 4, 3 stars 3, 2 stars 2, 1 star 0 (never), not rated 5.
 */
export function starWeight(stars: number | null | undefined): number {
  if (stars === null || stars === undefined) return UNRATED_WEIGHT;
  return stars <= NEVER_AGAIN_STARS ? 0 : stars;
}

/** The stars of a dish, or null when it has not been rated. */
export function starsOf(dish: string, ratings: RatingMap, recipes: readonly Pick<Recipe, "name">[] = []): number | null {
  return ratings[ratingKey(ratedAs(dish, recipes))] ?? null;
}

/** The dishes rated "never again", as rating keys. */
export function neverAgain(ratings: RatingMap): string[] {
  return Object.keys(ratings).filter((key) => key && ratings[key] <= NEVER_AGAIN_STARS);
}

/**
 * Draw up to `count` different items, each with a chance in proportion to its
 * weight. An item with weight 0 is never drawn. (Efraimidis and Spirakis: give
 * each item the key random^(1/weight) and keep the largest keys.)
 */
export function drawWeighted<T>(items: ReadonlyArray<{ item: T; weight: number }>, count: number, random: () => number = Math.random): T[] {
  return items
    .filter(({ weight }) => weight > 0)
    .map(({ item, weight }) => ({ item, order: Math.pow(random(), 1 / weight) }))
    .sort((a, b) => b.order - a.order)
    .slice(0, Math.max(0, count))
    .map(({ item }) => item);
}

/**
 * This week's shortlist from one list of past dishes. Dishes in `skip` (rating
 * keys, e.g. the most recent weeks) are left out, and so is anything with one star.
 */
export function drawShortlist(
  dishes: readonly string[],
  ratings: RatingMap,
  recipes: readonly Pick<Recipe, "name">[] = [],
  skip: ReadonlySet<string> = new Set(),
  random: () => number = Math.random,
  count: number = SHORTLIST_SIZE,
): string[] {
  const seen = new Set<string>();
  const candidates: Array<{ item: string; weight: number }> = [];
  for (const dish of dishes) {
    const key = ratingKey(dish);
    if (!key || seen.has(key) || skip.has(key)) continue;
    seen.add(key);
    candidates.push({ item: dish, weight: starWeight(starsOf(dish, ratings, recipes)) });
  }
  return drawWeighted(candidates, count, random);
}
