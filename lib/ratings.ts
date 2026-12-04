// Star ratings, stored in the database (table "ratings"), one per dish name.
import { getDb } from "./db";
import { MAX_STARS, ratingKey, ratingName } from "./rating-key";

export class RatingError extends Error {}

/** Every rating, as { "dish key": stars }. */
export function listRatings(): Record<string, number> {
  const rows = getDb().prepare("SELECT key, stars FROM ratings").all() as Array<{ key: string; stars: number }>;
  return Object.fromEntries(rows.map((row) => [row.key, row.stars]));
}

/**
 * Give a dish 1 to 5 stars, or null to leave it not rated. "Not rated" is the
 * absence of a rating, not a rating of 0: there is no 0. Returns every rating.
 */
export function setRating(nameInput: unknown, starsInput: unknown): Record<string, number> {
  const name = typeof nameInput === "string" ? ratingName(nameInput) : "";
  const key = ratingKey(name);
  if (!key) throw new RatingError("Nothing to rate.");
  if (starsInput === null || starsInput === undefined) {
    getDb().prepare("DELETE FROM ratings WHERE key = ?").run(key);
  } else {
    const stars = typeof starsInput === "number" ? starsInput : NaN;
    if (!Number.isInteger(stars) || stars < 1 || stars > MAX_STARS) {
      throw new RatingError(`Stars must be a whole number from 1 to ${MAX_STARS}, or empty for not rated.`);
    }
    getDb()
      .prepare(
        `INSERT INTO ratings (key, name, stars) VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET name = excluded.name, stars = excluded.stars, updated_at = datetime('now')`,
      )
      .run(key, name, stars);
  }
  return listRatings();
}
