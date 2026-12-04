// The colour of a tag on the Recipes page. Every tag in use has one colour of its own, and the
// colours are made to be told apart: there are 24 of them, twelve hues in two tones (one dark,
// one light). So two tags differ in tone, or in hue by at least 27.5 degrees, or in both. The
// rule before this one made a hue from the name alone, and two tags could be 9 degrees apart.
//
// A tag takes its place among the 24 from its name. When two tags want the same place, the
// second in the alphabet takes the next free one. So a tag keeps its colour from day to day,
// and a new tag changes the colour of another tag only when the two want the same place.
//
// How light the two tones are and how strong the colours are is set by three tokens in
// app/globals.css (--tag-l, --tag-l-2 and --tag-c), with their own values for the dark
// appearance and for "Increase contrast".

/** The hues a tag can have: twelve, spread over the whole wheel except the reds, which mean "deleting" and "error" here. */
export const TAG_HUES = 12;
const FIRST_HUE = 40;
const HUE_STEP = 27.5;
/** Twelve hues in two tones. */
export const TAG_PLACES = TAG_HUES * 2;
/** Chosen so that the tags in use when this was written start in places of their own. */
const SEED = 1934;

const clean = (tag: string) => tag.trim().toLowerCase();

/** The place a tag wants: the same number for the same name, whatever its capitals. */
export function tagPlace(tag: string): number {
  let hash = (2166136261 ^ SEED) >>> 0;
  for (const byte of new TextEncoder().encode(clean(tag))) {
    hash ^= byte;
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash % TAG_PLACES;
}

/** The colour of a place, as CSS: the first twelve places and the last twelve give each hue its two tones. */
export function placeColour(place: number): string {
  const hue = place % TAG_HUES;
  const second = (hue + Math.floor(place / TAG_HUES)) % 2 === 1;
  return `oklch(var(${second ? "--tag-l-2" : "--tag-l"}) var(--tag-c) ${FIRST_HUE + hue * HUE_STEP})`;
}

/** The colour of each of these tags: no two the same while there are 24 tags or fewer. */
export function tagColours(tags: readonly string[]): Map<string, string> {
  const names = [...new Set(tags.map(clean).filter(Boolean))].sort();
  const taken = new Set<number>();
  const colours = new Map<string, string>();
  for (const name of names) {
    let place = tagPlace(name);
    // The next free place. With more than 24 tags every place is taken, and a colour is shared.
    for (let tries = 0; taken.has(place) && tries < TAG_PLACES; tries += 1) place = (place + 1) % TAG_PLACES;
    taken.add(place);
    colours.set(name, placeColour(place));
  }
  return colours;
}

/** The colour of one tag from the colours of all the tags; a tag that is not among them has the colour of its own place. */
export const colourOf = (colours: ReadonlyMap<string, string>, tag: string): string =>
  colours.get(clean(tag)) ?? placeColour(tagPlace(tag));

/** The most tags the line round a card shows. Every tag is still named on the card. */
export const MAX_OUTLINE_TAGS = 3;

/**
 * The line round a card with these tags, as the CSS "background" of a box with a clear border:
 * one tag is one colour all round; two or three share the line in equal parts, with a clean
 * break between them and no blend, starting at the top left.
 */
export function tagOutline(tags: readonly string[], colours: ReadonlyMap<string, string>): string | null {
  const shown = [...new Set(tags.map(clean).filter(Boolean))].slice(0, MAX_OUTLINE_TAGS);
  if (shown.length === 0) return null;
  const part = 100 / shown.length;
  const stops = shown.map((tag, i) => `${colourOf(colours, tag)} ${Math.round(i * part)}% ${Math.round((i + 1) * part)}%`).join(", ");
  return `linear-gradient(var(--color-surface), var(--color-surface)) padding-box, linear-gradient(135deg, ${stops}) border-box`;
}
