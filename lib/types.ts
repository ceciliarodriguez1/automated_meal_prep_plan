// Shared types and constants. No server-only imports here: the browser uses this too.

export const DAYS = ["mon", "tue", "wed", "thu", "fri"] as const;
export type Day = (typeof DAYS)[number];

export const DAY_NAMES: Record<Day, string> = {
  mon: "Monday",
  tue: "Tuesday",
  wed: "Wednesday",
  thu: "Thursday",
  fri: "Friday",
};

export const SLOT_KEYS = [
  "mon_lunch",
  "mon_dinner",
  "tue_lunch",
  "tue_dinner",
  "wed_lunch",
  "wed_dinner",
  "thu_lunch",
  "thu_dinner",
  "fri_lunch",
  "fri_dinner",
] as const;
export type SlotKey = (typeof SLOT_KEYS)[number];

export type Meals = Record<SlotKey, string>;
/**
 * Who is home, per day. The day keys (mon..fri) are DINNER attendance.
 * `lunch` is lunch attendance per day; when it is missing (older plans) the
 * people marked "eats lunch at home" are assumed for every day.
 */
/**
 * Where one week's dishes should come from, in percent (the two add up to 100).
 * Chosen on the Plan page for that week only; it is kept with the plan, not as a setting.
 */
export interface SourceMix {
  /**
   * Meals the household has had before: cooked before the planner existed
   * (Past_week_plans_no_AI.txt) or in a plan they accepted (past_week_plans_AI.txt).
   */
  previous: number;
  /** New dishes the household has not had before. */
  fresh: number;
}

export const MIX_KEYS = ["previous", "fresh"] as const;
export type MixKey = (typeof MIX_KEYS)[number];
export const MIX_STEP = 5;

/** 55% previous meals, 45% new. */
export const DEFAULT_MIX: SourceMix = { previous: 55, fresh: 45 };

/**
 * A valid mix, or the default when the input is missing or does not add up to 100.
 * Plans saved when the bar had three parts ({handmade, ai, fresh}) are read too:
 * their two history parts are added together.
 */
export function parseMix(input: unknown): SourceMix {
  if (typeof input !== "object" || input === null) return { ...DEFAULT_MIX };
  const record = input as Record<string, unknown>;
  const whole = (value: unknown) => Math.round(Number(value));
  const previous =
    record.previous !== undefined ? whole(record.previous) : whole(record.handmade) + whole(record.ai);
  const fresh = whole(record.fresh);
  if ([previous, fresh].some((v) => !Number.isFinite(v) || v < 0 || v > 100) || previous + fresh !== 100) {
    return { ...DEFAULT_MIX };
  }
  return { previous, fresh };
}

/** Move one part of the mix; the other part takes what is left. */
export function adjustMix(mix: SourceMix, key: MixKey, value: number): SourceMix {
  const next = Math.min(100, Math.max(0, Math.round(value / MIX_STEP) * MIX_STEP));
  return key === "previous" ? { previous: next, fresh: 100 - next } : { previous: 100 - next, fresh: next };
}

/**
 * This week's weight goal. Every level is a balanced, healthy plan: the two
 * "lose" levels are gentle, and there is deliberately nothing stronger.
 */
export const GOALS = ["maintain", "lose_gently", "lose_steadily"] as const;
export type WeightGoal = (typeof GOALS)[number];
export const DEFAULT_GOAL: WeightGoal = "maintain";

/** How much exercise is planned this week. */
export const EXERCISE_LEVELS = ["little", "moderate", "high"] as const;
export type Exercise = (typeof EXERCISE_LEVELS)[number];
export const DEFAULT_EXERCISE: Exercise = "moderate";

export function parseGoal(input: unknown): WeightGoal {
  return (GOALS as readonly unknown[]).includes(input) ? (input as WeightGoal) : DEFAULT_GOAL;
}

export function parseExercise(input: unknown): Exercise {
  return (EXERCISE_LEVELS as readonly unknown[]).includes(input) ? (input as Exercise) : DEFAULT_EXERCISE;
}

/**
 * The goal the plan is actually made for. Losing steadily and exercising a lot
 * do not go together (too little energy for the training), so that pair is
 * planned as losing gently. The page says so when it happens.
 */
export function effectiveGoal(goal: WeightGoal, exercise: Exercise): WeightGoal {
  return goal === "lose_steadily" && exercise === "high" ? "lose_gently" : goal;
}

