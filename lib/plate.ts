// Which parts of the plate a recipe covers: protein, vegetables, starch. Worked out in code from
// the recipe's ingredients (with their amounts), its name and its tags. No model call, no database:
// the same recipe always gives the same answer. Used on the server and in the browser.
//
// How it decides, in short:
//  1. Each ingredient line is read for an amount and for a food from the word lists below.
//  2. The amounts of a part are added up and divided by the servings. A part is covered when a
//     serving holds at least PLATE_MIN_GRAMS of it. So a clove of garlic, a spoon of flour or a
//     handful of spinach for four does not make a part; a tin of beans, two peppers or 300 g of rice does.
//     A line with no amount at all ("rice, to serve") counts as the whole part, unless it is a
//     finishing touch ("to taste", "to garnish", "for dusting").
//  3. A food or a kind of dish in the recipe's name or tags ("Salmon ...", the tag "pasta") also
//     covers its part: the name says what the dish is.
//  4. A recipe with no ingredients written counts as complete: there is nothing to judge it from.
//  5. A recipe file may say the parts itself (the field "plate"). That replaces all of the above.
//
// It is a simple word list, not a nutrition database: edit the lists freely.
import { recipesInMeal } from "./recipe-match";
import { NO_MEAL, PLATE_PARTS, SLOT_KEYS, type PlatePart, type Recipe, type SlotKey } from "./types";
import { GLUTEN_NOTE, normalise } from "./validate";

/** The least of a part in one serving for the part to count, in grams as bought. */
export const PLATE_MIN_GRAMS: Record<PlatePart, number> = { protein: 50, vegetables: 80, starch: 40 };

/** The servings assumed for a recipe that does not say how many it serves. */
export const PLATE_DEFAULT_SERVES = 4;

/**
 * The foods of each part, one between each pair of commas, in the singular or the plural.
 * "name=120" also gives the weight in grams of one piece, for a line that counts pieces
 * ("2 peppers"); without it a piece weighs PIECE_GRAMS of its part.
 * Pulses are protein. Onion, garlic, ginger, chilli, herbs, lemon and lime are flavourings: they
 * are in no list, so they never make "vegetables". Cheese, nuts, cream and oils are in no list either.
 */
