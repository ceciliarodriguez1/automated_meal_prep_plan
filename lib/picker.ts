// The dish picker: the card that opens when the household asks to change the same meal a
// third time (see CHANGES_BEFORE_PICKER). They tick the main proteins they fancy, are shown
// dishes one at a time, and choose one.
//
// Everything here is temporary. Ticks and refused dishes are kept with the plan (see
// SlotWishes) only so that a refused dish is not proposed again, and they are deleted the
// moment a dish is chosen. Nothing is written to the dislikes, the ratings or any file:
// refusing a dish here does not mean the household dislikes it.
import {
  AiError,
  FAST_MODEL,
  buildSystemPrompt,
  callModel,
  describeTooRecent,
  dishesTooRecent,
  dislikesBySlot,
  eatersBySlot,
  loadContext,
  pairsFromMeals,
  parseJsonReply,
  previousSlots,
} from "./ai";
import { getPlan, updatePlanMeals } from "./db";
import { describeWeekGoal } from "./nutrition";
import { renderPlan } from "./render";
import { neverAgain } from "./rotation";
import { InputError, recordInHistory, withWishes } from "./service";
import {
  NO_MEAL,
  PICKER_BATCH,
  SLOT_KEYS,
  emptyWishes,
  hasDish,
  isSlotKey,
  parseExercise,
  parseGoal,
  sameDishPartners,
  slotLabel,
  type FeedbackResult,
  type Meals,
  type PickerOptions,
  type Plan,
  type SlotKey,
  type SlotWishes,
} from "./types";
import { GLUTEN_NOTE, mentions, needsGlutenNote, neverAgainFailures, normalise, repeatFailures, validatePlan, varietyFailures } from "./validate";

/** A box on the reverse side of the card. It is left out when someone eating the meal dislikes one of `not`. */
interface Option {
  name: string;
  not: string[];
}

/** The main proteins offered. Ten at most are shown. */
export const PROTEINS: readonly Option[] = [
  { name: "Chicken", not: ["chicken", "poultry", "meat"] },
  { name: "Beef", not: ["beef", "red meat", "meat"] },
  { name: "Pork", not: ["pork", "red meat", "meat"] },
  { name: "Lamb", not: ["lamb", "red meat", "meat"] },
  { name: "White fish", not: ["fish", "white fish"] },
  { name: "Salmon or oily fish", not: ["fish", "oily fish", "salmon"] },
  { name: "Prawns", not: ["prawn", "seafood", "shellfish"] },
  { name: "Eggs", not: ["egg"] },
  { name: "Beans, lentils or chickpeas", not: ["pulses", "legumes"] },
  { name: "Tofu", not: ["tofu", "soya", "soy"] },
];

/** The kinds of dish offered when the proteins were not enough to choose. */
export const MEAL_TYPES: readonly Option[] = [
  { name: "Chilli or stew", not: [] },
  { name: "Curry", not: ["curry"] },
  { name: "Traybake", not: ["traybake"] },
  { name: "Frittata or tortilla", not: ["egg"] },
  { name: "Stir-fry", not: ["stir-fry", "stir fry"] },
  { name: "Salad or bowl", not: [] },
  { name: "Soup", not: ["soup"] },
  { name: "Rice dish", not: ["rice"] },
  { name: "Tacos or wraps", not: [] },
  { name: "Roast", not: ["roast"] },
];

/** The longest dish line taken from the planner, and the most refused dishes remembered for one meal. */
const MAX_DISH_LENGTH = 200;
const MAX_REFUSED = 60;

const same = (a: string, b: string) => normalise(a) === normalise(b);

/** The plan, the meal asked about and the meals that share its dish. */
function open(planId: number, slotInput: unknown): { plan: Plan; slot: SlotKey; slots: SlotKey[] } {
  const plan = getPlan(planId);
  if (!plan) throw new InputError("Plan not found.");
  if (!isSlotKey(slotInput) || !hasDish(plan.meals, slotInput)) throw new InputError("That meal cannot be changed.");
  const partners = sameDishPartners(plan.meals, slotInput);
  return { plan, slot: slotInput, slots: SLOT_KEYS.filter((s) => s === slotInput || partners.includes(s)) };
}

