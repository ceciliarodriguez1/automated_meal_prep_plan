// Orchestration used by the route handlers: AI calls + validation + persistence.
import { parseKitchen } from "./kitchen";
import {
  dislikesBySlot,
  pairsFromMeals,
  expandPairs,
  generatePlan,
  interpretFeedback,
  loadContext,
  regeneratePlan,
  type Interpretation,
  type PlanAttempt,
  type SwapRequest,
} from "./ai";
import {
  acceptPlan,
  addDislike,
  getPlan,
  insertPlan,
  deletePlan,
  acceptedPlansBetween,
  listPeople,
  rejectPlan,
  updatePlanMeals,
  userPersonId,
} from "./db";
import { AI_HISTORY_FILE, MANUAL_HISTORY_FILE, recordAcceptedPlan, recordManualDishes, removeRecordedPlan } from "./history";
import { renderPlan } from "./render";
import { solvePlan } from "./solve-plan";
import {
  CHANGES_BEFORE_PICKER,
  DAYS,
  MAX_SWAPS,
  NO_MEAL,
  SLOT_KEYS,
  isSlotKey,
  hasDish,
  parseExercise,
  parseGoal,
  parseMix,
  emptyWishes,
  sameDishPartners,
  slotLabel,
  type Attendance,
  type Day,
  type DislikeKind,
  type FeedbackResult,
  type LearnedDislike,
  type Meals,
  type Plan,
  type PlanResult,
  type SlotKey,
  type SlotWishes,
  type SolverPlan,
  type SwapState,
  type TemporaryAvoid,
} from "./types";
import { mentions, normalise, slotsMentioning, validatePlan, varietyFailures } from "./validate";
import { isMonday, addDays } from "./weeks";

export class InputError extends Error {}

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Validate and tidy the attendance sent by the browser. */
export function parseAttendance(input: unknown): Attendance {
  if (typeof input !== "object" || input === null) {
    throw new InputError("attendance must be an object with mon..fri arrays of person ids.");
  }
  const validIds = new Set(listPeople().map((p) => p.id));
  const record = input as Record<string, unknown>;
  const out = {} as Attendance;
  for (const day of DAYS) {
    const ids = record[day];
    if (!Array.isArray(ids)) throw new InputError(`attendance.${day} must be an array of person ids.`);
    out[day] = [...new Set(ids.map(Number))].filter((id) => validIds.has(id)).sort((a, b) => a - b);
  }
  if (typeof record.lunch === "object" && record.lunch !== null) {
    const lunchInput = record.lunch as Record<string, unknown>;
    const lunch = {} as Record<Day, number[]>;
    for (const day of DAYS) {
      const ids = lunchInput[day];
      if (!Array.isArray(ids)) throw new InputError(`attendance.lunch.${day} must be an array of person ids.`);
      lunch[day] = [...new Set(ids.map(Number))].filter((id) => validIds.has(id)).sort((a, b) => a - b);
    }
    out.lunch = lunch;
  }
  // This week's choice of where the dishes come from (kept with the plan; not a saved setting).
  if (record.mix !== undefined) out.mix = parseMix(record.mix);
  // This week's weight goal and exercise (also kept with the plan).
  if (record.goal !== undefined) out.goal = parseGoal(record.goal);
  if (record.exercise !== undefined) out.exercise = parseExercise(record.exercise);
  // The solver is off unless the switch on the Plan page was on for this request.
  if (record.solver === true) out.solver = true;
  return out;
}

