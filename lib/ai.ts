import Anthropic from "@anthropic-ai/sdk";
import { ClaudeCodeError, runClaudeCode } from "./claude-code";
import {
  acceptedPlansBetween,
  lastAcceptedPlans,
  rejectedPlansForWeek,
  listDislikes,
  listPeople,
  listFavourites,
  listRules,
  userPersonId,
} from "./db";
import { dishFrequency, loadHistory, uniqueRecipes, type HistoryWeek, type MealHistory } from "./history";
import { describeWeekGoal } from "./nutrition";
import { SORT_PROMPT, buildSortMessage, cleanSorted, describeKitchen, kitchenUse, mustUseAll, unusedFailures, type KitchenItem, type KitchenUse } from "./kitchen";
import { listRatings } from "./ratings";
import { ratingKey } from "./rating-key";
import { addDays } from "./weeks";
import { plateFailures, plateKnown, plateLabel, plateOf } from "./plate";
import { listAccompaniments, listMealRecipes } from "./recipes";
import { NEVER_AGAIN_STARS, drawShortlist, neverAgain, starsOf, type RatingMap } from "./rotation";
import {
  NO_MEAL,
  DAYS,
  DAY_NAMES,
  SLOT_KEYS,
  isSlotKey,
  hasDish,
  sameDishPartners,
  slotLabel,
  MAX_SWAPS,
  parseExercise,
  parseGoal,
  parseMix,
  type Attendance,
  type Day,
  type Dislike,
  type DislikeKind,
  type Favourite,
  type Meals,
  type Person,
  type Recipe,
  type Rule,
  type SlotKey,
  type SlotPair,
  type SourceMix,
} from "./types";
import { mentions,
  needsGlutenNote,
  GLUTEN_KEYWORDS,
  GLUTEN_NOTE,
  componentWarnings,
  validatePlan,
  neverAgainFailures,
  repeatFailures,
  varietyFailures,
  type DislikeForCheck,
  type DislikeScope,
} from "./validate";

/**
 * The one place the model ID lives.
 * Confirmed against the current model list on 2026-11-13: Claude Sonnet 5.5.
 */
export const MODEL = "claude-sonnet-5-5";

const MAX_TOKENS = 16000;
const EFFORT = "medium";
/** How hard the model thinks about one request. "low" is for short lists, where speed matters more. */
export type Effort = "low" | "medium";

/**
 * Which way the model is reached:
 * - "claude-code": the local Claude Code CLI, using your Claude Code login (no API key).
 * - "api": the Anthropic SDK with ANTHROPIC_API_KEY.
 * Default: "api" if ANTHROPIC_API_KEY is set, otherwise "claude-code".
 * Set AI_BACKEND in .env.local to force one.
 */
export function aiBackend(): "api" | "claude-code" {
  const forced = process.env.AI_BACKEND;
  if (forced === "api" || forced === "claude-code") return forced;
  return process.env.ANTHROPIC_API_KEY ? "api" : "claude-code";
}

let client: Anthropic | null = null;
function getClient(): Anthropic {
  // Reads ANTHROPIC_API_KEY from the environment (.env.local). Server-side only.
  if (!client) client = new Anthropic();
  return client;
}

export class AiError extends Error {}

// ---------------------------------------------------------------------------
// Household context + system prompt (rebuilt from the database on every call)
// ---------------------------------------------------------------------------

export interface HouseholdContext {
  people: Person[];
  rules: Rule[];
  recipes: Recipe[];
  dislikes: Dislike[];
  /** Past meals from the text files in previous_meals_examples/. */
  history?: MealHistory;
  /** Each person's favourite meals. */
  favourites?: Favourite[];
  /** Star ratings, { "dish key": 1 to 5 }. A dish with no entry has not been rated. */
  ratings?: RatingMap;
  /** Other recipes that may be served with a meal (sides, dips, sauces), never as the meal. */
  accompaniments?: Recipe[];
}

export function loadContext(): HouseholdContext {
  return {
    history: loadHistory(),
    favourites: listFavourites(),
    people: listPeople(),
    rules: listRules(true),
    recipes: listMealRecipes(true),
    accompaniments: listAccompaniments(),
    dislikes: listDislikes(),
    ratings: listRatings(),
  };
}

function ownerName(ctx: HouseholdContext, personId: number | null): string {
  if (personId === null) return "Household (everyone)";
  return ctx.people.find((p) => p.id === personId)?.name ?? "Household (everyone)";
}

export function dislikesForCheck(ctx: HouseholdContext): DislikeForCheck[] {
  return ctx.dislikes.map((d) => ({ item: d.item, owner: ownerName(ctx, d.person_id) }));
}

/** Who eats lunch at home on a day: the week's ticks, or the Household defaults for older plans. */
export function lunchEaters(ctx: HouseholdContext, attendance: Attendance, day: Day): number[] {
  return attendance.lunch?.[day] ?? ctx.people.filter((p) => p.eats_lunch).map((p) => p.id);
}

/** Who is home for each meal this week. */
export function ownEaters(ctx: HouseholdContext, attendance: Attendance): Record<SlotKey, number[]> {
  const own = {} as Record<SlotKey, number[]>;
  for (const day of DAYS) {
    own[`${day}_lunch`] = lunchEaters(ctx, attendance, day);
    own[`${day}_dinner`] = attendance[day] ?? [];
  }
  return own;
}

/**
 * The week's cook-once-eat-twice pairs, worked out from who is home. For lunches
 * and dinners separately: take the days someone is home, in order, and pair
 * them two by two. A meal nobody is home for is skipped (so the pair moves on
 * to the next day), and a meal left over at the end is on its own.
 */
export function planPairs(ctx: HouseholdContext, attendance: Attendance): { pairs: SlotPair[]; empty: SlotKey[]; single: SlotKey[] } {
  const own = ownEaters(ctx, attendance);
  const pairs: SlotPair[] = [];
  const empty: SlotKey[] = [];
  const single: SlotKey[] = [];
  for (const meal of ["lunch", "dinner"] as const) {
    const slots = DAYS.map((day) => `${day}_${meal}` as SlotKey);
    // With no people on the Household page, each meal is for the household as a whole.
    const eaten = (slot: SlotKey) => ctx.people.length === 0 || own[slot].length > 0;
    const active = slots.filter(eaten);
    empty.push(...slots.filter((slot) => !eaten(slot)));
    for (let i = 0; i < active.length; i += 2) {
      if (i + 1 < active.length) pairs.push([active[i], active[i + 1]]);
      else single.push(active[i]);
    }
  }
  return { pairs, empty, single };
}

/** How many different dishes the week has: meals that share a dish count once. */
export function dishCount(week: { pairs: readonly SlotPair[]; single: readonly SlotKey[] }): number {
  return week.pairs.length + week.single.length;
}

/** The pairs an existing plan actually has: meals holding exactly the same dish. */
export function pairsFromMeals(meals: Meals, only: (slot: SlotKey) => boolean = () => true): SlotPair[] {
  const pairs: SlotPair[] = [];
  for (const slot of SLOT_KEYS) {
    if (!only(slot)) continue;
    for (const partner of sameDishPartners(meals, slot)) {
      if (only(partner) && SLOT_KEYS.indexOf(partner) > SLOT_KEYS.indexOf(slot)) pairs.push([slot, partner]);
    }
  }
  return pairs;
}

/**
 * Who a dish has to suit, per slot: the people home for that meal, plus the
 * people home for any meal it shares a dish with.
 */
export function eatersBySlot(
  ctx: HouseholdContext,
  attendance: Attendance,
  pairs: readonly SlotPair[],
): Record<SlotKey, number[]> {
  const own = ownEaters(ctx, attendance);
  const out = {} as Record<SlotKey, number[]>;
  for (const slot of SLOT_KEYS) {
    const partners = pairs.flatMap(([a, b]) => (a === slot ? [b] : b === slot ? [a] : []));
    out[slot] = [...new Set([...own[slot], ...partners.flatMap((p) => own[p])])];
  }
  return out;
}

