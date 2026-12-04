import {
  NO_MEAL,
  SLOT_KEYS,
  slotLabel,
  type Components,
  type Meals,
  type SlotKey,
  type SlotPair,
} from "./types";
import { ratingKey } from "./rating-key";

/**
 * Words that mark a pasta/bread-based dish. Any slot containing one of these
 * must also contain "gluten-free". Edit this list freely.
 */
export const GLUTEN_KEYWORDS = [
  "pasta",
  "spaghetti",
  "penne",
  "lasagne",
  "bread",
  "toast",
  "sandwich",
  "wrap",
  "pizza",
  "noodles",
];

export const GLUTEN_NOTE = "(1 portion gluten-free, 2 portions regular)";

export interface DislikeForCheck {
  item: string;
  /** Who it belongs to, for the message only ("Person2", "Household"). */
  owner?: string;
}

/** Very simple singular form of one word: "aubergines" -> "aubergine". */
function singularWord(word: string): string {
  if (word.length <= 3) return word;
  if (word.endsWith("ies")) return word.slice(0, -3) + "y"; // berries -> berry
  if (word.endsWith("oes")) return word.slice(0, -2); // tomatoes -> tomato
  if (/(ch|sh|ss|x|z)es$/.test(word)) return word.slice(0, -2); // radishes -> radish
  if (word.endsWith("s") && !word.endsWith("ss") && !word.endsWith("us")) return word.slice(0, -1);
  return word;
}

/** Lowercase, strip punctuation, singularise every word. */
export function normalise(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map(singularWord)
    .join(" ");
}

/** True if the slot text mentions the dislike item (substring, plural-insensitive). */
export function mentions(text: string, item: string): boolean {
  const needleRaw = item.trim().toLowerCase();
  if (!needleRaw) return false;
  if (text.toLowerCase().includes(needleRaw)) return true;
  const needle = normalise(item);
  return needle.length > 0 && normalise(text).includes(needle);
}

/** Slots whose text mentions any of the given dislike items. */
export function slotsMentioning(meals: Meals, items: string[]): SlotKey[] {
  return SLOT_KEYS.filter(
    (slot) => typeof meals[slot] === "string" && items.some((item) => mentions(meals[slot], item)),
  );
}

/**
 * Hard checks (spec section 7, items 1–4). `pairs` are the meals that must share
 * a dish this week. Returns human-readable failures;
 * an empty list means the plan is valid.
 */
/** Dislikes to check: one list for every slot, or a separate list per slot. */
export type DislikeScope = DislikeForCheck[] | Partial<Record<SlotKey, DislikeForCheck[]>>;

/** True when a rule of the household that is on asks for gluten-free food. Only then is the gluten note asked for. */
export function needsGlutenNote(rules: ReadonlyArray<{ text: string; active?: number | boolean }>): boolean {
  return rules.some((rule) => rule.active !== 0 && rule.active !== false && /c(o)?eliac|gluten/i.test(rule.text));
}

export function validatePlan(meals: unknown, dislikes: DislikeScope = [], pairs: readonly SlotPair[] = [], gluten = true): string[] {
  const dislikesFor = (slot: SlotKey): DislikeForCheck[] =>
    Array.isArray(dislikes) ? dislikes : (dislikes[slot] ?? []);
  const failures: string[] = [];

  // 1. Exactly the 10 slot keys, all non-empty strings.
  if (typeof meals !== "object" || meals === null || Array.isArray(meals)) {
    return ["The plan is not a JSON object with the 10 meal slots."];
  }
  const record = meals as Record<string, unknown>;
  for (const slot of SLOT_KEYS) {
    const value = record[slot];
    if (typeof value !== "string" || value.trim() === "") {
      failures.push(`Slot "${slot}" is missing or empty.`);
    }
  }
  for (const key of Object.keys(record)) {
    if (!(SLOT_KEYS as readonly string[]).includes(key)) {
      failures.push(`Unexpected key "${key}": only the 10 slot keys are allowed.`);
    }
  }

  const text = (slot: SlotKey): string | null => {
    const value = record[slot];
    return typeof value === "string" && value.trim() !== "" ? value : null;
  };

  // 2. Batch rule: the pairs worked out for this week must hold the same dish.
  for (const [a, b] of pairs) {
    const ta = text(a);
    const tb = text(b);
    if (ta !== null && tb !== null && ta !== tb) {
      failures.push(
        `Batch rule: ${a} and ${b} must be exactly the same dish (got "${ta}" and "${tb}").`,
      );
    }
  }

  for (const slot of SLOT_KEYS) {
    const value = text(slot);
    if (value === null) continue;

    // 3. Dislikes: hard programmatic check, independent of the model.
    for (const dislike of dislikesFor(slot)) {
      if (mentions(value, dislike.item)) {
        const owner = dislike.owner ? ` (${dislike.owner})` : "";
        failures.push(
          `Dislike: ${slot} ("${value}") contains "${dislike.item}"${owner}, which is forbidden.`,
        );
      }
    }

    // 4. Gluten note.
    const lower = value.toLowerCase();
    const keyword = GLUTEN_KEYWORDS.find((word) => lower.includes(word));
    if (gluten && keyword && !lower.includes("gluten-free")) {
      failures.push(
        `Gluten note: ${slot} ("${value}") mentions "${keyword}" so it must include the note ${GLUTEN_NOTE}.`,
      );
    }
  }

  return failures;
}

// Words in a meal line that are not ingredients: joining words, ways of cooking and sizes.
const NOT_AN_INGREDIENT = new Set(
  (
    "with and of the in on a an or to for style " +
    "roast roasted baked grilled steamed fried poached braised stewed crispy slow cooked pan one " +
    "fresh new baby mixed warm side homemade quick easy light"
  ).split(" "),
);

