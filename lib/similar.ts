// Finding the dishes someone means from a few typed words, with typing slips allowed.
// Used in the browser as the words are typed, so it has no database in it.
import { ratingKey } from "./rating-key";

// Words that say nothing about which dish is meant.
const FILLER = new Set(["and", "with", "the", "a", "an", "of", "in", "on", "or", "to"]);

/** The words of a dish or of what was typed: lower case, no accents or punctuation, no filler. */
export function dishWords(text: string): string[] {
  return ratingKey(text)
    .split(" ")
    .filter((word) => word !== "" && !FILLER.has(word));
}

/** How many single-letter changes turn one word into the other, giving up above `limit`. */
function typingSlips(a: string, b: string, limit: number): number {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const row = [i];
    for (let j = 1; j <= b.length; j += 1) {
      row[j] = Math.min(previous[j] + 1, row[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      // Two neighbouring letters the wrong way round count as one slip.
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], previous[j - 1]);
    }
    previous = row;
  }
  return previous[b.length];
}

/** Slips allowed in a typed word: none in a short word, one from four letters, two from eight. */
const allowed = (word: string) => (word.length >= 8 ? 2 : word.length >= 4 ? 1 : 0);

/** How well one typed word fits one word of a dish: 1 the same, less for a start or a slip, 0 not at all. */
function wordFit(typed: string, word: string): number {
  if (typed === word || typed + "s" === word || typed === word + "s") return 1;
  if (typed.length >= 2 && word.startsWith(typed)) return 0.9; // still being typed
  const slips = allowed(typed);
  if (slips > 0 && typingSlips(typed, word, slips) <= slips) return 0.75;
  // The start of the word, with a slip in it ("chiken" for "chicken curry" half typed).
  if (typed.length >= 4 && word.length > typed.length && typingSlips(typed, word.slice(0, typed.length), 1) <= 1) return 0.6;
  return 0;
}

/**
 * How well what was typed fits a dish, from 0 (not this dish) to 1. Every typed
 * word must be found in the dish; the dish may have more words ("sticky pork and
 * beans" fits "Sticky Pork and Beans with cole slaw").
 */
export function dishFit(typed: string, dish: string): number {
  const wanted = dishWords(typed);
  const have = dishWords(dish);
  if (wanted.length === 0 || have.length === 0) return 0;
  let total = 0;
  const used = new Set<number>();
  for (const word of wanted) {
    let best = 0;
    let at = -1;
    have.forEach((candidate, i) => {
      const fit = wordFit(word, candidate);
      if (fit > best) {
        best = fit;
        at = i;
      }
    });
    if (best === 0) return 0;
    total += best;
    used.add(at);
  }
  // A dish that is mostly what was typed comes before a long dish that merely contains it.
  return (total / wanted.length) * (0.7 + 0.3 * (used.size / have.length));
}

/** The dishes that fit what was typed, best first. */
export function similarDishes(typed: string, dishes: readonly string[], limit = 8): string[] {
  return dishes
    .map((dish) => ({ dish, fit: dishFit(typed, dish) }))
    .filter(({ fit }) => fit > 0)
    .sort((a, b) => b.fit - a.fit || a.dish.length - b.dish.length || a.dish.localeCompare(b.dish))
    .slice(0, limit)
    .map(({ dish }) => dish);
}
