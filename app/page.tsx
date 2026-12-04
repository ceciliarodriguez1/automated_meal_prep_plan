"use client";

import { WeekPicker } from "@/components/date-range";
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { api } from "@/lib/client";
import { DAYS, DAY_NAMES, SLOT_KEYS, isAccompaniment, DEFAULT_EXERCISE, DEFAULT_GOAL, DEFAULT_MIX, NO_MEAL, effectiveGoal, parseExercise, parseGoal, parseMix, type Exercise, type WeightGoal, type SourceMix, sameDishPartners, type SlotKey, type Attendance, type Day, type FeedbackResult, type Person, type Plan, type PlanResult, type Recipe, slotLabel } from "@/lib/types";
import { useRatings } from "@/components/ratings";
import { PlanIngredients } from "@/components/plan-ingredients";
import { MealPicker } from "@/components/meal-picker";
import { ShoppingList } from "@/components/shopping-list";
import { addDays, formatWeekLong, nextMonday } from "@/lib/weeks";
import {
  Avatar,
  Badge,
  Check,
  DishStars,
  StatusBadge,
  btnInline,
  btnMove,
  btnReject,
  CopyButton,
  ErrorBox,
  MixBar,
  Segmented,
  Switch,
  btn,
  btnQuiet,
  btnTinted,
  card,
  eyebrow,
  caption,
  helpText,
  homeAway,
  homeBoth,
  homeDinner,
  homeLunch,
  homeSwatch,
  input,
  pageTitle,
  sectionTitle,
  subTitle,
  textLink,
  ORIGIN,
} from "@/components/ui";

type Shown = { plan: Plan; text: string };

/** One person's answer for one day, in the order a press steps through them. */
type HomeState = "away" | "lunch" | "dinner" | "both";
const HOME_ORDER: HomeState[] = ["away", "lunch", "dinner", "both"];
const HOME: Record<HomeState, { word: string; legend: string; box: string; swatch: string }> = {
  away: { word: "Not home", legend: "Not home", box: homeAway, swatch: "border-dashed border-control" },
  lunch: { word: "Lunch", legend: "Home for lunch", box: homeLunch, swatch: "border-transparent bg-home-lunch" },
  dinner: { word: "Dinner", legend: "Home for dinner", box: homeDinner, swatch: "border-transparent bg-home-dinner" },
  both: { word: "Both", legend: "Home for both", box: homeBoth, swatch: "border-transparent bg-home-both" },
};
const homeState = (lunch: boolean, dinner: boolean): HomeState =>
  lunch && dinner ? "both" : lunch ? "lunch" : dinner ? "dinner" : "away";

function defaultLunch(people: Person[]): Record<Day, number[]> {
  const ids = people.filter((p) => p.eats_lunch).map((p) => p.id);
  return Object.fromEntries(DAYS.map((d) => [d, [...ids]])) as Record<Day, number[]>;
}

function defaultAttendance(people: Person[]): Attendance {
  const ids = people.filter((p) => p.eats_dinner_default).map((p) => p.id);
  return { ...(Object.fromEntries(DAYS.map((d) => [d, [...ids]])) as Record<Day, number[]>), lunch: defaultLunch(people) };
}

// Who is home is remembered in this browser, week by week, so reloading the page
// does not put it back to the usual answers. Only the answers are kept, not the mix.
const homeKey = (week: string) => `who-is-home:${week}`;

function readSavedHome(week: string, people: Person[]): Pick<Attendance, Day | "lunch"> | null {
  try {
    const saved = JSON.parse(window.localStorage.getItem(homeKey(week)) ?? "null");
    if (typeof saved !== "object" || saved === null) return null;
    const known = new Set(people.map((p) => p.id));
    // Leave out anyone who has since been removed on the Household page.
    const ids = (value: unknown) => (Array.isArray(value) ? value.filter((id): id is number => known.has(id)) : null);
    const days = {} as Record<Day, number[]>;
    const lunch = {} as Record<Day, number[]>;
    for (const day of DAYS) {
      const dinnerIds = ids(saved[day]);
      const lunchIds = ids(saved.lunch?.[day]);
      if (!dinnerIds || !lunchIds) return null;
      days[day] = dinnerIds;
      lunch[day] = lunchIds;
    }
    return { ...days, lunch };
  } catch {
    return null; // nothing saved, or the browser does not allow it
  }
}

function saveHome(week: string, attendance: Attendance | null) {
  try {
    if (!attendance) window.localStorage.removeItem(homeKey(week));
    else {
      const days = Object.fromEntries(DAYS.map((day) => [day, attendance[day]]));
      window.localStorage.setItem(homeKey(week), JSON.stringify({ ...days, lunch: attendance.lunch }));
    }
  } catch {
    /* the page still works; the answers just will not survive a reload */
  }
}

// The two choices about the week itself. Every weight goal is a balanced, healthy
// plan; the two "lose" levels are both gentle and there is nothing stronger on offer.
const GOAL_OPTIONS: ReadonlyArray<{ value: WeightGoal; label: string }> = [
  { value: "maintain", label: "Maintain" },
  { value: "lose_gently", label: "Lose gently" },
  { value: "lose_steadily", label: "Lose steadily" },
];
const EXERCISE_OPTIONS: ReadonlyArray<{ value: Exercise; label: string; detail: string }> = [
  { value: "little", label: "Little", detail: "under 2½ hours" },
  { value: "moderate", label: "Moderate", detail: "2½ to 5 hours" },
  { value: "high", label: "A lot", detail: "over 5 hours" },
];

// Remembered in this browser, like who is home: the goal and exercise chosen for a
// week, and the goal last chosen for any week (a new week starts from it).
const choicesKey = (week: string) => `week-goal:${week}`;
const LAST_GOAL_KEY = "last-weight-goal";