/** Spec 6.2: generate, validate (with one retry), save as draft. */
/** `useUpInput` is the text of the "use up" box. It shapes this one request and is not saved anywhere. */
export async function createPlan(weekStart: unknown, attendanceInput: unknown, useUpInput?: unknown): Promise<PlanResult> {
  if (typeof weekStart !== "string" || !isMonday(weekStart)) {
    throw new InputError("week_start must be a Monday in YYYY-MM-DD format.");
  }
  const attendance = parseAttendance(attendanceInput);
  let attempt = await generatePlan(weekStart, attendance, parseKitchen(useUpInput));
  // Only with the solver switched on: work out the ingredients, set the amounts to this week's
  // energy and fat target, and send dishes that cannot reach it back at most twice (lib/solve-plan.ts).
  let nutrition: SolverPlan | undefined;
  if (attendance.solver) ({ attempt, nutrition } = await solvePlan(weekStart, attendance, attempt));
  // Which dishes are previous meals is kept by their words, so it follows a dish when meals change places.
  const previous = [...new Set(attempt.previousSlots.map((slot) => attempt.meals[slot]))];
  const plan = insertPlan(weekStart, { ...attendance, previous, ...(nutrition ? { nutrition } : {}) }, attempt.meals);
  return {
    plan,
    text: renderPlan(plan.meals),
    failures: attempt.failures,
    warnings: attempt.warnings,
    kitchen: attempt.kitchen,
  };
}

/**
 * Accept a plan and add it to the past_week_plans_AI.txt history file, so
 * future plans can learn from it. Returns a note for the UI.
 */
export function acceptAndRecord(planId: number): { plan: Plan; text: string; note: string } {
  const accepted = acceptPlan(planId);
  if (!accepted) throw new InputError("Plan not found.");
  const plan = forgetWishes(accepted);
  return { plan, text: renderPlan(plan.meals), note: recordInHistory(plan) };
}

/**
 * Delete a plan for good: it leaves the database, and if it had been accepted its week leaves
 * past_week_plans_AI.txt too, so the planner no longer counts it as a past week. (If another
 * accepted plan is left for the same week, that one is recorded in its place.) Dishes written by
 * hand that were copied to the hand-written history stay there, as nothing is ever taken out of
 * that file; star ratings belong to dishes, not to plans, and stay too.
 */
export function deleteAndForget(planId: number): { deleted: number } {
  const plan = getPlan(planId);
  if (!plan) throw new InputError("Plan not found.");
  deletePlan(planId);
  if (plan.status === "accepted") {
    try {
      removeRecordedPlan(plan.week_start);
      const left = acceptedPlansBetween(plan.week_start, addDays(plan.week_start, 7)).pop();
      if (left) recordAcceptedPlan(left.week_start, left.meals);
    } catch (error) {
      console.error(error);
    }
  }
  return { deleted: planId };
}

/**
 * Reject the whole plan. It stays in the database (marked rejected) so its
 * dishes are not suggested again for that week; if it had been accepted, its
 * week is taken out of the history file.
 */
export function rejectAndRecord(planId: number): { plan: Plan; text: string; note: string } {
  const before = getPlan(planId);
  if (!before) throw new InputError("Plan not found.");
  const plan = forgetWishes(rejectPlan(planId)!);
  let note = "Plan rejected. Generate a new plan above; these dishes will not be suggested again for this week.";
  if (before.status === "accepted") {
    try {
      removeRecordedPlan(plan.week_start);
      note += ` It was also removed from ${AI_HISTORY_FILE}.`;
    } catch (error) {
      console.error(error);
    }
  }
  return { plan, text: renderPlan(plan.meals), note };
}

export function recordInHistory(plan: Plan): string {
  let note: string;
  try {
    recordAcceptedPlan(plan.week_start, plan.meals);
    note = `Saved to ${AI_HISTORY_FILE}`;
  } catch (error) {
    console.error(error);
    return `The plan is accepted, but it could not be written to ${AI_HISTORY_FILE}. See the terminal for details.`;
  }
  // Dishes written by hand also join the hand-written list, once each.
  const own = (plan.attendance.manual ?? []).filter((slot) => hasDish(plan.meals, slot));
  if (own.length === 0) return note;
  try {
    const added = recordManualDishes(plan.week_start, own.map((slot) => ({ slot, dish: plan.meals[slot] })));
    if (added.length > 0) note += `. Your own ${added.length === 1 ? "dish was" : "dishes were"} added to ${MANUAL_HISTORY_FILE}: ${added.join("; ")}`;
  } catch (error) {
    console.error(error);
    note += `. Your own dishes could not be written to ${MANUAL_HISTORY_FILE}. See the terminal for details.`;
  }
  return note;
}