/**
 * The dislikes that apply to each slot: those of the people eating that dish,
 * plus household-wide ones. A person's dislike does not apply to a meal they
 * are not eating. `pairs` defaults to the pairs worked out from attendance.
 */
export function dislikesBySlot(
  ctx: HouseholdContext,
  attendance: Attendance,
  pairs: readonly SlotPair[] = planPairs(ctx, attendance).pairs,
): Record<SlotKey, DislikeForCheck[]> {
  const eaters = eatersBySlot(ctx, attendance, pairs);
  const known = new Set(ctx.people.map((p) => p.id));
  const out = {} as Record<SlotKey, DislikeForCheck[]>;
  for (const slot of SLOT_KEYS) {
    out[slot] = ctx.dislikes
      // Household dislikes (or ones whose person no longer exists) always apply.
      .filter((d) => d.person_id === null || !known.has(d.person_id) || eaters[slot].includes(d.person_id))
      .map((d) => ({ item: d.item, owner: ownerName(ctx, d.person_id) }));
  }
  return out;
}

/** Spells out, slot by slot, which disliked items are forbidden this week. */
export function describeDislikesBySlot(bySlot: Record<SlotKey, DislikeForCheck[]>): string {
  if (SLOT_KEYS.every((slot) => bySlot[slot].length === 0)) return "";
  const groups = new Map<string, SlotKey[]>();
  for (const slot of SLOT_KEYS) {
    const items = [...new Set(bySlot[slot].map((d) => d.item))].sort().join(", ") || "(none)";
    groups.set(items, [...(groups.get(items) ?? []), slot]);
  }
  const lines = [...groups.entries()].map(([items, slots]) => `- ${slots.join(", ")}: ${items}`);
  return `Forbidden items per meal this week (worked out from who is eating each dish):\n${lines.join("\n")}`;
}

const OUTPUT_EXAMPLE = `{
  "meals": {
    "mon_lunch": "…", "mon_dinner": "…",
    "tue_lunch": "…", "tue_dinner": "…",
    "wed_lunch": "…", "wed_dinner": "…",
    "thu_lunch": "…", "thu_dinner": "…",
    "fri_lunch": "…", "fri_dinner": "…"
  },
  "components": {
    "mon_lunch": {"veg": true, "protein": true, "carb": true},
    "…one entry for each of the 10 slots…": {"veg": true, "protein": true, "carb": true}
  }
}`;

/**
 * No dish comes back within this many weeks. This is checked in code, whatever
 * the previous / new slider says.
 */
export const NO_REPEAT_WEEKS = 2;

/** The dishes of the accepted plans of the NO_REPEAT_WEEKS weeks before this one, as written. */
export function dishesTooRecent(weekStart: string): string[] {
  const plans = acceptedPlansBetween(addDays(weekStart, -7 * NO_REPEAT_WEEKS), weekStart);
  return [...new Set(plans.flatMap((plan) => Object.values(plan.meals)))].filter((dish) => ratingKey(dish) !== "");
}

/** The part of the request that lists them. Empty when there are none. */
export function describeTooRecent(dishes: readonly string[]): string {
  if (dishes.length === 0) return "";
  return `\nNot within ${NO_REPEAT_WEEKS} weeks. The household ate these dishes in the last ${NO_REPEAT_WEEKS} weeks. None of them may be in the dishes you write now, and neither may the same dish under another name or with one ingredient changed. This comes before everything else about where dishes come from, including "mostly previous meals":\n${dishes.map((dish) => `- ${dish}`).join("\n")}\n`;
}

/** How many of the most recent weeks are listed in full (to avoid repeats). */
const RECENT_WEEKS = 3;

/** The household's real meal history, as a taste / style / effort reference. */
export function buildHistorySection(
  history: MealHistory | undefined,
  recipeListEmpty: boolean,
  ratings: RatingMap = {},
  recipes: readonly Pick<Recipe, "name">[] = [],
): string {
  const stars = (dish: string) => starsOf(dish, ratings, recipes);
  // A dish rated one star is never shown to the planner as something to cook.
  const wanted = (dish: string) => (stars(dish) ?? NEVER_AGAIN_STARS + 1) > NEVER_AGAIN_STARS;
  const manual = history?.manual ?? [];
  const approved = history?.approved ?? [];
  if (manual.length === 0 && approved.length === 0) return "";

  /** Distinct dishes with how many weeks each appeared in, most frequent first, split by meal. */
  const list = (weeks: HistoryWeek[]) => {
    const section = (title: string, pick: (w: HistoryWeek) => string[]) => {
      const rows = dishFrequency(weeks.map((w) => ({ ...w, dishes: pick(w) }))).filter(({ dish }) => wanted(dish));
      const notes = (dish: string, n: number) => {
        const rated = stars(dish);
        const parts = [n > 1 ? `${n} weeks` : "", rated !== null ? `${rated} of 5 stars` : ""].filter(Boolean);
        return parts.length > 0 ? ` (${parts.join("; ")})` : "";
      };
      return rows.length === 0 ? "" : `${title}:\n${rows.map(({ dish, weeks: n }) => `- ${dish}${notes(dish, n)}`).join("\n")}`;
    };
    return [section("Lunches", (w) => w.lunches ?? []), section("Dinners", (w) => w.dinners ?? [])]
      .filter(Boolean)
      .join("\n");
  };

  const parts: string[] = [];
  parts.push(`## Past meals (taste reference)
This is what the household has really cooked and eaten. Use it to understand their taste: the cuisines and flavours they enjoy, their favourites (dishes that come back often), and how much effort they are willing to put into cooking. They want meals that are easy, tasty and nutritious.

How to use it:
- Keep the same style and level of effort. Most dishes in a plan should feel familiar: a favourite, or a close relative of one. The rest can be new ideas in the same spirit.${recipeListEmpty ? "\n- The recipe list above is empty, so treat this history as the recipe list when a rule says to prefer recipes from the list." : ""}
- Do NOT copy the nutritional balance of the past meals. They had too few vegetables and too much carbohydrate, cheese and cream. When you reuse or adapt a dish, rebalance it to follow every rule above: add named vegetables, use lean protein, keep the carbohydrate portion modest, and lighten the sauce. For example "Fajitas" becomes "Chicken fajitas with plenty of peppers and onions, black beans and a big side salad".
- Some past dishes break the rules as they stand (greasy, fried, processed meat, mostly cheese or pastry, a "cheese and wine night"). Offer a lighter version in the same flavour family, or leave them out.
- The history is split into lunches and dinners. Keep a dish at the meal the household has it at, unless there is a good reason not to.
- Do not repeat the dishes of the most recent weeks listed at the end of this section.`);

  if (manual.length > 0) {
    parts.push(`Cooked before this planner existed (${manual.length} weeks; dishes with the number of weeks they appeared in):\n${list(manual)}`);
  }
  if (approved.length > 0) {
    parts.push(`Plans from this planner that the household approved (${approved.length} weeks). These already follow the rules and were liked, so they are the best guide to what to suggest:\n${list(approved)}`);
  }

  const recent = [...manual, ...approved].slice(-RECENT_WEEKS);
  parts.push(
    `Most recent weeks (for variety, do not repeat these):\n${recent
      .map((week) => `- Week of ${week.label}: ${[...new Set(week.dishes)].join("; ")}`)
      .join("\n")}`,
  );
  return parts.join("\n\n");
}

/**
 * What the planner is told about the "plate:" note beside each recipe of the list (see lib/plate.ts):
 * a recipe that is only part of a meal is kept and joined with what it lacks, never skipped.
 */
export const PLATE_INSTRUCTION = `Each recipe has a note "plate:", which says which parts of the plate the recipe covers by itself: protein, vegetables, starch. "plate: complete" covers all three; a recipe with no note counts as complete. A recipe that is not complete is still welcome: never skip it for that reason. Complete the plate instead: join it with a second recipe from this list that covers the missing part, or add plain sides for the missing part (for example steamed green beans and rice). When you join two recipes in one meal, write both names in the meal line exactly as written here, the main one first, joined by "with" (for example "<first recipe name> with <second recipe name>").`;

