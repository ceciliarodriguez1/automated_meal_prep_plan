// The household recipe list, stored as files so they are easy to read, edit and back up:
//   recipes/individual_recepies/<recipe-name>.json  – one file per lunch or dinner recipe, always with the same fields
//   recipes/other_recipes/<recipe-name>.json        – one file per recipe that has a category (a dessert, a cocktail,
//                                                     a snack): never a meal, never given to the planner
//   recipes/index.json                              – the name and tags of every lunch and dinner recipe (what the planner chooses from)
//   recipes/all_recipes.json                        – every lunch and dinner recipe in full, in one file
// The index and the all-recipes file are rebuilt automatically; edit the recipe files, not those two.
// A recipe file put straight into recipes/ is moved into individual_recepies/ the next time the list is read.
// The folder follows the category: a recipe that gets a category is moved to other_recipes/, and one that
// loses it is moved back. A file put into other_recipes/ by hand with no category gets the category "Other".
import fs from "node:fs";
import path from "node:path";
import { getDb } from "./db";
import { computedPlate, samePlate, toPlate } from "./plate";
import { NUTRITION_FIELDS, isAccompaniment, type NutritionKey, type PlatePart, type Recipe, type RecipeNutrition } from "./types";

const INDEX_FILE = "index.json";
const ALL_FILE = "all_recipes.json";
const DERIVED = new Set([INDEX_FILE, ALL_FILE]);
/** The folder inside recipes/ that holds the recipe files. The name is the owner's spelling. */
export const INDIVIDUAL_DIR = "individual_recepies";
/** The folder inside recipes/ for the recipes that have a category, which are not meals. */
export const OTHER_DIR = "other_recipes";
/** The category of a file found in that folder with none written in it. */
const UNNAMED_CATEGORY = "Other";

type Folder = typeof INDIVIDUAL_DIR | typeof OTHER_DIR;
interface Entry {
  folder: Folder;
  fileName: string;
  data: RecipeFile;
}
const folderOf = (data: RecipeFile): Folder => (data.category ? OTHER_DIR : INDIVIDUAL_DIR);
const inFolder = (folder: Folder, fileName = "") => path.join(/*turbopackIgnore: true*/ recipesDir(), folder, fileName);

export function recipesDir(): string {
  return process.env.RECIPES_DIR || path.join(/*turbopackIgnore: true*/ process.cwd(), "recipes");
}

/**
 * What is inside a recipe file. Every file has exactly these fields, in this order.
 * A field left empty is still written: tags [], serves null, ingredients "" or recipe "".
 * The one exception is "plate", the last field, which is written only when it was set by hand.
 */
interface RecipeFile {
  /** Where the recipe came from, for example "paprika_2_dec_26". Always the first field; "" when not known. */
  source: string;
  id: number;
  name: string;
  tags: string[];
  /** null for a lunch or dinner recipe; the category's name for one kept under Other recipes. */
  category: string | null;
  serves: number | null;
  prep_minutes: number | null;
  cook_minutes: number | null;
  total_minutes: number | null;
  ingredients: string;
  recipe: string;
  /** Per serving. Every key is always written; null when not known. */
  nutrition: RecipeNutrition;
  active: boolean;
  /**
   * Set by hand only: the parts of the plate the recipe covers, for example ["protein", "vegetables"].
   * It replaces what lib/plate.ts works out. Not in the file at all when it was not set.
   */
  plate?: PlatePart[];
}

export interface RecipeInput {
  source?: unknown;
  name?: string;
  tags?: unknown;
  category?: unknown;
  serves?: unknown;
  prep_minutes?: unknown;
  cook_minutes?: unknown;
  total_minutes?: unknown;
  nutrition?: unknown;
  ingredients?: unknown;
  recipe?: unknown;
  active?: boolean;
  /** A list of parts sets them by hand; null goes back to what is worked out; undefined leaves it. */
  plate?: unknown;
}

function slug(name: string): string {
  const base = name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (!base) return "recipe";
  // "index" would collide with index.json.
  return base === "index" ? "index-recipe" : base;
}

function splitTags(tags: unknown): string[] {
  if (Array.isArray(tags)) return tags.map((t) => String(t).trim()).filter(Boolean);
  if (typeof tags === "string") return tags.split(",").map((t) => t.trim()).filter(Boolean);
  return [];
}

/** The longest name a category may have. */
const MAX_CATEGORY_LENGTH = 40;

/** A category's name, tidied, or null for none (a lunch or dinner recipe). */
export function toCategory(value: unknown): string | null {
  const name = typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, MAX_CATEGORY_LENGTH).trim() : "";
  return name === "" ? null : name;
}