/** The longest meal line that can be written by hand. */
const MAX_MEAL_LENGTH = 200;

/** A failure of the gluten-note check, as worded in lib/validate.ts. */
const isGlutenNote = (failure: string) => failure.startsWith("Gluten note:");

/**
 * What the hard checks say about meals the user wrote themselves. Their words are
 * kept either way; this is only shown to them (a disliked food, a missing gluten note).
 */
function checkOwnWords(meals: Meals, slots: SlotKey[], attendance: Attendance): string[] {
  const scope = dislikesBySlot(loadContext(), attendance, pairsFromMeals(meals));
  return [
    // No gluten-note reminder: someone who writes "pasta" themselves knows which pasta to buy.
    ...validatePlan(meals, scope, []).filter((failure) => !isGlutenNote(failure) && slots.some((slot) => failure.includes(`${slot} (`))),
    ...varietyFailures(meals, (slot) => slots.includes(slot)),
  ];
}

/** What is kept with the plan after some meals were written by hand or given a new dish by the planner. */
function withOwnMeals(attendance: Attendance, own: SlotKey[], swaps: Partial<Record<SlotKey, SwapState>>): Attendance {
  const { swaps: _swaps, manual: _manual, ...rest } = attendance;
  void _swaps;
  void _manual;
  const next = rest as Attendance;
  if (Object.keys(swaps).length > 0) next.swaps = swaps;
  if (own.length > 0) next.manual = SLOT_KEYS.filter((slot) => own.includes(slot));
  return next;
}

type Wishes = Partial<Record<SlotKey, SlotWishes>>;

/** The plan's attendance with these wishes. A meal with nothing to remember is left out, and so is an empty list. */
export function withWishes(attendance: Attendance, wishes: Wishes): Attendance {
  const { wishes: _wishes, ...rest } = attendance;
  void _wishes;
  const next = rest as Attendance;
  const kept: Wishes = {};
  for (const slot of SLOT_KEYS) {
    const w = wishes[slot];
    if (w && (w.changes > 0 || w.want.length + w.avoid.length + w.refused.length + w.proteins.length + w.types.length > 0)) kept[slot] = w;
  }
  if (Object.keys(kept).length > 0) next.wishes = kept;
  return next;
}

/** Accepting or rejecting a plan ends the week's choosing: everything temporary about its meals goes. */
function forgetWishes(plan: Plan): Plan {
  return plan.attendance.wishes ? updatePlanMeals(plan.id, plan.meals, withWishes(plan.attendance, {})) : plan;
}

/** Two lists of key words as one, without repeats; the newest are kept when there are too many. */
const mergeWords = (before: readonly string[], added: readonly string[], most = 12): string[] => [...new Set([...before, ...added])].slice(-most);

/**
 * Write a meal by hand. The text is saved exactly as given (spaces tidied); the
 * planner is not involved. `also` are other meals to give the same dish, normally
 * the meal that shares it (cook once, eat twice).
 */