/** Spec 6.1: the seven parts, in order (plus the past-meals reference after the recipe list). */
/**
 * `listRecipes: false` leaves the household's recipe names out. They are most of the prompt
 * (one line a recipe), and the time the planner takes grows with it: the dish picker, where
 * the household is waiting at a card, asks without them.
 */
export function buildSystemPrompt(ctx: HouseholdContext, options: { listRecipes?: boolean } = {}): string {
  const people = ctx.people
    .map(
      (p) =>
        `- ${p.name} (id ${p.id}): ${p.eats_lunch ? "eats lunch at home" : "does NOT eat lunch at home"}; ` +
        `${p.eats_dinner_default ? "eats dinner at home by default" : "does not eat dinner at home by default"}`,
    )
    .join("\n");

  const rules = ctx.rules.length === 0 ? "(none yet)" : ctx.rules.map((r, i) => `${i + 1}. ${r.text}`).join("\n");
  const gluten = needsGlutenNote(ctx.rules);
  const ratings = ctx.ratings ?? {};
  const banned = neverAgain(ratings);

  const recipes =
    options.listRecipes === false
      ? "(Not listed for this request. Propose simple, family-style home-cooked dishes, in the spirit of the past meals below.)"
      : ctx.recipes.length === 0
      ? "(The recipe list is empty. Invent simple, family-style home-cooked dishes.)"
      : ctx.recipes
          .filter((r) => (ratings[ratingKey(r.name)] ?? NEVER_AGAIN_STARS + 1) > NEVER_AGAIN_STARS)
          .map((r) => {
            const rated = ratings[ratingKey(r.name)];
            const extras = [r.tags ? `tags: ${r.tags}` : "", r.serves ? `serves ${r.serves}` : "", plateKnown(r) ? `plate: ${plateLabel(plateOf(r))}` : "", rated ? `${rated} of 5 stars` : ""]
              .filter(Boolean)
              .join("; ");
            return `- ${r.name}${extras ? ` (${extras})` : ""}`;
          })
          .join("\n");

  // The household's sides, dips and sauces, under their categories. Left out: a one-star one, and
  // one whose name or ingredients hold a disliked ingredient (of anyone: it is only an extra).
  const dislikedFoods = ctx.dislikes.filter((d) => (d.kind ?? "ingredient") === "ingredient").map((d) => d.item);
  const withMeal = new Map<string, string[]>();
  for (const r of options.listRecipes === false ? [] : (ctx.accompaniments ?? [])) {
    if (!r.category || ratings[ratingKey(r.name)] === NEVER_AGAIN_STARS) continue;
    if (dislikedFoods.some((item) => mentions(`${r.name}\n${r.ingredients}`, item))) continue;
    withMeal.set(r.category, [...(withMeal.get(r.category) ?? []), r.name]);
  }
  const accompanimentsSection =
    withMeal.size === 0
      ? ""
      : `
## Sides, dips and sauces of the household
These are the household's own recipes for things served WITH a meal. None of them is a meal: never plan one as the dish itself, and never start a meal line with one of these names.
When a meal needs a side, a dip, a sauce or a dressing to be complete, look here first. If one of these truly suits the dish, add it at the END of the meal line as ", with <its name exactly as written here>", so the app can show its recipe. At most one for a meal. Most meals need none: do not add one only because it is here.
${[...withMeal.entries()].map(([category, names]) => `${category}:\n${names.map((name) => `- ${name}`).join("\n")}`).join("\n")}
`;

  // A salad always says what it is dressed with: one of the household's own dressings when one
  // suits it, and otherwise a dressing the planner makes up, with what goes in it.
  const dressingCategories = [...withMeal.keys()].filter((category) => /dressing|vinaigrette/i.test(category));
  const dressingsSection = `
## Salads and their dressing
Whenever a meal is a salad, or has a salad as a main part of it, the meal line must say what the salad is dressed with.
${
  dressingCategories.length > 0
    ? `1. First look through the household's own dressings, listed above under ${dressingCategories.map((c) => `"${c}"`).join(" and ")}. If one of them suits that salad, use it: end the meal line with ", with <its name exactly as written>".
2. If none of them suits the salad, create a dressing yourself that does.`
    : "The household has no dressing recipes that can be used here, so create a dressing yourself that suits the salad."
} Write a dressing you created at the end of the meal line as ", with a <short name> dressing (<its 3 to 5 ingredients>)", for example ", with a lemon and mustard dressing (lemon juice, olive oil, Dijon mustard, honey)". It must follow every rule and avoid every disliked ingredient, like the rest of the meal.
The dressing counts as that meal's one addition from the household's sides, dips and sauces.
`;

  const dislikeLines = (kind: DislikeKind) => {
    const groups = new Map<string, string[]>();
    for (const d of ctx.dislikes) {
      if ((d.kind ?? "ingredient") !== kind) continue;
      const owner = ownerName(ctx, d.person_id);
      groups.set(owner, [...(groups.get(owner) ?? []), d.item]);
    }
    return groups.size === 0
      ? "(none yet)"
      : [...groups.entries()].map(([owner, items]) => `- ${owner}: ${items.join(", ")}`).join("\n");
  };
  const dislikes = `Disliked ingredients (never use them, in any dish, in any form):
${dislikeLines("ingredient")}

Disliked recipes (never suggest that dish, or a close variation of it under another name; its ingredients are fine in other dishes):
${dislikeLines("recipe")}`;

  const favouriteGroups = new Map<string, string[]>();
  for (const f of ctx.favourites ?? []) {
    const person = ctx.people.find((p) => p.id === f.person_id);
    if (person && starsOf(f.meal, ratings, ctx.recipes) !== NEVER_AGAIN_STARS) {
      favouriteGroups.set(person.name, [...(favouriteGroups.get(person.name) ?? []), f.meal]);
    }
  }
  const favouritesSection =
    favouriteGroups.size === 0
      ? ""
      : `
## Favourite meals
These are meals each person especially loves. Include them more often than any other dish: aim for one or two favourites in every plan, at a meal that person is eating, and rotate through them over the weeks. Adapt them so they still follow every rule above. Do not repeat the same favourite in back-to-back weeks.
${[...favouriteGroups.entries()].map(([name, meals]) => `- ${name}: ${meals.join("; ")}`).join("\n")}
`;

  const historyText = buildHistorySection(ctx.history, ctx.recipes.length === 0, ratings, ctx.recipes);
  const ratingsSection = `
## Star ratings
The household rates dishes from 1 to 5 stars. Ratings are shown beside a dish as "4 of 5 stars".
- More stars means the dish should come back more often; fewer stars, less often.
- A dish with no rating has simply not been rated yet. That is not a low rating: treat it like a five-star dish.
- One star means never again. Never suggest these dishes, or a close variation of one under another name:
${banned.length === 0 ? "(none yet)" : banned.map((key) => `- ${key}`).join("\n")}
`;
  const historySection = historyText ? `\n${historyText}\n` : "";


  return `You are the meal planner for one household. You output plans only.

## People
${people || "(none listed: every meal is for the household)"}

## Rules
${rules}

## Household recipe list
Choose from this list by its tags. When you use one of these recipes, start the meal line with its name exactly as written here, so the app can show the full recipe.
${options.listRecipes === false || ctx.recipes.length === 0 ? "" : `${PLATE_INSTRUCTION}\n`}${recipes}
${accompanimentsSection}${dressingsSection}${favouritesSection}${historySection}${ratingsSection}
## Dislikes
These are forbidden. Never include them as an ingredient, component, or dish, in any form.
A person's dislikes apply to every meal that person eats. They do not apply to a meal the person is not eating, unless someone who is eating it has the same dislike. Household dislikes apply to every meal. Paired meals share one dish, so that dish must suit everyone eating it at either meal. Each request lists exactly which items are forbidden in which meal.
${dislikes}

## Batch rule (cook once, eat twice)
Each dish is cooked once and eaten at two meals of the same kind. The pairs are NOT fixed to particular days: they depend on who is home, and each request lists them for that week (for example "mon_lunch == tue_lunch"). Paired slots must contain the exact same text, character for character. A slot listed as "own dish" must not match any other slot. A slot nobody is home for must be exactly "${NO_MEAL}".

## Variety
Different dishes in the same week must not share most of their ingredients, or the week feels like the same meal again and again. Two dishes may share one main ingredient (chicken twice, rice twice), but not the same protein with the same vegetables, or the same vegetables with the same carbohydrate. Across the week, vary the protein, the vegetables, the carbohydrate and the way of cooking. This applies across lunches and dinners together. Two meals that share one dish (cook once, eat twice) are one dish and are not affected.

## Meal text
Each slot value is one short line: the dish, its two or three main vegetables, and the carbohydrate (e.g. "Lemon and caper chicken with roasted broccoli, green beans and new potatoes"). Keep it to about 15 words${gluten ? " (not counting the gluten note)" : ""}. Do not list every ingredient, dressings or portion sizes.
${gluten ? `If a dish is pasta- or bread-based, or its text contains any of these words: ${GLUTEN_KEYWORDS.join(", ")}, append this note to the same line, exactly: ${GLUTEN_NOTE}\n` : ""}Do not put day names, labels or line breaks inside a slot value.

## Output contract
Respond with JSON only. No prose, no markdown fences. Exactly this shape:
${OUTPUT_EXAMPLE}
"meals" must contain exactly the 10 slot keys shown, each a non-empty string.
"components" is your honest self-report, per slot, of whether the dish contains vegetables, protein and a carbohydrate.`;
}

