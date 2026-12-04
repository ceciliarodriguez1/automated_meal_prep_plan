import { DAYS, DAY_NAMES, type Meals } from "./types";

/**
 * The ONLY place the plan's display format lives (spec 6.4).
 * The model never writes this text; it only fills the 10 slots.
 *
 *   *Monday lunch:* xx
 *   *Monday dinner:* xx
 *   <blank line>
 *   *Tuesday lunch:* xx
 *   ...
 *
 * The day and the meal are between asterisks, so a chat app shows them in bold.
 */
export function renderPlan(meals: Meals): string {
  return DAYS.map(
    (day) =>
      `*${DAY_NAMES[day]} lunch:* ${clean(meals[`${day}_lunch`])}\n` +
      `*${DAY_NAMES[day]} dinner:* ${clean(meals[`${day}_dinner`])}`,
  ).join("\n\n");
}

/** Keep each meal on one line. */
function clean(text: string | undefined): string {
  return (text ?? "").replace(/\s+/g, " ").trim();
}