export const PLATE_FOODS: Record<PlatePart, string> = {
  protein: `
    chicken=1400, chicken breast=170, chicken thigh=100, chicken leg=200, chicken drumstick=110, chicken wing=40, chicken liver=40, poussin=450,
    turkey, duck, duck breast=200, duck leg=220, goose, pheasant, partridge, quail=150, rabbit, venison, guinea fowl=1200,
    beef, steak=220, sirloin=220, rump, ribeye=250, picanha, tri tip, brisket, short rib=300, oxtail, ox cheek=350, veal, burger patty=120, meatball=30, mince, meat,
    lamb, lamb chop=110, lamb cutlet=80, lamb shank=400, mutton, goat, kidney=60, liver,
    pork, pork chop=220, pork belly, gammon, ham, bacon=20, pancetta, lardon, chorizo=200, sausage=60, salami, prosciutto=15, black pudding,
    fish, fish finger=30, fishcake=120, salmon, tuna, cod, haddock, hake, pollock, coley, plaice, sole, turbot, halibut, monkfish, skate, sea bass=300, bass=300, bream=350,
    seabass=300, snapper=400, mackerel=150, sardine=40, herring=120, kipper=150, trout=250, anchovy=4, tilapia, basa, swordfish, eel, whitebait, gurnard=200, mullet=250, john dory=400, pollack,
    prawn=15, shrimp=10, langoustine=40, lobster=500, crab=500, crabmeat, scallop=25, mussel=12, clam=12, cockle=5, oyster=15, squid=150, calamari,
    octopus=1000, cuttlefish, seafood,
    egg=60, tofu=280, bean curd=280, tempeh=200, quorn, seitan, halloumi=225, paneer=225,
    bean, kidney bean, black bean, cannellini bean, butter bean, borlotti bean, haricot bean, white bean, pinto bean, baked bean, flageolet bean,
    mixed bean, black eyed bean, black eyed pea, soya bean, edamame, lentil, chickpea, split pea, dal, dhal, daal
  `,
  vegetables: `
    vegetable, veg, veggie, salad, salad leaves, mixed leaves, slaw, coleslaw, ratatouille, taktouka,
    artichoke=120, asparagus=20, aubergine=250, avocado=150, beetroot=100, broccoli=300, tenderstem=20, brussels sprout=20, sprout=20,
    cabbage=800, carrot=80, cauliflower=600, cauliflower rice, cavolo nero, celeriac=600, celery=40, chard, chicory=120, courgette=200, cucumber=300,
    endive=120, fennel=250, green bean, runner bean, broad bean, french bean, fine bean, string bean, bean sprout, beansprout, kale, kohlrabi=250,
    leek=150, lettuce=300, little gem=150, cos=300, romaine=300, lamb s lettuce, mangetout, mushroom=20, portobello mushroom=80, oyster mushroom,
    okra=12, pak choi=100, bok choy=100, choy sum, parsnip=120, pea, sugar snap, sugar snap pea, petit pois, pepper=150, pumpkin=1000, radicchio=250,
    radish=10, rocket, spinach, spring green, squash=800, butternut squash=800, butternut=800, swede=600, sweetcorn, corn on the cob=200, corn cob=200,
    baby corn=10, tomato=100, beef tomato=180, cherry tomato=15, plum tomato=60, tinned tomato, chopped tomato, passata, turnip=150, watercress,
    samphire, kimchi, sauerkraut, marrow=700
  `,
  starch: `
    rice, basmati, wild rice, pasta, spaghetti, penne, linguine, tagliatelle, fettuccine, bucatini, tagliolini, pappardelle, fusilli, rigatoni, macaroni, farfalle, conchiglie,
    orecchiette, tortellini, ravioli, cannelloni, orzo, lasagne, lasagne sheet=20, lasagna, noodle, egg noodle, rice noodle, udon, soba, ramen,
    vermicelli, gnocchi, couscous, cous cous, bulgur, bulgar, quinoa, barley, pearl barley, freekeh, farro, spelt, polenta, cornmeal, oat,
    potato=180, new potato=40, baby potato=40, jersey royal=40, sweet potato=250, yam=300, plantain=250, cassava=400,
    bread=60, sourdough=60, baguette=250, ciabatta=250, focaccia=300, pitta=60, pita=60, naan=120, flatbread=80, chapati=50, roti=50, paratha=80,
    puri=30, tortilla=45, wrap=60, bun=60, bread roll=60, bagel=90, muffin=60, crumpet=50, taco=15, taco shell=15, croissant=60,
    pizza base=250, pizza dough, dough, pastry, filo, flour, crouton=5, dumpling=20, wonton wrapper=8, gyoza wrapper=8, spring roll wrapper=15,
    chip, french fries, frites, mash, toast, sandwich, pizza, pie, pies, burger, burrito, fajita, quesadilla, enchilada, empanada, risotto,
    paella, biryani, pilaf, pilau, pho
  `,
};

/** A food word in one of these is not that food ("black pepper" is not a pepper). */
export const NOT_A_PART = `
  black pepper, white pepper, pink pepper, cayenne pepper, ground pepper, milled pepper, cracked pepper, salt and pepper, sichuan pepper,
  szechuan pepper, chilli pepper, chili pepper, jalapeno pepper, scotch bonnet pepper, aleppo pepper, lemon pepper, prawn cracker,
  sprouting, egg white, egg yolk, egg wash, pea shoot, pepper mill
`;

/**
 * A food word straight before one of these is not that food either: "chicken stock", "fish sauce",
 * "rice vinegar", "vegetable oil", "tomato puree", "potato starch", "pepper flakes".
 */
export const NOT_A_FOOD_BEFORE = `
  stock, broth, bouillon, gravy, sauce, oil, vinegar, paste, puree, powder, seasoning, ketchup, wine, juice, zest, extract, starch, syrup, jam,
  chutney, relish, pickle, fat, dripping, crumb, flake, seed, cube, spice, salt, bone, skin, water, liquor, mill
`;

/** Without a weight in PLATE_FOODS, one piece of a food weighs this much (grams). */
const PIECE_GRAMS: Record<PlatePart, number> = { protein: 150, vegetables: 100, starch: 60 };

