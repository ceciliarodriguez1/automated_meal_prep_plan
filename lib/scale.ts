// Scaling a recipe's ingredients to a different number of people.
//
// Ingredients are free text, one per line ("250 g chestnut mushrooms, sliced").
// Only the quantities change: the number at the start of a line, and any later
// amount with a unit ("about 225 g uncooked"). A pack size after "x" stays as it
// is ("2 x 400 g tins" for twice as many becomes "4 x 400 g tins"), and a line
// with no number ("Salt, to taste") is left alone.

const GLYPHS: Record<string, number> = { "½": 1 / 2, "⅓": 1 / 3, "⅔": 2 / 3, "¼": 1 / 4, "¾": 3 / 4, "⅛": 1 / 8 };
const GLYPH = "[½⅓⅔¼¾⅛]";
/** "1 1/2", "1/2", "1½", "½", "1.5" or "2". */
const QTY = `(?:\\d+\\s+\\d+\\/\\d+|\\d+\\/\\d+|\\d+(?:\\.\\d+)?\\s*${GLYPH}|${GLYPH}|\\d+(?:\\.\\d+)?)`;
const UNIT = "(?:kg|g|ml|l|tbsp|tsp)";

const LEADING = new RegExp(`^(${QTY})(?:(\\s*[-–]\\s*)(${QTY}))?`);
const PACK = new RegExp(`^\\s*[x×]\\s*${QTY}\\s*${UNIT}?\\b`, "i");
const NEXT_UNIT = new RegExp(`^\\s*(${UNIT})\\b`, "i");
const LATER = new RegExp(`(?<![\\d/.,])(${QTY})(\\s*)(${UNIT})\\b`, "gi");

/** The value of a written quantity. */
function toNumber(text: string): number {
  const t = text.trim();
  const glyph = t.match(new RegExp(`^(\\d+(?:\\.\\d+)?)?\\s*(${GLYPH})$`));
  if (glyph) return (glyph[1] ? Number(glyph[1]) : 0) + GLYPHS[glyph[2]];
  const mixed = t.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (mixed) return Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]);
  const fraction = t.match(/^(\d+)\/(\d+)$/);
  if (fraction) return Number(fraction[1]) / Number(fraction[2]);
  return Number(t);
}

const trim = (n: number, places: number) => String(Number(n.toFixed(places)));

/** Kitchen fractions: the nearest quarter, third or half, written "1½". Never nothing. */
function asFraction(value: number): string {
  if (value > 10) return String(Math.round(value));
  const whole = Math.floor(value);
  const steps: Array<[number, string]> = [[0, ""], [1 / 4, "¼"], [1 / 3, "⅓"], [1 / 2, "½"], [2 / 3, "⅔"], [3 / 4, "¾"], [1, ""]];
  let best = steps[0];
  for (const step of steps) if (Math.abs(value - whole - step[0]) < Math.abs(value - whole - best[0])) best = step;
  const count = whole + (best[0] === 1 ? 1 : 0);
  if (count === 0 && best[1] === "") return "¼";
  return `${count > 0 ? count : ""}${best[1]}`;
}

/** A scaled amount, written the way a cook would measure it. */
function format(value: number, unit: string | null): string {
  const u = unit?.toLowerCase();
  if (u === "g" || u === "ml") {
    if (value >= 100) return String(Math.round(value / 5) * 5);
    if (value >= 10) return String(Math.round(value));
    return trim(value, 1);
  }
  if (u === "kg" || u === "l") return trim(value, 2);
  return asFraction(value);
}

/** One ingredient line with its quantities multiplied by `factor`. */
export function scaleLine(line: string, factor: number): string {
  if (factor === 1) return line;
  let head = "";
  let rest = line;
  const leading = line.match(LEADING);
  if (leading) {
    rest = line.slice(leading[0].length);
    const unit = rest.match(NEXT_UNIT)?.[1] ?? null;
    head = format(toNumber(leading[1]) * factor, unit);
    if (leading[3]) head += `${leading[2]}${format(toNumber(leading[3]) * factor, unit)}`;
    // "2 x 400 g tins": the count is scaled, the size of the tin is not.
    const pack = rest.match(PACK);
    if (pack) {
      head += pack[0];
      rest = rest.slice(pack[0].length);
    }
  }
  return head + rest.replace(LATER, (_m, qty: string, gap: string, unit: string) => `${format(toNumber(qty) * factor, unit)}${gap}${unit}`);
}

/** The ingredient list for `to` people, given the list for `from` people. */
export function scaleIngredients(ingredients: string, from: number | null, to: number): string {
  if (!from || from <= 0 || to <= 0 || from === to) return ingredients;
  return ingredients
    .split("\n")
    .map((line) => scaleLine(line, to / from))
    .join("\n");
}
