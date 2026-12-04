// Creates ./data/mealplanner.db (if missing), runs migrations and seeds the
// household facts. The app also does this automatically on first run, so this
// script is only needed if you want to prepare the database ahead of time.
//
//   npm run seed
import { getDb, listPeople, listRules, seed } from "../lib/db";

const db = getDb(); // opens, migrates and seeds
const inserted = seed(db); // no-op if already seeded

console.log(`Database: ${db.name}`);
console.log(
  `Inserted this run: ${inserted.people} people, ${inserted.rules} rules`,
);
console.log(
  `Now contains: ${listPeople().length} people, ${listRules().length} rules`,
);
