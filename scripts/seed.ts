// Creates ./data/mealplanner.db (if missing) and brings it up to date. The app also does this
// on its first run, so this script is only needed to prepare the database ahead of time.
// A new database is empty: add the people and the rules in the app.
//
//   npm run seed
import { getDb, listPeople, listRules } from "../lib/db";

const db = getDb();

console.log(`Database: ${db.name}`);
console.log(`Contains: ${listPeople().length} people, ${listRules().length} rules`);
