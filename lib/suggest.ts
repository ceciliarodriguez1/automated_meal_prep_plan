// "Find a recipe": three recipes for whatever the user feels like.
//
// This is separate from the weekly plan: it reads the dislikes, the gluten rule
// and the names already in the recipe list, and it writes nothing. A recipe is
// only kept if the user presses Save, which adds it to the recipe list.
//
// The recipes come from the model's own knowledge of cooking (no web search).
// Whatever it returns goes through cleanRecipe(), so every recipe on the page
// and in the recipe list is laid out the same way.
import { AiError, callModel, parseJsonReply } from "./ai";
import { listDislikes, listPeople, listRules } from "./db";
import { loadHistory, uniqueRecipes } from "./history";
import { listRatings } from "./ratings";
import { ratingKey } from "./rating-key";
import { listMealRecipes, listRecipes } from "./recipes";
import { NEVER_AGAIN_STARS, starsOf } from "./rotation";
import type { Recipe } from "./types";

/** "old": recipes the household has made before. "new": dishes it has not made, the more inventive the better. */
export type SuggestKind = "old" | "new";
export const parseKind = (input: unknown): SuggestKind => (input === "old" ? "old" : "new");

/**
 * Every dish the household has made before: the history files (cooked before the
 * planner, and the accepted plans) and the saved recipes. One name per dish.
 * Stars play no part in which of these are offered: a five-star dish and one
 * that is not rated have the same chance. Only a one-star dish is left out,
 * because one star means never again. The order is shuffled, so that where a
 * dish sits in the list does not favour it either.
 */
export function madeBefore(random: () => number = Math.random): string[] {
  const recipes = listMealRecipes();
  const ratings = listRatings();
  const { lunch, dinner } = uniqueRecipes(loadHistory());
  const seen = new Map<string, string>();
  for (const name of [...recipes.map((recipe) => recipe.name), ...lunch, ...dinner]) {
    const key = ratingKey(name);
    if (!key || seen.has(key)) continue;
    if ((starsOf(name, ratings, recipes) ?? NEVER_AGAIN_STARS + 1) <= NEVER_AGAIN_STARS) continue;
    seen.set(key, name.trim());
  }
  const names = [...seen.values()];
  for (let i = names.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [names[i], names[j]] = [names[j], names[i]];
  }
  return names;
}

/** A saved recipe that can be cooked from as it stands, laid out like a suggested one. */
function asSuggested(recipe: Recipe): SuggestedRecipe | null {
  if (!recipe.ingredients.trim() || !recipe.recipe.trim()) return null;
  return { name: recipe.name, tags: recipe.tags ?? "", serves: recipe.serves, ingredients: recipe.ingredients, recipe: recipe.recipe };
}

/** How many recipes are offered for one request. */
export const SUGGESTION_COUNT = 3;
const MAX_REQUEST_LENGTH = 500;
const MAX_TAGS = 5;

export class SuggestError extends Error {}

export interface SuggestedRecipe {
  name: string;
  /** Lowercase, comma-separated: the same form as the Tags box on the Recipes page. */
  tags: string;
  serves: number | null;
  /** One ingredient per line. */
  ingredients: string;
  /** One step per line, numbered "1. ", "2. ", … */
  recipe: string;
}

/** One line of free text: spaces collapsed, no stray quotes or spaces around punctuation. */
function tidy(text: string): string {
  return text
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, " ")
    .replace(/\s+([,.;:!?])/g, "$1")
    .trim();
}

const capitalise = (text: string) => (text ? text.charAt(0).toUpperCase() + text.slice(1) : text);

/** A list given as an array or as text with one item per line. */
function toLines(value: unknown): string[] {
  const parts = Array.isArray(value) ? value.map((v) => String(v)) : typeof value === "string" ? value.split(/\r?\n/) : [];
  return parts.map(tidy).filter(Boolean);
}

/** Takes off a bullet or a number at the start of a line: "- ", "• ", "1. ", "2) ", "Step 3: ". */
const stripMarker = (line: string) =>
  line.replace(/^(?:[-–—•*·]+|(?:step\s*)?\d+\s*[.):-]|step\s*\d+)\s*/i, "").trim();

