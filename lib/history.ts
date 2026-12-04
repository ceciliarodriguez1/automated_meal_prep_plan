// The household's meal history as plain-text files:
//   previous_meals_examples/Past_week_plans_no_AI.txt  – what was cooked before this app (read only)
//   previous_meals_examples/past_week_plans_AI.txt     – every plan accepted in this app (written here)
//   previous_meals_examples/all_recipes_cooked.txt     – every distinct recipe name from the two files above,
//                                                        split into lunch and dinner (written here)
// Both are read on every AI call so the planner can learn the household's taste.
import fs from "node:fs";
import path from "node:path";
import { DAYS, DAY_NAMES, type Day, type Meals, type SlotKey } from "./types";
import { GLUTEN_NOTE } from "./validate";

export const MANUAL_HISTORY_FILE = "Past_week_plans_no_AI.txt";
export const AI_HISTORY_FILE = "past_week_plans_AI.txt";
export const UNIQUE_RECIPES_FILE = "all_recipes_cooked.txt";
const FILE_HEADER = "WEEKLY MEAL PLANS";

export function historyDir(): string {
  return process.env.MEAL_HISTORY_DIR || path.join(/*turbopackIgnore: true*/ process.cwd(), "previous_meals_examples");
}

export interface HistoryWeek {
  /** e.g. "29 September 2025" */
  label: string;
  /** Dish names as written, in order, without empty slots. */
  dishes: string[];
  /** The same dishes, split by the meal they were eaten at. */
  lunches: string[];
  dinners: string[];
}

/** Entries that are not dishes. */
const NOT_A_DISH = /^(—|-|–|leftovers?|)$/i;

/** Parse the "Week of … / Monday / Lunch: … / Dinner: …" text format. */
export function parseHistory(text: string): HistoryWeek[] {
  const weeks: HistoryWeek[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    const week = line.match(/^Week of (.+)$/i);
    if (week) {
      weeks.push({ label: week[1].trim(), dishes: [], lunches: [], dinners: [] });
      continue;
    }
    const meal = line.match(/^(Lunch|Dinner):\s*(.*)$/i);
    if (meal && weeks.length > 0) {
      const dish = meal[2].replace(GLUTEN_NOTE, "").replace(/\s+/g, " ").trim();
      if (NOT_A_DISH.test(dish)) continue;
      const current = weeks[weeks.length - 1];
      current.dishes.push(dish);
      (meal[1].toLowerCase() === "lunch" ? current.lunches : current.dinners).push(dish);
    }
  }
  return weeks;
}

