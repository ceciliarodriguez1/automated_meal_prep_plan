// Keeps rules.txt (in the project folder) in step with the rules in the database.
// The database is what the planner reads; the file is a readable copy that can be committed.
import fs from "node:fs";
import path from "node:path";
import { listRules } from "./db";

export function rulesFilePath(): string {
  return process.env.RULES_FILE || path.join(/*turbopackIgnore: true*/ process.cwd(), "rules.txt");
}

/** Rewrite rules.txt from the database: one numbered rule per paragraph, switched-off rules marked. */
export function syncRulesFile(): void {
  const lines = listRules().map((r, i) => `${i + 1}. ${r.active ? "" : "[OFF] "}${r.text}`);
  const header = "RULES (made automatically from the Rules page; edit them there, not here)";
  fs.writeFileSync(rulesFilePath(), `${header}\n\n${lines.join("\n\n")}\n`);
}