/** "Salmon orzo." -> "Salmon orzo"; "SALMON ORZO" -> "Salmon orzo". */
export function cleanName(value: unknown): string {
  let name = tidy(typeof value === "string" ? value : "").replace(/^["']+|["']+$/g, "").replace(/[.;:,]+$/, "").trim();
  if (name.length > 3 && name === name.toUpperCase()) name = name.toLowerCase();
  return capitalise(name);
}

/** Lowercase tags with no "#", no repeats and no empty ones. */
export function cleanTags(value: unknown): string {
  const parts = Array.isArray(value) ? value.map((v) => String(v)) : typeof value === "string" ? value.split(/[,;\n]/) : [];
  const tags: string[] = [];
  for (const part of parts) {
    const tag = tidy(part).toLowerCase().replace(/^#+/, "").replace(/[.]+$/, "").trim();
    if (tag && !tags.includes(tag)) tags.push(tag);
  }
  return tags.slice(0, MAX_TAGS).join(", ");
}

/** One ingredient per line: no bullets, no full stop, and a space between a number and its unit ("250g" -> "250 g"). */
export function cleanIngredients(value: unknown): string {
  return toLines(value)
    .map(stripMarker)
    .map((line) =>
      line
        .replace(/(\d)\s*(kg|g|ml|l|tbsp|tsp)\b\.?/gi, (_m, digit: string, unit: string) => `${digit} ${unit.toLowerCase()}`)
        .replace(/[.;,]+$/, "")
        .trim(),
    )
    .filter(Boolean)
    .join("\n");
}

/** Steps numbered from 1, each starting with a capital and ending with a full stop. */
export function cleanSteps(value: unknown): string {
  return toLines(value)
    .map(stripMarker)
    .filter(Boolean)
    .map((step) => capitalise(step))
    .map((step) => (/[.!?]$/.test(step) ? step : `${step}.`))
    .map((step, i) => `${i + 1}. ${step}`)
    .join("\n");
}

function cleanServes(value: unknown): number | null {
  const n = Math.round(Number(value));
  return Number.isFinite(n) && n > 0 && n <= 99 ? n : null;
}

/**
 * Lay one recipe out the uniform way. Returns null when it has no name, no
 * ingredients or no steps, because such a recipe cannot be cooked from.
 */
export function cleanRecipe(raw: unknown): SuggestedRecipe | null {
  if (typeof raw !== "object" || raw === null) return null;
  const r = raw as Record<string, unknown>;
  const recipe: SuggestedRecipe = {
    name: cleanName(r.name),
    tags: cleanTags(r.tags),
    serves: cleanServes(r.serves),
    ingredients: cleanIngredients(r.ingredients),
    recipe: cleanSteps(r.recipe ?? r.steps),
  };
  return recipe.name && recipe.ingredients && recipe.recipe ? recipe : null;
}

/** What the model is told. Built fresh each time so new dislikes and recipes count at once. */
export function buildSuggestPrompt(kind: SuggestKind = "new", past: readonly string[] = []): string {
  const people = listPeople();
  const dislikes = [...new Set(listDislikes().map((d) => d.item))];
  const gluten = listRules()
    .filter((rule) => rule.active && /c(o)?eliac|gluten/i.test(rule.text))
    .map((rule) => rule.text);
  const recipes = listRecipes();
  const knownTags = [...new Set(recipes.flatMap((r) => (r.tags ?? "").split(",").map((t) => t.trim().toLowerCase())).filter(Boolean))];

  return `You write home-cooking recipes for one household. The user says what they feel like eating; you answer with exactly ${SUGGESTION_COUNT} recipes that fit it. You output JSON only.

The request may be loose, misspelt or in note form. Read through the typing slips and work out what is meant; never copy a misspelling into a recipe.

The ${SUGGESTION_COUNT} recipes:
${
  kind === "old"
    ? `- OLD RECIPES ONLY. Every recipe must be one of the dishes the household has made before, listed below. Choose the ${SUGGESTION_COUNT} that fit the request best and use each name exactly as it is written in the list. Never give a dish that is not in the list. If fewer than ${SUGGESTION_COUNT} fit, give fewer; if none fits, return {"recipes": []}.
- The list is in no particular order and every dish in it is equally welcome: do not favour one for where it sits.
- Write each one as the household would cook it: the dish its name says, not a new invention under an old name.
- Made before:
${past.map((name) => `  - ${name}`).join("\n")}`
    : `- Each one clearly fits the request. If the request names a dish, give that dish and close relatives of it; if it names an ingredient or a mood, stay with it.
- NEW RECIPES ONLY, and be creative: dishes the household has not made, with an idea in them (an unexpected pairing, a cuisine it rarely cooks, a clever use of the ingredient), not the obvious first answer.${past.length > 0 ? `\n- The household has made these before, so none of them, and no near copy of one: ${past.join("; ")}.` : ""}`
}
- They are ${SUGGESTION_COUNT} different takes, not one recipe written ${SUGGESTION_COUNT} times: vary the main ingredients or the way of cooking.
- Ordinary supermarket ingredients, weeknight cooking, real dishes that work as written.
- Serves ${people.length || 3} unless the request says otherwise.
${gluten.length > 0 ? `- Gluten: ${gluten.join(" ")} So use naturally gluten-free ingredients, or name the gluten-free version in the ingredient list (gluten-free pasta, tamari instead of soy sauce).\n` : ""}${dislikes.length > 0 ? `- Do not use these disliked foods, unless the request itself asks for one of them: ${dislikes.join(", ")}.\n` : ""}${kind === "new" && recipes.length > 0 ? `- These are already in the household's recipe list, so do not repeat them: ${recipes.map((r) => r.name).join("; ")}.\n` : ""}
How to write every recipe, so they all read the same way:
- Plain British English, correct spelling, metric units (g, kg, ml, l, tbsp, tsp), temperatures in °C.
- "name": the plain dish name, a capital on the first word only, no full stop ("Chickpea and spinach curry").
- "tags": two to four short lowercase words: the main ingredient, the kind of dish, and "quick" or "vegetarian" where true.${knownTags.length > 0 ? ` Use these existing tags where they fit: ${knownTags.join(", ")}.` : ""}
- "serves": a whole number.
- "ingredients": a list, one ingredient each, as "quantity unit ingredient, preparation" ("250 g chestnut mushrooms, sliced"). Everything the steps use is in the list, and nothing else.
- "recipe": a list of four to eight steps. Each is one or two short sentences that start with the action ("Fry the onion for 5 minutes."), with times and temperatures. No numbers at the start: the app numbers them.

Return JSON only, no prose, no markdown fences, in exactly this shape:
{
  "recipes": [
    {
      "name": "…",
      "tags": ["…", "…"],
      "serves": ${people.length || 3},
      "ingredients": ["…", "…"],
      "recipe": ["…", "…"]
    }
  ]
}
If the request is not about food at all, return {"recipes": []}.`;
}

/** Three cleaned recipes for a request. Touches no plan and saves nothing. */
export async function suggestRecipes(requestInput: unknown, avoidInput: unknown = [], kindInput: unknown = "new"): Promise<{ recipes: SuggestedRecipe[] }> {
  const kind = parseKind(kindInput);
  // Recipes already shown for this request ("Find three more"): the new ones must be different.
  const avoid = (Array.isArray(avoidInput) ? avoidInput : [])
    .filter((name): name is string => typeof name === "string")
    .map(cleanName)
    .filter(Boolean)
    .slice(0, 30);
  const request = typeof requestInput === "string" ? requestInput.replace(/\s+/g, " ").trim() : "";
  if (!request) throw new SuggestError("Say what you feel like first.");
  if (request.length > MAX_REQUEST_LENGTH) throw new SuggestError(`Keep it under ${MAX_REQUEST_LENGTH} characters.`);

  const past = madeBefore();
  if (kind === "old" && past.length === 0) throw new SuggestError("There are no old recipes yet. Choose New recipes.");
  const pastKeys = new Set(past.map(ratingKey));
  const saved = new Map(listRecipes().map((recipe) => [ratingKey(recipe.name), recipe]));

  const raw = await callModel(buildSuggestPrompt(kind, past), `What the user feels like:\n"""\n${request}\n"""\n${
      avoid.length > 0
        ? `\nThe user has already been shown these for the same request and wants different ones. Do not repeat them or give a near copy: ${avoid.join("; ")}.\n`
        : ""
    }\nReturn the JSON now.`);
  const parsed = parseJsonReply(raw);
  const list =
    typeof parsed === "object" && parsed !== null && Array.isArray((parsed as Record<string, unknown>).recipes)
      ? ((parsed as Record<string, unknown>).recipes as unknown[])
      : null;
  if (list === null) throw new AiError("Could not read the recipes that came back. Please try again.");
  if (list.length === 0) {
    throw new SuggestError(
      kind === "old" ? "Nothing you have made before fits that. Try other words, or choose New recipes." : "That does not look like food. Say what you feel like eating.",
    );
  }

  const recipes: SuggestedRecipe[] = [];
  for (const entry of list) {
    const written = cleanRecipe(entry);
    const key = written ? ratingKey(written.name) : "";
    // Old: only a dish that really was made before, and as the household saved it when it did.
    // New: never a dish that was made before.
    if (!written || (kind === "old") !== pastKeys.has(key)) continue;
    const kept = kind === "old" ? saved.get(key) : undefined;
    const recipe = (kept && asSuggested(kept)) ?? written;
    // The same name twice is one recipe.
    const name = recipe?.name.toLowerCase();
    if (recipe && !recipes.some((r) => r.name.toLowerCase() === name) && !avoid.some((a) => a.toLowerCase() === name)) {
      recipes.push(recipe);
    }
  }
  if (recipes.length === 0) {
    if (kind === "old") throw new SuggestError("Nothing you have made before fits that. Try other words, or choose New recipes.");
    throw new AiError("The recipes that came back were incomplete. Please try again.");
  }
  return { recipes: recipes.slice(0, SUGGESTION_COUNT) };
}
