"use client";

// The recipes of a PDF that has more than one: one upright card over the dimmed page, in the
// style of the dish picker (components/meal-picker.tsx). The round arrows, a swipe and the keys
// ← and → go to the previous or the next recipe. "All" (or a pinch) shows every recipe as a
// small card: a press on one opens it. Each recipe has its own "Add recipe".
import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { btn, btnQuiet, caption, eyebrow, subTitle, useLockPageScroll } from "@/components/ui";
import { cardButton, pickFace, pickMove } from "@/components/styles";

/** How far the card must be dragged sideways for the swipe to count: the same as in the dish picker. */
const SWIPE_PX = 80;
/** Two fingers that come this much closer open "All"; this much further apart closes it. */
const PINCH_IN = 0.8;
const PINCH_OUT = 1.25;

/** The boxes of a recipe that the card shows. */
export interface DeckFields {
  name: string;
  serves: string;
  prep_minutes: string;
  cook_minutes: string;
  total_minutes: string;
  ingredients: string;
  recipe: string;
}

const linesOf = (text: string) => text.split("\n").map((line) => line.trim()).filter(Boolean);

function factsOf(fields: DeckFields): string {
  const minutes = fields.total_minutes || String((Number(fields.prep_minutes) || 0) + (Number(fields.cook_minutes) || 0) || "");
  return [fields.serves && `Serves ${fields.serves}`, minutes && `${minutes} min`].filter(Boolean).join(" · ");
}

