import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import type { Dislike, DislikeKind, Favourite, Person, Plan, PlanRow, Rule } from "./types";

// ---------------------------------------------------------------------------
// Seed data (spec section 3). Only inserted when the tables are empty.
// ---------------------------------------------------------------------------

export const SEED_PEOPLE: Array<Omit<Person, "id"> & { id: number }> = [
  { id: 1, name: "Person1", eats_lunch: 0, eats_dinner_default: 1 },
  { id: 2, name: "Person2", eats_lunch: 1, eats_dinner_default: 1 },
  { id: 3, name: "Person3", eats_lunch: 1, eats_dinner_default: 1 },
];

const BATCH_RULE =
  "Batch rule: cook once, eat twice. Each dish is cooked once and eaten at two meals of the same kind (two lunches or two dinners) on the next two days that someone is home. The pairs are not tied to particular days: if nobody is home for a meal, that meal is skipped and the pair moves on to the next day. A meal left over at the end of the week gets its own dish.";
const DISLIKES_RULE =
  "Never use any ingredient or dish on anyone's dislikes list. A dislike does not apply if that person is not eating that meal if the rest of the people don't have that dislike in their list.";
const RECIPES_RULE =
  "Prefer recipes from the household recipe list, but use imagination: roughly 50–60% from the list, 40–50% new ideas that fit the same style.";
const GREASY_RULE =
  "Nothing greasy: no deep-fried food. Heavy cream-, butter- or cheese-based sauces can be added but not too many. Prefer baking, grilling, steaming, poaching, slow cooking or frying with a little oil, and get flavour from herbs, spices, citrus, garlic, tomato, stock and yoghurt. Sauces can also be used, but not too often.";
const SOUP_RULE = "Soups should only be added for dinner, not lunches.";

export const SEED_RULES: string[] = [
  'Person2 is celiac. Every meal must be gluten-free except pasta and bread dishes, where the plan notes: "1 portion gluten-free, 2 portions regular." If the meal is pasta/bread-based, this note must appear in the meal line.',
  "Every meal must contain vegetables + protein + a carbohydrate.",
  "Lunches are for the people who eat lunch at home (default: 2 people). Dinners are for everyone home that evening (default: 3).",
  "Only Monday to Friday. No weekends.",
  BATCH_RULE,
  DISLIKES_RULE,
  RECIPES_RULE,
];

/**
 * Added in migration 2 (health, balance and effort goals). Inserted once, for
 * new and existing databases alike; after that they are ordinary editable rules.
 */
export const HEALTH_RULES: string[] = [
  "Balanced plate: build every meal as roughly half vegetables or salad, a quarter lean protein and a quarter carbohydrate. Name the main vegetables in the meal line. Our past meals were too light on vegetables and too heavy on carbohydrate, so correct this in every dish.",
  "Weight loss / maintenance: follow well-established nutrition evidence. Favour filling, low-energy-density food (plenty of vegetables, salads, broth-based soups, legumes), lean protein at every meal (chicken, turkey, fish, prawns, eggs, tofu, beans, lean mince), and high-fibre or wholegrain carbohydrates in modest portions (potatoes in their skins, brown rice, quinoa, legumes). Use minimally processed ingredients. Keep added sugar, sugary or sticky sauces, refined carbohydrates and ultra-processed foods to a minimum.",
  GREASY_RULE,
  "Easy but tasty: weeknight cooking with about 30 minutes of hands-on time or less (traybakes, one-pan dishes, bowls, slow cooker, big salads, soups), using ordinary supermarket ingredients. It must still be something we look forward to eating.",
];

// ---------------------------------------------------------------------------
// Connection + migrations
// ---------------------------------------------------------------------------

const SCHEMA_V1 = `
  CREATE TABLE people (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    eats_lunch INTEGER NOT NULL DEFAULT 1,
    eats_dinner_default INTEGER NOT NULL DEFAULT 1
  );
  CREATE TABLE rules (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    text TEXT NOT NULL,
    active INTEGER NOT NULL DEFAULT 1
  );
  CREATE TABLE recipes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    notes TEXT,
    tags TEXT,
    active INTEGER NOT NULL DEFAULT 1
  );
  CREATE TABLE dislikes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    person_id INTEGER REFERENCES people(id) ON DELETE SET NULL,
    item TEXT NOT NULL,
    reason TEXT,
    source TEXT NOT NULL CHECK (source IN ('feedback', 'manual')),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE plans (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    week_start DATE NOT NULL,
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'accepted')),
    attendance_json TEXT NOT NULL,
    meals_json TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE feedback_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    plan_id INTEGER NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
    message TEXT NOT NULL,
    extracted_json TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX plans_week ON plans(week_start);
  `;