// ---------------------------------------------------------------------------
// Model call + JSON parsing
// ---------------------------------------------------------------------------

/**
 * The smaller, faster model. Used only where the household waits at the screen for a short list
 * (the dish picker). Confirmed against the current model list on 2026-12-02: Claude Haiku 5.5.
 */
export const FAST_MODEL = "claude-haiku-5-5";

export async function callModel(system: string, user: string, effort: Effort = EFFORT, model: string = MODEL): Promise<string> {
  if (aiBackend() === "claude-code") {
    try {
      return await runClaudeCode({ model, system, user, effort });
    } catch (error) {
      if (error instanceof ClaudeCodeError) throw new AiError(error.message);
      throw error;
    }
  }

  let response;
  try {
    response = await getClient().beta.messages.create({
      model,
      max_tokens: MAX_TOKENS,
      system,
      messages: [{ role: "user", content: user }],
      output_config: { effort },
      // If the model declines a request, let the API retry on its default fallback model.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
    });
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) {
      throw new AiError(
        "The Anthropic API key is missing or invalid. Put ANTHROPIC_API_KEY in .env.local and restart.",
      );
    }
    if (error instanceof Anthropic.RateLimitError) {
      throw new AiError("Rate limited by the Anthropic API. Wait a moment and try again.");
    }
    if (error instanceof Anthropic.APIConnectionError) {
      throw new AiError("Could not reach the Anthropic API. Check your internet connection.");
    }
    if (error instanceof Anthropic.APIError) {
      throw new AiError(`Anthropic API error ${error.status ?? ""}: ${error.message}`);
    }
    if (error instanceof Error && /api[_ ]?key|authToken|credentials/i.test(error.message)) {
      throw new AiError("No Anthropic API key found. Put ANTHROPIC_API_KEY in .env.local and restart.");
    }
    throw error;
  }

  if (response.stop_reason === "refusal") {
    throw new AiError("The model declined this request.");
  }
  if (response.stop_reason === "max_tokens") {
    throw new AiError("The model's answer was cut off. Please try again.");
  }
  let text = "";
  for (const block of response.content) {
    if (block.type === "text") text += block.text;
  }
  return text;
}

/** Parse the model's reply as JSON, tolerating stray fences or surrounding prose. */
export function parseJsonReply(raw: string): unknown {
  const trimmed = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(trimmed.slice(start, end + 1));
      } catch {
        /* fall through */
      }
    }
    return null;
  }
}

/** Accepts {"meals": {...}, "components": {...}} or a bare meals object. */
function splitPlanReply(raw: string): { meals: unknown; components: unknown; substituted: unknown; kitchen: unknown; previous: unknown } {
  const parsed = parseJsonReply(raw);
  if (typeof parsed !== "object" || parsed === null) return { meals: null, components: null, substituted: null, kitchen: null, previous: null };
  const record = parsed as Record<string, unknown>;
  if (typeof record.meals === "object" && record.meals !== null) {
    const meals = { ...(record.meals as Record<string, unknown>) };
    for (const key of Object.keys(meals)) {
      if (typeof meals[key] === "string") meals[key] = (meals[key] as string).replace(/\s+/g, " ").trim();
    }
    return { meals, components: record.components ?? null, substituted: record.substituted ?? null, kitchen: record.kitchen ?? null, previous: record.previous ?? null };
  }
  return { meals: record, components: null, substituted: null, kitchen: null, previous: null };
}

export interface PlanAttempt {
  meals: Meals;
  failures: string[];
  warnings: string[];
  /**
   * Meals where the model says it kept the dish and replaced an ingredient.
   * null when it did not say (always the case for a newly generated plan).
   */
  substituted: SlotKey[] | null;
  /** Which ingredients from the "use up" list each meal uses. Empty when no list was given. */
  kitchen: KitchenUse;
  /** The planner's own report of the above, before it is checked against the meal lines. */
  kitchenReport?: unknown;
  /** The meals whose dish is a previous meal, of the meals the planner wrote. The rest of those are new dishes. */
  previousSlots: SlotKey[];
  /** The planner's own report of which past dish each meal is, before it is checked against the lists. */
  previousReport?: unknown;
}

/** How the planner says which of its dishes are previous meals. Added to every request for dishes. */
const PREVIOUS_REPORT = `Add "previous" to the JSON beside "meals": for each slot whose dish is a previous meal (a dish from the past-meals lists, the shortlist or the household recipe list, rebalanced or not), the name of that past dish exactly as it is written in the list. For example "previous": {"mon_dinner": "Fajitas", "tue_dinner": "Fajitas"}. Leave out every slot whose dish is new; {} if all are new. Be honest: a dish you made up is new, even if it is in the same spirit.`;

/**
 * Which meals hold a previous meal: the planner's own report, kept only where the
 * dish it names really is one of the household's past dishes or recipes. A meal
 * line that is itself a past dish counts whatever the planner said.
 */
export function previousSlots(report: unknown, meals: Meals, ctx: HouseholdContext, concerns: (slot: SlotKey) => boolean = () => true): SlotKey[] {
  const past = new Set(
    [...(ctx.history?.manual ?? []), ...(ctx.history?.approved ?? [])]
      .flatMap((week) => week.dishes)
      .concat(ctx.recipes.map((recipe) => recipe.name))
      .map(ratingKey)
      .filter(Boolean),
  );
  const claims = typeof report === "object" && report !== null ? (report as Record<string, unknown>) : {};
  const isPast = (slot: SlotKey) => {
    const claim = claims[slot];
    return past.has(ratingKey(meals[slot])) || (typeof claim === "string" && past.has(ratingKey(claim)));
  };
  const found = new Set(SLOT_KEYS.filter((slot) => concerns(slot) && hasDish(meals, slot) && isPast(slot)));
  // Meals that share a dish share the answer.
  return SLOT_KEYS.filter((slot) => concerns(slot) && (found.has(slot) || sameDishPartners(meals, slot).some((partner) => found.has(partner))));
}

/**
 * Ask for a plan, validate, and retry ONCE with the specific failures listed.
 * If the second attempt still fails we return it with its failures (shown as a
 * warning banner) rather than looping forever. `fix` lets the caller repair the
 * candidate in code before validation (used to pin unchanged slots).
 */