function readSavedChoices(week: string): { goal?: WeightGoal; exercise?: Exercise; lastGoal?: WeightGoal } {
  try {
    const saved = JSON.parse(window.localStorage.getItem(choicesKey(week)) ?? "null");
    const last = window.localStorage.getItem(LAST_GOAL_KEY);
    return {
      goal: saved?.goal === undefined ? undefined : parseGoal(saved.goal),
      exercise: saved?.exercise === undefined ? undefined : parseExercise(saved.exercise),
      lastGoal: last === null ? undefined : parseGoal(last),
    };
  } catch {
    return {};
  }
}

function saveChoices(week: string, goal: WeightGoal, exercise: Exercise) {
  try {
    window.localStorage.setItem(choicesKey(week), JSON.stringify({ goal, exercise }));
    window.localStorage.setItem(LAST_GOAL_KEY, goal);
  } catch {
    /* the page still works; the choices just will not survive a reload */
  }
}

// "What do you want to use up?" Kept in this browser for the week, like who is home.
// It is never sent to the database: it travels with one Generate request only.
const kitchenListKey = (week: string) => `use-up:${week}`;

function readUseUp(week: string): string {
  try {
    return window.localStorage.getItem(kitchenListKey(week)) ?? "";
  } catch {
    return "";
  }
}

function saveUseUp(week: string, text: string) {
  try {
    if (text.trim() === "") window.localStorage.removeItem(kitchenListKey(week));
    else window.localStorage.setItem(kitchenListKey(week), text);
  } catch {
    /* the page still works; the text just will not survive a reload */
  }
}

// Which listed ingredients each meal of a plan uses, with the dish it was said of.
// Kept in this browser only. A meal that has since been changed no longer shows its line.
type KitchenLines = Partial<Record<SlotKey, { dish: string; items: string[] }>>;
const kitchenKey = (planId: number) => `plan-kitchen:${planId}`;

function readKitchen(planId: number): KitchenLines {
  try {
    const saved = JSON.parse(window.localStorage.getItem(kitchenKey(planId)) ?? "null");
    return typeof saved === "object" && saved !== null ? (saved as KitchenLines) : {};
  } catch {
    return {};
  }
}

function saveKitchen(plan: Plan, use: PlanResult["kitchen"]): KitchenLines {
  const lines: KitchenLines = {};
  for (const slot of SLOT_KEYS) {
    const items = use?.[slot];
    if (items && items.length > 0) lines[slot] = { dish: plan.meals[slot], items };
  }
  try {
    if (Object.keys(lines).length > 0) window.localStorage.setItem(kitchenKey(plan.id), JSON.stringify(lines));
  } catch {
    /* shown now, but not after a reload */
  }
  return lines;
}

// Dragging a meal box: press and hold this long to pick it up, and a finger or
// pointer that moves further than this before then is scrolling or clicking instead.
const HOLD_MS = 400;
const HOLD_SLACK_PX = 8;
// While carrying a box near the top or bottom of the window, the page scrolls.
const EDGE_PX = 64;
const EDGE_STEP_PX = 10;

/** Two clicks on a meal count as a double click only when they are this close together (milliseconds). */
const DOUBLE_CLICK_MS = 250;

/** The meal box under a point of the window, leaving out the one being carried. */
function mealBoxAt(x: number, y: number, carried: SlotKey): SlotKey | null {
  for (const element of document.elementsFromPoint(x, y)) {
    const slot = (element as HTMLElement).closest<HTMLElement>("[data-meal-slot]")?.dataset.mealSlot as SlotKey | undefined;
    if (slot && slot !== carried) return slot;
  }
  return null;
}

