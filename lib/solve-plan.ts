// The solver's part in making a plan. It runs only when the solver is switched on.
//
//  1. Find what goes into every dish (the household's recipe, or a temporary list), with
//     the energy and fat of each ingredient (lib/estimate.ts, one model call).
//  2. Solve: set the amounts so a portion is on this week's target (lib/solver.ts, no model).
//  3. If a dish cannot reach the target whatever the amounts, ask the planner for a better
//     dish for those meals, estimate it and solve again. This is done at most
//     MAX_SOLVER_ROUNDS times (2). After that the plan is kept as it is, and the dish is
//     shown as off target. It never loops for longer.
//
// A round is kept only when it leaves the week nearer the target than before. If a model
// call fails on the way, the work stops there and the plan made so far is kept: the solver
// can make a plan better, and can never be the reason there is no plan.
import { AiError, dislikesBySlot, loadContext, pairsFromMeals, regeneratePlan, type PlanAttempt } from "./ai";
import { listPeople } from "./db";
import { estimateDishes, type DishToEstimate } from "./estimate";
import { planDishes } from "./plan-dishes";
import { listMealRecipes } from "./recipes";
import { mealTarget, missScore, solveWeek, type SolverDish } from "./solver";
import {
  MAX_SOLVER_ROUNDS,
  SLOT_KEYS,
  parseExercise,
  parseGoal,
  slotLabel,
  type Attendance,
  type Meals,
  type SlotKey,
  type SolvedDish,
  type SolverPlan,
} from "./types";

/** What the planner is told about the dishes that have to be replaced. */
export function improveMessage(off: readonly SolvedDish[], meals: Meals, target: SolverPlan["target"]): string {
  const lines = off.map((dish) => {
    const slots = SLOT_KEYS.filter((slot) => meals[slot] === dish.text);
    const faults = [
      dish.kcal > target.kcal ? "too much energy" : dish.kcal < target.kcal ? "too little energy" : "",
      dish.fat > target.fat ? "too much fat" : "",
    ].filter(Boolean);
    return `- ${slots.join(", ")}: "${dish.text}" comes to about ${dish.kcal} kcal and ${dish.fat} g of fat a portion (${faults.join(" and ")}).`;
  });
  return `The household measures this week's meals. A portion of every lunch and dinner should come to about ${target.kcal} kcal, with at most ${target.fat} g of fat.
These dishes cannot reach that, even when the amounts of their ingredients are adjusted:
${lines.join("\n")}
Replace each of them with a dish that does fit: lighter where there was too much, more filling where there was too little. It can be in the same spirit as the dish it replaces. It is still a normal-sized, satisfying home-cooked dish that follows every rule. Do not write the figures in the meal line.`;
}

/** The dishes of a plan, ready to be estimated, each with the foods its eaters dislike. */
function toEstimate(meals: Meals, attendance: Attendance): DishToEstimate[] {
  const scope = dislikesBySlot(loadContext(), attendance, pairsFromMeals(meals));
  return planDishes({ meals, attendance }, listPeople(), listMealRecipes(true)).map((dish) => ({
    dish,
    never: [...new Set(dish.slots.flatMap((slot) => scope[slot].map((dislike) => dislike.item)))],
  }));
}

/**
 * Run the solver on a plan the planner has just written. Returns the plan to keep
 * (the same one, or one with some dishes replaced) and what the solver worked out.
 */
export async function solvePlan(
  weekStart: string,
  attendance: Attendance,
  first: PlanAttempt,
): Promise<{ attempt: PlanAttempt; nutrition: SolverPlan }> {
  const goal = parseGoal(attendance.goal);
  const exercise = parseExercise(attendance.exercise);

  let attempt = first;
  let estimates: SolverDish[];
  try {
    estimates = await estimateDishes(toEstimate(attempt.meals, attendance));
  } catch (error) {
    if (!(error instanceof AiError)) throw error;
    return {
      attempt,
      nutrition: {
        target: mealTarget(goal, exercise),
        rounds: 0,
        dishes: [],
        note: "The solver could not work out the ingredients of these dishes, so the plan is shown without it. Generate a new plan to try again.",
      },
    };
  }
  let solved = solveWeek(estimates, goal, exercise);

  let rounds = 0;
  while (rounds < MAX_SOLVER_ROUNDS) {
    const off = solved.dishes.filter((dish) => !dish.onTarget);
    if (off.length === 0) break;
    rounds += 1;
    try {
      const offTexts = new Set(off.map((dish) => dish.text));
      const slots: SlotKey[] = SLOT_KEYS.filter((slot) => offTexts.has(attempt.meals[slot]));
      const next = await regeneratePlan(attempt.meals, slots, improveMessage(off, attempt.meals, solved.target), "", attendance, {}, weekStart);

      // Dishes that stay keep their estimate; only the new ones are asked about.
      const wanted = toEstimate(next.meals, attendance);
      const kept = estimates.filter((estimate) => wanted.some(({ dish }) => dish.text === estimate.text));
      const unknown = wanted.filter(({ dish }) => !kept.some((estimate) => estimate.text === dish.text));
      const fresh = await estimateDishes(unknown);
      // A new dish that came back without ingredients cannot be judged: the round is not used.
      if (fresh.length < unknown.length) continue;
      const nextEstimates = wanted.map(({ dish }) => [...kept, ...fresh].find((estimate) => estimate.text === dish.text)!);
      const nextSolved = solveWeek(nextEstimates, goal, exercise);
      if (missScore(nextSolved) >= missScore(solved)) continue;

      const untouched = (line: string) => !slots.some((slot) => line.includes(slot) || line.includes(slotLabel(slot)));
      const kitchen = { ...attempt.kitchen };
      for (const slot of slots) delete kitchen[slot];
      attempt = {
        ...attempt,
        meals: next.meals,
        failures: [...new Set([...attempt.failures.filter(untouched), ...next.failures])],
        warnings: [...new Set([...attempt.warnings.filter(untouched), ...next.warnings.filter((line) => !untouched(line))])],
        kitchen,
        previousSlots: [...attempt.previousSlots.filter((slot) => !slots.includes(slot)), ...next.previousSlots],
      };
      estimates = nextEstimates;
      solved = nextSolved;
    } catch (error) {
      if (!(error instanceof AiError)) throw error;
      break;
    }
  }
  return { attempt, nutrition: { ...solved, rounds } };
}