/** A whole number of people, or null when left empty or not a sensible number. */
function toServes(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Math.round(Number(value));
  return Number.isFinite(n) && n > 0 && n <= 99 ? n : null;
}

/** A number from text or a number: "45", 45, "45 min" or "12.5 g". NaN when there is none. */
function toNumber(value: unknown): number {
  if (typeof value === "number") return value;
  return typeof value === "string" && value.trim() !== "" ? Number.parseFloat(value.replace(",", ".")) : Number.NaN;
}

/** Whole minutes, up to a day; null when left empty or not a sensible number. */
function toMinutes(value: unknown): number | null {
  const n = Math.round(toNumber(value));
  return Number.isFinite(n) && n > 0 && n <= 1440 ? n : null;
}

// Other names a nutrition value may have in a file written by hand.
const NUTRITION_ALIASES: Record<NutritionKey, string[]> = {
  kcal: ["calories", "energy", "energy_kcal"],
  fat_g: ["fat", "total_fat"],
  saturated_fat_g: ["saturated_fat", "saturates", "saturated"],
  carbs_g: ["carbs", "carbohydrate", "carbohydrates"],
  sugar_g: ["sugar", "sugars"],
  fibre_g: ["fibre", "fiber", "fiber_g"],
  protein_g: ["protein"],
  salt_g: ["salt"],
};

/** The nutrition values of one serving: every key, each a number (one decimal at most) or null. */
function toNutrition(value: unknown): RecipeNutrition {
  const raw = typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
  const out = {} as RecipeNutrition;
  for (const { key } of NUTRITION_FIELDS) {
    const found = [key, ...NUTRITION_ALIASES[key]].map((name) => toNumber(raw[name])).find((n) => Number.isFinite(n));
    out[key] = found !== undefined && found >= 0 && found <= 5000 ? Math.round(found * 10) / 10 : null;
  }
  return out;
}

/** Free text; a list written by hand in a file (["leeks", "carrots"]) becomes one line each. */
function toText(value: unknown): string {
  if (Array.isArray(value)) return value.map((v) => String(v).trim()).filter(Boolean).join("\n");
  return typeof value === "string" ? value.trim() : "";
}

/** Where a recipe came from: one line of text, "" when the file does not say. */
function toSource(value: unknown): string {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
}

/**
 * The parts of the plate set by hand, kept only for a lunch or dinner recipe and only when they
 * are not what the recipe's own words give anyway. Otherwise the field is not written.
 */
function withPlate(data: RecipeFile, plate: PlatePart[] | null): RecipeFile {
  const { plate: _old, ...rest } = data;
  void _old;
  const tags = rest.tags.join(", ");
  const keep = plate !== null && !rest.category && !samePlate(plate, computedPlate({ ...rest, tags }));
  return keep ? { ...rest, plate } : rest;
}

/** The same fields, in the same order, for every file. */
function normalise(raw: Record<string, unknown>): RecipeFile {
  const plate = toPlate(raw.plate);
  return {
    source: toSource(raw.source),
    id: Number.isInteger(raw.id) ? (raw.id as number) : 0,
    name: String(raw.name).trim(),
    tags: splitTags(raw.tags),
    category: toCategory(raw.category),
    // A file written by hand may say "servings", "prep_time", "cook_time" (or "cooking_time") and "total_time".
    serves: toServes(raw.serves ?? raw.servings),
    prep_minutes: toMinutes(raw.prep_minutes ?? raw.prep_time),
    cook_minutes: toMinutes(raw.cook_minutes ?? raw.cook_time ?? raw.cooking_time),
    total_minutes: toMinutes(raw.total_minutes ?? raw.total_time),
    ingredients: toText(raw.ingredients),
    recipe: toText(raw.recipe),
    nutrition: toNutrition(raw.nutrition),
    active: raw.active !== false,
    // Written by hand in a file, the parts are kept as they are (see withPlate for the ones set in the app).
    ...(plate ? { plate } : {}),
  };
}

function toRecipe(file: RecipeFile): Recipe {
  return {
    id: file.id,
    name: file.name,
    tags: file.tags.length > 0 ? file.tags.join(", ") : null,
    category: file.category,
    serves: file.serves,
    prep_minutes: file.prep_minutes,
    cook_minutes: file.cook_minutes,
    total_minutes: file.total_minutes,
    ingredients: file.ingredients,
    recipe: file.recipe,
    nutrition: file.nutrition,
    active: file.active ? 1 : 0,
    ...(file.plate ? { plate: file.plate } : {}),
  };
}

/** A file name in `dir` that no other file has: "name.json", then "name-2.json", and so on. */
function freeName(dir: string, fileName: string): string {
  const base = fileName.replace(/\.json$/, "");
  let name = fileName;
  for (let n = 2; fs.existsSync(/*turbopackIgnore: true*/ path.join(/*turbopackIgnore: true*/ dir, name)); n++) name = `${base}-${n}.json`;
  return name;
}

