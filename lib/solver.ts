// The solver: sets how much of each ingredient goes into the week's dishes, so that a
// portion of every lunch and dinner is as near as possible to this week's energy target
// and stays under its fat limit.
//
// It is a linear programme, solved exactly by the yalps package (simplex). No model call
// and no database here: the same input always gives the same answer.
//
// What it can and cannot do:
//  - It changes AMOUNTS only, inside limits that keep the dish the same dish (see LIMITS).
//    It never adds or removes an ingredient. A dish that cannot reach the target inside
//    those limits is reported as off target, and lib/solve-plan.ts asks for a better dish.
//  - The energy and fat of each ingredient are estimates (see lib/estimate.ts), so every
//    figure that comes out is an estimate too.
//  - The targets are for a reference adult, not for a named person (see DAILY_KCAL).
//
// This is general guidance for healthy adults, not medical advice.
import { solve, type Constraint } from "yalps";
import { roundGrams } from "./plan-dishes";
import { effectiveGoal, type Exercise, type FoodRole, type SolvedDish, type SolverPlan, type WeightGoal } from "./types";

/**
 * Energy a reference adult uses in a day, by exercise level (kcal). An assumption, not a
 * measurement: a resting need of about 1,400 kcal times an activity factor of about 1.4,
 * 1.6 and 1.8. The household's own ages, sizes and sexes are not known to the app.
 */
export const DAILY_KCAL: Record<Exercise, number> = { little: 2000, moderate: 2250, high: 2500 };

/**
 * How far under that the day is planned, by weight goal (kcal). About 500 a day is the
 * deficit guidelines give for losing roughly 0.5 kg a week (NUTRITION_EVIDENCE.md [1][2]).
 * "Gently" is half of it: no source sets that figure.
 */
export const DAILY_DEFICIT: Record<WeightGoal, number> = { maintain: 0, lose_gently: 250, lose_steadily: 500 };

/** The share of the day's energy in one lunch or one dinner. Breakfast, snacks and drinks are the rest. */
export const MEAL_SHARE = 0.35;

/** The most energy from fat, as a share of the meal: 35% to maintain, 30% to lose weight. */
export const FAT_SHARE: Record<WeightGoal, number> = { maintain: 0.35, lose_gently: 0.3, lose_steadily: 0.3 };

/** Never extreme: a lunch or dinner is not planned under this, whatever is chosen. */
export const MIN_MEAL_KCAL = 450;

/** A dish is on target within this share of the energy target (and of the fat limit). */
export const TOLERANCE = 0.1;

/** Per portion of one lunch or dinner: the energy to aim for (kcal) and the most fat (g). */
export function mealTarget(goal: WeightGoal, exercise: Exercise): { kcal: number; fat: number } {
  // Losing steadily with a lot of exercise is planned as losing gently, as everywhere else.
  const planned = effectiveGoal(goal, exercise);
  const kcal = Math.max(MIN_MEAL_KCAL, Math.round(((DAILY_KCAL[exercise] - DAILY_DEFICIT[planned]) * MEAL_SHARE) / 5) * 5);
  return { kcal, fat: Math.round((kcal * FAT_SHARE[planned]) / 9) };
}

/**
 * How far an ingredient's amount may move, as a multiple of the amount it started with,
 * and what a change costs. The costs set the order the solver works in: to take energy
 * out it trims fats first, then the starchy part, and protein last; to add energy it
 * adds to the starchy part and the protein before the fats. Vegetables are never cut.
 */
const LIMITS: Record<FoodRole, { min: number; max: number; down: number; up: number }> = {
  vegetable: { min: 1, max: 1.5, down: 1, up: 1 },
  protein: { min: 0.85, max: 1.25, down: 5, up: 2 },
  starch: { min: 0.6, max: 1.4, down: 2, up: 2 },
  fat: { min: 0.4, max: 1.2, down: 1, up: 5 },
  other: { min: 1, max: 1, down: 1, up: 1 },
};