/** Each entry runs once, in order; PRAGMA user_version records how many have run. */
const MIGRATIONS: Array<(db: Database.Database) => void> = [
  (db) => db.exec(SCHEMA_V1),
  (db) => {
    // Make sure the original rules exist first, so these are added after them.
    seed(db);
    const exists = db.prepare("SELECT 1 FROM rules WHERE text = ?");
    const insert = db.prepare("INSERT INTO rules (text, active) VALUES (?, 1)");
    for (const text of HEALTH_RULES) if (!exists.get(text)) insert.run(text);
  },
  (db) => {
    // Rule edits requested on 2026-11-13. Existing databases still hold the
    // old wording, so replace it (matched by how each rule starts); new
    // databases were seeded with the new wording and are left as they are.
    const replace = db.prepare("UPDATE rules SET text = ? WHERE text LIKE ? AND text <> ?");
    replace.run(DISLIKES_RULE, "Never use any ingredient or dish on anyone's dislikes list.%", DISLIKES_RULE);
    replace.run(RECIPES_RULE, "Prefer recipes from the household recipe list%", RECIPES_RULE);
    replace.run(GREASY_RULE, "Nothing greasy:%", GREASY_RULE);
    if (!db.prepare("SELECT 1 FROM rules WHERE text = ?").get(SOUP_RULE)) {
      db.prepare("INSERT INTO rules (text, active) VALUES (?, 1)").run(SOUP_RULE);
    }
  },
  (db) => {
    // Plans can now be rejected. SQLite cannot change a CHECK constraint in
    // place, so the table is rebuilt with the wider list of statuses. Foreign
    // keys are switched off around migrations (see migrate()), so dropping the
    // old table does not cascade into feedback_log.
    db.exec(`
      CREATE TABLE plans_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        week_start DATE NOT NULL,
        status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'accepted', 'rejected')),
        attendance_json TEXT NOT NULL,
        meals_json TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      INSERT INTO plans_new (id, week_start, status, attendance_json, meals_json, created_at, updated_at)
        SELECT id, week_start, status, attendance_json, meals_json, created_at, updated_at FROM plans;
      DROP TABLE plans;
      ALTER TABLE plans_new RENAME TO plans;
      CREATE INDEX plans_week ON plans(week_start);
    `);
  },
  (db) => {
    // Dislikes are split into ingredients and recipes (dishes); people get favourite meals.
    db.exec(`
      ALTER TABLE dislikes ADD COLUMN kind TEXT NOT NULL DEFAULT 'ingredient'
        CHECK (kind IN ('ingredient', 'recipe'));
      CREATE TABLE favourites (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        person_id INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE,
        meal TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
    `);
  },
  (db) => {
    // The batch rule no longer names fixed days (Mon+Tue, Wed+Thu): pairs follow who is home.
    db.prepare("UPDATE rules SET text = ? WHERE text LIKE ? AND text <> ?").run(
      BATCH_RULE,
      "Batch rule: cook once, eat twice.%",
      BATCH_RULE,
    );
  },
  (db) => {
    // Star ratings, one per dish. The key is the dish name with capitals and spacing evened out.
    db.exec(`
      CREATE TABLE ratings (
        key TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        stars INTEGER NOT NULL CHECK (stars BETWEEN 1 AND 5),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
    `);
  },
  (db) => {
    // A person's picture, shown in place of their initial: a small image kept as a data URL. Empty = the initial.
    db.exec("ALTER TABLE people ADD COLUMN photo TEXT");
  },
  (db) => {
    // Single values that belong to the whole household and to no person, by name.
    // First use: "everyone_photo", the picture on the Everyone card.
    db.exec("CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)");
  },
  (db) => {
    // The image a picture was cut from, and how it was sized and centred, so it can be adjusted again.
    // owner is "person:<id>" or "everyone". The square that is shown stays where it was.
    db.exec("CREATE TABLE pictures (owner TEXT PRIMARY KEY, source TEXT NOT NULL, crop TEXT NOT NULL)");
  },
];

function dbPath(): string {
  return process.env.MEALPLANNER_DB_PATH || path.join(process.cwd(), "data", "mealplanner.db");
}

function migrate(db: Database.Database) {
  // Off while tables may be rebuilt; getDb() switches it on afterwards.
  db.pragma("foreign_keys = OFF");
  const current = db.pragma("user_version", { simple: true }) as number;
  for (let v = current; v < MIGRATIONS.length; v++) {
    db.transaction(() => {
      MIGRATIONS[v](db);
      db.pragma(`user_version = ${v + 1}`);
    })();
  }
}

