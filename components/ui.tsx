"use client";

import { useEffect, useState } from "react";
import { DAYS, DAY_NAMES, MIX_STEP, NO_MEAL, adjustMix, type SlotKey, type Meals, type SourceMix } from "@/lib/types";
import { ORIGIN, btnQuiet, checkbox, eyebrow, input } from "./styles";

// The shared styles, passed on so client pages need only one import. Server pages import them from ./styles.
export {
  btn,
  btnTinted,
  btnQuiet,
  btnReject,
  btnDanger,
  textLink,
  btnInline,
  btnMove,
  pillOn,
  pillOff,
  pillAdd,
  input,
  checkbox,
  card,
  pageTitle,
  sectionTitle,
  subTitle,
  eyebrow,
  helpText,
  caption,
  tag,
  homeAway,
  homeLunch,
  homeDinner,
  homeBoth,
  homeSwatch,
  cardButton,
  ORIGIN,
  originCard,
  type Origin,
} from "./styles";

// ---------------------------------------------------------------------------
// Shared components. The style strings are in ./styles; rules are in STYLE_GUIDE.md.
// ---------------------------------------------------------------------------

type BadgeTone = "draft" | "accepted" | "rejected" | "new";

export function Badge({ tone, children }: { tone: BadgeTone; children: React.ReactNode }) {
  const tones: Record<BadgeTone, string> = {
    draft: "bg-fill text-ink-2",
    accepted: "bg-positive-tint text-positive",
    rejected: "bg-danger-tint text-danger",
    new: "bg-tint text-accent-hover",
  };
  return (
    <span className={`inline-flex items-center rounded-tag px-2 py-0.5 font-body text-caption font-semibold ${tones[tone]}`}>
      {children}
    </span>
  );
}

/** The plan's status as a small label. The word carries the meaning; the colour only supports it. */
export function StatusBadge({ status }: { status: "draft" | "accepted" | "rejected" }) {
  const label = { draft: "Draft", accepted: "Accepted", rejected: "Rejected" }[status];
  return <Badge tone={status}>{label}</Badge>;
}

/** One remembered item (a favourite, a dislike) as a pill, with a small button to remove it. */
export function Chip({ children, onRemove, removeLabel, title }: {
  children: React.ReactNode;
  onRemove?: () => void;
  removeLabel?: string;
  title?: string;
}) {
  return (
    <span title={title} className={`inline-flex min-h-8 max-w-full items-center gap-0.5 rounded-full bg-fill py-0.5 pl-3 text-body text-ink ${onRemove ? "pr-1" : "pr-3"}`}>
      <span className="min-w-0 break-words">{children}</span>
      {onRemove && (
        <button type="button" aria-label={removeLabel} onClick={onRemove}
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-ink-2 hover:bg-fill-press hover:text-danger pointer-coarse:h-11 pointer-coarse:w-11">
          <span aria-hidden>×</span>
        </button>
      )}
    </span>
  );
}

const MONOGRAM = {
  // The circle, then the type for one letter and for a word ("All").
  small: ["h-8 w-8", "font-heading text-meal", "text-small"],
  medium: ["h-12 w-12", "font-heading text-2xl", "text-caption"],
  large: ["h-16 w-16", "font-heading text-3xl", "text-body"],
  huge: ["h-20 w-20", "font-heading text-4xl", "text-meal"],
  // 64px on a narrow screen, where several sit side by side, and 88px from 640px up.
  roomy: ["h-16 w-16 sm:h-22 sm:w-22", "font-heading text-3xl sm:text-4xl", "text-body sm:text-meal"],
} as const;

/** A person's initial in a circle, in the serif. Decoration only: the name is beside it, or said by whatever holds it. */
export function Monogram({ text, size = "large" }: { text: string; /** 32, 48, 64 or 80px; "roomy" is 64px growing to 88px. */ size?: keyof typeof MONOGRAM }) {
  const [circle, letter, word] = MONOGRAM[size];
  return (
    <span aria-hidden className={`inline-flex ${circle} shrink-0 items-center justify-center rounded-full bg-tint font-semibold text-accent-hover ${text.length > 1 ? word : letter}`}>
      {text}
    </span>
  );
}

