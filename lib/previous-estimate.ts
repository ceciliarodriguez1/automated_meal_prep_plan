// For a plan made before the planner reported which of its dishes were previous meals: an estimate,
// so the plan can still be shown with the old / new lines. It is worked out each time the plan is
// shown and is never saved.

import { acceptedPlansBetween } from "./db";
import { loadHistory } from "./history";
import { ratingKey } from "./rating-key";
import { listMealRecipes } from "./recipes";
import { NO_MEAL, SLOT_KEYS, type Meals, type Plan } from "./types";

/** Words only, in small letters, with a space at each end: " chicken burrito bowl ". */
const words = (text: string) => ` ${text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;

/**
 * The dishes of a plan (as written) that are a dish in `past`: the same dish, or a line that has
 * the whole name of a past dish in it ("Chicken burrito bowl with peppers…" has "Burrito Bowl").
 * A name of one word ("Pasta", "Curry") is too loose for that and has to be the whole dish.
 * This is a guess: a past dish under quite different words is missed.
 */
export function estimatePrevious(meals: Meals, past: readonly string[]): string[] {
  const known = new Set(past.map(ratingKey).filter(Boolean));
  const names = [...new Set(past.map(words))].filter((name) => name.trim().includes(" "));
  const dishes = SLOT_KEYS.map((slot) => meals[slot]).filter((text) => text && text.trim() !== NO_MEAL);
  return [...new Set(dishes.filter((text) => known.has(ratingKey(text)) || names.some((name) => words(text).includes(name))))];
}

/**
 * Each plan as it is shown: one with no record of its previous meals gets the estimate. What
 * counts as "before" is the meal history written by hand, the saved recipes, and the accepted
 * plans of earlier weeks.
 */
export function withEstimatedPrevious<P extends Plan>(plans: P[]): P[] {
  if (plans.every((plan) => plan.attendance.previous !== undefined)) return plans;
  const older = [...loadHistory().manual.flatMap((week) => week.dishes), ...listMealRecipes().map((recipe) => recipe.name)];
  return plans.map((plan) => {
    if (plan.attendance.previous !== undefined) return plan;
    const earlier = acceptedPlansBetween("0000-00-00", plan.week_start).flatMap((one) => Object.values(one.meals));
    return { ...plan, attendance: { ...plan.attendance, previous: estimatePrevious(plan.meals, [...older, ...earlier]) } };
  });
}
