// An example household for the tests. The app itself starts with no people and no rules.
import type Database from "better-sqlite3";

export const EXAMPLE_RULES = [
  'One person eats gluten-free. Every meal must be gluten-free except pasta and bread dishes, where the plan notes: "1 portion gluten-free, 2 portions regular."',
  "Every meal must contain vegetables + protein + a carbohydrate.",
  "Batch rule: cook once, eat twice.",
];

export function exampleHousehold(db: Database.Database): void {
  const person = db.prepare("INSERT INTO people (id, name, eats_lunch, eats_dinner_default) VALUES (?, ?, ?, ?)");
  person.run(1, "Person1", 0, 1);
  person.run(2, "Person2", 1, 1);
  person.run(3, "Person3", 1, 1);
  const rule = db.prepare("INSERT INTO rules (text, active) VALUES (?, 1)");
  for (const text of EXAMPLE_RULES) rule.run(text);
}