/**
 * The folders of recipe files. Created on first use, bringing across any recipes still in the
 * old database table. Recipe files that lie in recipes/ itself (where they were kept before,
 * and where one may be put by hand) are moved in with the lunch and dinner recipes.
 */
function ensureDir(): void {
  const root = recipesDir();
  const dir = inFolder(INDIVIDUAL_DIR);
  const isNew = !fs.existsSync(/*turbopackIgnore: true*/ root);
  fs.mkdirSync(/*turbopackIgnore: true*/ dir, { recursive: true });
  fs.mkdirSync(/*turbopackIgnore: true*/ inFolder(OTHER_DIR), { recursive: true });
  for (const fileName of fs.readdirSync(/*turbopackIgnore: true*/ root)) {
    if (!fileName.endsWith(".json") || DERIVED.has(fileName)) continue;
    fs.renameSync(/*turbopackIgnore: true*/ path.join(/*turbopackIgnore: true*/ root, fileName), path.join(/*turbopackIgnore: true*/ dir, freeName(dir, fileName)));
  }
  if (!isNew) return;
  try {
    const rows = getDb().prepare("SELECT * FROM recipes ORDER BY id").all() as Array<{ id: number; name: string; tags: string | null; active: number }>;
    for (const row of rows) {
      writeFile(INDIVIDUAL_DIR, normalise({ id: row.id, name: row.name, tags: row.tags, active: !!row.active }), null);
    }
  } catch {
    /* no old table: nothing to bring across */
  }
}

/** Every recipe of both folders, each in the folder its category asks for. */
function readAll(): Entry[] {
  ensureDir();
  const out: Entry[] = [];
  for (const folder of [INDIVIDUAL_DIR, OTHER_DIR] as const) {
    for (const fileName of fs.readdirSync(/*turbopackIgnore: true*/ inFolder(folder))) {
      if (!fileName.endsWith(".json") || DERIVED.has(fileName)) continue;
      try {
        const text = fs.readFileSync(/*turbopackIgnore: true*/ inFolder(folder, fileName), "utf8");
        const raw = JSON.parse(text);
        if (typeof raw !== "object" || raw === null || typeof raw.name !== "string" || !raw.name.trim()) continue;
        const data = normalise(raw);
        // A file put with the other recipes by hand is one of them, also with no category written.
        if (folder === OTHER_DIR && !data.category) data.category = UNNAMED_CATEGORY;
        out.push({ folder, fileName, data });
        // Bring an older or hand-written file into the standard format (ids are given below).
        if (data.id > 0 && text !== serialise(data)) writeFile(folder, data, fileName);
      } catch {
        /* skip a file that is not valid JSON rather than break the whole list */
      }
    }
  }
  // Files added by hand may have no id yet, or the id of a recipe in the other folder: give them one.
  let next = Math.max(0, ...out.map((r) => r.data.id)) + 1;
  const seen = new Set<number>();
  for (const entry of out) {
    if (entry.data.id <= 0 || seen.has(entry.data.id)) {
      entry.data.id = next++;
      writeFile(entry.folder, entry.data, entry.fileName);
    }
    seen.add(entry.data.id);
  }
  // A category written into a file by hand: the file goes to the folder that fits it.
  for (const entry of out) place(entry);
  return out.sort((a, b) => a.data.name.localeCompare(b.data.name, undefined, { sensitivity: "base" }));
}

/** Write a recipe where its category says it belongs, and take it out of the other folder if it was there. */
function place(entry: Entry, data: RecipeFile = entry.data): void {
  const folder = folderOf(data);
  if (folder === entry.folder) {
    if (data !== entry.data) entry.fileName = writeFile(folder, data, entry.fileName);
  } else {
    const fileName = writeFile(folder, data, null);
    fs.rmSync(/*turbopackIgnore: true*/ inFolder(entry.folder, entry.fileName), { force: true });
    entry.folder = folder;
    entry.fileName = fileName;
  }
  entry.data = data;
}

function serialise(data: unknown): string {
  return `${JSON.stringify(data, null, 2)}\n`;
}