/** Kitchen measures, as grams. The small ones are why a pinch or a spoon never makes a part. */
const MEASURE_GRAMS: Record<string, number> = {
  tbsp: 15, tablespoon: 15, tsp: 5, teaspoon: 5, cup: 200, mug: 250,
  pinch: 1, dash: 1, sprig: 1, leaf: 1, leave: 1, drop: 1, grating: 1, splash: 10, squeeze: 10, drizzle: 10, glug: 15, knob: 15,
  clove: 5, cm: 5, inch: 10, handful: 30, bunch: 100, tin: 240, can: 240, jar: 240, carton: 240, pack: 200, packet: 200, bag: 200, punnet: 200,
  slice: 30, rasher: 20, stick: 40, stalk: 40, head: 400, sheet: 20,
};
const WEIGHT_GRAMS: Record<string, number> = { g: 1, gram: 1, kg: 1000, ml: 1, l: 1000, litre: 1000, liter: 1000, oz: 28, lb: 454 };

/** Words before a measure or a food that say nothing about the amount. */
const FILLER = new Set("a an about approx approximately around roughly heaped heaping level rounded scant generous good big large small medium few some of x".split(" "));

/**
 * A line with no amount at all ("rice, to serve", "peppers") names a food of the dish and counts
 * as the whole part, unless it is only a finishing touch, as these words say.
 */
const TRACE = /\b(to taste|to garnish|for garnish|garnish|for dusting|to dust|dusting|for greasing|for frying|for sprinkling|to sprinkle|to finish|optional)\b/;
/** Stands for "as much as the dish needs". */
const FULL = 1_000_000;

const items = (text: string) => text.split(",").map((item) => item.replace(/\s+/g, " ").trim()).filter(Boolean);

/** Small letters, no accents, hyphens as spaces, every word in the singular: the form the lists are matched in. */
function plain(text: string): string[] {
  const tidy = normalise(text.normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[-‐-―/]/g, " "));
  return tidy === "" ? [] : tidy.split(" ");
}

interface Phrase {
  words: string[];
  /** null: a phrase from NOT_A_PART. */
  part: PlatePart | null;
  /** The weight of one piece. */
  piece: number;
}

/** Every phrase of the lists, by its first word, the longest first. */
const PHRASES: Map<string, Phrase[]> = (() => {
  const all: Phrase[] = [];
  for (const part of PLATE_PARTS) {
    for (const item of items(PLATE_FOODS[part])) {
      const [name, grams] = item.split("=");
      all.push({ words: plain(name), part, piece: Number(grams) > 0 ? Number(grams) : PIECE_GRAMS[part] });
    }
  }
  for (const item of items(NOT_A_PART)) all.push({ words: plain(item), part: null, piece: 0 });
  const byFirst = new Map<string, Phrase[]>();
  for (const phrase of all) {
    if (phrase.words.length === 0) continue;
    byFirst.set(phrase.words[0], [...(byFirst.get(phrase.words[0]) ?? []), phrase]);
  }
  for (const list of byFirst.values()) list.sort((a, b) => b.words.length - a.words.length);
  return byFirst;
})();
const BEFORE = new Set(items(NOT_A_FOOD_BEFORE).flatMap(plain));

/** The foods named in a text, in order. The longest phrase wins: "green beans" is not "beans". */
function foodsIn(text: string): Array<{ part: PlatePart; piece: number }> {
  const words = plain(text);
  const found: Array<{ part: PlatePart; piece: number }> = [];
  for (let i = 0; i < words.length; ) {
    const hit = (PHRASES.get(words[i]) ?? []).find((phrase) => phrase.words.every((word, k) => words[i + k] === word));
    if (!hit) {
      i += 1;
      continue;
    }
    i += hit.words.length;
    if (hit.part !== null && !BEFORE.has(words[i] ?? "")) found.push({ part: hit.part, piece: hit.piece });
  }
  return found;
}

/**
 * The parts of the plate that a text names: a meal line, a recipe's name or its tags.
 * "Grilled chicken with green beans and new potatoes" names all three.
 */
export function partsNamed(text: string): PlatePart[] {
  const parts = new Set(foodsIn(text.replace(GLUTEN_NOTE, " ")).map((food) => food.part));
  // "greens" would become "green" in the singular, which is in too many other names.
  if (/\bgreens\b/i.test(text)) parts.add("vegetables");
  return PLATE_PARTS.filter((part) => parts.has(part));
}

const NUMBER = String.raw`(?:\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?)`;
const FRACTIONS: Record<string, string> = { "½": " 1/2", "¼": " 1/4", "¾": " 3/4", "⅓": " 1/3", "⅔": " 2/3", "⅛": " 1/8" };
const WEIGHT = new RegExp(String.raw`(?:(${NUMBER})\s*x\s*)?(${NUMBER})\s*(kg|g|grams?|ml|l|litres?|liters?|oz|lbs?)\b`);
const LEADING = new RegExp(String.raw`^(${NUMBER})(?:\s*(?:-|–|to)\s*${NUMBER})?\s*`);