export function editMeal(planId: number, slotInput: unknown, textInput: unknown, alsoInput: unknown = []): FeedbackResult {
  const plan = getPlan(planId);
  if (!plan) throw new InputError("Plan not found.");
  if (!isSlotKey(slotInput) || !hasDish(plan.meals, slotInput)) throw new InputError("That meal cannot be edited.");
  const text = typeof textInput === "string" ? textInput.replace(/\s+/g, " ").trim() : "";
  if (text === "" || text === NO_MEAL) throw new InputError("Write the dish first.");
  if (text.length > MAX_MEAL_LENGTH) throw new InputError(`Keep the dish under ${MAX_MEAL_LENGTH} characters.`);
  const also = Array.isArray(alsoInput) ? alsoInput.filter(isSlotKey).filter((slot) => hasDish(plan.meals, slot)) : [];
  const slots = SLOT_KEYS.filter((slot) => slot === slotInput || also.includes(slot));

  const meals: Meals = { ...plan.meals };
  for (const slot of slots) meals[slot] = text;
  const changed = slots.filter((slot) => plan.meals[slot] !== text);
  // A hand-written dish starts again: any ingredient replacements tried in the old dish are forgotten.
  const swaps = { ...(plan.attendance.swaps ?? {}) };
  for (const slot of slots) delete swaps[slot];
  const own = [...(plan.attendance.manual ?? []), ...slots];
  // And so is everything temporary about the meal: the household has now said what it is.
  const wishes = { ...(plan.attendance.wishes ?? {}) };
  for (const slot of slots) delete wishes[slot];
  const updated = updatePlanMeals(plan.id, meals, withWishes(withOwnMeals(plan.attendance, own, swaps), wishes));

  const notes: string[] = [];
  if (updated.status === "accepted" && changed.length > 0) notes.push(recordInHistory(updated));
  return {
    plan: updated,
    text: renderPlan(updated.meals),
    failures: [],
    warnings: checkOwnWords(updated.meals, slots, updated.attendance),
    changed_slots: changed,
    learned: [],
    this_week_only: [],
    notes,
  };
}

/**
 * Two meals change places (one box was dragged onto the other). The dishes are
 * kept word for word, and each takes its "Edited" mark and its count of ingredient
 * replacements with it. The planner is not involved. Only meals with a dish can be
 * moved: a dish is never put where nobody is home.
 */
export function swapMeals(planId: number, aInput: unknown, bInput: unknown): FeedbackResult {
  const plan = getPlan(planId);
  if (!plan) throw new InputError("Plan not found.");
  if (!isSlotKey(aInput) || !isSlotKey(bInput) || aInput === bInput || !hasDish(plan.meals, aInput) || !hasDish(plan.meals, bInput)) {
    throw new InputError("Those two meals cannot be swapped.");
  }
  const a = aInput;
  const b = bInput;
  const other = (slot: SlotKey): SlotKey => (slot === a ? b : slot === b ? a : slot);
  const same = plan.meals[a] === plan.meals[b];

  const meals: Meals = { ...plan.meals, [a]: plan.meals[b], [b]: plan.meals[a] };
  const swaps: Partial<Record<SlotKey, SwapState>> = {};
  for (const slot of SLOT_KEYS) {
    const state = plan.attendance.swaps?.[slot];
    if (state) swaps[other(slot)] = state;
  }
  const own = (plan.attendance.manual ?? []).map(other);
  // This week's wishes are about the dish's place in the week as the household sees it: they go with the dish.
  const wishes: Wishes = {};
  for (const slot of SLOT_KEYS) {
    const w = plan.attendance.wishes?.[slot];
    if (w) wishes[other(slot)] = w;
  }
  const updated = same ? plan : updatePlanMeals(plan.id, meals, withWishes(withOwnMeals(plan.attendance, own, swaps), wishes));

  const notes = same ? [] : [`${slotLabel(a)} and ${slotLabel(b)} changed places.`];
  if (updated.status === "accepted" && !same) notes.push(recordInHistory(updated));
  // Each dish now has different people eating it: say so if it holds something one of them dislikes.
  const scope = dislikesBySlot(loadContext(), updated.attendance, pairsFromMeals(updated.meals));
  const warnings = same
    ? []
    : validatePlan(updated.meals, scope, []).filter((failure) => !isGlutenNote(failure) && [a, b].some((slot) => failure.includes(`${slot} (`)));
  return {
    plan: updated,
    text: renderPlan(updated.meals),
    failures: [],
    warnings,
    changed_slots: [],
    learned: [],
    this_week_only: [],
    notes,
  };
}