/** The foods and dishes that must not be in a dish for these meals: the dislikes of everyone who eats it. */
function forbiddenFor(plan: Plan, slots: readonly SlotKey[]): string[] {
  const bySlot = dislikesBySlot(loadContext(), plan.attendance, pairsFromMeals(plan.meals));
  return [...new Set(slots.flatMap((slot) => bySlot[slot].map((d) => d.item)))];
}

/** The boxes that may be shown: not disliked by an eater, and not ruled out for this week. */
function allowed(options: readonly Option[], forbidden: readonly string[], avoid: readonly string[]): string[] {
  return options
    .filter((option) => !option.not.some((word) => forbidden.some((item) => same(item, word))))
    .filter((option) => !avoid.some((word) => mentions(option.name, word) || option.not.some((not) => same(not, word))))
    .map((option) => option.name);
}

export function pickerOptions(planId: number, slotInput: unknown): PickerOptions {
  const { plan, slot, slots } = open(planId, slotInput);
  const wishes = plan.attendance.wishes?.[slot] ?? emptyWishes();
  const forbidden = forbiddenFor(plan, slots);
  const proteins = allowed(PROTEINS, forbidden, wishes.avoid);
  const types = allowed(MEAL_TYPES, forbidden, wishes.avoid);
  return {
    slot,
    slots,
    dish: plan.meals[slot],
    proteins,
    types,
    ticked: { proteins: wishes.proteins.filter((p) => proteins.includes(p)), types: wishes.types.filter((t) => types.includes(t)) },
  };
}

/** A list of short texts from the page, tidied. */
function texts(value: unknown, most: number): string[] {
  if (!Array.isArray(value)) return [];
  const out = value
    .filter((entry): entry is string => typeof entry === "string")
    .map((entry) => entry.replace(/\s+/g, " ").trim().slice(0, MAX_DISH_LENGTH))
    .filter((entry) => entry !== "" && entry !== NO_MEAL);
  return [...new Set(out)].slice(-most);
}

/** Keep, for this week only, what the card has learned about these meals. */
function remember(plan: Plan, slots: readonly SlotKey[], change: (before: SlotWishes) => SlotWishes): Plan {
  const wishes = { ...(plan.attendance.wishes ?? {}) };
  for (const slot of slots) wishes[slot] = change(wishes[slot] ?? emptyWishes());
  return updatePlanMeals(plan.id, plan.meals, withWishes(plan.attendance, wishes));
}

const addRefused = (before: SlotWishes, refused: readonly string[]): string[] =>
  [...before.refused, ...refused.filter((dish) => !before.refused.some((known) => same(known, dish)))].slice(-MAX_REFUSED);

export const PICKER_PROMPT_NOTE = `This request is different from a plan. Do NOT return a plan and do NOT use the output contract above.`;