/** "1 1/2" -> 1.5, "3/4" -> 0.75, "2.5" -> 2.5. */
function toNumber(text: string): number {
  const mixed = text.trim().match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (mixed) return Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]);
  const fraction = text.trim().match(/^(\d+)\/(\d+)$/);
  if (fraction) return Number(fraction[1]) / Number(fraction[2]);
  return Number(text);
}

/**
 * The amount an ingredient line gives, in grams, and what is left of the line (the food).
 * `grams` is null when the line counts pieces ("2 peppers") or gives no amount at all;
 * `count` is then the number of pieces (1 with no number).
 */
function amountOf(raw: string): { grams: number | null; count: number; counted: boolean; rest: string } {
  const line = raw.toLowerCase().replace(/[½¼¾⅓⅔⅛]/g, (c) => FRACTIONS[c]).replace(/\s+/g, " ").trim();
  // The food is what stands before the first comma, without what is in brackets. When that is an
  // amount and nothing else ("2 large, sweet potatoes"), the food is in the next part.
  const pieces = line.replace(/\([^)]*\)/g, " ").split(/[,;]/).map((piece) => piece.trim());
  const bare = (piece: string) => piece.replace(LEADING, "").split(" ").every((word) => word === "" || FILLER.has(word));
  const clause = pieces.length > 1 && bare(pieces[0]) ? `${pieces[0]} ${pieces[1]}` : pieces[0];
  const leading = clause.match(LEADING);
  const count = leading ? toNumber(leading[1]) : 1;
  let rest = leading ? clause.slice(leading[0].length) : clause;

  // A weight or a volume anywhere in the line: "400g tin", "2 x 400 g tins", "2 tins (400 g each)".
  const weight = line.match(WEIGHT);
  if (weight) {
    const unit = weight[3].replace(/s$/, "");
    const each = toNumber(weight[2]) * (WEIGHT_GRAMS[unit] ?? 1);
    const times = weight[1] ? toNumber(weight[1]) : /\beach\b/.test(line) && leading ? count : 1;
    return { grams: each * times, count, counted: true, rest: clause.replace(WEIGHT, " ") };
  }
  // A kitchen measure: "2 tbsp", "a large handful of", "pinch".
  const words = rest.split(" ");
  while (words.length > 1 && FILLER.has(words[0])) words.shift();
  const measure = MEASURE_GRAMS[words[0]] ?? MEASURE_GRAMS[words[0]?.replace(/e?s$/, "")] ?? MEASURE_GRAMS[words[0]?.replace(/s$/, "")];
  if (measure !== undefined) return { grams: measure * count, count, counted: true, rest: words.slice(1).join(" ") };
  rest = words.join(" ");
  return { grams: null, count, counted: leading !== null, rest };
}

/** A heading inside an ingredient list: "For the salad:", "To serve". */
const isHeading = (line: string) => /:\s*$/.test(line) || (!/\d/.test(line) && /^(for (the|a|an) |to (serve|garnish|finish|decorate)\s*$)/i.test(line.trim()));

/**
 * How much of each part one serving of the recipe holds, in grams as bought, from the ingredient
 * lines alone. An estimate from a word list: good enough to tell a meal from a part of one.
 */
export function plateGrams(recipe: Pick<Recipe, "ingredients" | "serves">): Record<PlatePart, number> {
  const total: Record<PlatePart, number> = { protein: 0, vegetables: 0, starch: 0 };
  for (const raw of (recipe.ingredients ?? "").split("\n")) {
    if (raw.trim() === "") continue;
    if (isHeading(raw)) continue;
    const amount = amountOf(raw);
    const foods = foodsIn(amount.rest);
    // Each part once for a line: "500 g pork and beef mince" is 500 g of protein.
    for (const part of PLATE_PARTS) {
      const food = foods.find((one) => one.part === part);
      if (!food) continue;
      if (amount.grams !== null) total[part] += amount.grams;
      else if (amount.counted) total[part] += amount.count * food.piece;
      else if (!TRACE.test(raw.toLowerCase())) total[part] += FULL;
    }
  }
  const serves = recipe.serves && recipe.serves > 0 ? recipe.serves : PLATE_DEFAULT_SERVES;
  return { protein: total.protein / serves, vegetables: total.vegetables / serves, starch: total.starch / serves };
}