/** What an ingredient is in a dish. It decides how far the solver may change its amount. */
export const FOOD_ROLES = ["vegetable", "protein", "starch", "fat", "other"] as const;
export type FoodRole = (typeof FOOD_ROLES)[number];

/** One ingredient of a dish after the solver: the amount for the whole dish (every portion together). */
export interface SolvedIngredient {
  name: string;
  role: FoodRole;
  /** Grams the solver chose, as bought and before cooking. */
  grams: number;
  /** Grams before the solver changed anything. */
  base: number;
  /** The weight of one piece (an egg, a tortilla), when the food is counted in pieces. */
  each?: number;
}

/** One dish of a plan made with the solver. All figures are estimates. */
export interface SolvedDish {
  /** The meal line, as written. A dish whose line has since changed no longer shows its figures. */
  text: string;
  /** One portion per person per meal. */
  portions: number;
  /** True when the ingredients came from the household's own recipe (or recipes, for a dish that joins two); false for a temporary list. */
  recipe: boolean;
  /** True when the energy (and the fat, if given) came from the nutrition values written in that recipe (added up, for a dish that joins two). */
  labelled?: boolean;
  ingredients: SolvedIngredient[];
  /** Per portion, with the solver's amounts. */
  kcal: number;
  fat: number;
  /** Inside the target for energy and for fat. */
  onTarget: boolean;
}

/** What the solver worked out for one plan. Kept with the plan. */
export interface SolverPlan {
  /** Per portion of a lunch or dinner: the energy to aim for and the most fat. */
  target: { kcal: number; fat: number };
  /** How many times dishes were sent back to be improved (0 to MAX_SOLVER_ROUNDS). */
  rounds: number;
  dishes: SolvedDish[];
  /** Set when the solver could not do its work, to say so on the page. */
  note?: string;
}

/** How many times the solver may send dishes back to be improved. After that the plan is kept as it is. */
export const MAX_SOLVER_ROUNDS = 2;

/** How many replacement ingredients a dish may be given before it is replaced by a new dish. */
export const MAX_SWAPS = 3;

/** What has been tried in one meal's dish: how many ingredient replacements so far, and what was taken out. */
export interface SwapState {
  count: number;
  tried: string[];
}

/** After this many changes of one meal through feedback, the next request opens the dish picker instead. */
export const CHANGES_BEFORE_PICKER = 2;

/** How many dishes the dish picker asks for at a time. */
export const PICKER_BATCH = 10;

/**
 * What is known, for this week only, about one meal the household keeps changing. Kept with the
 * plan and nowhere else. It is deleted when a dish is chosen in the dish picker, when the meal is
 * written by hand, and when the plan is accepted or rejected.
 */
export interface SlotWishes {
  /** How many times this meal was changed through feedback. */
  changes: number;
  /** Key words from the "this week only" box: what is wanted ("lighter", "fish"). */
  want: string[];
  /** Key words from the same box: what is not wanted this week ("rice", "curry"). */
  avoid: string[];
  /** Dishes refused in the dish picker, so that they are not proposed again. */
  refused: string[];
  /** The main proteins and the meal types ticked on the reverse side of the picker's card. */
  proteins: string[];
  types: string[];
}

export const emptyWishes = (): SlotWishes => ({ changes: 0, want: [], avoid: [], refused: [], proteins: [], types: [] });

/** What the dish picker can offer for one meal. */
export interface PickerOptions {
  slot: SlotKey;
  /** The meals that will get the dish: this one and those that share its dish. */
  slots: SlotKey[];
  dish: string;
  proteins: string[];
  types: string[];
  /** Ticks from an earlier visit to the card for this meal. */
  ticked: { proteins: string[]; types: string[] };
}

export type Attendance = Record<Day, number[]> & {
  lunch?: Record<Day, number[]>;
  mix?: SourceMix;
  /** Kept with the plan, like the mix. Missing on plans made before these existed. */
  goal?: WeightGoal;
  exercise?: Exercise;
  /** Ingredient replacements made in the current dishes, per meal. A meal that gets a new dish is forgotten here. */
  swaps?: Partial<Record<SlotKey, SwapState>>;
  /** Meals whose dish the user wrote by hand (the Edit link, or a dish written out in the feedback). */
  manual?: SlotKey[];
  /**
   * The dishes of this plan (the meal lines, as written) that are previous meals. Every other
   * dish the planner wrote is a new one. Missing on plans made before this was kept: not known.
   */
  previous?: string[];
  /** This week's wishes for the meals that were changed through feedback. Temporary: see SlotWishes. */
  wishes?: Partial<Record<SlotKey, SlotWishes>>;
  /** True when the plan was asked for with the solver switched on. */
  solver?: boolean;
  /** The solver's amounts and figures for the dishes of this plan. Only on plans made with the solver. */
  nutrition?: SolverPlan;
};

