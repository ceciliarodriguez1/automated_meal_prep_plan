// The order of the shopping list. No database and no browser in it, so it can be tested on its own.

// Units of weight and volume that may follow a number: "500g", "2 kg", "1.5 litres", "3 tbsp".
const UNITS =
  "kilograms?|kilos?|kgs?|grams?|grammes?|gr|g|milligrams?|mg|millilitres?|milliliters?|mls?|centilitres?|centiliters?|cl|litres?|liters?|l|" +
  "pounds?|lbs?|ounces?|oz|pints?|pt|tablespoons?|tbsps?|teaspoons?|tsps?|cups?";

// A number at the start (2, 1.5, 1/2, "2 x"), then perhaps a unit, then perhaps "of".
const AMOUNT = new RegExp(`^\\s*\\d+(?:[.,/]\\d+)?\\s*(?:[x×]\\s*)?(?:(?:${UNITS})\\b\\.?\\s*)?(?:of\\s+)?`, "i");

/** What an item is sorted by: its words after any amount. "500g of beef mince" -> "beef mince". */
export function shoppingName(text: string): string {
  const name = text.replace(AMOUNT, "").trim();
  return name || text.trim();
}

/** The list in alphabetical order of what each item is, capitals ignored. Items that tie keep their order. */
export function sortShopping<T extends { text: string }>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => shoppingName(a.text).localeCompare(shoppingName(b.text), "en", { sensitivity: "base", numeric: true }));
}

// ---------------------------------------------------------------------------
// Amounts: typed in their own box, and added up when the same item is added again.
// ---------------------------------------------------------------------------

export interface ShoppingItem {
  id: string;
  /** What to buy: "Mince". */
  text: string;
  done: boolean;
  /** How much, as a number. null: no number was given. */
  qty?: number | null;
  /** The unit, or whatever was typed after the number: "g", "tins". Empty: a plain count, or no amount. */
  unit?: string;
}

// The usual units, each under one name, so "500 grams" and "250g" are the same unit.
const UNIT_NAMES: Record<string, string> = {};
for (const [name, spellings] of Object.entries({
  g: "g gr gram grams gramme grammes",
  kg: "kg kgs kilo kilos kilogram kilograms kilogramme kilogrammes",
  mg: "mg milligram milligrams",
  ml: "ml mls millilitre millilitres milliliter milliliters",
  cl: "cl centilitre centilitres centiliter centiliters",
  // Shown as a capital: a small "l" after a number reads as a 1.
  L: "l litre litres liter liters",
  tbsp: "tbsp tbsps tablespoon tablespoons",
  tsp: "tsp tsps teaspoon teaspoons",
  oz: "oz ounce ounces",
  lb: "lb lbs pound pounds",
})) {
  for (const spelling of spellings.split(" ")) UNIT_NAMES[spelling] = name;
}

const tidy = (text: string) => text.replace(/\s+/g, " ").trim();

/**
 * What was typed in the amount box: "500g" -> 500 g, "1.5 kg" -> 1.5 kg, "2 tins" -> 2 tins,
 * "3" -> 3, "1/2" -> 0.5. Without a number at the start the words are kept as they are
 * ("a bunch"), with no number. Empty: no amount.
 */
export function parseAmount(input: string): { qty: number | null; unit: string } {
  const text = tidy(input);
  const found = text.match(/^(\d+(?:[.,]\d+)?)(?:\s*\/\s*(\d+(?:[.,]\d+)?))?\s*(?:[x×]\s*)?(.*)$/i);
  if (!found) return { qty: null, unit: text };
  const number = (digits: string) => Number(digits.replace(",", "."));
  const qty = found[2] && number(found[2]) > 0 ? number(found[1]) / number(found[2]) : number(found[1]);
  const words = found[3].replace(/^of\s+/i, "").replace(/\.$/, "");
  return { qty, unit: UNIT_NAMES[words.toLowerCase()] ?? words.toLowerCase() };
}

/** Two units are the same when they read the same, capitals and a final "s" aside: "Tin" and "tins". */
const unitKey = (unit: string) => (UNIT_NAMES[unit.toLowerCase()] ?? unit.toLowerCase().replace(/(?<=..)s$/, ""));
const nameKey = (text: string) => tidy(text).toLowerCase();

/** The amount as shown beside an item: "750 g", "2 tins", "5", "a bunch". Empty when there is none. */
export function formatAmount(item: Pick<ShoppingItem, "qty" | "unit">): string {
  const unit = item.unit ?? "";
  if (item.qty === null || item.qty === undefined) return unit;
  const number = String(Math.round(item.qty * 100) / 100);
  return unit ? `${number} ${unit}` : number;
}

/**
 * Add an item to the list. If the same thing (capitals ignored) is already on it, not yet
 * ticked, with the same unit, the amounts are added together and no line is added. A
 * different unit, or an amount against none, is a line of its own.
 */
export function addShopping(items: readonly ShoppingItem[], name: string, amount: string, id: string): ShoppingItem[] {
  const text = tidy(name);
  if (!text) return [...items];
  const { qty, unit } = parseAmount(amount);
  const same = items.find(
    (item) => !item.done && nameKey(item.text) === nameKey(text) && unitKey(item.unit ?? "") === unitKey(unit) && (item.qty ?? null) !== null === (qty !== null),
  );
  if (!same) return [...items, { id, text, done: false, qty, unit }];
  // Without numbers there is nothing to add up: the line that is there already says it.
  if (qty === null) return [...items];
  // "1 tin" and "2 tins" make "3 tins": of the two spellings, the plural one is kept.
  const spelling = (same.unit ?? "").length > unit.length ? (same.unit ?? "") : unit;
  return items.map((item) => (item === same ? { ...item, qty: (item.qty ?? 0) + qty, unit: spelling } : item));
}