/** The ingredient words of a meal line, in their singular form, without the gluten note. */
export function ingredientWords(text: string): string[] {
  const words = normalise(text.replace(GLUTEN_NOTE, " "))
    .split(/[\s-]+/)
    .filter((word) => word.length > 1 && !/^\d+$/.test(word) && !NOT_AN_INGREDIENT.has(word));
  return [...new Set(words)];
}

/**
 * The ingredient words two different dishes share, when that is too many; otherwise none.
 * Too many is three or more that make up most of the smaller dish, or every
 * ingredient of the smaller dish (two at least). Sharing a protein and a
 * carbohydrate alone (chicken and rice twice) is allowed.
 */
export function sharedIngredients(a: string, b: string): string[] {
  const wordsA = ingredientWords(a);
  const wordsB = new Set(ingredientWords(b));
  const shared = wordsA.filter((word) => wordsB.has(word));
  const smaller = Math.min(wordsA.length, wordsB.size);
  const most = shared.length >= 3 && shared.length > smaller / 2;
  const all = shared.length >= 2 && shared.length === smaller;
  return most || all ? shared : [];
}

/**
 * Variety: two different dishes in the same week must not share most of their
 * ingredients, or the week feels like one meal eaten over and over. Judged from
 * the words of the meal lines. `concerns` limits the check to pairs that involve
 * at least one of the given meals (used when only some meals are being changed).
 */
export function varietyFailures(meals: unknown, concerns: (slot: SlotKey) => boolean = () => true): string[] {
  if (typeof meals !== "object" || meals === null) return [];
  const record = meals as Record<string, unknown>;
  // One entry per distinct dish, with every meal it is eaten at.
  // One dish written twice with a capital or a comma of difference is still one dish.
  const dishes = new Map<string, [string, SlotKey[]]>();
  for (const slot of SLOT_KEYS) {
    const value = record[slot];
    if (typeof value !== "string" || value.trim() === "" || value.trim() === NO_MEAL) continue;
    const key = normalise(value);
    dishes.set(key, [dishes.get(key)?.[0] ?? value, [...(dishes.get(key)?.[1] ?? []), slot]]);
  }
  const failures: string[] = [];
  const list = [...dishes.values()];
  for (let i = 0; i < list.length; i += 1) {
    for (let j = i + 1; j < list.length; j += 1) {
      const [textA, slotsA] = list[i];
      const [textB, slotsB] = list[j];
      if (![...slotsA, ...slotsB].some(concerns)) continue;
      const shared = sharedIngredients(textA, textB);
      if (shared.length === 0) continue;
      failures.push(
        `Variety: ${slotsA[0]} ("${textA}") and ${slotsB[0]} ("${textB}") share most of their ingredients (${shared.join(", ")}). Make them clearly different dishes.`,
      );
    }
  }
  return failures;
}

/**
 * Dishes rated one star must never come back. `banned` holds their rating keys
 * (see lib/rating-key.ts). A meal fails when it is one of those dishes, or its
 * line contains one as whole words ("Burgers" also stops "Turkey burgers with
 * salad"). `concerns` limits the check to the meals being changed.
 */
export function neverAgainFailures(meals: unknown, banned: readonly string[], concerns: (slot: SlotKey) => boolean = () => true): string[] {
  if (banned.length === 0 || typeof meals !== "object" || meals === null) return [];
  const record = meals as Record<string, unknown>;
  const failures: string[] = [];
  for (const slot of SLOT_KEYS) {
    const value = record[slot];
    if (typeof value !== "string" || !concerns(slot)) continue;
    const line = ` ${ratingKey(value)} `;
    const hit = banned.find((key) => key && line.includes(` ${key} `));
    if (hit) {
      failures.push(`One star: ${slot} ("${value}") is "${hit}", which the household rated 1 star and never wants again. Choose a different dish.`);
    }
  }
  return failures;
}

/**
 * No dish of the last two weeks comes back this week. `recent` holds those dishes
 * as they were written. A meal fails when it is the same dish (capitals, accents
 * and punctuation aside). `concerns` limits the check to the meals being written.
 */
export function repeatFailures(meals: unknown, recent: readonly string[], concerns: (slot: SlotKey) => boolean = () => true): string[] {
  if (recent.length === 0 || typeof meals !== "object" || meals === null) return [];
  const keys = new Set(recent.map(ratingKey).filter(Boolean));
  const record = meals as Record<string, unknown>;
  const failures: string[] = [];
  for (const slot of SLOT_KEYS) {
    const value = record[slot];
    if (typeof value !== "string" || !concerns(slot) || !keys.has(ratingKey(value))) continue;
    failures.push(`Too soon: ${slot} ("${value}") was eaten in the last two weeks. Choose a different dish.`);
  }
  return failures;
}

/**
 * Soft check (spec section 7, item 5). The model self-reports whether each
 * slot has veg / protein / carb. These are warnings only, never failures.
 */
export function componentWarnings(components: unknown, meals?: Partial<Record<SlotKey, string>>): string[] {
  if (typeof components !== "object" || components === null) return [];
  const record = components as Record<string, Partial<Components> | undefined>;
  const warnings: string[] = [];
  for (const slot of SLOT_KEYS) {
    const c = record[slot];
    if (!c || meals?.[slot]?.trim() === NO_MEAL) continue;
    const missing = [
      c.veg === false ? "vegetables" : null,
      c.protein === false ? "protein" : null,
      c.carb === false ? "a carbohydrate" : null,
    ].filter(Boolean);
    if (missing.length > 0) {
      warnings.push(`${slotLabel(slot)} may be missing ${missing.join(" and ")}.`);
    }
  }
  return warnings;
}