export function isSlotKey(value: unknown): value is SlotKey {
  return typeof value === "string" && (SLOT_KEYS as readonly string[]).includes(value);
}

/** What a slot holds when nobody is home for that meal. */
export const NO_MEAL = "—";

/** Two meals that share one dish (cook once, eat twice). Worked out per week, never fixed to particular days. */
export type SlotPair = readonly [SlotKey, SlotKey];

export function slotMeal(slot: SlotKey): "lunch" | "dinner" {
  return slot.endsWith("_lunch") ? "lunch" : "dinner";
}

/** True if the slot holds a real dish (not empty and not the nobody-home dash). */
export function hasDish(meals: Partial<Record<SlotKey, string>>, slot: SlotKey): boolean {
  const text = meals[slot];
  return typeof text === "string" && text.trim() !== "" && text.trim() !== NO_MEAL;
}

/**
 * The other meals that currently hold exactly the same dish. A new plan only
 * pairs lunch with lunch and dinner with dinner, but the household can ask for
 * any two meals to be the same, and those are a pair too.
 */
export function sameDishPartners(meals: Partial<Record<SlotKey, string>>, slot: SlotKey): SlotKey[] {
  if (!hasDish(meals, slot)) return [];
  return SLOT_KEYS.filter((other) => other !== slot && meals[other] === meals[slot]);
}

/** "tue_dinner" -> "Tuesday dinner" */
export function slotLabel(slot: SlotKey): string {
  const [day, meal] = slot.split("_") as [Day, string];
  return `${DAY_NAMES[day]} ${meal}`;
}

export interface Person {
  id: number;
  name: string;
  eats_lunch: number;
  eats_dinner_default: number;
  /** Their picture, as a small image data URL. Null or missing: their initial is shown. */
  photo?: string | null;
}

export interface Rule {
  id: number;
  text: string;
  active: number;
}

/**
 * The nutrition values of ONE serving of a recipe, as written by the household (from a
 * packet, a book or a website). Each is null when not filled in. Energy is in kcal, salt
 * and everything else in grams.
 */
export const NUTRITION_FIELDS = [
  { key: "kcal", label: "Energy", unit: "kcal" },
  { key: "fat_g", label: "Fat", unit: "g" },
  { key: "saturated_fat_g", label: "Saturated fat", unit: "g" },
  { key: "carbs_g", label: "Carbohydrate", unit: "g" },
  { key: "sugar_g", label: "Sugars", unit: "g" },
  { key: "fibre_g", label: "Fibre", unit: "g" },
  { key: "protein_g", label: "Protein", unit: "g" },
  { key: "salt_g", label: "Salt", unit: "g" },
] as const;
export type NutritionKey = (typeof NUTRITION_FIELDS)[number]["key"];
export type RecipeNutrition = Record<NutritionKey, number | null>;

/** "45 min", "1 h" or "1 h 20 min". */
export function formatMinutes(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours > 0 ? `${hours} h` : "", rest > 0 || hours === 0 ? `${rest} min` : ""].filter(Boolean).join(" ");
}

/** A recipe's total time: as written, or preparation plus cooking when both are known. Null when not known. */
export function totalMinutes(recipe: Pick<Recipe, "prep_minutes" | "cook_minutes" | "total_minutes">): number | null {
  if (recipe.total_minutes) return recipe.total_minutes;
  return recipe.prep_minutes && recipe.cook_minutes ? recipe.prep_minutes + recipe.cook_minutes : null;
}

