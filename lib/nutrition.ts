// What the planner is told about this week's weight goal and exercise.
//
// The wording here is drawn from clinical guidelines and peer-reviewed papers,
// listed with their findings in NUTRITION_EVIDENCE.md. The numbers in square
// brackets below point to that list. Three things shape everything in this file:
//
//  1. The planner chooses dishes. It does not count calories or weigh portions,
//     so the goal can only shift WHAT is cooked, never promise a rate of loss.
//  2. The balanced plate and the guard-rails are the same at every setting.
//     Guidelines advise against unbalanced, restrictive diets [3], and trials find
//     no advantage in cutting out a food group [13][14][15].
//  3. There is deliberately no level stronger than "lose steadily", and a lot of
//     exercise turns "lose steadily" into "lose gently" (see effectiveGoal) [24][25][27].
//
// This is general guidance for healthy adults, not medical advice.
import { effectiveGoal, type Exercise, type WeightGoal } from "./types";

/** Holds at every setting: the balanced plate and the "never extreme" guard-rails. */
const ALWAYS = `Whatever is chosen below, every plan is balanced and never extreme:
- Every lunch and dinner has vegetables or salad (about half the plate), a protein food (about a quarter) and a starchy carbohydrate (about a quarter). Never leave the carbohydrate out and never remove a whole food group.
- Carbohydrates are wholegrain or high in fibre by default. Because one person in the household is coeliac, build on foods that are naturally gluten-free and high in fibre (brown rice, potatoes in their skins, beans, lentils, chickpeas, quinoa, vegetables) rather than refined gluten-free substitutes.
- Across the week: fish in at least two dishes, one of them an oily fish; beans, lentils or chickpeas in at least two dishes; few red-meat dishes; processed meat rarely.
- Dishes are of normal size and satisfying. No skipped meals, no liquid-only, "detox", fasting or very-low-calorie meals, and the same meal structure every day.
- The dislikes and the household rules always come first. If a point here would break one of them (for example a disliked fish), keep the rule and meet the point another way.`;

const GOAL: Record<WeightGoal, string> = {
  maintain: `Weight goal: MAINTAIN. Use the full range of balanced dishes, including olive oil, nuts and richer Mediterranean-style dishes, with a normal starchy portion.`,
  lose_gently: `Weight goal: LOSE GENTLY. Keep the same plate and shift the emphasis; do not take anything away:
- More vegetable-led dishes: vegetables or a lightly dressed salad are clearly the largest part of the dish.
- A clear protein food in every lunch and dinner (fish, poultry, eggs, beans or lentils, tofu, yoghurt).
- The starchy part is wholegrain or beans and lentils, in a normal portion.
- Dishes cooked from whole, minimally processed ingredients.`,
  lose_steadily: `Weight goal: LOSE STEADILY. This is still a gentle, healthy plan of normal-sized dishes. Keep the same plate and shift the emphasis further; do not take anything away:
- Vegetables or a lightly dressed salad are clearly the largest part of every dish.
- A clear protein food in every lunch and dinner (fish, poultry, eggs, beans or lentils, tofu, yoghurt).
- Beans, lentils or chickpeas in several dishes this week.
- The starchy carbohydrate is a side of about a quarter of the plate, wholegrain or high in fibre, not the base of the dish.
- Prefer grilled, baked, steamed or stewed dishes to fried ones, and tomato- or stock-based sauces to cream or cheese sauces.
- Fewer dishes built on processed meat, fried potatoes or sweet, sticky sauces.
- Dishes cooked from whole, minimally processed ingredients.`,
};

const EXERCISE: Record<Exercise, { text: string; withLoss: string }> = {
  little: {
    text: `Exercise this week: LITTLE (under 2½ hours). A modest starchy portion is enough.`,
    withLoss: `Because the goal is to lose weight, let the starchy side be the smaller part and keep the protein.`,
  },
  moderate: {
    text: `Exercise this week: MODERATE (2½ to 5 hours). A normal diet covers this: keep a normal starchy portion and a full portion of protein in every meal.`,
    withLoss: `Because the goal is to lose weight, keep the dishes protein-led with a moderate starchy portion.`,
  },
  high: {
    text: `Exercise this week: A LOT (over 5 hours). Training needs fuel:
- A more generous starchy portion at most meals, especially dinners.
- Favour dishes that pair carbohydrate with protein (for example rice with chicken, or lentils with potatoes).
- Include iron-rich foods across the week (beans and lentils, leafy greens, eggs, one or two red-meat dishes).`,
    withLoss: `Because the goal is to lose weight, do NOT cut the starchy carbohydrate this week. Keep the carbohydrate and the protein, and trim added fats, rich sauces and extras instead.`,
  },
};

/** The instruction for one week: the fixed baseline, then the goal and the exercise chosen. */
export function describeWeekGoal(goal: WeightGoal, exercise: Exercise): string {
  const planned = effectiveGoal(goal, exercise);
  const softened =
    planned !== goal
      ? `\nThe household chose "lose steadily", but with this much exercise the plan is made as "lose gently", so there is enough energy for training.`
      : "";
  const level = EXERCISE[exercise];
  return `This week's weight goal and exercise. This is the household's choice for this week; it refines the balance and weight rules above and never loosens them.

${ALWAYS}

${GOAL[planned]}${softened}

${level.text}${planned === "maintain" ? "" : `\n${level.withLoss}`}`;
}

/** Shares of the plate, in percent. They add up to 100. */
export type Plate = { veg: number; protein: number; starch: number };

// The starchy share for each goal and exercise level. The planner is told this in
// words ("modest", "normal", "more generous", "the smaller part"), not in numbers:
// these figures are an illustration of those words for the Guidance page, drawn
// around the half / quarter / quarter plate [19]. No source gives them.
const STARCH: Record<WeightGoal, Record<Exercise, number>> = {
  maintain: { little: 20, moderate: 25, high: 30 },
  lose_gently: { little: 15, moderate: 20, high: 30 }, // a lot of exercise: the starch is not cut
  lose_steadily: { little: 15, moderate: 15, high: 30 }, // "high" is never read: it is planned as lose_gently
};

/** The plate drawn on the Guidance page for one goal and exercise level. Protein stays a quarter. */
export function platePortions(goal: WeightGoal, exercise: Exercise): Plate {
  const starch = STARCH[effectiveGoal(goal, exercise)][exercise];
  return { veg: 75 - starch, protein: 25, starch };
}