/** With a lot of exercise the starchy part is not cut, also when the goal is to lose weight. */
function limitsFor(role: FoodRole, exercise: Exercise) {
  const limits = LIMITS[role];
  return role === "starch" && exercise === "high" ? { ...limits, min: 1 } : limits;
}

/** One ingredient as the solver is given it. Amounts are for the whole dish. */
export interface SolverIngredient {
  name: string;
  role: FoodRole;
  grams: number;
  /** Energy (kcal) and fat (g) in 100 g of the food. */
  kcal100: number;
  fat100: number;
  each?: number;
}

export interface SolverDish {
  text: string;
  portions: number;
  recipe: boolean;
  /** The figures were set from the nutrition values written in the recipe. */
  labelled?: boolean;
  ingredients: SolverIngredient[];
}

// What each part of the aim weighs. A dish may drift a little from the target so that the
// week as a whole lands on it (WEEK is more than DISH), but not far (FAR), and the fat limit
// counts for more than either. Changing an amount costs little: it only breaks ties and
// keeps a dish near what it was (CHANGE times the role's own cost is always under DISH).
const DISH = 1;
const WEEK = 2;
const FAR = 4;
const FAT = 6;
const CHANGE = 0.04;

/** Per portion: the energy and fat of a dish with the given amounts. */
function perPortion(dish: SolverDish, grams: readonly number[]): { kcal: number; fat: number } {
  let kcal = 0;
  let fat = 0;
  dish.ingredients.forEach((item, i) => {
    kcal += (grams[i] * item.kcal100) / 100;
    fat += (grams[i] * item.fat100) / 100;
  });
  return { kcal: kcal / dish.portions, fat: fat / dish.portions };
}

/** True when a portion is within the tolerance of the energy target and not over the fat limit. */
export function isOnTarget(dish: { kcal: number; fat: number }, target: { kcal: number; fat: number }): boolean {
  return Math.abs(dish.kcal - target.kcal) <= target.kcal * TOLERANCE + 0.5 && dish.fat <= target.fat * (1 + TOLERANCE) + 0.5;
}

/**
 * How far a set of dishes is from the target, counting only what lies outside the
 * tolerance, weighted by portions. 0 means every dish is on target. Used to tell
 * whether a round of improvement made the week better.
 */
export function missScore(plan: Pick<SolverPlan, "target" | "dishes">): number {
  const { kcal, fat } = plan.target;
  return plan.dishes.reduce((sum, dish) => {
    const energy = Math.max(0, Math.abs(dish.kcal - kcal) - kcal * TOLERANCE) / kcal;
    const fatOver = Math.max(0, dish.fat - fat * (1 + TOLERANCE)) / fat;
    return sum + dish.portions * (energy + fatOver);
  }, 0);
}

/**
 * Solve the week. Every dish keeps its ingredients; only their amounts change.
 * Dishes with no portions or nothing that carries energy are left out.
 */