async function requestPlan(
  system: string,
  user: string,
  dislikes: DislikeScope,
  pairs: readonly SlotPair[],
  fix: (candidate: unknown) => unknown = (c) => c,
  // Which meals the variety check is about: all of them, or only the ones being changed.
  concerns: (slot: SlotKey) => boolean = () => true,
  // Rating keys of the dishes rated one star: checked in code for the meals being written.
  banned: readonly string[] = [],
  // The dishes of the last two weeks: none of the meals being written may be one of them.
  tooRecent: readonly string[] = [],
  // Ingredients to use up that must each be in a meal: a short "use up" list (see mustUseAll).
  mustUse: readonly string[] = [],
  // The household's recipes: a meal made from ones that do not cover the plate must name what completes it.
  plateRecipes: readonly Recipe[] = [],
): Promise<PlanAttempt> {
  // The gluten note is asked of the meals the planner is writing. A meal that is being kept may have
  // been written by hand without it, and that is the household's business, not a fault in the plan.
  const keptGlutenNote = (failure: string) => {
    const slot = failure.match(/^Gluten note: (\w+) \(/)?.[1];
    return slot !== undefined && isSlotKey(slot) && !concerns(slot);
  };
  const gluten = needsGlutenNote(listRules(true));
  const check = (candidate: unknown) => [
    ...validatePlan(candidate, dislikes, pairs, gluten).filter((failure) => !keptGlutenNote(failure)),
    ...plateFailures(candidate, plateRecipes, concerns),
    ...varietyFailures(candidate, concerns),
    ...neverAgainFailures(candidate, banned, concerns),
    ...repeatFailures(candidate, tooRecent, concerns),
    ...unusedFailures(candidate, mustUse),
  ];
  let raw = await callModel(system, user);
  let reply = splitPlanReply(raw);
  let meals = fix(reply.meals);
  let failures = check(meals);

  if (failures.length > 0) {
    const retry = `${user}

Your previous answer was:
${raw}

It failed these checks:
${failures.map((f) => `- ${f}`).join("\n")}

Return the complete corrected JSON, fixing every failure above. JSON only.`;
    raw = await callModel(system, retry);
    reply = splitPlanReply(raw);
    meals = fix(reply.meals);
    failures = check(meals);
  }

  if (!hasAllSlots(meals)) {
    throw new AiError("The model did not return a usable plan. Please try again.");
  }
  // Drop any stray keys so meals_json always has exactly the 10 slots.
  const clean = Object.fromEntries(SLOT_KEYS.map((slot) => [slot, meals[slot]])) as Meals;
  return {
    meals: clean,
    failures,
    warnings: componentWarnings(reply.components, clean),
    substituted: Array.isArray(reply.substituted) ? reply.substituted.filter(isSlotKey) : null,
    kitchen: {},
    kitchenReport: reply.kitchen,
    previousSlots: [],
    previousReport: reply.previous,
  };
}

function hasAllSlots(meals: unknown): meals is Meals {
  return (
    typeof meals === "object" &&
    meals !== null &&
    SLOT_KEYS.every((slot) => {
      const value = (meals as Record<string, unknown>)[slot];
      return typeof value === "string" && value.trim() !== "";
    })
  );
}

// ---------------------------------------------------------------------------
// 6.2 Generate
// ---------------------------------------------------------------------------

function joinNames(names: string[]): string {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** Spells out this week's pairs, single meals and skipped meals for the model. */
export function describePairs(plan: { pairs: readonly SlotPair[]; empty: readonly SlotKey[]; single: readonly SlotKey[] }): string {
  const lines = ["Cook once, eat twice. This week's slots:"];
  for (const [a, b] of plan.pairs) lines.push(`- ${a} == ${b} (same dish)`);
  for (const slot of plan.single) lines.push(`- ${slot}: own dish`);
  for (const slot of plan.empty) lines.push(`- ${slot}: nobody is home, set it to exactly "${NO_MEAL}"`);
  return lines.join("\n");
}

/** This week's choice of where the dishes should come from, as an instruction. */
export function describeMix(mix: SourceMix): string {
  const share = (n: number) => (n === 0 ? "none" : `about ${n}%`);
  return `Where this week's dishes should come from. This is the household's choice for this week only, and it replaces any percentages given in the rules. Count distinct dishes (a dish cooked once and eaten twice counts once):
- ${share(mix.previous)} previous meals: dishes the household has had before, rebalanced to follow the rules. When this request gives a shortlist of previous meals, take them from that shortlist; otherwise take them from the past-meals lists (both the "Cooked before this planner existed" list and the plans from this planner that the household approved) and the household recipe list.
- ${share(mix.fresh)} new meals: dishes that appear in none of those lists, in the same spirit and level of effort.
If the past-meals lists are empty or too short for their share, make up the difference with new dishes. The rule against repeating the most recent weeks still applies.`;
}

/**
 * This week's shortlist of previous meals. Star ratings become a rate of
 * appearance here: the shortlist is drawn afresh for every plan, and a dish's
 * chance of being on it is in proportion to its stars (see lib/rotation.ts).
 * Empty when the week is to be all new dishes, or there is nothing to draw from.
 */
export function describeShortlist(ctx: HouseholdContext, mix: SourceMix, random: () => number = Math.random, tooRecent: readonly string[] = []): string {
  if (mix.previous === 0) return "";
  const history: MealHistory = { manual: ctx.history?.manual ?? [], approved: ctx.history?.approved ?? [] };
  const ratings = ctx.ratings ?? {};
  // The most recent weeks are not to be repeated, so they are not offered.
  const recent = new Set([...[...history.manual, ...history.approved].slice(-RECENT_WEEKS).flatMap((week) => week.dishes), ...tooRecent].map(ratingKey));
  const past = uniqueRecipes(history);
  const stars = (dish: string) => {
    const rated = starsOf(dish, ratings, ctx.recipes);
    return rated === null ? "" : ` (${rated} of 5 stars)`;
  };
  const group = (title: string, dishes: readonly string[]) => {
    const drawn = drawShortlist(dishes, ratings, ctx.recipes, recent, random);
    return drawn.length === 0 ? "" : `${title}:\n${drawn.map((dish) => `- ${dish}${stars(dish)}`).join("\n")}`;
  };
  const groups = [
    group("Lunches", past.lunch),
    group("Dinners", past.dinner),
    group("Household recipes", ctx.recipes.map((r) => r.name)),
  ].filter(Boolean);
  if (groups.length === 0) return "";
  return `
This week's shortlist of previous meals. It was drawn for this week from everything the household has had before, so that dishes with more stars come round more often. Take the previous-meals share from this shortlist only, not from the rest of the past-meals lists, and rebalance each dish to follow the rules:
${groups.join("\n")}
If too few of these suit this week (dislikes, rules, variety), make up the difference with new dishes.
`;
}

export function buildGenerateMessage(
  ctx: HouseholdContext,
  weekStart: string,
  attendance: Attendance,
  recentPlans: Meals[],
  // Only for the weekly draw of previous meals; tests pass their own.
  random: () => number = Math.random,
  // Ingredients to use up this week, already sorted (see lib/kitchen.ts).
  kitchen: readonly KitchenItem[] = [],
  // The dishes of the last two weeks, which must not come back (see NO_REPEAT_WEEKS).
  tooRecent: readonly string[] = [],
): string {
  const everyoneCount = ctx.people.length;
  const count = (n: number) => `${n} ${n === 1 ? "person" : "people"}`;
  const lunchNamesFor = (day: Day) => {
    const ids = lunchEaters(ctx, attendance, day);
    return ctx.people.filter((p) => ids.includes(p.id)).map((p) => p.name);
  };
  const lunchByDay = DAYS.map((day) => lunchNamesFor(day));
  const sameEveryDay = lunchByDay.every((names) => names.join("|") === lunchByDay[0].join("|"));
  const describeLunch = (names: string[]) =>
    names.length > 0 ? `${joinNames(names)} (${count(names.length)})` : "nobody is home";
  const lunches = everyoneCount === 0
    ? "Lunches (every day): the household. No people are listed."
    : sameEveryDay
    ? `Lunches (every day): ${describeLunch(lunchByDay[0])}`
    : `Lunch attendance:\n${DAYS.map((day, i) =>
        lunchByDay[i].length > 0
          ? `${DAY_NAMES[day]} lunch: ${describeLunch(lunchByDay[i])}`
          : `${DAY_NAMES[day]} lunch: nobody is home, no meal`,
      ).join("\n")}`;

  const dinners = DAYS.map((day) => {
    const names = ctx.people.filter((p) => attendance[day]?.includes(p.id)).map((p) => p.name);
    if (everyoneCount === 0) return `${DAY_NAMES[day]} dinner: the household`;
    if (names.length === 0) {
      return `${DAY_NAMES[day]} dinner: nobody is home, no meal`;
    }
    const only = names.length < everyoneCount ? " only" : "";
    return `${DAY_NAMES[day]} dinner: ${joinNames(names)}${only} (${names.length} ${names.length === 1 ? "person" : "people"})`;
  }).join("\n");

  const forbidden = describeDislikesBySlot(dislikesBySlot(ctx, attendance));
  const week = planPairs(ctx, attendance);
  const batch = describePairs(week);

  const recent = [...new Set(recentPlans.flatMap((meals) => Object.values(meals)))].filter((m) => m !== NO_MEAL);
  const variety =
    recent.length === 0
      ? "There are no previous accepted plans yet."
      : `For variety, avoid repeating these dishes from the last ${recentPlans.length} accepted plan(s):\n${recent.map((m) => `- ${m}`).join("\n")}`;

  return `Create the lunch and dinner plan for the week starting Monday ${weekStart}.

${lunches}

Dinner attendance:
${dinners}

${batch}

${describeMix(parseMix(attendance.mix))}
${describeShortlist(ctx, parseMix(attendance.mix), random, tooRecent)}
${describeWeekGoal(parseGoal(attendance.goal), parseExercise(attendance.exercise))}
${describeKitchen(kitchen, ctx.recipes, dishCount(week))}${forbidden ? `\n${forbidden}\n` : ""}
${variety}
${describeTooRecent(tooRecent)}
${PREVIOUS_REPORT}

Return the JSON now.`;
}

/**
 * Sort the ingredients to use up: what each can be in a dish (the centre, an
 * addition, a sauce) and whether it is fresh. One short call. If it fails, the
 * ingredients are passed on unsorted and the planner decides.
 */
export async function sortKitchen(items: readonly string[]): Promise<KitchenItem[]> {
  if (items.length === 0) return [];
  try {
    return cleanSorted(parseJsonReply(await callModel(SORT_PROMPT, buildSortMessage(items))), items);
  } catch (error) {
    if (!(error instanceof AiError)) throw error;
    return cleanSorted(null, items);
  }
}

export async function generatePlan(weekStart: string, attendance: Attendance, useUp: readonly string[] = []): Promise<PlanAttempt> {
  const ctx = loadContext();
  const kitchen = await sortKitchen(useUp);
  const system = buildSystemPrompt(ctx);
  const recent = lastAcceptedPlans(3).map((p) => p.meals);
  const tooRecent = dishesTooRecent(weekStart);
  let user = buildGenerateMessage(ctx, weekStart, attendance, recent, Math.random, kitchen, tooRecent);
  const rejected = [...new Set(rejectedPlansForWeek(weekStart).flatMap((p) => Object.values(p.meals)))].filter(
    (m) => m !== NO_MEAL,
  );
  if (rejected.length > 0) {
    user = user.replace(
      /\n\nReturn the JSON now\.$/,
      `\n\nThe household REJECTED an earlier plan for this week. Do not suggest any of its dishes again, and make this plan clearly different:\n${rejected.map((m) => `- ${m}`).join("\n")}\n\nReturn the JSON now.`,
    );
  }
  const week = planPairs(ctx, attendance);
  // Meals nobody is home for are always the dash, whatever the model wrote.
  const blankEmpty = (candidate: unknown): unknown => {
    if (typeof candidate !== "object" || candidate === null) return candidate;
    const fixed = { ...(candidate as Record<string, unknown>) };
    for (const slot of week.empty) fixed[slot] = NO_MEAL;
    return fixed;
  };
  const mustUse = mustUseAll(kitchen.length, dishCount(week)) ? kitchen.map((item) => item.name) : [];
  const attempt = await requestPlan(system, user, dislikesBySlot(ctx, attendance, week.pairs), week.pairs, blankEmpty, () => true, neverAgain(ctx.ratings ?? {}), tooRecent, mustUse, ctx.recipes);
  return { ...attempt, kitchen: kitchenUse(attempt.kitchenReport, attempt.meals, kitchen), previousSlots: previousSlots(attempt.previousReport, attempt.meals, ctx) };
}

// ---------------------------------------------------------------------------
// 6.3 Feedback, step A: interpret
// ---------------------------------------------------------------------------

export interface Interpretation {
  /** Slots the user referred to directly. */
  requested_slots: SlotKey[];
  /** requested_slots plus the meals that currently share a dish with them. */
  slots_to_change: SlotKey[];
  /** Permanent "hard no" items: saved and never suggested again. */
  new_dislikes: Array<{ person: string | null; item: string; kind: DislikeKind; reason: string | null }>;
  /** Items to avoid in this plan only. Never saved. */
  this_week_only: Array<{ person: string | null; item: string; kind: DislikeKind }>;
  /** Dishes the user wrote out in full for a meal. Used word for word; the planner does not write them. */
  replacements: Array<{ slot: SlotKey; text: string }>;
  other_constraints: string;
  /** Key words of what is wanted this week ("lighter", "fish", "quick"). Never saved for good. */
  this_week_wants: string[];
}

export function buildInterpretPrompt(ctx: HouseholdContext): string {
  const user = ctx.people.find((p) => p.id === userPersonId());
  const userName = user?.name ?? "the user";
  const names = ctx.people.map((p) => p.name).join(", ");

  return `You interpret feedback on a weekly meal plan for one household. You do not write meals. You output JSON only.

People in the household: ${names}.
The person writing the feedback (the user) is ${userName}. "I", "me" and "my" mean ${userName}.

Slot keys: ${SLOT_KEYS.join(", ")}.

Return JSON only, no prose, no markdown fences, in exactly this shape:
{
  "requested_slots": ["tue_dinner", "wed_dinner"],
  "slots_to_change": ["mon_dinner", "tue_dinner", "wed_dinner", "thu_dinner"],
  "new_dislikes": [
    {"person": "Person2", "item": "aubergine", "kind": "ingredient", "reason": "user said Person2 doesn't like it"}
  ],
  "this_week_only": [
    {"person": "${userName}", "item": "lasagne", "kind": "recipe"}
  ],
  "replacements": [
    {"slot": "tue_dinner", "text": "Grilled chicken with roast potatoes and green beans"}
  ],
  "other_constraints": "make Friday dinner quicker to cook",
  "this_week_wants": ["quick", "fish"]
}

Rules:
- Day/meal references map to slot keys. "Tuesday and Wednesday's dinner" → tue_dinner, wed_dinner. Put the slots the user referred to in "requested_slots".
- Cook once, eat twice: some meals share one dish. The message lists which meals currently hold the same dish. By default, changing one of them changes its partner too, so "slots_to_change" is "requested_slots" plus their partners. Never add a slot marked "${NO_MEAL}" (nobody home).
- If the feedback asks to change a dish in the current plan by name rather than by day ("change the curry"), the requested slots are the ones containing it. The same goes for a "this_week_only" item.
- For a permanent dislike ("new_dislikes"), do NOT list the slots that contain it. The app works out which meals must change, because a person's dislike only matters in the meals that person eats. List slots only if the user also asked for specific meals to change.
- If the user asks for a different kind of meal in a slot (e.g. "make Friday dinner quicker"), that slot is requested and the wish goes in "other_constraints".
- There are two kinds of "no", and telling them apart matters:
  - PERMANENT ("new_dislikes"): the user states a lasting dislike or a standing ban. Typical wording: "doesn't like", "don't like <ingredient>", "hates", "can't stand", "is allergic to", "no more", "never", "never again", "stop suggesting". These are saved forever and never suggested again.
  - THIS WEEK ONLY ("this_week_only"): the item is unwanted for now but is not disliked. Typical wording: "this week", "not this week", "today", "for now", "not in the mood", "don't feel like", "don't fancy", "can't be bothered", "too much effort this week", "we just had it", "had it recently", "tired of it", "skip it this time". These are NOT saved.
  - If it is not clear which kind it is, choose "this_week_only". Saving a permanent dislike by mistake is worse than not saving one.
  - Never put the same item in both lists.
- Disliking a slot or a whole dish in the plan ("I don't like Tuesday's dinner", "change the curry") changes those slots but is neither kind: add nothing to either list unless a specific ingredient or dish is named as disliked in general.
- Effort, time or mood reasons ("too much work", "something quicker") are never dislikes. Put the wish in "other_constraints".
- For both lists: if a person is named, use that person's name exactly as listed above. If no person is named, attribute it to the user: "person": "${userName}".
- If the feedback is only "change it" with no reason → both lists empty.
- Every item has a "kind":
  - "ingredient": a single food that could appear in many dishes (aubergine, mushroom, prawn, coriander, blue cheese). It must never appear in any dish.
  - "recipe": a named dish or way of preparing a meal (lasagne, pad thai, fish pie, chicken curry, stuffed peppers). Only that dish is unwanted; its ingredients are fine elsewhere.
  - If the user dislikes one ingredient inside a dish ("the curry had too much coriander, I hate coriander"), that is an ingredient. If they dislike the dish as a whole ("we don't like fish pie"), that is a recipe.
- Normalise ingredients to lowercase singular nouns ("aubergines" → "aubergine"). Write recipes in lowercase as the plain dish name ("the Pad Thai" → "pad thai").
- Do not invent items that were not stated.
- "replacements": when the user WRITES OUT THE DISH they want for a meal, naming its foods ("change Tuesday dinner to grilled chicken with roast potatoes and green beans", "Friday lunch: tuna salad with potatoes and egg"), that is not a wish for you or anyone else to interpret: it is the dish. Put one entry per meal with the slot and the dish as a meal line.
  - Use ONLY the foods and words the user gave. Never add an ingredient, a side, a sauce or a cooking method they did not write, and never swap one of their foods for another, even if the dish then looks incomplete or unbalanced.
  - Tidy only the form: drop the lead-in ("change it to", "I want"), start with a capital letter, fix obvious typing slips.
  - If the user did not say which meal and some meals are ticked, the dish is for the ticked meals: one entry for each.
  - Also list those slots in "requested_slots".
  - A loose wish is NOT a replacement: "something with fish", "a curry", "something quicker", "more vegetables" name no complete dish. Those go in "other_constraints" as before, and "replacements" stays empty.
- "this_week_wants": what the user WANTS in the new dishes, as short key words: a food ("fish", "chickpeas"), a kind of dish ("soup", "traybake") or a quality ("lighter", "quick", "spicy"). One to three words each, lowercase, six at most. Only what the user asked for: never a guess, and never something they do not want (that goes in "this_week_only"). A wish stays in "other_constraints" too. [] when the user asked for nothing in particular.
- If nothing needs changing, use empty arrays. "other_constraints" is "" when there are none.`;
}

/** Add the meals that currently share a dish with any of these slots (same text). */
export function expandPairs(slots: SlotKey[], meals: Meals): SlotKey[] {
  const set = new Set<SlotKey>(slots);
  for (const slot of slots) for (const partner of sameDishPartners(meals, slot)) set.add(partner);
  return SLOT_KEYS.filter((slot) => set.has(slot));
}

/** A list of key words from the model, tidied: short, lowercase, no repeats, eight at most. */
export function keyWords(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const words = value
    .filter((entry): entry is string => typeof entry === "string")
    .map((entry) => entry.replace(/["“”{}<>`\n]/g, " ").replace(/\s+/g, " ").trim().toLowerCase().slice(0, 40).trim())
    .filter(Boolean);
  return [...new Set(words)].slice(0, 8);
}

/** Which feedback box the text came from. "auto" = decide from the wording. */
export type FeedbackKind = "auto" | "permanent" | "this_week";

const BOX_HINT: Record<FeedbackKind, string> = {
  auto: "",
  permanent: `
The user typed this in the "ALWAYS – remember" box. Every ingredient or dish named here as unwanted is a PERMANENT dislike and goes in "new_dislikes", even if it is stated very briefly (just "olives") or sounds mild. Leave "this_week_only" empty.`,
  this_week: `
The user typed this in the "THIS WEEK ONLY – do not remember" box. Nothing here is permanent, whatever the wording. Put every unwanted ingredient or dish in "this_week_only" and leave "new_dislikes" empty.`,
};

export async function interpretFeedback(
  message: string,
  currentMeals: Meals,
  kind: FeedbackKind = "auto",
  ticked: SlotKey[] = [],
): Promise<Interpretation> {
  const ctx = loadContext();
  const sharing = pairsFromMeals(currentMeals);
  const user = `Current plan:
${SLOT_KEYS.map((slot) => `${slot} (${slotLabel(slot)}): ${currentMeals[slot]}`).join("\n")}

Meals that currently share one dish: ${sharing.length > 0 ? sharing.map(([a, b]) => `${a} + ${b}`).join("; ") : "none"}.
Meals the user ticked for changing: ${ticked.length > 0 ? ticked.join(", ") : "none"}.

Feedback from the user:
"""
${message}
"""
${BOX_HINT[kind]}
Return the JSON now.`;

  const parsed = parseJsonReply(await callModel(buildInterpretPrompt(ctx), user));
  if (typeof parsed !== "object" || parsed === null) {
    throw new AiError("Could not understand the model's reading of your feedback. Please try again.");
  }
  const record = parsed as Record<string, unknown>;

  // Slots nobody is home for cannot be changed.
  const slotList = (value: unknown): SlotKey[] =>
    Array.isArray(value) ? value.filter(isSlotKey).filter((slot) => hasDish(currentMeals, slot)) : [];
  const toChange = slotList(record.slots_to_change);
  // If the model omitted requested_slots, treat everything it listed as requested.
  const requested = Array.isArray(record.requested_slots) ? slotList(record.requested_slots) : toChange;

  const dislikes: Interpretation["new_dislikes"] = [];
  if (Array.isArray(record.new_dislikes)) {
    for (const entry of record.new_dislikes) {
      if (typeof entry !== "object" || entry === null) continue;
      const d = entry as Record<string, unknown>;
      if (typeof d.item !== "string" || d.item.trim() === "") continue;
      dislikes.push({
        person: typeof d.person === "string" && d.person.trim() ? d.person.trim() : null,
        item: d.item.trim().toLowerCase(),
        kind: d.kind === "recipe" ? "recipe" : "ingredient",
        reason: typeof d.reason === "string" && d.reason.trim() ? d.reason.trim() : null,
      });
    }
  }

  const thisWeek: Interpretation["this_week_only"] = [];
  if (Array.isArray(record.this_week_only)) {
    for (const entry of record.this_week_only) {
      const d = (typeof entry === "string" ? { item: entry } : entry) as Record<string, unknown> | null;
      if (!d || typeof d.item !== "string" || d.item.trim() === "") continue;
      const item = d.item.trim().toLowerCase();
      // A permanent dislike wins if the model listed the item in both.
      if (dislikes.some((x) => x.item === item)) continue;
      thisWeek.push({
        person: typeof d.person === "string" && d.person.trim() ? d.person.trim() : null,
        item,
        kind: d.kind === "recipe" ? "recipe" : "ingredient",
      });
    }
  }

  const replacements: Interpretation["replacements"] = [];
  if (Array.isArray(record.replacements)) {
    for (const entry of record.replacements) {
      if (typeof entry !== "object" || entry === null) continue;
      const r = entry as Record<string, unknown>;
      if (!isSlotKey(r.slot) || !hasDish(currentMeals, r.slot) || typeof r.text !== "string") continue;
      const text = r.text.replace(/\s+/g, " ").trim();
      if (text === "" || text === NO_MEAL || replacements.some((x) => x.slot === r.slot)) continue;
      replacements.push({ slot: r.slot, text });
    }
  }

  return {
    requested_slots: SLOT_KEYS.filter((s) => requested.includes(s)),
    slots_to_change: expandPairs([...requested, ...toChange], currentMeals),
    new_dislikes: dislikes,
    this_week_only: thisWeek,
    replacements,
    other_constraints: typeof record.other_constraints === "string" ? record.other_constraints.trim() : "",
    this_week_wants: keyWords(record.this_week_wants),
  };
}

// ---------------------------------------------------------------------------
// 6.3 Feedback, step B: regenerate only the listed slots
// ---------------------------------------------------------------------------

/** One meal whose dish is kept while an unwanted ingredient is replaced. */
export interface SwapRequest {
  /** The ingredients to take out of the dish. */
  remove: string[];
  /** 1 for the first replacement in this dish, up to MAX_SWAPS. */
  attempt: number;
  /** Ingredients already taken out of this dish in earlier rounds. */
  tried: string[];
}

/** How the planner replaces an ingredient, and when it gives up and writes a new dish instead. */
const SWAP_RULES = `How to replace an ingredient (the slots marked KEEP THE DISH):
- Keep the dish: its name, its cooking method and every other ingredient. Change only the unwanted ingredient, and reword the line only as far as that needs.
- The replacement must be CLOSE: the same kind of food, doing the same job in the dish, with a similar texture and flavour, cooked the same way. For example, pak choi can become choy sum or spring greens; it must NOT become lettuce, which is too different. This is only an example of how close "close" means.
- The replacement must be allowed: not on the dislikes list, not something already tried in this dish, and within every rule.
- Replacement 1: use the closest allowed replacement. If nothing close exists, do not stretch: give the slot a completely new dish instead.
- Replacement 2 or 3: the closest choices are used up. If what is left is noticeably different from the original ingredient, do not stretch: give the slot a completely new dish instead.
- A completely new dish must be different from the dish it replaces and from every other dish in the plan.
Add "substituted" to the JSON beside "meals": the list of these slots where you kept the dish, leaving out any that got a completely new dish. For example "substituted": ["mon_dinner", "tue_dinner"], or [] if none.`;

export async function regeneratePlan(
  currentMeals: Meals,
  slotsToChange: SlotKey[],
  feedback: string,
  otherConstraints: string,
  attendance: Attendance,
  swaps: Partial<Record<SlotKey, SwapRequest>> = {},
  // The Monday of the plan's week, so that new dishes do not repeat the two weeks before it.
  weekStart?: string,
): Promise<PlanAttempt> {
  // Rebuilt from the database: now includes any dislikes learned in step A.
  const ctx = loadContext();
  const system = buildSystemPrompt(ctx);
  // Exactly the slots asked for: the caller decides whether partners come along.
  const change = SLOT_KEYS.filter((slot) => slotsToChange.includes(slot) && hasDish(currentMeals, slot));
  const keep = SLOT_KEYS.filter((slot) => !change.includes(slot));

  // Meals that shared a dish and are both being changed stay together and get one
  // new dish. A meal changed without its partner gets a dish of its own.
  const changedPairs = pairsFromMeals(currentMeals, (slot) => change.includes(slot));
  const keptPairs = pairsFromMeals(currentMeals, (slot) => keep.includes(slot));
  const paired = new Set(changedPairs.flat());
  const alone = change.filter((slot) => !paired.has(slot));
  const pairs = [...changedPairs, ...keptPairs];

  const bySlot = dislikesBySlot(ctx, attendance, pairs);
  const forbidden = describeDislikesBySlot(bySlot);
  // A dish that is kept with one ingredient replaced is this week's own dish, not a repeat.
  const tooRecent = weekStart ? dishesTooRecent(weekStart) : [];

  const feedbackBlock = feedback.trim()
    ? `The user gave this feedback. The new dishes must follow it:
"""
${feedback.trim()}
"""`
    : "The user gave no reason: they simply want different dishes for the meals listed below.";

  // A meal keeps its dish when an unwanted ingredient can be replaced; two meals
  // sharing a dish keep it only if both are to be treated that way.
  const swapLine = (slots: readonly SlotKey[]): string | null => {
    const wanted = slots.map((slot) => swaps[slot]);
    if (wanted.some((s) => !s)) return null;
    const all = wanted as SwapRequest[];
    const remove = [...new Set(all.flatMap((s) => s.remove))];
    const tried = [...new Set(all.flatMap((s) => s.tried))].filter((item) => !remove.includes(item));
    const attempt = Math.max(...all.map((s) => s.attempt));
    return `KEEP THE DISH and replace only: ${remove.join(", ")} (replacement ${attempt} of ${MAX_SWAPS}${
      tried.length > 0 ? `; already tried in this dish and not wanted: ${tried.join(", ")}` : ""
    })`;
  };
  const pairLines = changedPairs.map(([a, b]) => {
    const swap = swapLine([a, b]);
    return `- ${a} == ${b}: ${swap ?? "one new dish"}, the same text in both`;
  });
  const aloneLines = alone.map((slot) => {
    const swap = swapLine([slot]);
    return `- ${slot}: ${swap ? `${swap}. Different from every other slot` : "its own new dish, different from every other slot"}`;
  });
  // The household may ask for meals that are apart to become one dish ("make these two the same").
  const joinLine =
    alone.length > 1
      ? "\nException: if the feedback asks for some of these meals to be the same dish, that comes first. Give those meals one dish and write it in each of them with exactly the same text, character for character."
      : "";
  // What was asked for these meals earlier this week still holds (see SlotWishes).
  const wishLines = change.flatMap((slot) => {
    const wishes = attendance.wishes?.[slot];
    const parts = [
      wishes && wishes.want.length > 0 ? `wanted: ${wishes.want.join(", ")}` : "",
      wishes && wishes.avoid.length > 0 ? `not wanted: ${wishes.avoid.join(", ")}` : "",
    ].filter(Boolean);
    return parts.length > 0 ? [`- ${slot}: ${parts.join("; ")}`] : [];
  });
  const wishBlock =
    wishLines.length > 0
      ? `\nWishes for these meals this week, from this and earlier requests. They hold for these meals only, and the feedback above comes first if the two disagree:\n${wishLines.join("\n")}\n`
      : "";
  const anySwap = [...pairLines, ...aloneLines].some((line) => line.includes("KEEP THE DISH"));
  const grouping = [...pairLines, ...aloneLines].join("\n");

  const user = `Here is the current plan:
${JSON.stringify(currentMeals, null, 2)}

${feedbackBlock}
${otherConstraints ? `\nExtra constraints for the new dishes: ${otherConstraints}\n` : ""}${wishBlock}${forbidden ? `\n${forbidden}\n` : ""}
${describeWeekGoal(parseGoal(attendance.goal), parseExercise(attendance.exercise))}
${describeTooRecent(tooRecent)}The points about the whole week apply to the plan as it will be after the change; for the new dishes, follow the plate, the goal and the exercise guidance.

Return the full plan with ONLY these slots changed${anySwap ? "" : " to new, different dishes"}: ${change.join(", ")}.
${grouping}${joinLine}
Copy every other slot verbatim, character for character: ${keep.length > 0 ? keep.join(", ") : "(none)"}.
${
  anySwap
    ? `${SWAP_RULES}\nEvery changed slot must still follow every rule.`
    : "The new dishes must be different from the ones they replace and from the other dishes in the plan, and must still follow every rule."
}
${PREVIOUS_REPORT} Report only the slots you are changing.

Return the JSON now.`;

  // Enforce in code that unchanged slots really are unchanged.
  const pinUnchanged = (candidate: unknown): unknown => {
    if (typeof candidate !== "object" || candidate === null) return candidate;
    const fixed = { ...(candidate as Record<string, unknown>) };
    for (const slot of keep) fixed[slot] = currentMeals[slot];
    return fixed;
  };

  // Meals that are not being changed cannot be fixed here, so variety is only checked for the new dishes.
  const attempt = await requestPlan(system, user, bySlot, pairs, pinUnchanged, (slot) => change.includes(slot), neverAgain(ctx.ratings ?? {}), tooRecent, [], ctx.recipes);
  return { ...attempt, previousSlots: previousSlots(attempt.previousReport, attempt.meals, ctx, (slot) => change.includes(slot)) };
}
