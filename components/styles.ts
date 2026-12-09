// Shared styles: the class names behind every button, field, card and type role.
// Tokens live in app/globals.css; the rules are in STYLE_GUIDE.md.
//
// This file has no "use client", so both server pages (the style guide) and client
// pages can use these strings. Client pages can also get them from components/ui.tsx.

// Buttons are 36px tall with a mouse and 44px on a touch screen.
const btnBase =
  "inline-flex min-h-9 items-center justify-center gap-2 rounded-control px-4 py-1.5 text-body font-semibold " +
  "pointer-coarse:min-h-11 disabled:cursor-not-allowed disabled:bg-fill disabled:text-ink-2/60";

/** Filled (accent): the main action. One per card. */
export const btn = `${btnBase} bg-accent text-on-accent hover:bg-accent-hover active:bg-accent-press`;

/** Tinted (pale accent): the second most likely action on a card. */
export const btnTinted = `${btnBase} bg-tint text-accent-hover hover:bg-tint-hover active:bg-tint-press active:text-accent-press`;

/** Grey: everything else (copy, move between weeks, undo, add a row). */
export const btnQuiet = `${btnBase} bg-fill text-ink hover:bg-fill-hover active:bg-fill-press`;

/** Destructive: grey with red text (Reject plan). */
export const btnReject = `${btnBase} bg-fill text-danger hover:bg-fill-hover active:bg-fill-press`;

/** Destructive, in a table row (Delete, Remove). */
export const btnDanger =
  "inline-flex min-h-9 items-center justify-center rounded-control bg-fill px-3 py-1.5 text-body font-semibold text-danger " +
  "pointer-coarse:min-h-11 hover:bg-fill-hover active:bg-fill-press";

/** A link-style button with no box. */
export const textLink =
  "inline-flex items-center text-body font-semibold text-accent underline underline-offset-4 pointer-coarse:min-h-11 " +
  "hover:text-accent-hover active:text-accent-press disabled:cursor-not-allowed disabled:text-ink-2/60 disabled:no-underline";

/** Inline: a small, quiet action inside a box, beside its content (Edit on a meal). */
export const btnInline =
  "inline-flex min-h-7 shrink-0 items-center justify-center rounded-tag px-2 text-caption font-semibold text-ink-2 " +
  "pointer-coarse:min-h-11 pointer-coarse:min-w-11 hover:bg-fill hover:text-ink active:bg-fill-press " +
  "disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent";

/**
 * Move: the same quiet action as Inline, smaller and in the darkest accent blue,
 * so it is not read as a second "Edit". It sits at the bottom right of a meal box.
 */
export const btnMove =
  "inline-flex min-h-6 shrink-0 items-center justify-center rounded-tag px-1.5 text-small font-semibold text-accent-press " +
  "pointer-coarse:min-h-11 pointer-coarse:min-w-11 hover:bg-fill active:bg-fill-press " +
  "disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent";

// A round pill that is pressed, not typed in. On and off: a yes/no choice ("Lunch", "Dinner" on a
// person's card). Add: the dashed "+ Add" at the end of a row of chips.
const pill = "inline-flex min-h-8 items-center rounded-full px-3 text-body font-semibold pointer-coarse:min-h-11";
// On is a see-through navy with navy words on it. The fill is Accent hover, the navy with no violet in it:
// the navy of the text (Ink) thinned out over white turns lilac.
export const pillOn = `${pill} bg-accent-hover/35 text-ink hover:bg-accent-hover/45`;
export const pillOff = `${pill} bg-fill text-ink-2 hover:bg-fill-hover hover:text-ink`;
export const pillAdd = `${pill} border border-dashed border-control text-ink-2 hover:border-solid hover:bg-fill hover:text-ink`;

export const input =
  "min-h-9 w-full rounded-control border border-control bg-surface px-3 py-1.5 text-body text-ink pointer-coarse:min-h-11 " +
  "placeholder:text-ink-2 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30";

export const checkbox = "h-5 w-5 shrink-0 accent-accent";

/** A white panel on the grey page. In the dark appearance it gets a thin outline. */
export const card = "rounded-card bg-surface p-5 sm:p-6 dark:border dark:border-separator";

/** Type roles. */
export const pageTitle = "font-heading text-title font-semibold text-ink";

export const sectionTitle = "text-xl font-semibold text-ink";

export const subTitle = "text-meal font-semibold text-ink";

export const eyebrow = "text-caption font-semibold text-ink-2";

export const helpText = "text-body text-ink-2";

export const caption = "text-caption text-ink-2";

/** A small rounded tag for a word or two (a recipe's tags). */
export const tag = "inline-flex items-center rounded-full bg-fill px-2.5 py-0.5 text-caption text-ink-2";

// "Who is home?": one box per person per day, pressed to step through four answers.
// Not home is hollow and dashed; the other three are filled, each in its own colour.
// The answer is also written in the box, so colour is never the only sign.
const homeBase =
  "inline-flex min-h-11 w-full min-w-20 items-center justify-center rounded-control border px-2 text-body font-semibold " +
  "hover:border-control disabled:cursor-not-allowed disabled:opacity-60";

export const homeAway = `${homeBase} border-dashed border-control font-normal text-ink-2 hover:bg-fill`;

export const homeLunch = `${homeBase} border-transparent bg-home-lunch text-ink`;

export const homeDinner = `${homeBase} border-transparent bg-home-dinner text-ink`;

export const homeBoth = `${homeBase} border-transparent bg-home-both text-on-accent`;

/** The small square that stands for an answer in the legend. */
export const homeSwatch = "h-4 w-4 shrink-0 rounded-tag border";

// Where a dish is from, on every page: a previous meal or old recipe has the strong blue of the
// previous / new bar round it, a new one the soft blue, and a meal written by hand the sandy beige.
export const ORIGIN = {
  previous: { label: "Previous meal", line: "border-mix-1 ring-1 ring-mix-1" },
  new: { label: "New dish", line: "border-mix-2 ring-1 ring-mix-2" },
  own: { label: "Written by you", line: "border-edited ring-1 ring-edited" },
} as const;
export type Origin = keyof typeof ORIGIN;

/** The same line round a whole card (a recipe). */
export const originCard = {
  previous: "border border-mix-1! ring-1 ring-mix-1",
  new: "border border-mix-2! ring-1 ring-mix-2",
} as const;

/** A card you can click: outlined, and the outline darkens on hover. */
export const cardButton = "block w-full rounded-card border border-separator bg-surface p-5 text-left hover:border-control";

/** The dish picker: a side of its card, and its two round buttons (red = another dish, green = this one). */
export const pickFace = "flex flex-col rounded-card border bg-surface p-5";
const pickRound = "inline-flex h-14 w-14 items-center justify-center rounded-full border-2 text-2xl font-semibold disabled:cursor-not-allowed disabled:opacity-40";
export const pickNo = `${pickRound} border-danger bg-danger-tint text-danger`;
export const pickYes = `${pickRound} border-positive bg-positive-tint text-positive`;
/** The same round button with no meaning of yes or no: the previous or the next recipe of a PDF. */
export const pickMove = `${pickRound} border-control bg-surface text-ink-2 hover:text-ink`;