/**
 * A person's picture, or their initial when they have none, to stand beside their name or in
 * place of it wherever the name is a heading. It only shows: pictures are changed on the
 * Household page. With `alone`, the name is not written beside it, so it is given to screen
 * readers and shown in a label when the pointer rests on the picture.
 */
export function Avatar({ name, photo, size = "small", alone = false }: {
  name: string;
  photo?: string | null;
  size?: "small" | "medium" | "roomy";
  alone?: boolean;
}) {
  const picture = photo ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={photo} alt="" draggable={false} className={`${MONOGRAM[size][0]} shrink-0 rounded-full border border-separator bg-surface object-cover`} />
  ) : (
    <Monogram size={size} text={name.trim().charAt(0).toUpperCase() || "?"} />
  );
  if (!alone) return picture;
  return <NamedPicture name={name}>{picture}</NamedPicture>;
}

/**
 * A picture that stands for a name. While the pointer is over it, the name is shown in a small
 * rounded label that follows the pointer, just below and to the right of it. Reached with the
 * keyboard, or pressed on a touch screen (where nothing can hover), the label sits under the
 * picture instead. Screen readers are given the name directly.
 */
function NamedPicture({ name, children }: { name: string; children: React.ReactNode }) {
  const [pointer, setPointer] = useState<{ x: number; y: number } | null>(null);
  const label = "pointer-events-none z-30 whitespace-nowrap rounded-control bg-ink px-2.5 py-1 text-caption font-semibold text-surface";
  return (
    <span tabIndex={0}
      className="group relative inline-flex rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      onPointerMove={(e) => e.pointerType === "mouse" && setPointer({ x: e.clientX, y: e.clientY })}
      onPointerLeave={() => setPointer(null)}>
      {children}
      <span className="sr-only">{name}</span>
      {pointer ? (
        // Kept inside the window: near the right edge it goes to the left of the pointer instead.
        <span aria-hidden className={`${label} fixed`}
          style={
            pointer.x > window.innerWidth - 160
              ? { right: window.innerWidth - pointer.x + 12, top: pointer.y + 18 }
              : { left: pointer.x + 12, top: pointer.y + 18 }
          }>
          {name}
        </span>
      ) : (
        <span aria-hidden className={`${label} absolute left-1/2 top-full mt-1.5 hidden -translate-x-1/2 group-focus:block`}>{name}</span>
      )}
    </span>
  );
}

export function ErrorBox({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-control bg-danger-tint px-4 py-3 text-body text-danger">
      {message}
    </p>
  );
}

/**
 * Something slow is happening: a turning circle, the words that say what, and the seconds so
 * far, so that a long wait does not look like a page that has stopped. `since` is when it began.
 */
export function Working({ children, since }: { children: React.ReactNode; since: number }) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const tick = () => setSeconds(Math.floor((Date.now() - since) / 1000));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [since]);
  return (
    <p role="status" className="flex items-center gap-2.5 text-body text-ink-2">
      <span className="spinner" aria-hidden="true" />
      <span>{children}</span>
      {/* The count is not read out every second. */}
      <span aria-hidden="true" className="tabular-nums">{seconds} s</span>
    </p>
  );
}

export function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Fallback for browsers that block the clipboard API.
      const area = document.createElement("textarea");
      area.value = text;
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      area.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }
  return (
    <button type="button" className={btnQuiet} onClick={copy}>
      {copied ? "Copied ✓" : "Copy as text"}
    </button>
  );
}

/** A five-pointed star with slightly rounded joins, drawn in a 24 by 24 box. */
const STAR_PATH = "M12 2.8l2.84 5.76 6.36.92-4.6 4.49 1.09 6.33L12 17.31l-5.69 2.99 1.09-6.33-4.6-4.49 6.36-.92z";

/**
 * A rating out of five stars that can be changed where it stands. Pressing a star
 * gives that many; pressing the star that is already the rating takes the rating
 * away. Whole stars only. Without `onChange` it only shows the rating.
 */
