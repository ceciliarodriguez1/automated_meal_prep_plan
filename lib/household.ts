// Whitelisted CRUD for the Household page tables.
import { addDislike, addFavourite, getDb, listDislikes, listFavourites, listPeople, listRules } from "./db";
import { syncRulesFile } from "./rules-file";
import { createRecipe, deleteRecipe, listRecipes, updateRecipe } from "./recipes";

export class BadRequest extends Error {}

type Row = Record<string, unknown>;

const flag = (v: unknown) => (v === true || v === 1 || v === "1" ? 1 : 0);
const text = (v: unknown, field: string, required = false): string | null => {
  const s = typeof v === "string" ? v.trim() : "";
  if (!s && required) throw new BadRequest(`"${field}" is required.`);
  return s || null;
};

/** The longest picture accepted, in characters of its data URL (about 220 KB of image). The page sends far less. */
const MAX_PHOTO_LENGTH = 300_000;

/** A person's picture: null to go back to their initial, or a small image the page has already cut to size. */
const photo = (v: unknown): string | null => {
  // A new person has no picture: nothing is sent for it.
  if (v === null || v === undefined || v === "") return null;
  if (typeof v !== "string" || !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v)) {
    throw new BadRequest("The picture must be a PNG, JPEG or WebP image.");
  }
  if (v.length > MAX_PHOTO_LENGTH) throw new BadRequest("That picture is too large.");
  return v;
};

/** Per table: the editable columns and how to clean each incoming value. */
const TABLES = {
  people: {
    list: listPeople,
    columns: {
      name: (v: unknown) => text(v, "name", true),
      eats_lunch: flag,
      eats_dinner_default: flag,
      photo,
    },
    required: ["name"],
  },
  rules: {
    list: () => listRules(),
    columns: { text: (v: unknown) => text(v, "text", true), active: flag },
    required: ["text"],
  },
  recipes: {
    list: () => listRecipes(),
    columns: {
      name: (v: unknown) => text(v, "name", true),
      tags: (v: unknown) => text(v, "tags"),
      active: flag,
    },
    required: ["name"],
  },
  dislikes: { list: listDislikes, columns: {}, required: [] },
  favourites: { list: listFavourites, columns: {}, required: [] },
} as const;

export type TableName = keyof typeof TABLES;

export function isTable(name: string): name is TableName {
  return Object.prototype.hasOwnProperty.call(TABLES, name);
}

export function listRows(table: TableName) {
  return TABLES[table].list();
}

export function createRow(table: TableName, body: Row) {
  if (table === "dislikes") {
    const item = text(body.item, "item", true)!;
    const personId = body.person_id === null || body.person_id === "" || body.person_id === undefined
      ? null
      : Number(body.person_id);
    if (personId !== null && !listPeople().some((p) => p.id === personId)) {
      throw new BadRequest("Unknown person.");
    }
    const inserted = addDislike({
      capital: true, // added on the Household page
      person_id: personId,
      item,
      kind: body.kind === "recipe" ? "recipe" : "ingredient",
      reason: text(body.reason, "reason"),
      source: "manual",
    });
    if (inserted === null) throw new BadRequest("That dislike is already on the list for this person.");
    return;
  }
  if (table === "favourites") {
    const meal = text(body.meal, "meal", true)!;
    const personId = Number(body.person_id);
    if (!listPeople().some((p) => p.id === personId)) throw new BadRequest("Choose whose favourite this is.");
    if (!addFavourite(personId, meal)) throw new BadRequest("That meal is already one of this person's favourites.");
    return;
  }
  if (table === "recipes") {
    // Recipes live in files (recipes/<name>.json), not in the database.
    createRecipe({
      name: text(body.name, "name", true)!,
      tags: body.tags,
      category: body.category,
      serves: body.serves,
      prep_minutes: body.prep_minutes,
      cook_minutes: body.cook_minutes,
      total_minutes: body.total_minutes,
      nutrition: body.nutrition,
      ingredients: body.ingredients,
      recipe: body.recipe,
      plate: body.plate,
    });
    return;
  }
  const spec = TABLES[table];
  const columns = spec.columns as Record<string, (v: unknown) => unknown>;
  for (const field of spec.required) {
    if (body[field] === undefined) throw new BadRequest(`"${field}" is required.`);
  }
  // Checkbox columns default to on for new rows.
  const names = Object.keys(columns);
  const values = names.map((name) => (body[name] === undefined && columns[name] === flag ? 1 : columns[name](body[name])));
  getDb()
    .prepare(`INSERT INTO ${table} (${names.join(", ")}) VALUES (${names.map(() => "?").join(", ")})`)
    .run(...values);
  if (table === "rules") syncRulesFile();
}

export function updateRow(table: TableName, id: number, body: Row) {
  if (table === "dislikes" || table === "favourites") throw new BadRequest("These can only be added or deleted.");
  if (table === "recipes") {
    updateRecipe(id, {
      name: body.name === undefined ? undefined : text(body.name, "name", true)!,
      tags: body.tags,
      // null takes a recipe out of its category (back to the Recipes page); undefined leaves it.
      category: body.category === null ? "" : body.category,
      serves: body.serves,
      prep_minutes: body.prep_minutes,
      cook_minutes: body.cook_minutes,
      total_minutes: body.total_minutes,
      nutrition: body.nutrition,
      ingredients: body.ingredients,
      recipe: body.recipe,
      active: body.active === undefined ? undefined : flag(body.active) === 1,
      // A list sets the parts of the plate by hand; null goes back to what is worked out.
      plate: body.plate,
    });
    return;
  }
  const columns = TABLES[table].columns as Record<string, (v: unknown) => unknown>;
  const names = Object.keys(columns).filter((name) => body[name] !== undefined);
  if (names.length === 0) throw new BadRequest("Nothing to update.");
  const values = names.map((name) => columns[name](body[name]));
  getDb()
    .prepare(`UPDATE ${table} SET ${names.map((n) => `${n} = ?`).join(", ")} WHERE id = ?`)
    .run(...values, id);
  if (table === "rules") syncRulesFile();
}

export function deleteRow(table: TableName, id: number) {
  // Deleting a person keeps their dislikes as household-wide ones (ON DELETE SET NULL),
  // so a learned dislike is never silently forgotten.
  if (table === "recipes") {
    deleteRecipe(id);
    return;
  }
  getDb().prepare(`DELETE FROM ${table} WHERE id = ?`).run(id);
  if (table === "people") getDb().prepare("DELETE FROM pictures WHERE owner = ?").run(`person:${id}`);
  if (table === "rules") syncRulesFile();
}

/** The picture on the Everyone card, or null when it shows "All". */
export function everyonePhoto(): string | null {
  const row = getDb().prepare("SELECT value FROM settings WHERE key = 'everyone_photo'").get() as { value: string } | undefined;
  return row?.value ?? null;
}

/** Set the Everyone card's picture, or take it away with null. Returns what is now stored. */
export function setEveryonePhoto(input: unknown): string | null {
  const value = photo(input);
  if (value === null) getDb().prepare("DELETE FROM settings WHERE key = 'everyone_photo'").run();
  else {
    getDb()
      .prepare("INSERT INTO settings (key, value) VALUES ('everyone_photo', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
      .run(value);
  }
  return value;
}