/** The parts a recipe covers, worked out from its ingredients, its name and its tags. Any hand-set value is ignored. */
export function computedPlate(recipe: Pick<Recipe, "name" | "tags" | "ingredients" | "serves">): PlatePart[] {
  // With no ingredients written there is nothing to judge from: the recipe is not held to be incomplete.
  if ((recipe.ingredients ?? "").trim() === "") return [...PLATE_PARTS];
  const grams = plateGrams(recipe);
  const named = new Set(partsNamed(`${recipe.name ?? ""} , ${recipe.tags ?? ""}`));
  return PLATE_PARTS.filter((part) => grams[part] >= PLATE_MIN_GRAMS[part] || named.has(part));
}

/** A list of parts as kept in a recipe file: only the three known names, each once, in the usual order. null when it is not a list. */
export function toPlate(value: unknown): PlatePart[] | null {
  if (!Array.isArray(value)) return null;
  const given = new Set(value.map((part) => String(part).trim().toLowerCase()));
  return PLATE_PARTS.filter((part) => given.has(part));
}

export const samePlate = (a: readonly PlatePart[], b: readonly PlatePart[]): boolean =>
  PLATE_PARTS.every((part) => a.includes(part) === b.includes(part));

/** The parts a recipe covers: what its file says when it says so, else what is worked out. */
export function plateOf(recipe: Pick<Recipe, "name" | "tags" | "ingredients" | "serves" | "plate">): PlatePart[] {
  return toPlate(recipe.plate) ?? computedPlate(recipe);
}

/**
 * False for a recipe that gives nothing to judge from: no ingredients written and no parts set by
 * hand. Such a recipe counts as complete, and the planner is told nothing about its plate.
 */
export const plateKnown = (recipe: Pick<Recipe, "ingredients" | "plate">): boolean =>
  toPlate(recipe.plate) !== null || (recipe.ingredients ?? "").trim() !== "";

/** The parts not covered. */
export const missingParts = (parts: readonly PlatePart[]): PlatePart[] => PLATE_PARTS.filter((part) => !parts.includes(part));

/** "complete", or what is there and what is not: "protein, missing vegetables + starch". */
export function plateLabel(parts: readonly PlatePart[]): string {
  const missing = missingParts(parts);
  if (missing.length === 0) return "complete";
  const covered = PLATE_PARTS.filter((part) => parts.includes(part));
  return `${covered.length > 0 ? covered.join(" + ") : "none"}, missing ${missing.join(" + ")}`;
}

const orList = (words: readonly string[]) => (words.length <= 1 ? words.join("") : `${words.slice(0, -1).join(", ")} or ${words[words.length - 1]}`);

/**
 * A meal made from household recipes that do not cover the whole plate between them must name
 * something for each missing part in its line: a second recipe, or a plain side ("with green beans
 * and rice"). A meal that uses no household recipe is not judged here. `concerns` limits the check
 * to the meals the planner is writing: a meal that is kept, or was written by hand, is left alone.
 */
export function plateFailures(meals: unknown, recipes: readonly Recipe[], concerns: (slot: SlotKey) => boolean = () => true): string[] {
  if (recipes.length === 0 || typeof meals !== "object" || meals === null) return [];
  const record = meals as Record<string, unknown>;
  const failures: string[] = [];
  for (const slot of SLOT_KEYS) {
    const value = record[slot];
    if (typeof value !== "string" || value.trim() === "" || value.trim() === NO_MEAL || !concerns(slot)) continue;
    const used = recipesInMeal(value, recipes);
    if (used.length === 0) continue;
    const covered = new Set<PlatePart>([...used.flatMap(plateOf), ...partsNamed(value)]);
    const missing = PLATE_PARTS.filter((part) => !covered.has(part));
    if (missing.length === 0) continue;
    const names = used.map((recipe) => `"${recipe.name}"`).join(" and ");
    failures.push(
      `Plate: ${slot} ("${value}") uses the household recipe${used.length > 1 ? "s" : ""} ${names}, which ${used.length > 1 ? "have" : "has"} no ${orList(missing)}. Keep the recipe and complete the plate: add a second recipe from the list that covers the missing part, or name plain sides for it in the meal line.`,
    );
  }
  return failures;
}