export function Stars({ name, value, onChange }: {
  /** What is being rated, for screen readers. */
  name: string;
  /** 1 to 5, or null when not rated. There is no 0. */
  value: number | null;
  onChange?: (stars: number | null) => void;
}) {
  return (
    <span role="group" aria-label={`${name}: ${value !== null ? `${value} of 5 stars` : "not rated"}`} className="-ml-1 inline-flex">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          aria-label={`${n} ${n === 1 ? "star" : "stars"}`}
          aria-pressed={n === value}
          disabled={!onChange}
          // A star inside a clickable box must not also press the box.
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onChange?.(n === value ? null : n);
          }}
          className="inline-flex h-7 w-7 items-center justify-center rounded-full pointer-coarse:h-11 pointer-coarse:w-11 enabled:hover:bg-fill enabled:active:bg-fill-press disabled:cursor-default"
        >
          <svg aria-hidden viewBox="0 0 24 24" strokeWidth={1.5} strokeLinejoin="round"
            className={`h-5 w-5 ${value !== null && n <= value ? "fill-star stroke-star-line" : "fill-fill stroke-star-off-line"}`}>
            <path d={STAR_PATH} />
          </svg>
        </button>
      ))}
    </span>
  );
}

/** What a page needs to show and change ratings: see useRatings() in components/ratings.tsx. */
export type Ratings = { starsFor: (text: string) => number | null; rate: (text: string, stars: number | null) => void };

/** The stars of one dish, by its name or its meal line. */
export function DishStars({ text, ratings }: { text: string; ratings: Ratings }) {
  return <Stars name={text} value={ratings.starsFor(text)} onChange={(stars) => ratings.rate(text, stars)} />;
}

/**
 * "Serves 3" with a minus and a plus, all in one pill so it reads as a control
 * and not as part of the text around it. A stepper shows no value itself, so the
 * number it changes is written inside the pill beside the buttons. For small whole numbers.
 */
export function Stepper({ label, value, onChange, min = 1, max = 12 }: {
  /** The word before the number, e.g. "Serves". */
  label: string;
  value: number;
  /** Left out on the style guide page, where the stepper is only shown. */
  onChange?: (next: number) => void;
  min?: number;
  max?: number;
}) {
  const round =
    "inline-flex h-7 w-7 items-center justify-center rounded-full bg-surface text-meal font-semibold text-ink " +
    "pointer-coarse:h-11 pointer-coarse:w-11 hover:bg-fill-hover active:bg-fill-press " +
    "disabled:cursor-not-allowed disabled:bg-transparent disabled:text-ink-2/50";
  return (
    <div className="inline-flex items-center gap-1 rounded-full bg-fill py-1 pl-4 pr-1">
      <span className="mr-2 text-body text-ink" aria-live="polite">
        {label} <span className="font-semibold tabular-nums">{value}</span>
      </span>
      <button type="button" className={round} aria-label={`${label} one fewer`} disabled={value <= min} onClick={() => onChange?.(value - 1)}>
        <span aria-hidden>−</span>
      </button>
      <button type="button" className={round} aria-label={`${label} one more`} disabled={value >= max} onClick={() => onChange?.(value + 1)}>
        <span aria-hidden>+</span>
      </button>
    </div>
  );
}

/** A plan as the Plan page shows it (day rows, lunch and dinner boxes), read-only. */
/**
 * A plan to read. `previous` (the dishes that are previous meals) and `manual` (the meals written
 * by hand) put the same line round each box as on the Plan page; a plan made before this was kept has neither.
 * `compact` sets the dishes and days in Caption text (13px) in tighter boxes, for the History page.
 */