/** The request for one batch of dishes for one meal. */
export function buildProposeMessage(plan: Plan, slots: readonly SlotKey[], wishes: SlotWishes, forbidden: readonly string[]): string {
  const ctx = loadContext();
  const eaters = eatersBySlot(ctx, plan.attendance, pairsFromMeals(plan.meals))[slots[0]];
  const names = ctx.people.filter((person) => eaters.includes(person.id)).map((person) => person.name);
  const current = plan.meals[slots[0]];
  const others = [...new Set(SLOT_KEYS.filter((slot) => !slots.includes(slot) && hasDish(plan.meals, slot)).map((slot) => plan.meals[slot]))];
  const list = (items: readonly string[]) => items.map((item) => `- ${item}`).join("\n");
  const refused = [current, ...wishes.refused.filter((dish) => !same(dish, current))];
  return `${PICKER_PROMPT_NOTE}

The household cannot settle on a dish for ${slots.map(slotLabel).join(" and ")}${slots.length > 1 ? " (one dish, cooked once and eaten at both)" : ""}. Propose ${PICKER_BATCH} dishes for them to choose from. They will look at them one at a time.
${names.length > 0 ? `Eating it: ${names.join(", ")} (${names.length} ${names.length === 1 ? "person" : "people"}).\n` : ""}
What they ticked:
- Main protein: ${wishes.proteins.length > 0 ? `${wishes.proteins.join("; ")}. The main protein of EVERY dish must be one of these${wishes.proteins.length > 1 ? ", and the dishes must be spread over all of them" : ""}.` : "no preference."}
- Kind of dish: ${wishes.types.length > 0 ? `${wishes.types.join("; ")}. EVERY dish must be one of these kinds${wishes.types.length > 1 ? ", spread over all of them" : ""}.` : "no preference. Make the dishes different kinds (a traybake, a stew, a salad, a curry and so on)."}
${wishes.want.length > 0 ? `\nWanted for this meal this week: ${wishes.want.join(", ")}.` : ""}${wishes.avoid.length > 0 ? `\nNot wanted for this meal this week: ${wishes.avoid.join(", ")}.` : ""}
${forbidden.length > 0 ? `\nForbidden in this meal (dislikes of the people eating it): ${[...forbidden].sort().join(", ")}.\n` : ""}
Already refused for this meal. Do not propose these, or a dish that is nearly the same as one of them:
${list(refused)}

The other dishes of this week. Each dish you propose must be different from all of them and must not share most of its ingredients with any of them:
${others.length > 0 ? list(others) : "(none)"}

${describeWeekGoal(parseGoal(plan.attendance.goal), parseExercise(plan.attendance.exercise))}
${describeTooRecent(dishesTooRecent(plan.week_start))}
Every dish follows every rule, the dislikes and the meal text format above: one short line with the dish, its two or three main vegetables and the carbohydrate, and the gluten note ${GLUTEN_NOTE} where the rules ask for it. The ${PICKER_BATCH} dishes must be clearly different from each other. Dishes the household has cooked before and rated well are welcome; a dish rated 1 star is not.

Respond with JSON only, no prose, no markdown fences, exactly this shape:
{"dishes": ["Dish one with its vegetables and carbohydrate", "Dish two with its vegetables and carbohydrate"]}

Return the JSON now.`;
}

/**
 * The planner's dishes, checked in code. A dish is dropped when it is not a usable line, was
 * refused, is in the plan already, comes twice, or fails a hard check for these meals (a
 * dislike, the gluten note, a 1-star dish, a dish of the last two weeks, too like another dish).
 */
export function cleanProposals(reply: unknown, plan: Plan, slots: readonly SlotKey[], refused: readonly string[]): string[] {
  const entries = typeof reply === "object" && reply !== null && Array.isArray((reply as { dishes?: unknown }).dishes) ? (reply as { dishes: unknown[] }).dishes : [];
  const ctx = loadContext();
  const scope = dislikesBySlot(ctx, plan.attendance, pairsFromMeals(plan.meals));
  const banned = neverAgain(ctx.ratings ?? {});
  const tooRecent = dishesTooRecent(plan.week_start);
  const inPlan = SLOT_KEYS.filter((slot) => hasDish(plan.meals, slot)).map((slot) => plan.meals[slot]);
  const concerns = (slot: SlotKey) => slots.includes(slot);
  const out: string[] = [];
  for (const entry of entries) {
    if (typeof entry !== "string") continue;
    const dish = entry.replace(/\s+/g, " ").trim();
    if (dish === "" || dish === NO_MEAL || dish.length > MAX_DISH_LENGTH) continue;
    if ([...refused, ...inPlan, ...out].some((known) => same(known, dish))) continue;
    const meals: Meals = { ...plan.meals };
    for (const slot of slots) meals[slot] = dish;
    const failures = [
      ...validatePlan(meals, scope, [], needsGlutenNote(ctx.rules)).filter((failure) => slots.some((slot) => failure.includes(`${slot} (`))),
      ...varietyFailures(meals, concerns),
      ...neverAgainFailures(meals, banned, concerns),
      ...repeatFailures(meals, tooRecent, concerns),
    ];
    if (failures.length === 0) out.push(dish);
    if (out.length === PICKER_BATCH) break;
  }
  return out;
}

/**
 * One batch of dishes for the card: one planner call. The ticks and the dishes refused so far
 * are kept with the plan first, so that they hold if the page is closed and opened again.
 */