/** A recipe's ingredients, with a stepper to cook for more or fewer people. Nothing is saved: it only changes what is shown. */
export default function PlanPage() {
  const [week, setWeek] = useState<string | null>(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [sides, setSides] = useState<Recipe[]>([]);
  const [attendance, setAttendance] = useState<Attendance | null>(null);
  // Where this week's dishes should come from. Starts at the default for every week; never saved as a setting.
  const [mix, setMix] = useState<SourceMix>(DEFAULT_MIX);
  // This week's weight goal and how much exercise is planned. Sent with the request and kept with the plan.
  const [goal, setGoal] = useState<WeightGoal>(DEFAULT_GOAL);
  const [exercise, setExercise] = useState<Exercise>(DEFAULT_EXERCISE);
  const [useUp, setUseUp] = useState("");
  // The solver: off unless switched on. With it on, Generate also works out ingredients, energy and fat.
  const [solver, setSolver] = useState(false);
  const [kitchen, setKitchen] = useState<KitchenLines>({});
  // A meal box being carried: where the pointer is, and the box it is over.
  const [drag, setDrag] = useState<{ slot: SlotKey; x: number; y: number; fromX: number; fromY: number; over: SlotKey | null } | null>(null);
  // The same swap without dragging: "Move" on one meal, then "Swap here" on another.
  const [moving, setMoving] = useState<SlotKey | null>(null);
  // Said aloud by a screen reader as a box is picked up, carried and dropped.
  const [spoken, setSpoken] = useState("");
  // The meal whose words were just copied by a double click, to say so for a moment.
  const [copied, setCopied] = useState<SlotKey | null>(null);
  const copiedTimer = useRef<number | undefined>(undefined);
  // What was ticked before the first click of a double click, to put back.
  const beforeClick = useRef<SlotKey[]>([]);
  const lastClick = useRef<{ slot: SlotKey; at: number } | null>(null);
  const press = useRef<{ slot: SlotKey; pointerId: number; box: HTMLElement; x: number; y: number; pageX: number; pageY: number; timer: number; lifted: boolean } | null>(null);
  const skipClick = useRef(false);
  const [shown, setShown] = useState<Shown | null>(null);
  const [failures, setFailures] = useState<string[]>([]);
  // Second feedback box: remembered for good. (`feedback` is the this-week-only box.)
  const [always, setAlways] = useState("");
  // Meals ticked for changing, and the meals that changed in the last update.
  const [selected, setSelected] = useState<SlotKey[]>([]);
  const [changed, setChanged] = useState<SlotKey[]>([]);
  const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState<"generate" | "feedback" | "accept" | "reject" | "edit" | null>(null);
  // The one meal being written by hand, if any. It belongs to one plan, so it closes when another plan is shown.
  const [editing, setEditing] = useState<{ planId: number; slot: SlotKey; text: string; also: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Meals waiting for the dish picker, one card at a time: meals already changed twice (see CHANGES_BEFORE_PICKER).
  const [picking, setPicking] = useState<SlotKey[]>([]);
  const ratings = useRatings();

  const clearMessages = () => {
    setFailures([]);
    setChanged([]);
    setError(null);
  };

  // Show a week's latest plan (if any) with its attendance; otherwise the defaults.
  const loadWeek = useCallback(async (weekStart: string, who: Person[]) => {
    try {
      const { plan } = await api<{ plan: (Plan & { text: string }) | null }>(
        `/api/plans?week_start=${weekStart}`,
      );
      setWeek(weekStart);
      // What was last chosen for this week in this browser wins over the plan's own record and the usual answers.
      const saved = readSavedHome(weekStart, who);
      // Goal and exercise: what was chosen for this week, else what the plan was made with,
      // else the goal last chosen for any week and a moderate amount of exercise.
      const choices = readSavedChoices(weekStart);
      setUseUp(readUseUp(weekStart));
      setKitchen(plan ? readKitchen(plan.id) : {});
      setGoal(choices.goal ?? (plan?.attendance.goal ? parseGoal(plan.attendance.goal) : (choices.lastGoal ?? DEFAULT_GOAL)));
      setExercise(choices.exercise ?? (plan?.attendance.exercise ? parseExercise(plan.attendance.exercise) : DEFAULT_EXERCISE));
      if (plan) {
        setShown({ plan, text: plan.text });
        // Plans made before lunch could be ticked have no lunch attendance: use the defaults.
        setAttendance({ ...plan.attendance, lunch: plan.attendance.lunch ?? defaultLunch(who), ...saved });
        setMix(parseMix(plan.attendance.mix)); // also reads plans saved when the bar had three parts
        setSolver(plan.attendance.solver === true); // as the plan on show was made
      } else {
        setShown(null);
        setMix(DEFAULT_MIX);
        setSolver(false);
        setAttendance(saved ?? defaultAttendance(who));
      }
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  // First load: people, then next Monday (worked out in the browser, in local time).
  useEffect(() => {
    // The household's own recipes, to show in full under a plan that uses them.
    api<Recipe[]>("/api/household/recipes")
      .then((list) => {
        setRecipes(list.filter((recipe) => !recipe.category));
        // The sides, dips and sauces the planner may add to a meal.
        setSides(list.filter(isAccompaniment));
      })
      .catch(() => setRecipes([]));
    api<Person[]>("/api/household/people")
      .then((who) => {
        setPeople(who);
        return loadWeek(nextMonday(), who);
      })
      .catch((e: Error) => setError(e.message));
  }, [loadWeek]);

  /**
   * Tick or untick a meal. Ticking a meal also ticks the meal that shares its
   * dish (cook once, eat twice). Unticking affects only that one box, so you
   * can untick the partner to change just one of the two.
   */
  function toggleSlot(slot: SlotKey) {
    if (!shown) return;
    const partners = sameDishPartners(shown.plan.meals, slot);
    setSelected((current) =>
      current.includes(slot)
        ? current.filter((s) => s !== slot)
        : [...current, slot, ...partners.filter((p) => !current.includes(p))],
    );
  }

  /**
   * A double click on a meal copies its words, and nothing else, to the clipboard.
   * Its first click ticked the box, so the ticks go back to how they were.
   */
  async function copyDish(slot: SlotKey, text: string) {
    setSelected(beforeClick.current);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      return; // The browser refused: nothing was copied, so say nothing.
    }
    setCopied(slot);
    setSpoken(`Copied: ${text}`);
    window.clearTimeout(copiedTimer.current);
    copiedTimer.current = window.setTimeout(() => setCopied(null), 1500);
  }

  /**
   * Save the meal being written by hand, exactly as typed. With "also" ticked,
   * the meal that shares its dish gets the same words.
   */
  async function saveEdit() {
    if (!shown || !editing || editing.planId !== shown.plan.id || !editing.text.trim()) return;
    const also = editing.also ? sameDishPartners(shown.plan.meals, editing.slot) : [];
    const slots = [editing.slot, ...also];
    setError(null);
    setBusy("edit");
    try {
      const result = await api<FeedbackResult>(`/api/plans/${shown.plan.id}/edit`, "POST", {
        slot: editing.slot,
        text: editing.text,
        also,
      });
      setShown({ plan: result.plan, text: result.text });
      setChanged((current) => current.filter((slot) => !slots.includes(slot)));
      setSelected((current) => current.filter((slot) => !slots.includes(slot)));
      setEditing(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  /** Two meals change places. Ticks, "New" labels and "You have" lines go with their dish. */
  async function swapMeals(a: SlotKey, b: SlotKey) {
    if (!shown || a === b) return;
    setError(null);
    setBusy("edit");
    const other = (slot: SlotKey): SlotKey => (slot === a ? b : slot === b ? a : slot);
    try {
      const result = await api<FeedbackResult>(`/api/plans/${shown.plan.id}/swap`, "POST", { a, b });
      setShown({ plan: result.plan, text: result.text });
      setSelected((current) => current.map(other));
      setChanged((current) => current.map(other));
      setKitchen((current) => {
        const next: KitchenLines = { ...current, [a]: current[b], [b]: current[a] };
        try {
          window.localStorage.setItem(kitchenKey(result.plan.id), JSON.stringify(next));
        } catch {
          /* shown now, but not after a reload */
        }
        return next;
      });
      setSpoken(`${slotLabel(a)} and ${slotLabel(b)} changed places.`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  /** Stop carrying a box, or waiting to pick one up. */
  const endPress = useCallback(() => {
    const current = press.current;
    if (!current) return;
    window.clearTimeout(current.timer);
    if (current.lifted && current.box.hasPointerCapture(current.pointerId)) current.box.releasePointerCapture(current.pointerId);
    press.current = null;
    setDrag(null);
  }, []);

  // Press and hold a meal box to pick it up, or with a mouse just start dragging it.
  // A press without movement still ticks it, and a finger that moves first is scrolling the page.
  function pressDown(e: ReactPointerEvent<HTMLElement>, slot: SlotKey) {
    if (busy !== null || editing || moving || press.current || (e.pointerType === "mouse" && e.button !== 0)) return;
    if ((e.target as HTMLElement).closest("button, input, a, textarea")) return;
    const box = e.currentTarget;
    const { clientX: x, clientY: y, pointerId } = e;
    const timer = window.setTimeout(lift, HOLD_MS);
    press.current = { slot, pointerId, box, x, y, pageX: x + window.scrollX, pageY: y + window.scrollY, timer, lifted: false };
  }

  /** Pick up the box that is being pressed. */
  function lift() {
    const current = press.current;
    if (!current || current.lifted) return;
    window.clearTimeout(current.timer);
    current.lifted = true;
    current.box.setPointerCapture(current.pointerId);
    setDrag({ slot: current.slot, x: current.x, y: current.y, fromX: current.pageX, fromY: current.pageY, over: null });
    setSpoken(`Picked up ${slotLabel(current.slot)}. Drop it on another meal to swap them.`);
  }

  function pressMove(e: ReactPointerEvent<HTMLElement>) {
    const current = press.current;
    if (!current || e.pointerId !== current.pointerId) return;
    if (!current.lifted) {
      if (Math.hypot(e.clientX - current.x, e.clientY - current.y) <= HOLD_SLACK_PX) return;
      // Moved before the hold was over. A finger is scrolling the page, so let it.
      // A mouse cannot scroll by dragging, so it is starting to drag: pick the box up now.
      if (e.pointerType !== "mouse") return endPress();
      lift();
    }
    current.x = e.clientX;
    current.y = e.clientY;
    setDrag({ slot: current.slot, x: e.clientX, y: e.clientY, fromX: current.pageX, fromY: current.pageY, over: mealBoxAt(e.clientX, e.clientY, current.slot) });
  }

  function pressUp(e: ReactPointerEvent<HTMLElement>) {
    const current = press.current;
    if (!current || e.pointerId !== current.pointerId) return;
    const target = current.lifted ? mealBoxAt(e.clientX, e.clientY, current.slot) : null;
    if (current.lifted) {
      // The release must not also tick the box.
      skipClick.current = true;
      window.setTimeout(() => (skipClick.current = false), 0);
      if (!target) setSpoken(`${slotLabel(current.slot)} was put back.`);
    }
    const from = current.slot;
    endPress();
    if (target) swapMeals(from, target);
  }

  // While a box is carried: the page must not scroll under the finger, Escape puts
  // the box back, and holding it near the top or bottom of the window scrolls the page.
  const carrying = drag !== null;
  useEffect(() => {
    const blockScroll = (e: TouchEvent) => {
      if (press.current?.lifted) e.preventDefault();
    };
    // Registered all the time: a listener added in the middle of a touch is too late on some phones.
    document.addEventListener("touchmove", blockScroll, { passive: false });
    return () => document.removeEventListener("touchmove", blockScroll);
  }, []);
  useEffect(() => {
    if (!carrying && !moving) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      endPress();
      setMoving(null);
    };
    document.addEventListener("keydown", onKey);
    const edge = carrying
      ? window.setInterval(() => {
          const current = press.current;
          if (!current?.lifted) return;
          const step = current.y < EDGE_PX ? -EDGE_STEP_PX : current.y > window.innerHeight - EDGE_PX ? EDGE_STEP_PX : 0;
          if (step === 0) return;
          window.scrollBy(0, step);
          setDrag({ slot: current.slot, x: current.x, y: current.y, fromX: current.pageX, fromY: current.pageY, over: mealBoxAt(current.x, current.y, current.slot) });
        }, 16)
      : undefined;
    return () => {
      document.removeEventListener("keydown", onKey);
      window.clearInterval(edge);
    };
  }, [carrying, moving, endPress]);

  /** The lunches (or dinners) that can be ticked: every day that has a dish. */
  function mealSlots(meal: "lunch" | "dinner"): SlotKey[] {
    if (!shown) return [];
    return DAYS.map((day) => `${day}_${meal}` as SlotKey).filter((slot) => shown.plan.meals[slot].trim() !== NO_MEAL);
  }

  /** Tick every lunch (or dinner); if they are all ticked already, untick them. */
  function toggleAll(meal: "lunch" | "dinner") {
    const slots = mealSlots(meal);
    setSelected((current) =>
      slots.every((slot) => current.includes(slot))
        ? current.filter((slot) => !slots.includes(slot))
        : [...current, ...slots.filter((slot) => !current.includes(slot))],
    );
  }

  function changeWeek(weekStart: string) {
    clearMessages();
    setSelected([]);
    setFeedback("");
    setAlways("");
    loadWeek(weekStart, people);
  }

  /**
   * Step one person's day to the next answer:
   * not home -> lunch only -> dinner only -> lunch and dinner -> not home.
   */
  function cycleHome(day: Day, personId: number) {
    if (!attendance || !week) return;
    const lunch = attendance.lunch ?? defaultLunch(people);
    const state = homeState(lunch[day].includes(personId), attendance[day].includes(personId));
    const next = HOME_ORDER[(HOME_ORDER.indexOf(state) + 1) % HOME_ORDER.length];
    const set = (ids: number[], on: boolean) =>
      on ? [...new Set([...ids, personId])].sort((x, y) => x - y) : ids.filter((id) => id !== personId);
    const updated: Attendance = {
      ...attendance,
      [day]: set(attendance[day], next === "dinner" || next === "both"),
      lunch: { ...lunch, [day]: set(lunch[day], next === "lunch" || next === "both") },
    };
    setAttendance(updated);
    saveHome(week, updated);
  }

  /** Put who is home back to the Household settings, and forget what was chosen for this week. */
  function resetHome() {
    if (!attendance || !week) return;
    setAttendance({ ...attendance, ...defaultAttendance(people) });
    saveHome(week, null);
    setUseUp("");
    saveUseUp(week, "");
  }

  function chooseGoal(next: WeightGoal) {
    setGoal(next);
    if (week) saveChoices(week, next, exercise);
  }

  function chooseExercise(next: Exercise) {
    setExercise(next);
    if (week) saveChoices(week, goal, next);
  }

  async function generate() {
    if (!week || !attendance) return;
    clearMessages();
    setSelected([]);
    setBusy("generate");
    try {
      const result = await api<PlanResult>("/api/plans/generate", "POST", {
        week_start: week,
        attendance: { ...attendance, mix, goal, exercise, solver },
        use_up: useUp,
      });
      setShown({ plan: result.plan, text: result.text });
      setKitchen(saveKitchen(result.plan, result.kitchen));
      setFailures(result.failures);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  // Feedback changes only ticked meals, so the button is off until one is ticked.
  const canSend = selected.length > 0;

  async function sendFeedback() {
    if (!shown || !canSend) return;
    clearMessages();
    setBusy("feedback");
    try {
      const result = await api<FeedbackResult>(`/api/plans/${shown.plan.id}/feedback`, "POST", {
        permanent: always,
        this_week: feedback,
        slots: selected,
      });
      setShown({ plan: result.plan, text: result.text });
      setFailures(result.failures);
      setChanged(result.changed_slots);
      // Meals changed twice already were left as they are: the dish picker opens for them, one
      // card for each dish (two meals that share a dish are one card). They stay ticked until a dish is chosen.
      const pick = result.pick ?? [];
      setPicking(pick.filter((slot, i) => !pick.slice(0, i).some((earlier) => result.plan.meals[earlier] === result.plan.meals[slot])));
      setSelected(pick);
      setAlways("");
      setFeedback("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  /** Reject the whole plan. It is kept, marked as rejected, until a new one is generated. */
  async function reject() {
    if (!shown) return;
    if (!window.confirm("Reject this whole plan? You can then generate a new one.")) return;
    clearMessages();
    setSelected([]);
    setBusy("reject");
    try {
      const result = await api<Shown & { note: string }>(`/api/plans/${shown.plan.id}/reject`, "POST");
      setShown({ plan: result.plan, text: result.text });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function accept() {
    if (!shown) return;
    setError(null);
    setBusy("accept");
    try {
      const result = await api<Shown & { note: string }>(`/api/plans/${shown.plan.id}/accept`, "POST");
      setShown({ plan: result.plan, text: result.text });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  if (!week || !attendance) {
    return (
      <div className="space-y-4">
        <p className={helpText}>Loading…</p>
        <ErrorBox message={error} />
      </div>
    );
  }

  const accepted = shown?.plan.status === "accepted";
  // The dishes of the plan on show that are previous meals; undefined when the plan does not say.
  const previousDishes = shown?.plan.attendance.previous;
  const rejected = shown?.plan.status === "rejected";

  const lunchAttendance = attendance.lunch ?? defaultLunch(people);
  // Who is home: one table, days down the side, each person's name once across the top.
  const usual = defaultAttendance(people);
  const isUsual = DAYS.every(
    (day) =>
      attendance[day].join() === usual[day].join() && lunchAttendance[day].join() === usual.lunch![day].join(),
  );
  const attendanceGrid = (
    <div className="space-y-4">
      <div className="overflow-x-auto">
        <table className="w-full border-separate border-spacing-x-2 border-spacing-y-2">
          <thead>
            <tr>
              <th />
              {people.map((p) => (
                <th key={p.id} scope="col" className="pb-1 text-center text-body font-semibold text-ink">
                  {/* Their picture (or initial) stands for the name. It only shows here; it is changed on the
                      Household page. The name is still there for screen readers and on hover. */}
                  <Avatar alone size="roomy" name={p.name} photo={p.photo} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {DAYS.map((day) => (
              <tr key={day}>
                <th scope="row" className="w-[6.5rem] pr-2 text-left font-heading text-meal font-semibold text-ink">
                  {DAY_NAMES[day]}
                </th>
                {people.map((p) => {
                  const state = homeState(lunchAttendance[day].includes(p.id), attendance[day].includes(p.id));
                  return (
                    <td key={p.id}>
                      <button
                        type="button"
                        className={HOME[state].box}
                        aria-label={`${p.name}, ${DAY_NAMES[day]}: ${HOME[state].legend}. Press to change.`}
                        onClick={() => cycleHome(day, p.id)}
                        disabled={busy !== null}
                      >
                        {HOME[state].word}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {/* Reset on the left (only when something was changed); the colour legend on the right, on the same line. */}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        {!isUsual && (
          <button type="button" className={textLink} disabled={busy !== null}
            onClick={resetHome}>
            Reset
          </button>
        )}
        <ul className="ml-auto flex flex-wrap justify-end gap-x-5 gap-y-2 text-right text-body text-ink-2" aria-label="What the colours mean">
          {HOME_ORDER.map((state) => (
            <li key={state} className="flex items-center gap-2">
              <span aria-hidden className={`${homeSwatch} ${HOME[state].swatch}`} />
              {HOME[state].legend}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );

  // The box under the plan holds only the two things that carry a button: a dislike that was saved
  // (Undo) and one used this week only (Always avoid). Plain messages about a change are not shown.


  return (
    <div className="space-y-8">
      {/* ------------------------------------------------ Page header: which week */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className={pageTitle}>Week of {formatWeekLong(week)}</h1>
        <div className="flex gap-2">
          <button className={btnQuiet} onClick={() => changeWeek(addDays(week, -7))} disabled={busy !== null} aria-label="Previous week">
            ← Previous
          </button>
          <button className={btnQuiet} onClick={() => changeWeek(nextMonday())} disabled={busy !== null}>
            Next Monday
          </button>
          <button className={btnQuiet} onClick={() => changeWeek(addDays(week, 7))} disabled={busy !== null} aria-label="Following week">
            Following →
          </button>
          {/* Straight to any week: the same calendar as on the History page, choosing a week at a time. */}
          <WeekPicker week={week} onPick={changeWeek} disabled={busy !== null} />
        </div>
      </div>

      <ErrorBox message={error ?? ratings.error} />

      {/* ------------------------------------------------ Who is home this week (always visible) */}
      <section className={`${card} space-y-5`}>
        <h2 className={sectionTitle}>Who is home?</h2>
        {/* With no people on the Household page, each meal is for the household: there is nothing to tick. */}
        {people.length > 0 && attendanceGrid}
        <div className="space-y-3 border-t border-separator pt-5">
          {/* The solver switch sits at the right of the heading. */}
          {/* 8px more under this row, so the switch does not crowd the "New meals" line: 20px in all. */}
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 pb-2">
            <h3 className={subTitle}>Where should the meals come from?</h3>
            <Switch label="Solver" checked={solver} onChange={setSolver} disabled={busy !== null} />
          </div>
          <MixBar mix={mix} onChange={setMix} disabled={busy !== null} />
          {mix.previous !== DEFAULT_MIX.previous && (
            <button type="button" onClick={() => setMix(DEFAULT_MIX)} disabled={busy !== null}
              className={textLink}>
              Reset
            </button>
          )}
        </div>
        <div className="grid gap-x-6 gap-y-5 border-t border-separator pt-5 sm:grid-cols-2">
          <div className="space-y-3">
            <h3 className={subTitle}>What is the goal this week?</h3>
            <Segmented label="Weight goal" options={GOAL_OPTIONS} value={goal} onChange={chooseGoal} disabled={busy !== null} />
          </div>
          <div className="space-y-3">
            <h3 className={subTitle}>How much exercise this week?</h3>
            <Segmented label="Exercise this week" options={EXERCISE_OPTIONS} value={exercise} onChange={chooseExercise} disabled={busy !== null} />
          </div>
          {effectiveGoal(goal, exercise) !== goal && (
            <p className={`${caption} sm:col-span-2`}>
              With a lot of exercise, the plan loses gently instead of steadily, so there is enough energy for training.
            </p>
          )}
        </div>
        <div className="space-y-3 border-t border-separator pt-5">
          <h3 className={subTitle}><label htmlFor="use-up">What do you want to use up?</label></h3>
          <textarea
            id="use-up"
            className={`${input} min-h-[5.5rem]`}
            rows={3}
            maxLength={600}
            value={useUp}
            onChange={(e) => {
              setUseUp(e.target.value);
              if (week) saveUseUp(week, e.target.value);
            }}
            disabled={busy !== null}
          />
        </div>
        <button className={shown ? btnQuiet : btn} onClick={generate} disabled={busy !== null}>
          {busy === "generate" ? (solver ? "Generating… (the solver can take a few minutes)" : `Generating… (about ${useUp.trim() ? 20 : 10} seconds)`) : shown ? "Generate a new plan" : "Generate plan"}
        </button>
      </section>

      {/* ------------------------------------------------ The plan */}
      {shown && (
        <section className={`${card} space-y-6`}>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-3">
            <h2 className={sectionTitle}>This week&apos;s plan</h2>
            <span className="sr-only" aria-live="polite">{spoken}</span>
            <StatusBadge status={shown.plan.status} />
            <div className="ml-auto flex flex-wrap gap-2">
              <CopyButton text={shown.text} />
              <button className={btnReject} onClick={reject} disabled={busy !== null || rejected}>
                {busy === "reject" ? "Saving…" : "Reject plan"}
              </button>
              <button className={btn} onClick={accept} disabled={busy !== null || accepted}>
                {accepted ? "Accepted ✓" : busy === "accept" ? "Saving…" : "Accept plan"}
              </button>
            </div>
          </div>

          {failures.length > 0 && (
            <div role="alert" className="rounded-control bg-caution-tint px-4 py-3 text-body text-caution">
              <p className="font-semibold">This plan still breaks some rules after one retry. Check it, or change the meals below.</p>
              <ul className="mt-1 list-disc pl-5">
                {failures.map((f) => <li key={f}>{f}</li>)}
              </ul>
            </div>
          )}

          {/* Meals. Once the plan is accepted, the box is pale green with a green line round it. */}
          <div className={`space-y-3 rounded-control border-2 p-3 sm:p-4 ${accepted ? "border-positive bg-positive-tint" : "border-transparent bg-canvas"}`}>
            <div className="hidden gap-3 sm:grid sm:grid-cols-[6.5rem_1fr_1fr]">
              <span />
              <span className={eyebrow}>Lunch</span>
              <span className={eyebrow}>Dinner</span>
            </div>
            {DAYS.map((day) => (
              <div key={day} className="grid gap-2 sm:grid-cols-[6.5rem_1fr_1fr] sm:gap-3">
                <p className="pt-1 font-heading text-meal font-semibold text-ink sm:pt-3">{DAY_NAMES[day]}</p>
                {(["lunch", "dinner"] as const).map((meal) => {
                  const slot = `${day}_${meal}` as SlotKey;
                  const isSelected = selected.includes(slot);
                  const text = shown.plan.meals[slot];
                  const noMeal = text.trim() === NO_MEAL;
                  if (noMeal) {
                    return (
                      <div
                        key={slot}
                        className="rounded-control border border-dashed border-control px-3.5 py-3 text-meal text-ink-2"
                      >
                        <span className={`${eyebrow} mb-0.5 block capitalize sm:hidden`}>{meal}</span>
                        Nobody home
                      </div>
                    );
                  }
                  if (editing && editing.planId === shown.plan.id && editing.slot === slot) {
                    const partners = sameDishPartners(shown.plan.meals, slot);
                    return (
                      <form
                        key={slot}
                        className="space-y-2 rounded-control border border-accent bg-surface px-3.5 py-3 ring-1 ring-accent"
                        onSubmit={(e) => {
                          e.preventDefault();
                          saveEdit();
                        }}
                      >
                        <span className={`${eyebrow} block capitalize sm:hidden`}>{meal}</span>
                        <textarea
                          autoFocus
                          aria-label={`${DAY_NAMES[day]} ${meal}`}
                          className={`${input} text-meal`}
                          rows={2}
                          maxLength={200}
                          value={editing.text}
                          disabled={busy !== null}
                          onChange={(e) => setEditing({ ...editing, text: e.target.value })}
                          onKeyDown={(e) => {
                            if (e.key === "Escape") setEditing(null);
                            if (e.key === "Enter" && !e.shiftKey) {
                              e.preventDefault();
                              saveEdit();
                            }
                          }}
                        />
                        {partners.length > 0 && (
                          <Check
                            label={`Also ${partners.map(slotLabel).join(" and ")}`}
                            checked={editing.also}
                            disabled={busy !== null}
                            onChange={(also) => setEditing({ ...editing, also })}
                          >
                            Also {partners.map(slotLabel).join(" and ")}
                          </Check>
                        )}
                        <div className="flex justify-end gap-2">
                          <button type="button" className={btnQuiet} disabled={busy !== null} onClick={() => setEditing(null)}>
                            Cancel
                          </button>
                          <button className={btnTinted} disabled={busy !== null || !editing.text.trim()}>
                            {busy === "edit" ? "Saving…" : "Save"}
                          </button>
                        </div>
                      </form>
                    );
                  }
                  const own = (shown.plan.attendance.manual ?? []).includes(slot);
                  // Where the dish is from: written by hand, a previous meal, or a new dish.
                  // Not known for a plan made before this was kept.
                  const origin = own ? "own" : previousDishes === undefined ? null : previousDishes.includes(text) ? "previous" : "new";
                  const carried = drag?.slot === slot;
                  // Where the carried box would land: outlined only while it is over this box.
                  const dropHere = drag?.over === slot;
                  return (
                    <div
                      key={slot}
                      data-meal-slot={slot}
                      onPointerDown={(e) => pressDown(e, slot)}
                      onPointerMove={pressMove}
                      onPointerUp={pressUp}
                      onPointerCancel={endPress}
                      // A long press must not open the browser's own menu.
                      onContextMenu={(e) => {
                        if (press.current) e.preventDefault();
                      }}
                      // A press anywhere on the box selects the meal, except on its buttons and stars,
                      // and except the release that ends a drag.
                      onClick={(e) => {
                        if (skipClick.current || busy !== null || moving) return;
                        if ((e.target as HTMLElement).closest("button, input, a, textarea")) return;
                        // A second click on the same box straight after the first copies the dish.
                        // Any slower and it is a click of its own. (Quicker than the system's own double click.)
                        const last = lastClick.current;
                        if (last && last.slot === slot && e.timeStamp - last.at <= DOUBLE_CLICK_MS) {
                          lastClick.current = null;
                          copyDish(slot, text);
                          return;
                        }
                        lastClick.current = { slot, at: e.timeStamp };
                        beforeClick.current = selected;
                        toggleSlot(slot);
                      }}
                      style={carried ? { transform: `translate(${drag.x + window.scrollX - drag.fromX}px, ${drag.y + window.scrollY - drag.fromY}px)` } : undefined}
                      className={`relative cursor-pointer select-none rounded-control border py-3 pl-3.5 pr-2 text-meal [-webkit-touch-callout:none] has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-accent ${
                        // Selected: pale blue, or pale sand when the meal was written by hand, to go with its line.
                        isSelected ? (own ? "bg-edited-tint hover:bg-edited-tint-hover" : "bg-tint hover:bg-tint-hover") : "bg-surface"
                      } ${
                        // The line round the box says where the dish is from (or that it is being moved); the fill says it is selected.
                        carried
                          ? "z-20 cursor-grabbing border-accent opacity-80 ring-2 ring-accent/30"
                          : moving === slot
                            ? "border-accent ring-2 ring-accent/30"
                            : origin
                              ? ORIGIN[origin].line
                              : isSelected
                                ? "border-accent ring-1 ring-accent"
                                : "border-separator hover:border-control"
                      } ${carried ? "" : "motion-safe:transition-transform motion-safe:duration-150"} ${
                        dropHere ? "outline-2 outline-offset-2 outline-dashed outline-accent" : ""
                      }`}
                    >
                    <div className="flex items-start gap-1">
                      {/* Pressing anywhere on the box selects the meal for changing; the fill and the line show it.
                          There is no tick box to see, but one is kept for the keyboard and for screen readers. */}
                      <input
                        type="checkbox"
                        className="sr-only"
                        checked={isSelected}
                        onChange={() => toggleSlot(slot)}
                        disabled={busy !== null}
                        aria-label={`Change ${DAY_NAMES[day]} ${meal}: ${text}`}
                      />
                      <span className="min-w-0 flex-1">
                        <span className={`${eyebrow} mb-0.5 block capitalize sm:hidden`}>{meal}</span>
                        <span className="block break-words text-ink">{text}</span>
                        {/* The colour of the line is for the eye; this is the same thing said to a screen reader. */}
                        {origin && <span className="sr-only">{ORIGIN[origin].label}</span>}
                      </span>
                      <button
                        type="button"
                        className={`${btnInline} -mt-0.5`}
                        disabled={busy !== null}
                        aria-label={`Edit ${DAY_NAMES[day]} ${meal}`}
                        onClick={() => setEditing({ planId: shown.plan.id, slot, text, also: true })}
                      >
                        Edit
                      </button>
                    </div>
                      {/* Under the dish, in line with its words: the stars, then any label. */}
                      <div className={`mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 ${moving ? "pr-20" : "pr-12"}`}>
                        <DishStars text={text} ratings={ratings} />
                        {changed.includes(slot) && !own && <Badge tone="new">New</Badge>}
                        {copied === slot && <span className={caption}>Copied</span>}
                      </div>
                      {/* What this meal uses from the "use up" list, so it is not bought again. */}
                      {kitchen[slot]?.dish === text && (
                        <p className={`${caption} mt-0.5 break-words ${moving ? "pr-20" : "pr-12"}`}>You have: {kitchen[slot].items.join(", ")}</p>
                      )}
                      {/* The same swap without dragging: Move here, then Swap here on another meal. Always at the bottom right of the box. */}
                      <button
                        type="button"
                        className={`${btnMove} absolute bottom-1.5 right-2`}
                        disabled={busy !== null}
                        aria-label={
                          moving === slot
                            ? `Cancel moving ${DAY_NAMES[day]} ${meal}`
                            : moving
                              ? `Swap ${slotLabel(moving)} with ${DAY_NAMES[day]} ${meal}`
                              : `Move ${DAY_NAMES[day]} ${meal}`
                        }
                        onClick={() => {
                          if (moving === slot) return setMoving(null);
                          if (!moving) return setMoving(slot);
                          const from = moving;
                          setMoving(null);
                          swapMeals(from, slot);
                        }}
                      >
                        {moving === slot ? "Cancel" : moving ? "Swap here" : "Move"}
                      </button>
                    </div>
                  );
                })}
              </div>
            ))}
            {/* Select / deselect a whole column */}
            <div className="flex flex-wrap gap-x-6 gap-y-1 sm:grid sm:grid-cols-[6.5rem_1fr_1fr] sm:gap-3">
              <span className="hidden sm:block" />
              {(["lunch", "dinner"] as const).map((meal) => {
                const slots = mealSlots(meal);
                const allTicked = slots.length > 0 && slots.every((slot) => selected.includes(slot));
                const name = meal === "lunch" ? "lunches" : "dinners";
                return (
                  <div key={meal}>
                    <button
                      type="button"
                      // On the pale green of an accepted plan the usual link blue is too faint: use the darker one.
                      className={`${textLink} ${accepted ? "text-accent-hover!" : ""}`}
                      onClick={() => toggleAll(meal)}
                      disabled={busy !== null || slots.length === 0}
                      aria-pressed={allTicked}
                    >
                      {allTicked ? `Deselect all ${name}` : `Select all ${name}`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Change meals / feedback */}
          <div className="space-y-4 border-t border-separator pt-6">
            <h3 className={subTitle}>
              {selected.length > 0
                ? `Change ${selected.length} selected ${selected.length === 1 ? "meal" : "meals"}`
                : "Want something different?"}
            </h3>
            <div className="grid sm:grid-cols-2">
              {/* Each feedback field sits in its own coloured box with square corners. The two boxes touch. */}
              <div className="space-y-1.5 rounded-none bg-box-week p-5">
                <label htmlFor="feedback-week" className="block text-body font-semibold text-ink">
                  This week only
                </label>
                <textarea
                  id="feedback-week"
                  className={`${input} min-h-[5.5rem] bg-box-week-field!`}
                  rows={3}
                  value={feedback}
                  onChange={(e) => setFeedback(e.target.value)}
                  disabled={busy !== null}
                />
              </div>
              <div className="space-y-1.5 rounded-none bg-box-avoid p-5">
                <label htmlFor="feedback-always" className="block text-body font-semibold text-ink">
                  Always avoid
                </label>
                <textarea
                  id="feedback-always"
                  className={`${input} min-h-[5.5rem] bg-box-avoid-field!`}
                  rows={3}
                  value={always}
                  onChange={(e) => setAlways(e.target.value)}
                  disabled={busy !== null}
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button className={btnTinted} onClick={sendFeedback} disabled={busy !== null || !canSend}>
                {busy === "feedback"
                  ? "Updating the plan…"
                  : selected.length > 0
                    ? `Change ${selected.length} ${selected.length === 1 ? "meal" : "meals"}`
                    : "Change meals"}
              </button>
              {selected.length > 0 && (
                <button className={btnQuiet} onClick={() => setSelected([])} disabled={busy !== null}>Clear selection</button>
              )}
            </div>
          </div>

        </section>
      )}

      {/* ------------------------------------------------ The dish picker: a card over the dimmed page */}
      {shown && picking.length > 0 && (
        <MealPicker
          key={picking[0]}
          planId={shown.plan.id}
          slot={picking[0]}
          onChosen={(result) => {
            setShown({ plan: result.plan, text: result.text });
            setChanged((before) => [...new Set([...before, ...result.changed_slots])]);
            const settled = [picking[0], ...sameDishPartners(result.plan.meals, picking[0])];
            setSelected((before) => before.filter((slot) => !settled.includes(slot)));
            setPicking((before) => before.slice(1));
          }}
          onClose={() => setPicking((before) => before.slice(1))}
        />
      )}

      {/* ------------------------------------------------ The ingredients of the dishes that are household recipes */}
      {shown && (
        <PlanIngredients plan={shown.plan} people={people} recipes={recipes} sides={sides} />
      )}

      {/* ------------------------------------------------ Shopping list: kept in this browser only */}
      {week && <ShoppingList key={week} week={week} />}
    </div>
  );
}