export function RecipeDeck<T extends DeckFields>({ items, canAdd, extra, onAdd, onRemove, onClose }: {
  items: { key: number; fields: T }[];
  /** False while something that each recipe needs is missing (the category, on Other recipes). */
  canAdd: boolean;
  /** One more control above the buttons of the card (the category, on Other recipes). */
  extra?: ReactNode;
  /** Saves the recipe. True when it is saved: the page then takes it out of `items`. */
  onAdd: (key: number) => Promise<boolean>;
  onRemove: (key: number) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState(0);
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dragX, setDragX] = useState(0);
  const swipe = useRef<{ id: number; x: number } | null>(null);
  // The fingers on the card, and how far apart the two of a pinch were at its start.
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const pinchStart = useRef<number | null>(null);
  useLockPageScroll();

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (!el.open) el.showModal();
    // A pinch on a trackpad comes as a wheel with Control (Chrome, Firefox) or as a gesture (Safari).
    let sum = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      sum += e.deltaY;
      clearTimeout(timer);
      timer = setTimeout(() => (sum = 0), 200);
      if (sum > 30) setAll(true);
      else if (sum < -30) setAll(false);
    };
    const gesture = (e: Event) => {
      e.preventDefault();
      const scale = (e as Event & { scale?: number }).scale ?? 1;
      if (scale < PINCH_IN) setAll(true);
      else if (scale > PINCH_OUT) setAll(false);
    };
    el.addEventListener("wheel", wheel, { passive: false });
    el.addEventListener("gesturestart", gesture);
    el.addEventListener("gesturechange", gesture);
    return () => {
      clearTimeout(timer);
      el.removeEventListener("wheel", wheel);
      el.removeEventListener("gesturestart", gesture);
      el.removeEventListener("gesturechange", gesture);
    };
  }, []);

  // A recipe that was added or removed is gone from the list: the card stays inside it.
  const at = Math.min(index, items.length - 1);
  const item = items[at];
  if (!item) return null;
  const canMove = !all && !busy;
  const go = (step: number) => {
    if (canMove) setIndex(Math.max(0, Math.min(items.length - 1, at + step)));
  };

  async function add() {
    if (busy || !canAdd) return;
    setBusy(true);
    try {
      await onAdd(item.key);
    } finally {
      setBusy(false);
    }
  }

  function onKey(e: ReactKeyboardEvent<HTMLDialogElement>) {
    if (all || (e.target as HTMLElement).closest("input, textarea")) return;
    if (e.key === "ArrowRight") {
      e.preventDefault();
      go(1);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      go(-1);
    }
  }

  const apart = () => {
    const [a, b] = [...fingers.current.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  function down(e: ReactPointerEvent<HTMLElement>) {
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.current.size === 2) {
      // Two fingers: a pinch, not a swipe.
      pinchStart.current = apart();
      swipe.current = null;
      setDragX(0);
      return;
    }
    if (!canMove || (e.target as HTMLElement).closest("button, input")) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    swipe.current = { id: e.pointerId, x: e.clientX };
  }
  function move(e: ReactPointerEvent<HTMLElement>) {
    if (fingers.current.has(e.pointerId)) fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinchStart.current !== null && fingers.current.size === 2) {
      const ratio = apart() / Math.max(1, pinchStart.current);
      if (ratio < PINCH_IN) setAll(true);
      else if (ratio > PINCH_OUT) setAll(false);
      return;
    }
    if (swipe.current?.id === e.pointerId) setDragX(e.clientX - swipe.current.x);
  }
  function up(e: ReactPointerEvent<HTMLElement>, cancelled = false) {
    fingers.current.delete(e.pointerId);
    if (fingers.current.size < 2) pinchStart.current = null;
    if (swipe.current?.id !== e.pointerId) return;
    const moved = e.clientX - swipe.current.x;
    swipe.current = null;
    setDragX(0);
    if (cancelled) return;
    // The card goes with the finger: to the left for the next recipe, to the right for the previous one.
    if (moved <= -SWIPE_PX) go(1);
    else if (moved >= SWIPE_PX) go(-1);
  }

  const close = (
    <button type="button" aria-label="Close" onClick={onClose}
      className="-mr-2 -mt-2 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xl text-ink-2 hover:bg-fill hover:text-ink pointer-coarse:h-11 pointer-coarse:w-11">
      <span aria-hidden="true">×</span>
    </button>
  );
  const facts = factsOf(item.fields);
  const ingredients = linesOf(item.fields.ingredients);
  const steps = linesOf(item.fields.recipe);

  return (
    <dialog ref={dialog} aria-label="Recipes of the PDF" onKeyDown={onKey}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onPointerDown={down} onPointerMove={move} onPointerUp={(e) => up(e)} onPointerCancel={(e) => up(e, true)}
      className="m-auto max-h-none max-w-none touch-pan-y overflow-visible bg-transparent p-0 text-ink backdrop:bg-scrim">
      {all ? (
        // Every recipe as a small card. A press opens that recipe.
        <div className={`${pickFace} max-h-[calc(100dvh-4rem)] w-[min(40rem,calc(100vw-2rem))] gap-4 border-control`}>
          <div className="flex items-start justify-between gap-2">
            <h2 className={subTitle}>{items.length} recipes</h2>
            {close}
          </div>
          <div className="-m-1 grid grid-cols-2 gap-3 overflow-y-auto p-1 sm:grid-cols-3">
            {items.map((each, n) => (
              <button key={each.key} type="button" aria-current={n === at ? "true" : undefined}
                className={`${cardButton} flex min-h-24 flex-col gap-1 p-3! ${n === at ? "border-control!" : ""}`}
                onClick={() => {
                  setIndex(n);
                  setAll(false);
                }}>
                <span className={eyebrow}>{n + 1}</span>
                <span className="font-heading text-base font-semibold text-ink">{each.fields.name}</span>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 items-center justify-items-center gap-x-4 gap-y-4 sm:grid-cols-[auto_auto_auto] sm:gap-x-6">
          {/* The card. It follows the finger sideways; let go far enough and the swipe counts. */}
          <div
            className={`${pickFace} col-span-2 h-[min(36rem,calc(100dvh-9rem))] w-[min(26rem,calc(100vw-2rem))] select-none gap-3 border-control sm:order-2 sm:col-span-1 sm:h-[min(36rem,calc(100dvh-4rem))] ${canMove ? "cursor-grab active:cursor-grabbing" : ""} ${dragX !== 0 ? "" : "motion-safe:transition-transform motion-safe:duration-150"}`}
            style={dragX !== 0 ? { transform: `translateX(${dragX}px) rotate(${dragX / 30}deg)` } : undefined}>
            <div className="flex items-start justify-between gap-2">
              <p className={eyebrow} aria-live="polite">Recipe {at + 1} of {items.length}</p>
              <div className="flex items-start gap-2">
                <button type="button" className={`${btnQuiet} -mt-1`} onClick={() => setAll(true)}>All {items.length}</button>
                {close}
              </div>
            </div>
            <div className="space-y-1">
              <h2 className="font-heading text-xl font-semibold text-ink">{item.fields.name}</h2>
              {facts && <p className={caption}>{facts}</p>}
            </div>
            <div className="-mx-1 flex-1 space-y-4 overflow-y-auto px-1">
              {ingredients.length > 0 && (
                <section className="space-y-1">
                  <h3 className={subTitle}>Ingredients</h3>
                  <ul className="space-y-0.5 text-caption text-ink">
                    {ingredients.map((line, n) => <li key={n}>{line}</li>)}
                  </ul>
                </section>
              )}
              {steps.length > 0 && (
                <section className="space-y-1">
                  <h3 className={subTitle}>Recipe</h3>
                  <ul className="space-y-1 text-caption text-ink">
                    {steps.map((line, n) => <li key={n}>{line}</li>)}
                  </ul>
                </section>
              )}
            </div>
            {extra}
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button type="button" className={btnQuiet} disabled={busy} onClick={() => onRemove(item.key)}>Remove</button>
              <button type="button" className={btn} disabled={busy || !canAdd || !item.fields.name.trim()} onClick={add}>Add recipe</button>
            </div>
          </div>

          {/* Left: the previous recipe. Right: the next one. Each is a sign and a word. */}
          <div className="flex flex-col items-center gap-1 justify-self-end sm:order-1 sm:justify-self-auto">
            <button type="button" aria-label="Previous recipe" disabled={!canMove || at === 0} onClick={() => go(-1)} className={pickMove}>
              <span aria-hidden="true">‹</span>
            </button>
            <span className={caption} aria-hidden="true">Previous</span>
          </div>
          <div className="flex flex-col items-center gap-1 justify-self-start sm:order-3 sm:justify-self-auto">
            <button type="button" aria-label="Next recipe" disabled={!canMove || at === items.length - 1} onClick={() => go(1)} className={pickMove}>
              <span aria-hidden="true">›</span>
            </button>
            <span className={caption} aria-hidden="true">Next</span>
          </div>
        </div>
      )}
    </dialog>
  );
}