/** Insert the household facts on first run. Safe to call repeatedly. */
export function seed(db: Database.Database): { people: number; rules: number } {
  const count = (table: string) =>
    (db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n;
  const inserted = { people: 0, rules: 0 };

  db.transaction(() => {
    if (count("people") === 0) {
      const stmt = db.prepare(
        "INSERT INTO people (id, name, eats_lunch, eats_dinner_default) VALUES (?, ?, ?, ?)",
      );
      for (const p of SEED_PEOPLE) stmt.run(p.id, p.name, p.eats_lunch, p.eats_dinner_default);
      inserted.people = SEED_PEOPLE.length;
    }
    if (count("rules") === 0) {
      const stmt = db.prepare("INSERT INTO rules (text, active) VALUES (?, 1)");
      for (const text of SEED_RULES) stmt.run(text);
      inserted.rules = SEED_RULES.length;
    }
  })();
  return inserted;
}

// Keep one connection across Next.js hot reloads in dev.
const globalForDb = globalThis as unknown as { __mealDb?: Database.Database };

export function getDb(): Database.Database {
  const open = globalForDb.__mealDb;
  if (open) {
    // The app may have been updated while running: apply any new migrations.
    if ((open.pragma("user_version", { simple: true }) as number) < MIGRATIONS.length) {
      migrate(open);
      open.pragma("foreign_keys = ON");
    }
    return open;
  }
  const file = dbPath();
  if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new Database(file);
  // Rollback-journal mode keeps everything in the one .db file once a write
  // finishes, so "copy one file" is a complete backup and other tools can open
  // the file safely while the app is running.
  db.pragma("journal_mode = DELETE");
  db.pragma("synchronous = FULL");
  migrate(db);
  db.pragma("foreign_keys = ON");
  seed(db);
  globalForDb.__mealDb = db;
  return db;
}

/** Test helper: drop the cached connection so the next getDb() starts fresh. */
export function resetDbForTests() {
  globalForDb.__mealDb?.close();
  globalForDb.__mealDb = undefined;
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

export function listPeople(): Person[] {
  return getDb().prepare("SELECT * FROM people ORDER BY id").all() as Person[];
}

export function listRules(activeOnly = false): Rule[] {
  const where = activeOnly ? "WHERE active = 1" : "";
  return getDb().prepare(`SELECT * FROM rules ${where} ORDER BY id`).all() as Rule[];
}

export function listDislikes(): Dislike[] {
  return getDb().prepare("SELECT * FROM dislikes ORDER BY created_at DESC, id DESC").all() as Dislike[];
}

export function listFavourites(): Favourite[] {
  return getDb().prepare("SELECT * FROM favourites ORDER BY person_id, meal COLLATE NOCASE").all() as Favourite[];
}

/** "bok choi" -> "Bok choi". Only the first letter is changed. */
export function capitalise(text: string): string {
  return text.charAt(0).toLocaleUpperCase() + text.slice(1);
}

/** Adds a favourite meal unless that person already has it. Returns true if added. */
export function addFavourite(personId: number, meal: string): boolean {
  const text = capitalise(meal.replace(/\s+/g, " ").trim());
  if (!text) return false;
  const db = getDb();
  if (db.prepare("SELECT 1 FROM favourites WHERE person_id = ? AND lower(meal) = lower(?)").get(personId, text)) return false;
  db.prepare("INSERT INTO favourites (person_id, meal) VALUES (?, ?)").run(personId, text);
  return true;
}

/** Adds a dislike unless the same person already has the same item. Returns the new row id, or null if it was a duplicate. */
export function addDislike(d: {
  person_id: number | null;
  item: string;
  /** Defaults to "ingredient". */
  kind?: DislikeKind;
  reason?: string | null;
  source: "feedback" | "manual";
  /** Save it starting with a capital letter ("Bok choi") instead of all in lower case. */
  capital?: boolean;
}): number | null {
  // One added on the Household page starts with a capital. Any other is kept in lower case, as the
  // planner reports it. Capitals never matter when two are compared.
  const typed = d.item.replace(/\s+/g, " ").trim();
  const item = d.capital ? capitalise(typed) : typed.toLowerCase();
  if (!item) return null;
  const db = getDb();
  const existing = db
    .prepare("SELECT id FROM dislikes WHERE person_id IS ? AND lower(item) = lower(?)")
    .get(d.person_id, item);
  if (existing) return null;
  const info = db
    .prepare("INSERT INTO dislikes (person_id, item, kind, reason, source) VALUES (?, ?, ?, ?, ?)")
    .run(d.person_id, item, d.kind === "recipe" ? "recipe" : "ingredient", d.reason?.trim() || null, d.source);
  return Number(info.lastInsertRowid);
}

export function toPlan(row: PlanRow): Plan {
  return {
    id: row.id,
    week_start: row.week_start,
    status: row.status,
    attendance: JSON.parse(row.attendance_json),
    meals: JSON.parse(row.meals_json),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export function getPlan(id: number): Plan | null {
  const row = getDb().prepare("SELECT * FROM plans WHERE id = ?").get(id) as PlanRow | undefined;
  return row ? toPlan(row) : null;
}

export function listPlans(): Plan[] {
  const rows = getDb()
    .prepare("SELECT * FROM plans ORDER BY week_start DESC, id DESC")
    .all() as PlanRow[];
  return rows.map(toPlan);
}

/** Most recent plan for a week: an accepted one wins over drafts and rejected plans. */
export function latestPlanForWeek(weekStart: string): Plan | null {
  const row = getDb()
    .prepare(
      "SELECT * FROM plans WHERE week_start = ? ORDER BY (status = 'accepted') DESC, id DESC LIMIT 1",
    )
    .get(weekStart) as PlanRow | undefined;
  return row ? toPlan(row) : null;
}

export function lastAcceptedPlans(limit = 3): Plan[] {
  const rows = getDb()
    .prepare("SELECT * FROM plans WHERE status = 'accepted' ORDER BY week_start DESC, id DESC LIMIT ?")
    .all(limit) as PlanRow[];
  return rows.map(toPlan);
}

/** The accepted plans of the weeks from `from` (a Monday, included) up to `before` (not included). */
export function acceptedPlansBetween(from: string, before: string): Plan[] {
  const rows = getDb()
    .prepare("SELECT * FROM plans WHERE status = 'accepted' AND week_start >= ? AND week_start < ? ORDER BY week_start, id")
    .all(from, before) as PlanRow[];
  return rows.map(toPlan);
}

export function insertPlan(weekStart: string, attendance: unknown, meals: unknown): Plan {
  const info = getDb()
    .prepare("INSERT INTO plans (week_start, status, attendance_json, meals_json) VALUES (?, 'draft', ?, ?)")
    .run(weekStart, JSON.stringify(attendance), JSON.stringify(meals));
  return getPlan(Number(info.lastInsertRowid))!;
}

/** Saves the plan's meals and, when given, what is kept alongside them (who is home, the week's choices, the replacements tried). */
export function updatePlanMeals(id: number, meals: unknown, attendance?: unknown): Plan {
  if (attendance === undefined) {
    getDb()
      .prepare("UPDATE plans SET meals_json = ?, updated_at = datetime('now') WHERE id = ?")
      .run(JSON.stringify(meals), id);
  } else {
    getDb()
      .prepare("UPDATE plans SET meals_json = ?, attendance_json = ?, updated_at = datetime('now') WHERE id = ?")
      .run(JSON.stringify(meals), JSON.stringify(attendance), id);
  }
  return getPlan(id)!;
}

/** Marks the plan accepted. Use acceptAndRecord() in lib/service.ts to also write the history file. */
export function acceptPlan(id: number): Plan | null {
  getDb()
    .prepare("UPDATE plans SET status = 'accepted', updated_at = datetime('now') WHERE id = ?")
    .run(id);
  return getPlan(id);
}

export function rejectPlan(id: number): Plan | null {
  getDb()
    .prepare("UPDATE plans SET status = 'rejected', updated_at = datetime('now') WHERE id = ?")
    .run(id);
  return getPlan(id);
}

/** Take a plan out of the database for good, with the feedback written on it. */
export function deletePlan(id: number): void {
  const db = getDb();
  db.prepare("DELETE FROM feedback_log WHERE plan_id = ?").run(id);
  db.prepare("DELETE FROM plans WHERE id = ?").run(id);
}

/** Plans the user rejected for this week, newest first: their dishes should not come back. */
export function rejectedPlansForWeek(weekStart: string): Plan[] {
  const rows = getDb()
    .prepare("SELECT * FROM plans WHERE week_start = ? AND status = 'rejected' ORDER BY id DESC")
    .all(weekStart) as PlanRow[];
  return rows.map(toPlan);
}

/** The person typing feedback. Defaults to person 3 (spec section 6.3). */
export function userPersonId(): number {
  const fromEnv = Number(process.env.USER_PERSON_ID);
  return Number.isInteger(fromEnv) && fromEnv > 0 ? fromEnv : 3;
}