export interface Recipe {
  id: number;
  name: string;
  /** Comma-separated, or null when there are none. */
  tags: string | null;
  /**
   * null: a lunch or dinner recipe, shown on the Recipes page and offered to the planner.
   * A name ("Desserts", "Cocktails", "Bread", "Snacks"): shown on the Other recipes page under that
   * category, and never offered to the planner.
   */
  category?: string | null;
  /** How many people it feeds (servings); null when not filled in. */
  serves: number | null;
  /** Preparation, cooking and total time in minutes; null when not filled in. */
  prep_minutes?: number | null;
  cook_minutes?: number | null;
  total_minutes?: number | null;
  /** Nutrition values of one serving. With energy filled in, the solver uses them (see lib/estimate.ts). */
  nutrition?: RecipeNutrition;
  /** Free text, usually one ingredient per line. Empty when not filled in. */
  ingredients: string;
  /** The step-by-step method. Empty when not filled in. */
  recipe: string;
  active: number;
  /**
   * The parts of the plate this recipe covers, set by hand in the recipe file. Absent (or null) when
   * not set: the parts are then worked out from the ingredients, the name and the tags (lib/plate.ts).
   */
  plate?: PlatePart[] | null;
}

/** The three parts of a plate. A recipe that covers all three is a complete meal. */
export const PLATE_PARTS = ["protein", "vegetables", "starch"] as const;
export type PlatePart = (typeof PLATE_PARTS)[number];

export type DislikeKind = "ingredient" | "recipe";

/** A meal a person especially likes: suggested more often than other dishes. */
export interface Favourite {
  id: number;
  person_id: number;
  meal: string;
  created_at: string;
}

export interface Dislike {
  id: number;
  person_id: number | null;
  /** "ingredient": never in any dish. "recipe": never suggest that dish (its ingredients are fine elsewhere). */
  kind: DislikeKind;
  item: string;
  reason: string | null;
  source: "feedback" | "manual";
  created_at: string;
}

export type PlanStatus = "draft" | "accepted" | "rejected";

export interface PlanRow {
  id: number;
  week_start: string;
  status: PlanStatus;
  attendance_json: string;
  meals_json: string;
  created_at: string;
  updated_at: string;
}

/** A plan as sent to the browser (JSON columns parsed). */
export interface Plan {
  id: number;
  week_start: string;
  status: PlanStatus;
  attendance: Attendance;
  meals: Meals;
  created_at: string;
  updated_at: string;
}

export interface Components {
  veg: boolean;
  protein: boolean;
  carb: boolean;
}

/** What the plan endpoints return alongside the plan itself. */
export interface PlanResult {
  plan: Plan;
  /** The exact plain-text output from renderPlan(). */
  text: string;
  /** Hard validation failures that survived the retry (shown as a warning banner). */
  failures: string[];
  /** Soft warnings (e.g. model self-reported a missing vegetable). */
  warnings: string[];
  /** For a new plan made with a "use up" list: the listed ingredients each meal uses. Not saved. */
  kitchen?: Partial<Record<SlotKey, string[]>>;
}

export interface FeedbackResult extends PlanResult {
  changed_slots: SlotKey[];
  /** Saved permanently. `text` is e.g. "Learned: Person2 dislikes aubergine"; `id` lets the UI undo it. */
  learned: LearnedDislike[];
  /** Avoided for this plan only and NOT saved. The UI can offer to make them permanent. */
  this_week_only: TemporaryAvoid[];
  /** e.g. "Monday dinner also changed because it is the same dish" */
  notes: string[];
  /**
   * Meals that were NOT changed, because they were already changed CHANGES_BEFORE_PICKER times:
   * the page opens the dish picker for them.
   */
  pick?: SlotKey[];
}

export interface LearnedDislike {
  id: number;
  text: string;
}

export interface TemporaryAvoid {
  person_id: number | null;
  kind: DislikeKind;
  item: string;
  /** e.g. "This week only: no salmon (not remembered)" */
  text: string;
}

/**
 * The categories of "Other recipes" that the planner may add to a meal: the ones whose name
 * says side, dip, sauce, dressing and the like. Every other category (Bread, Desserts,
 * Cocktails, Snacks, Jams and whatever else the household makes up) is for the household to
 * read and is never used in a plan.
 */
const GOES_WITH_A_MEAL = /\bsides?\b|side dish|dips?\b|sauce|salsa|dressing|vinaigrette|marinade|relish|chutney|pickle|condiment|topping|garnish|slaw/i;

/** True for a recipe that may go with a lunch or dinner as a side, a dip, a sauce or a dressing. */
export function isAccompaniment(recipe: Pick<Recipe, "category">): boolean {
  return !!recipe.category && GOES_WITH_A_MEAL.test(recipe.category);
}