/** Spec 6.3: interpret → save dislikes → regenerate only the affected slots. */
export async function applyFeedback(
  planId: number,
  messageInput: unknown,
  options: { remember?: boolean; slots?: unknown; permanent?: unknown; thisWeek?: unknown } = {},
): Promise<FeedbackResult> {
  const plan = getPlan(planId);
  if (!plan) throw new InputError("Plan not found.");
  const clean = (value: unknown) => (typeof value === "string" ? value.trim() : "");
  // Three possible sources of text:
  //  - permanentText: the "always" box. Every named item is saved.
  //  - weekText:      the "this week only" box. Nothing is saved.
  //  - autoText:      a single free-text message (API use); the wording decides,
  //                   and remember=false forces everything to this week only.
  const permanentText = clean(options.permanent);
  const weekText = clean(options.thisWeek);
  const autoText = clean(messageInput);
  const message = [
    permanentText && `Always: ${permanentText}`,
    weekText && `This week only: ${weekText}`,
    autoText,
  ]
    .filter(Boolean)
    .join("\n");
  // Meals the user ticked. When given, EXACTLY these are regenerated: the page ticks a
  // meal's partner for you, and unticking it means "change just this one".
  const selected: SlotKey[] = Array.isArray(options.slots)
    ? SLOT_KEYS.filter(
        (slot) => hasDish(plan.meals, slot) && (options.slots as unknown[]).some((s) => isSlotKey(s) && s === slot),
      )
    : [];
  if (!message && selected.length === 0) {
    throw new InputError("Tick the meals you want changed, or write some feedback first.");
  }

  // Step A: interpret (skipped when meals were ticked with no comment).
  const [fromPermanent, fromWeek, fromAuto] = await Promise.all([
    permanentText ? interpretFeedback(permanentText, plan.meals, "permanent", selected) : null,
    weekText ? interpretFeedback(weekText, plan.meals, "this_week", selected) : null,
    autoText ? interpretFeedback(autoText, plan.meals, "auto", selected) : null,
  ]);
  const autoPermanent = options.remember !== false;
  const interpretation: Interpretation = {
    requested_slots: [],
    slots_to_change: [],
    new_dislikes: [],
    this_week_only: [],
    replacements: [],
    other_constraints: "",
    this_week_wants: [],
  };
  const merge = (part: Interpretation | null, force: "permanent" | "this_week" | null) => {
    if (!part) return;
    interpretation.requested_slots.push(...part.requested_slots);
    interpretation.slots_to_change.push(...part.slots_to_change);
    interpretation.replacements.push(...part.replacements);
    interpretation.other_constraints = [interpretation.other_constraints, part.other_constraints]
      .filter(Boolean)
      .join(" ");
    // What is wanted is only ever for this week; the "always" box is for what is never wanted.
    if (force !== "permanent") interpretation.this_week_wants.push(...part.this_week_wants);
    // The box the text was typed in overrides how the model read the wording.
    for (const d of part.new_dislikes) {
      if (force === "this_week") interpretation.this_week_only.push({ person: d.person, item: d.item, kind: d.kind });
      else interpretation.new_dislikes.push(d);
    }
    for (const t of part.this_week_only) {
      if (force === "permanent") {
        interpretation.new_dislikes.push({
          person: t.person,
          item: t.item,
          kind: t.kind,
          reason: "typed in the 'always' feedback box",
        });
      } else interpretation.this_week_only.push(t);
    }
  };
  merge(fromPermanent, "permanent");
  merge(fromWeek, "this_week");
  merge(fromAuto, autoPermanent ? null : "this_week");
  // Saved beats temporary if the same item ended up in both lists.
  interpretation.this_week_only = interpretation.this_week_only.filter(
    (t, i, all) =>
      !interpretation.new_dislikes.some((d) => d.item === t.item) && all.findIndex((x) => x.item === t.item) === i,
  );

  const people = listPeople();
  const fallbackUser = people.find((p) => p.id === userPersonId()) ?? null;
  const resolveOwner = (person: string | null): { id: number | null; name: string } => {
    const named = person ? people.find((p) => p.name.toLowerCase() === person.toLowerCase()) : null;
    if (named) return { id: named.id, name: named.name };
    if (person && /^(household|everyone|everybody|all)$/i.test(person)) return { id: null, name: "The household" };
    // No (known) person named → the user.
    return { id: fallbackUser?.id ?? null, name: fallbackUser?.name ?? "The household" };
  };

  // Permanent "hard no" items are saved (skipping exact duplicates for the same
  // person). Everything else is avoided in this plan only and never saved.
  const learned: LearnedDislike[] = [];
  const thisWeekOnly: TemporaryAvoid[] = [];
  const permanentItems: string[] = [];
  const temporaryItems: string[] = [];
  const temporary = (person: string | null, item: string, kind: DislikeKind) => {
    const owner = resolveOwner(person);
    temporaryItems.push(item);
    thisWeekOnly.push({ person_id: owner.id, kind, item, text: `This week only: no ${item} (not remembered)` });
  };

  for (const d of interpretation.new_dislikes) {
    permanentItems.push(d.item);
    const owner = resolveOwner(d.person);
    const id = addDislike({ person_id: owner.id, item: d.item, kind: d.kind, reason: d.reason, source: "feedback" });
    if (id !== null) {
      const what = d.kind === "recipe" ? `the recipe "${d.item}"` : d.item;
      learned.push({ id, text: `Learned: ${owner.name} ${owner.id === null ? "dislike" : "dislikes"} ${what}` });
    }
  }
  for (const t of interpretation.this_week_only) temporary(t.person, t.item, t.kind);

  // A meal that now breaks a permanent dislike must change, even if the user
  // did not name or tick it. A dislike only counts in meals its owner eats
  // (or shares a dish with).
  const applicable = dislikesBySlot(loadContext(), plan.attendance, pairsFromMeals(plan.meals));
  const mustChange = SLOT_KEYS.filter((slot) =>
    permanentItems.some(
      (item) => mentions(plan.meals[slot], item) && applicable[slot].some((d) => d.item === item),
    ),
  );

  const notes: string[] = [];
  if (permanentText && fromPermanent && fromPermanent.new_dislikes.length + fromPermanent.this_week_only.length === 0) {
    notes.push(
      "Nothing was saved from the \"always\" box: it did not name a food or dish to avoid. It was still used for this plan.",
    );
  } else if (permanentText && learned.length === 0) {
    notes.push("Nothing new was saved: that is already on the dislikes list.");
  }

  let slotsToChange: SlotKey[];
  if (selected.length > 0) {
    // The user chose the meals: change exactly those (plus anything a new dislike forces).
    slotsToChange = SLOT_KEYS.filter((slot) => selected.includes(slot) || mustChange.includes(slot));
    for (const slot of mustChange) {
      if (!selected.includes(slot)) {
        notes.push(`${capitalise(slotLabel(slot))} also changed because it contains something just added to the dislikes list`);
      }
    }
  } else {
    // No meals ticked: the feedback text decides, and a meal brings along the
    // meal it shares a dish with (cook once, eat twice).
    const direct = [
      ...new Set([
        ...interpretation.requested_slots,
        ...mustChange,
        ...slotsMentioning(plan.meals, temporaryItems),
      ]),
    ].filter((slot) => hasDish(plan.meals, slot));
    slotsToChange = expandPairs([...direct, ...interpretation.slots_to_change], plan.meals);
    for (const slot of slotsToChange) {
      if (!direct.includes(slot)) {
        notes.push(`${capitalise(slotLabel(slot))} also changed because it is the same dish`);
      }
    }
  }

  // A dish the user wrote out in full is used word for word: the planner is not
  // asked to write it, so nothing can be added to it. With no meals ticked, the
  // meal that shares the dish gets it too.
  const written: Partial<Record<SlotKey, string>> = {};
  for (const r of interpretation.replacements) {
    const targets = selected.length > 0 ? [r.slot] : [r.slot, ...sameDishPartners(plan.meals, r.slot)];
    for (const slot of targets) written[slot] ??= r.text;
  }
  const writtenSlots = SLOT_KEYS.filter((slot) => written[slot] !== undefined);

  // This week's wishes, as key words, are kept with the meals they were given for (the ticked
  // meals) and with no other meal. They are temporary: see SlotWishes.
  const wishes: Wishes = { ...(plan.attendance.wishes ?? {}) };
  const wishedFor = selected.length > 0 ? selected : slotsToChange;
  const want = [...new Set(interpretation.this_week_wants)].filter((word) => !temporaryItems.includes(word));
  if (want.length + temporaryItems.length > 0) {
    for (const slot of wishedFor) {
      const before = wishes[slot] ?? emptyWishes();
      wishes[slot] = {
        ...before,
        // A later wish beats an earlier one that says the opposite.
        want: mergeWords(before.want.filter((word) => !temporaryItems.includes(word)), want),
        avoid: mergeWords(before.avoid.filter((word) => !want.includes(word)), temporaryItems),
      };
    }
  }
  for (const slot of writtenSlots) delete wishes[slot];
  slotsToChange = slotsToChange.filter((slot) => written[slot] === undefined);

  // A meal the household has already had changed CHANGES_BEFORE_PICKER times is not changed again
  // here: the page opens the dish picker for it, where they choose. A meal that shares its dish
  // and was ticked too goes with it. A meal that must change (a new dislike) is still changed.
  const mayPick = (slot: SlotKey) => selected.includes(slot) && !mustChange.includes(slot);
  const atLimit = slotsToChange.filter((slot) => mayPick(slot) && (wishes[slot]?.changes ?? 0) >= CHANGES_BEFORE_PICKER);
  const pick = slotsToChange.filter(
    (slot) => atLimit.includes(slot) || (mayPick(slot) && sameDishPartners(plan.meals, slot).some((partner) => atLimit.includes(partner))),
  );
  slotsToChange = slotsToChange.filter((slot) => !pick.includes(slot));
  const startMeals: Meals = { ...plan.meals, ...written };
  for (const slot of writtenSlots) notes.push(`${capitalise(slotLabel(slot))}: written as you gave it, with nothing added`);

  if (slotsToChange.length === 0 && writtenSlots.length === 0) {
    // No dish changes, but the wishes just given for the meals going to the picker are kept.
    const kept = pick.length > 0 ? updatePlanMeals(plan.id, plan.meals, withWishes(plan.attendance, wishes)) : plan;
    return {
      plan: kept,
      text: renderPlan(kept.meals),
      failures: [],
      warnings: [],
      changed_slots: [],
      learned,
      this_week_only: thisWeekOnly,
      notes: [...notes, ...(learned.length > 0 || pick.length > 0 ? [] : ["Nothing in the plan needed changing."])],
      pick,
    };
  }

  // An unwanted INGREDIENT does not throw the dish out: the dish is kept and the
  // ingredient replaced by a close one, up to MAX_SWAPS times per dish. After that,
  // or when the planner finds nothing close enough, the meal gets a new dish.
  const unwantedIngredients = [
    ...interpretation.new_dislikes.filter((d) => d.kind === "ingredient").map((d) => d.item),
    ...interpretation.this_week_only.filter((t) => t.kind === "ingredient").map((t) => t.item),
  ];
  const earlier = plan.attendance.swaps ?? {};
  const swaps: Partial<Record<SlotKey, SwapRequest>> = {};
  const usedUp: SlotKey[] = [];
  for (const slot of slotsToChange) {
    const remove = [...new Set(unwantedIngredients.filter((item) => mentions(plan.meals[slot], item)))];
    if (remove.length === 0) continue;
    const before = earlier[slot];
    if (before && before.count >= MAX_SWAPS) usedUp.push(slot);
    else swaps[slot] = { remove, attempt: (before?.count ?? 0) + 1, tried: before?.tried ?? [] };
  }

  // Step B: regenerate only those slots, following the feedback. The system
  // prompt is rebuilt and already contains any dislike learned above.
  const attempt: PlanAttempt =
    slotsToChange.length === 0
      ? {
          meals: startMeals,
          failures: [],
          warnings: checkOwnWords(startMeals, writtenSlots, plan.attendance),
          substituted: [],
          kitchen: {},
          previousSlots: [],
        }
      : await regeneratePlan(
          startMeals,
          slotsToChange,
          message,
          [
            interpretation.other_constraints,
            // Temporary items are not in the dislikes list, so state them here.
            thisWeekOnly.length > 0 ? `Do not use in the new dishes: ${thisWeekOnly.map((t) => t.item).join(", ")}.` : "",
          ]
            .filter(Boolean)
            .join(" "),
          withWishes(plan.attendance, wishes),
          swaps,
          plan.week_start,
        );

  // Meals asked to be the same dish must hold the same words to be a pair. If the
  // planner wrote one dish with a small difference (a capital, a comma, a plural),
  // the first wording is used for all of them.
  const firstWording = new Map<string, string>();
  for (const slot of slotsToChange) {
    const text = attempt.meals[slot];
    if (!hasDish(attempt.meals, slot)) continue;
    const key = normalise(text);
    const first = firstWording.get(key);
    if (first === undefined) firstWording.set(key, text);
    else if (first !== text) attempt.meals[slot] = first;
  }

  // Remember what was replaced in the dishes that were kept; a meal with a new dish starts again.
  const nextSwaps: Partial<Record<SlotKey, SwapState>> = {};
  for (const slot of SLOT_KEYS) {
    if (!slotsToChange.includes(slot)) {
      if (earlier[slot] && written[slot] === undefined) nextSwaps[slot] = earlier[slot];
      continue;
    }
    const asked = swaps[slot];
    if (usedUp.includes(slot)) {
      notes.push(`${capitalise(slotLabel(slot))}: ${MAX_SWAPS} replacements were already tried, so this is a new dish`);
    }
    if (!asked) continue;
    // If the planner did not say, assume it kept the dish, so the count still moves towards a new dish.
    const kept = attempt.substituted === null || attempt.substituted.includes(slot);
    if (kept) {
      nextSwaps[slot] = { count: asked.attempt, tried: [...new Set([...asked.tried, ...asked.remove])] };
      notes.push(`${capitalise(slotLabel(slot))}: same dish, with ${asked.remove.join(" and ")} replaced`);
    } else {
      notes.push(`${capitalise(slotLabel(slot))}: nothing close enough to ${asked.remove.join(" and ")}, so this is a new dish`);
    }
  }
  // A meal the planner rewrote is no longer the user's own words; a written-out dish is.
  const own = [...(plan.attendance.manual ?? []).filter((slot) => !slotsToChange.includes(slot)), ...writtenSlots];
  // Count the change, so that the third request for the same meal opens the dish picker.
  for (const slot of slotsToChange) {
    if (attempt.meals[slot] !== plan.meals[slot]) wishes[slot] = { ...(wishes[slot] ?? emptyWishes()), changes: (wishes[slot]?.changes ?? 0) + 1 };
  }
  const nextAttendance = withWishes(withOwnMeals(plan.attendance, own, nextSwaps), wishes);
  // Previous meal or new: a kept dish keeps its answer (also with an ingredient replaced), a new dish
  // takes the planner's. Left alone on a plan made before this was kept, where it is not known.
  if (plan.attendance.previous !== undefined) {
    const was = new Set(plan.attendance.previous);
    const now = new Set<string>();
    for (const slot of SLOT_KEYS) {
      const text = attempt.meals[slot];
      if (!slotsToChange.includes(slot)) {
        if (was.has(text)) now.add(text);
        continue;
      }
      const sameDish = swaps[slot] !== undefined && (attempt.substituted === null || attempt.substituted.includes(slot));
      if (attempt.previousSlots.includes(slot) || (sameDish && was.has(plan.meals[slot]))) now.add(text);
    }
    nextAttendance.previous = [...now];
  }

  const updated = updatePlanMeals(plan.id, attempt.meals, nextAttendance);
  const changed = SLOT_KEYS.filter((slot) => plan.meals[slot] !== updated.meals[slot]);
  // An already-accepted plan is in the history file: keep that copy up to date.
  if (updated.status === "accepted" && changed.length > 0) notes.push(recordInHistory(updated));

  return {
    plan: updated,
    text: renderPlan(updated.meals),
    failures: attempt.failures,
    warnings: attempt.warnings,
    changed_slots: changed,
    learned,
    this_week_only: thisWeekOnly,
    notes,
    pick,
  };
}