/** Write one recipe file. Returns the file name used. */
function writeFile(folder: Folder, data: RecipeFile, currentFileName: string | null): string {
  const dir = inFolder(folder);
  let fileName = `${slug(data.name)}.json`;
  // Avoid overwriting a different recipe that happens to have the same file name.
  for (let n = 2; fileName !== currentFileName && fs.existsSync(/*turbopackIgnore: true*/ path.join(/*turbopackIgnore: true*/ dir, fileName)); n++) {
    fileName = `${slug(data.name)}-${n}.json`;
  }
  fs.writeFileSync(/*turbopackIgnore: true*/ path.join(/*turbopackIgnore: true*/ dir, fileName), serialise(data), "utf8");
  if (currentFileName && currentFileName !== fileName) {
    fs.rmSync(/*turbopackIgnore: true*/ path.join(/*turbopackIgnore: true*/ dir, currentFileName), { force: true });
  }
  return fileName;
}

function writeIfChanged(file: string, text: string) {
  let current = "";
  try {
    current = fs.readFileSync(/*turbopackIgnore: true*/ file, "utf8");
  } catch {
    /* not written yet */
  }
  if (current !== text) fs.writeFileSync(/*turbopackIgnore: true*/ file, text, "utf8");
}

/**
 * Keep index.json (names and tags) and all_recipes.json (everything) in step with the files of the
 * lunch and dinner recipes. The recipes that have a category are in neither: they are not meals.
 */
function writeDerived(everything: Entry[]) {
  const dir = recipesDir();
  const all = everything.filter((entry) => entry.folder === INDIVIDUAL_DIR);
  const note = `Made automatically from the recipe files in the ${INDIVIDUAL_DIR} folder. Edit those, not this file.`;
  writeIfChanged(
    path.join(/*turbopackIgnore: true*/ dir, INDEX_FILE),
    serialise({ note, recipes: all.map(({ fileName, data }) => ({ name: data.name, tags: data.tags, active: data.active, file: `${INDIVIDUAL_DIR}/${fileName}` })) }),
  );
  writeIfChanged(
    path.join(/*turbopackIgnore: true*/ dir, ALL_FILE),
    serialise({ note, recipes: all.map(({ data }) => data) }),
  );
}

export function listRecipes(activeOnly = false): Recipe[] {
  const all = readAll();
  writeDerived(all);
  return all.map((r) => toRecipe(r.data)).filter((r) => !activeOnly || r.active);
}

/**
 * The lunch and dinner recipes: the only ones the planner may choose from, as a new dish or as
 * an old one. A recipe that was given a category (a dessert, a cocktail, a snack) is kept under
 * Other recipes, in its own folder, and is never a meal.
 */
export function listMealRecipes(activeOnly = false): Recipe[] {
  return listRecipes(activeOnly).filter((recipe) => !recipe.category);
}

/**
 * The other recipes that may go WITH a meal (a side, a dip, a sauce, a dressing), never as the
 * meal itself. Every other category is for the household only: see isAccompaniment().
 */
export function listAccompaniments(): Recipe[] {
  return listRecipes().filter(isAccompaniment);
}

export function createRecipe(input: RecipeInput & { name: string }): void {
  const id = Math.max(0, ...readAll().map((r) => r.data.id)) + 1;
  const made = normalise({ ...input, id });
  const data = withPlate(made, made.plate ?? null);
  writeFile(folderOf(data), data, null);
  writeDerived(readAll());
}

export function updateRecipe(id: number, patch: RecipeInput): void {
  const entry = readAll().find((r) => r.data.id === id);
  if (!entry) return;
  let data = { ...entry.data };
  if (patch.name !== undefined && patch.name.trim()) data.name = patch.name.trim();
  if (patch.tags !== undefined) data.tags = splitTags(patch.tags);
  if (patch.category !== undefined) data.category = toCategory(patch.category);
  if (patch.serves !== undefined) data.serves = toServes(patch.serves);
  if (patch.prep_minutes !== undefined) data.prep_minutes = toMinutes(patch.prep_minutes);
  if (patch.cook_minutes !== undefined) data.cook_minutes = toMinutes(patch.cook_minutes);
  if (patch.total_minutes !== undefined) data.total_minutes = toMinutes(patch.total_minutes);
  if (patch.nutrition !== undefined) data.nutrition = toNutrition(patch.nutrition);
  if (patch.ingredients !== undefined) data.ingredients = toText(patch.ingredients);
  if (patch.recipe !== undefined) data.recipe = toText(patch.recipe);
  if (patch.active !== undefined) data.active = patch.active;
  // Only a save that says the parts looks at them: a file edited by hand keeps what it says.
  if (patch.plate !== undefined) data = withPlate(data, toPlate(patch.plate));
  else if (data.category) data = withPlate(data, null);
  // With a new category, or with none any more, the file changes folder.
  place(entry, data);
  writeDerived(readAll());
}

export function deleteRecipe(id: number): void {
  const entry = readAll().find((r) => r.data.id === id);
  if (entry) fs.rmSync(/*turbopackIgnore: true*/ inFolder(entry.folder, entry.fileName), { force: true });
  writeDerived(readAll());
}