export function PlanGrid({ meals, ratings, previous, manual = [], compact = false }: { meals: Meals; ratings?: Ratings; previous?: string[]; manual?: SlotKey[]; compact?: boolean }) {
  const size = compact ? "text-caption" : "text-meal";
  return (
    <div className={`rounded-control bg-canvas ${compact ? "space-y-1.5 p-2" : "space-y-3 p-3 sm:p-4"}`}>
      <div className={`hidden sm:grid sm:grid-cols-[6.5rem_1fr_1fr] ${compact ? "gap-1.5" : "gap-3"}`}>
        <span />
        <span className={eyebrow}>Lunch</span>
        <span className={eyebrow}>Dinner</span>
      </div>
      {DAYS.map((day) => (
        <div key={day} className={`grid sm:grid-cols-[6.5rem_1fr_1fr] ${compact ? "gap-1.5" : "gap-2 sm:gap-3"}`}>
          <p className={`pt-1 font-heading ${size} font-semibold text-ink ${compact ? "sm:pt-1.5" : "sm:pt-3"}`}>{DAY_NAMES[day]}</p>
          {(["lunch", "dinner"] as const).map((meal) => {
            const slot = `${day}_${meal}` as SlotKey;
            const noMeal = (meals[slot] ?? NO_MEAL).trim() === NO_MEAL;
            const origin = noMeal ? null : manual.includes(slot) ? "own" : previous === undefined ? null : previous.includes(meals[slot]) ? "previous" : "new";
            return (
              <div
                key={meal}
                className={`rounded-control border ${compact ? "px-2.5 py-1" : "px-3.5 py-3"} ${size} ${
                  noMeal ? "border-dashed border-control text-ink-2" : `bg-surface ${origin ? ORIGIN[origin].line : "border-separator"}`
                }`}
              >
                <span className={`${eyebrow} mb-0.5 block capitalize sm:hidden`}>{meal}</span>
                {noMeal ? "Nobody home" : <span className="block break-words text-ink">{meals[slot]}</span>}
                {origin && <span className="sr-only">{ORIGIN[origin].label}</span>}
                {!noMeal && ratings && <span className={`block ${compact ? "-my-0.5" : "mt-1"}`}><DishStars text={meals[slot]} ratings={ratings} /></span>}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

type SaveOnBlurProps = {
  value: string;
  onSave: (next: string) => void;
  label: string;
  multiline?: boolean;
  placeholder?: string;
};

/** Text field that saves when you leave it (or press Enter, for single-line fields). */
export function SaveOnBlur(props: SaveOnBlurProps) {
  // Remount when the saved value changes so the draft always starts from it.
  return <SaveOnBlurInner key={props.value} {...props} />;
}

function SaveOnBlurInner({
  value,
  onSave,
  label,
  multiline = false,
  placeholder,
}: SaveOnBlurProps) {
  const [draft, setDraft] = useState(value);
  const commit = () => {
    if (draft.trim() !== value) onSave(draft.trim());
  };
  return multiline ? (
    <textarea aria-label={label} className={input} rows={Math.max(2, Math.ceil(draft.length / 90))} value={draft} placeholder={placeholder}
      onChange={(e) => setDraft(e.target.value)} onBlur={commit} />
  ) : (
    <input aria-label={label} className={input} value={draft} placeholder={placeholder}
      onChange={(e) => setDraft(e.target.value)} onBlur={commit}
      onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()} />
  );
}

/**
 * Where the week's meals come from, as one slider. The track is the mix itself:
 * the strong part on the left is previous meals, the soft part on the right is
 * new meals, and the thumb sits on the line between them. Drag it, or use the
 * arrow keys, to move the line. The two percentages above it change as it moves.
 * Without `onChange` it is a still picture of a mix (used on the style guide page).
 */
export function MixBar({ mix, onChange, disabled = false }: { mix: SourceMix; onChange?: (next: SourceMix) => void; disabled?: boolean }) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-4 text-body text-ink">
        <span className="flex items-baseline gap-2">
          <span aria-hidden className="h-2.5 w-2.5 shrink-0 self-center rounded-full bg-mix-1" />
          <span className="font-semibold">Previous meals</span>
          <span className="tabular-nums text-ink-2">{mix.previous}%</span>
        </span>
        <span className="flex items-baseline gap-2 text-right">
          <span className="tabular-nums text-ink-2">{mix.fresh}%</span>
          <span className="font-semibold">New meals</span>
          <span aria-hidden className="h-2.5 w-2.5 shrink-0 self-center rounded-full bg-mix-2" />
        </span>
      </div>
      <input type="range" className={`mix-slider ${onChange ? "" : "pointer-events-none"}`} min={0} max={100} step={MIX_STEP}
        style={{ "--mix-split": mix.previous } as React.CSSProperties}
        aria-label="Share of previous meals" aria-valuetext={`${mix.previous}% previous meals, ${mix.fresh}% new meals`}
        value={mix.previous} disabled={disabled} readOnly={!onChange} tabIndex={onChange ? undefined : -1}
        onChange={onChange && ((e) => onChange(adjustMix(mix, "previous", Number(e.target.value))))} />
    </div>
  );
}

/**
 * A row of equal choices where exactly one is chosen (a segmented control).
 * The chosen one is tinted and marked as pressed; each can carry a small second line.
 */
export function Segmented<T extends string>({ label, options, value, onChange, disabled = false }: {
  label: string;
  options: ReadonlyArray<{ value: T; label: string; detail?: string }>;
  value: T;
  onChange?: (next: T) => void;
  disabled?: boolean;
}) {
  return (
    <div role="group" aria-label={label} className="flex gap-1 rounded-control bg-fill p-1">
      {options.map((option) => {
        const on = option.value === value;
        return (
          <button key={option.value} type="button" aria-pressed={on} disabled={disabled}
            onClick={onChange && (() => onChange(option.value))}
            className={`flex min-h-11 flex-1 flex-col items-center justify-center rounded-tag px-2 py-1 text-center text-body disabled:cursor-not-allowed disabled:opacity-60 ${
              on ? "bg-tint font-semibold text-accent-hover" : "text-ink hover:bg-fill-hover"
            }`}>
            <span>{option.label}</span>
            {option.detail && <span className={`text-caption font-normal ${on ? "text-accent-hover" : "text-ink-2"}`}>{option.detail}</span>}
          </button>
        );
      })}
    </div>
  );
}

/**
 * A switch: one setting that is on or off, drawn like Apple's switch (see .switch in
 * app/globals.css). Its name is written before it, and pressing the name works too.
 * Without `onChange` it is a read-only example.
 */
export function Switch({ checked, onChange, label, disabled = false }: {
  checked: boolean;
  onChange?: (v: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <label className={`inline-flex min-h-9 items-center gap-3 text-body font-semibold text-ink pointer-coarse:min-h-11 ${disabled ? "" : "cursor-pointer"}`}>
      {label}
      <input type="checkbox" role="switch" className="switch"
        checked={checked} disabled={disabled} readOnly={!onChange}
        onChange={onChange && ((e) => onChange(e.target.checked))} />
    </label>
  );
}

/**
 * A tick box inside a 44px target, so it is easy to hit with a finger or a mouse.
 * With children, they are the visible label; without, `label` is read out instead.
 * Without `onChange` it is a read-only example.
 */
export function Check({ checked, onChange, label, disabled = false, children }: {
  checked: boolean;
  onChange?: (v: boolean) => void;
  label: string;
  disabled?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <label className={`inline-flex min-h-11 min-w-11 items-center gap-2 text-body text-ink ${children ? "" : "justify-center"} ${disabled ? "" : "cursor-pointer"}`}>
      <input type="checkbox" aria-label={children ? undefined : label} className={checkbox}
        checked={checked} disabled={disabled} readOnly={!onChange}
        onChange={onChange && ((e) => onChange(e.target.checked))} />
      {children}
    </label>
  );
}

/** How many sheets are open. The page is let go when the last one closes. */
let sheetsOpen = 0;

/**
 * While a sheet is open, the page behind it does not scroll: not with the wheel, a trackpad, a
 * finger, the keys or the scroll bar. The sheet itself still scrolls. Call it in each sheet.
 */
export function useLockPageScroll() {
  useEffect(() => {
    const html = document.documentElement;
    // A scroll goes on only when it is over a part of the sheet that can itself scroll.
    // A scroll over the dimmed page, or over a part of the sheet with nothing to scroll, goes nowhere.
    const stop = (event: Event) => {
      let part = event.target instanceof Element ? event.target : null;
      const sheet = part?.closest("dialog") ?? null;
      for (; sheet && part && sheet.contains(part); part = part.parentElement) {
        const overflow = getComputedStyle(part).overflowY;
        if ((overflow === "auto" || overflow === "scroll") && part.scrollHeight > part.clientHeight) return;
      }
      if (event.cancelable) event.preventDefault();
    };
    if (sheetsOpen++ === 0) html.dataset.sheet = "open";
    document.addEventListener("wheel", stop, { passive: false });
    document.addEventListener("touchmove", stop, { passive: false });
    return () => {
      document.removeEventListener("wheel", stop);
      document.removeEventListener("touchmove", stop);
      if (--sheetsOpen === 0) delete html.dataset.sheet;
    };
  }, []);
}