/** Each distinct dish with the number of weeks it appeared in, most frequent first. */
export function dishFrequency(weeks: HistoryWeek[]): Array<{ dish: string; weeks: number }> {
  const counts = new Map<string, { dish: string; weeks: number }>();
  for (const week of weeks) {
    const seen = new Set<string>();
    for (const dish of week.dishes) {
      const key = dish.toLowerCase().replace(/[’']/g, "'");
      if (seen.has(key)) continue;
      seen.add(key);
      const entry = counts.get(key) ?? { dish, weeks: 0 };
      entry.weeks += 1;
      counts.set(key, entry);
    }
  }
  return [...counts.values()].sort((a, b) => b.weeks - a.weeks || a.dish.localeCompare(b.dish));
}

function readWeeks(file: string): HistoryWeek[] {
  try {
    return parseHistory(fs.readFileSync(/*turbopackIgnore: true*/ path.join(/*turbopackIgnore: true*/ historyDir(), file), "utf8"));
  } catch {
    return []; // a missing file just means no history yet
  }
}

export interface MealHistory {
  /** Cooked before this app existed. */
  manual: HistoryWeek[];
  /** Plans accepted in this app. */
  approved: HistoryWeek[];
}

export function loadHistory(): MealHistory {
  const history = { manual: readWeeks(MANUAL_HISTORY_FILE), approved: readWeeks(AI_HISTORY_FILE) };
  syncUniqueRecipes(history);
  return history;
}

/** Every distinct dish name in the history, split by meal, alphabetical. */
export function uniqueRecipes(history: MealHistory): { lunch: string[]; dinner: string[] } {
  const collect = (pick: (week: HistoryWeek) => string[]) => {
    const seen = new Map<string, string>();
    for (const week of [...history.manual, ...history.approved]) {
      for (const dish of pick(week)) {
        const key = dish.toLowerCase().replace(/[’']/g, "'");
        if (!seen.has(key)) seen.set(key, dish);
      }
    }
    return [...seen.values()].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
  };
  return { lunch: collect((w) => w.lunches), dinner: collect((w) => w.dinners) };
}

/**
 * Keep all_recipes_cooked.txt in step with the two meal-plan files. It lists
 * every distinct recipe name ever cooked or accepted, split into lunch and
 * dinner. Rewritten only when its content would change.
 */
export function syncUniqueRecipes(history: MealHistory): void {
  const { lunch, dinner } = uniqueRecipes(history);
  if (lunch.length === 0 && dinner.length === 0) return;
  const text = [
    "ALL RECIPES COOKED OR ACCEPTED",
    `Made automatically from ${MANUAL_HISTORY_FILE} and ${AI_HISTORY_FILE}. Do not edit: it is rewritten whenever those change.`,
    "",
    `LUNCH (${lunch.length})`,
    ...lunch,
    "",
    `DINNER (${dinner.length})`,
    ...dinner,
    "",
  ].join("\n");
  try {
    const dir = historyDir();
    const file = path.join(/*turbopackIgnore: true*/ dir, UNIQUE_RECIPES_FILE);
    let current = "";
    try {
      current = fs.readFileSync(/*turbopackIgnore: true*/ file, "utf8");
    } catch {
      /* not written yet */
    }
    if (current !== text) {
      fs.mkdirSync(/*turbopackIgnore: true*/ dir, { recursive: true });
      fs.writeFileSync(/*turbopackIgnore: true*/ file, text, "utf8");
    }
  } catch (error) {
    console.error(error); // never let this stop a plan being made
  }
}

/** "2026-11-16" -> "16 November 2026" */
export function weekLabel(weekStart: string): string {
  return new Date(`${weekStart}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** One week in the same style as the hand-written history file. */
export function formatWeekBlock(weekStart: string, meals: Meals): string {
  const lines = [`Week of ${weekLabel(weekStart)}`];
  for (const day of DAYS) {
    lines.push(DAY_NAMES[day], `  Lunch: ${meals[`${day}_lunch`]}`, `  Dinner: ${meals[`${day}_dinner`]}`);
  }
  return lines.join("\n");
}

/**
 * Add an accepted plan to past_week_plans_AI.txt. If that week is already in
 * the file (the plan was changed after being accepted, or another plan for the
 * same week was accepted), its block is replaced instead of duplicated.
 * Returns the path written.
 */
export function recordAcceptedPlan(weekStart: string, meals: Meals): string {
  const dir = historyDir();
  const file = path.join(/*turbopackIgnore: true*/ dir, AI_HISTORY_FILE);
  fs.mkdirSync(/*turbopackIgnore: true*/ dir, { recursive: true });

  let existing = "";
  try {
    existing = fs.readFileSync(/*turbopackIgnore: true*/ file, "utf8");
  } catch {
    /* first accepted plan: file does not exist yet */
  }

  const label = weekLabel(weekStart);
  // Split into week blocks, dropping the header and blank padding.
  const blocks = existing
    .split(/\r?\n(?=Week of )/)
    .map((block) => block.trim())
    .filter((block) => /^Week of /i.test(block));
  const block = formatWeekBlock(weekStart, meals);
  const index = blocks.findIndex((b) => b.split(/\r?\n/)[0].trim().toLowerCase() === `week of ${label}`.toLowerCase());
  if (index === -1) blocks.push(block);
  else blocks[index] = block;

  fs.writeFileSync(/*turbopackIgnore: true*/ file, `${FILE_HEADER}\n\n${blocks.join("\n\n")}\n`, "utf8");
  loadHistory(); // refreshes all_recipes_cooked.txt
  return file;
}

/** Take a week out of past_week_plans_AI.txt (the plan was rejected after being accepted). */
export function removeRecordedPlan(weekStart: string): void {
  const file = path.join(/*turbopackIgnore: true*/ historyDir(), AI_HISTORY_FILE);
  let existing: string;
  try {
    existing = fs.readFileSync(/*turbopackIgnore: true*/ file, "utf8");
  } catch {
    return; // nothing recorded yet
  }
  const heading = `week of ${weekLabel(weekStart)}`.toLowerCase();
  const blocks = existing
    .split(/\r?\n(?=Week of )/)
    .map((block) => block.trim())
    .filter((block) => /^Week of /i.test(block));
  const kept = blocks.filter((b) => b.split(/\r?\n/)[0].trim().toLowerCase() !== heading);
  if (kept.length === blocks.length) return;
  fs.writeFileSync(
    /*turbopackIgnore: true*/ file,
    kept.length > 0 ? `${FILE_HEADER}\n\n${kept.join("\n\n")}\n` : `${FILE_HEADER}\n`,
    "utf8",
  );
  loadHistory(); // refreshes all_recipes_cooked.txt
}

/** Two spellings of a dish count as the same when only capitals or the style of apostrophe differ. */
const dishKey = (dish: string) => dish.toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, " ").trim();

/**
 * Add dishes the user wrote by hand to Past_week_plans_no_AI.txt, under the week
 * they were accepted for. A dish already in that file for the same meal (lunch or
 * dinner) is left out, so nothing is listed twice. Nothing is ever taken out of
 * that file. Returns the dishes that were added.
 */
export function recordManualDishes(weekStart: string, entries: Array<{ slot: SlotKey; dish: string }>): string[] {
  const dir = historyDir();
  const file = path.join(/*turbopackIgnore: true*/ dir, MANUAL_HISTORY_FILE);
  let existing = "";
  try {
    existing = fs.readFileSync(/*turbopackIgnore: true*/ file, "utf8");
  } catch {
    /* no hand-written history yet */
  }

  const known = { lunch: new Set<string>(), dinner: new Set<string>() };
  for (const week of parseHistory(existing)) {
    for (const dish of week.lunches) known.lunch.add(dishKey(dish));
    for (const dish of week.dinners) known.dinner.add(dishKey(dish));
  }

  const added: string[] = [];
  const lines: string[] = [];
  for (const { slot, dish } of entries) {
    const [day, meal] = slot.split("_") as [Day, "lunch" | "dinner"];
    const name = dish.replace(GLUTEN_NOTE, "").replace(/\s+/g, " ").trim();
    if (NOT_A_DISH.test(name) || known[meal].has(dishKey(name))) continue;
    known[meal].add(dishKey(name));
    added.push(name);
    lines.push(DAY_NAMES[day], `  ${meal === "lunch" ? "Lunch" : "Dinner"}: ${dish.replace(/\s+/g, " ").trim()}`);
  }
  if (lines.length === 0) return [];

  const heading = `Week of ${weekLabel(weekStart)}`;
  const all = existing.split(/\r?\n/);
  const start = all.findIndex((line) => line.trim().toLowerCase() === heading.toLowerCase());
  let text: string;
  if (start === -1) {
    const body = existing.trim() === "" ? FILE_HEADER : existing.replace(/\s+$/, "");
    text = `${body}\n\n${heading}\n${lines.join("\n")}\n`;
  } else {
    // The week is already there: add the new lines at the end of its block.
    let end = all.findIndex((line, i) => i > start && /^Week of /i.test(line.trim()));
    if (end === -1) end = all.length;
    while (end > start + 1 && all[end - 1].trim() === "") end -= 1;
    all.splice(end, 0, ...lines);
    text = all.join("\n").replace(/\s*$/, "\n");
  }
  fs.mkdirSync(/*turbopackIgnore: true*/ dir, { recursive: true });
  fs.writeFileSync(/*turbopackIgnore: true*/ file, text, "utf8");
  loadHistory(); // refreshes all_recipes_cooked.txt
  return added;
}