export async function proposeDishes(planId: number, slotInput: unknown, input: { proteins?: unknown; types?: unknown; refused?: unknown } = {}): Promise<{ dishes: string[] }> {
  const { plan, slot, slots } = open(planId, slotInput);
  const options = pickerOptions(planId, slot);
  const proteins = texts(input.proteins, 10).filter((p) => options.proteins.includes(p));
  const types = texts(input.types, 10).filter((t) => options.types.includes(t));
  if (proteins.length === 0 && types.length === 0) throw new InputError("Tick at least one box first.");
  const updated = remember(plan, slots, (before) => ({ ...before, proteins, types, refused: addRefused(before, texts(input.refused, MAX_REFUSED)) }));
  const wishes = updated.attendance.wishes?.[slot] ?? emptyWishes();

  const message = buildProposeMessage(updated, slots, wishes, forbiddenFor(updated, slots));
  // The household is waiting at the card, so this call is made quick: without the recipe names
  // (most of the prompt), with low effort and on the fast model. About 3.5 seconds, against about 16.
  const system = buildSystemPrompt(loadContext(), { listRecipes: false });
  const dishes = cleanProposals(parseJsonReply(await callModel(system, message, "low", FAST_MODEL)), updated, slots, wishes.refused);
  if (dishes.length === 0) throw new AiError("The planner found no dish that fits those boxes. Tick different ones and try again.");
  return { dishes };
}

/**
 * The household chose a dish: it goes into the meal and into the meals that share its dish.
 * Everything temporary about those meals is deleted with it (wishes, ticks, refused dishes, the
 * count of changes), and so are the ingredient replacements tried in the old dish.
 */
export function chooseDish(planId: number, slotInput: unknown, textInput: unknown): FeedbackResult {
  const { plan, slots } = open(planId, slotInput);
  const text = typeof textInput === "string" ? textInput.replace(/\s+/g, " ").trim() : "";
  if (text === "" || text === NO_MEAL || text.length > MAX_DISH_LENGTH) throw new InputError("That dish cannot be used.");

  const meals: Meals = { ...plan.meals };
  for (const slot of slots) meals[slot] = text;
  const changed = slots.filter((slot) => plan.meals[slot] !== text);

  const { swaps: allSwaps, manual: allManual, ...rest } = plan.attendance;
  const swaps = Object.fromEntries(Object.entries(allSwaps ?? {}).filter(([slot]) => !slots.includes(slot as SlotKey)));
  const manual = (allManual ?? []).filter((slot) => !slots.includes(slot));
  const wishes = { ...(plan.attendance.wishes ?? {}) };
  for (const slot of slots) delete wishes[slot];
  const attendance = withWishes({ ...rest, ...(Object.keys(swaps).length > 0 ? { swaps } : {}), ...(manual.length > 0 ? { manual } : {}) }, wishes);
  // Previous meal or new: decided from the dish itself, as the planner gave no report here.
  if (plan.attendance.previous !== undefined) {
    const kept = plan.attendance.previous.filter((dish) => SLOT_KEYS.some((slot) => !slots.includes(slot) && meals[slot] === dish));
    const isPrevious = previousSlots(null, meals, loadContext(), (slot) => slots.includes(slot)).length > 0;
    attendance.previous = [...new Set([...kept, ...(isPrevious ? [text] : [])])];
  }

  const updated = updatePlanMeals(plan.id, meals, attendance);
  const notes: string[] = [];
  if (updated.status === "accepted" && changed.length > 0) notes.push(recordInHistory(updated));
  return { plan: updated, text: renderPlan(updated.meals), failures: [], warnings: [], changed_slots: changed, learned: [], this_week_only: [], notes };
}

/** The card was closed without a choice: the dishes refused in it are kept, for this week only. */
export function closePicker(planId: number, slotInput: unknown, refusedInput: unknown): { plan: Plan } {
  const { plan, slots } = open(planId, slotInput);
  const refused = texts(refusedInput, MAX_REFUSED);
  if (refused.length === 0) return { plan };
  return { plan: remember(plan, slots, (before) => ({ ...before, refused: addRefused(before, refused) })) };
}