export function solveWeek(input: readonly SolverDish[], goal: WeightGoal, exercise: Exercise): Pick<SolverPlan, "target" | "dishes"> {
  const target = mealTarget(goal, exercise);
  const dishes = input.filter(
    (dish) => dish.portions > 0 && dish.ingredients.some((item) => item.grams > 0 && item.kcal100 > 0),
  );
  if (dishes.length === 0) return { target, dishes: [] };
  const allPortions = dishes.reduce((sum, dish) => sum + dish.portions, 0);
  // A dish may give or take half the tolerance for the sake of the week's total, no more,
  // so that rounding the amounts afterwards cannot put it off target.
  const band = (target.kcal * TOLERANCE) / 2;

  const constraints: Record<string, Constraint> = { week: { equal: 0 } };
  const variables: Record<string, Record<string, number>> = {
    // The week's total, over or under, in kcal across every portion.
    weekOver: { week: -1, cost: WEEK / (target.kcal * allPortions) },
    weekUnder: { week: 1, cost: WEEK / (target.kcal * allPortions) },
  };

  dishes.forEach((dish, d) => {
    const share = dish.portions / allPortions;
    const start = perPortion(dish, dish.ingredients.map((item) => item.grams));
    // energy of the dish - over + under = target
    constraints[`kcal${d}`] = { equal: target.kcal - start.kcal };
    // fat of the dish - fatOver <= limit
    constraints[`fat${d}`] = { max: target.fat - start.fat };
    // over - farOver <= band, and the same for under
    constraints[`farOver${d}`] = { max: band };
    constraints[`farUnder${d}`] = { max: band };
    variables[`over${d}`] = { [`kcal${d}`]: -1, [`farOver${d}`]: 1, week: dish.portions, cost: (DISH * share) / target.kcal };
    variables[`under${d}`] = { [`kcal${d}`]: 1, [`farUnder${d}`]: 1, week: -dish.portions, cost: (DISH * share) / target.kcal };
    variables[`farOver${d}`] = { [`farOver${d}`]: -1, cost: (FAR * share) / target.kcal };
    variables[`farUnder${d}`] = { [`farUnder${d}`]: -1, cost: (FAR * share) / target.kcal };
    variables[`fatOver${d}`] = { [`fat${d}`]: -1, cost: (FAT * share) / Math.max(1, target.fat) };

    dish.ingredients.forEach((item, i) => {
      const limits = limitsFor(item.role, exercise);
      // Per portion, what the whole starting amount of this ingredient carries.
      const kcal = (item.grams * item.kcal100) / 100 / dish.portions;
      const fat = (item.grams * item.fat100) / 100 / dish.portions;
      if (item.grams <= 0 || kcal <= 0) return;
      const price = (CHANGE * share * kcal) / target.kcal;
      // The amount is the start times (1 + up - down); each is a share of the starting amount.
      if (limits.max > 1) {
        constraints[`up${d}_${i}`] = { max: limits.max - 1 };
        variables[`up${d}_${i}`] = { [`kcal${d}`]: kcal, [`fat${d}`]: fat, [`up${d}_${i}`]: 1, cost: price * limits.up };
      }
      if (limits.min < 1) {
        constraints[`down${d}_${i}`] = { max: 1 - limits.min };
        variables[`down${d}_${i}`] = { [`kcal${d}`]: -kcal, [`fat${d}`]: -fat, [`down${d}_${i}`]: 1, cost: price * limits.down };
      }
    });
  });

  const solution = solve({ direction: "minimize", objective: "cost", constraints, variables });
  // The model always has an answer (every limit can be missed at a price). If the package
  // reports none all the same, the amounts are left as they were.
  const value = new Map<string, number>(solution.status === "optimal" ? solution.variables : []);

  const solved: SolvedDish[] = dishes.map((dish, d) => {
    const grams = dish.ingredients.map((item, i) => {
      const limits = limitsFor(item.role, exercise);
      const factor = 1 + (value.get(`up${d}_${i}`) ?? 0) - (value.get(`down${d}_${i}`) ?? 0);
      return roundGrams(item.grams * Math.min(limits.max, Math.max(limits.min, factor)));
    });
    const after = perPortion(dish, grams);
    const figures = { kcal: Math.round(after.kcal), fat: Math.round(after.fat) };
    return {
      text: dish.text,
      portions: dish.portions,
      recipe: dish.recipe,
      ...(dish.labelled ? { labelled: true } : {}),
      ingredients: dish.ingredients.map((item, i) => ({
        name: item.name,
        role: item.role,
        grams: grams[i],
        base: roundGrams(item.grams),
        ...(item.each ? { each: item.each } : {}),
      })),
      ...figures,
      onTarget: isOnTarget(figures, target),
    };
  });
  return { target, dishes: solved };
}
