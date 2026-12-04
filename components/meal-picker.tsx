"use client";

// The dish picker: one tall card over the dimmed page, opened when the same meal is asked to
// change a third time. Its front shows one dish at a time: the right button (or a swipe to the
// right) chooses it, the left button (or a swipe to the left) asks for another. Its reverse
// side is a tick list: the main proteins first and, if ten dishes were not enough, the kind of
// dish. See lib/picker.ts for what is kept, and for how short a time.
import { useCallback, useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { api } from "@/lib/client";
import { slotLabel, type FeedbackResult, type PickerOptions, type SlotKey } from "@/lib/types";
import { Check, ErrorBox, btn, caption, eyebrow, helpText, subTitle, useLockPageScroll } from "@/components/ui";
import { pickFace, pickNo, pickYes } from "@/components/styles";

/** How far the card must be dragged sideways for the swipe to count. */
const SWIPE_PX = 80;

/** A request for dishes that has no answer after this long is given up, so the card is never stuck. */
const GIVE_UP_MS = 60_000;

function orGiveUp<T>(request: Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("That took too long. Press Show dishes to try again.")), GIVE_UP_MS);
    request.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

type List = "proteins" | "types";

export function MealPicker({ planId, slot, onChosen, onClose }: {
  planId: number;
  slot: SlotKey;
  /** A dish was chosen and is in the plan. */
  onChosen: (result: FeedbackResult) => void;
  /** The card was closed without a choice. The plan is as it was. */
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [options, setOptions] = useState<PickerOptions | null>(null);
  const [side, setSide] = useState<"front" | "back">("front");
  const [list, setList] = useState<List>("proteins");
  const [ticked, setTicked] = useState<Record<List, string[]>>({ proteins: [], types: [] });
  // null: the dish in the plan is on the card. Otherwise the dishes proposed, and which one is shown.
  const [dishes, setDishes] = useState<string[] | null>(null);
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState<"options" | "dishes" | "choose" | null>("options");
  const [error, setError] = useState<string | null>(null);
  const [dragX, setDragX] = useState(0);
  const refused = useRef<string[]>([]);
  const swipe = useRef<{ id: number; x: number } | null>(null);
  const done = useRef(false);

  const post = useCallback(<T,>(body: object) => api<T>(`/api/plans/${planId}/pick`, "POST", { slot, ...body }), [planId, slot]);
  useLockPageScroll();

  useEffect(() => {
    dialog.current?.showModal();
    let gone = false;
    (async () => {
      try {
        const found = await post<PickerOptions>({ action: "options" });
        if (gone) return;
        setOptions(found);
        setTicked(found.ticked);
      } catch (e) {
        if (!gone) setError((e as Error).message);
      } finally {
        if (!gone) setBusy(null);
      }
    })();
    return () => {
      gone = true;
    };
  }, [post]);

  const dish = dishes === null ? (options?.dish ?? "") : (dishes[index] ?? "");
  const front = side === "front";
  const canAct = front && busy === null && dish !== "";

  /** The reverse side, with this list. */
  function turnTo(next: List) {
    setList(next);
    setSide("back");
  }

  async function choose() {
    if (!canAct) return;
    setError(null);
    setBusy("choose");
    try {
      const result = await post<FeedbackResult>({ action: "choose", text: dish });
      done.current = true;
      dialog.current?.close();
      onChosen(result);
    } catch (e) {
      setError((e as Error).message);
      setBusy(null);
    }
  }

  function another() {
    if (!canAct) return;
    setError(null);
    // The dish in the plan is never proposed again anyway; the others are remembered for this week.
    if (dishes !== null) refused.current.push(dish);
    if (dishes === null) turnTo("proteins");
    else if (index + 1 < dishes.length) setIndex(index + 1);
    // The batch is used up: after the proteins come the kinds of dish, and after those the proteins again.
    else turnTo(list === "proteins" && (options?.types.length ?? 0) > 0 ? "types" : "proteins");
  }

  /** The tick on the reverse side: back to the front, and a new batch of dishes. */
  async function showDishes() {
    if (ticked[list].length === 0 || busy !== null) return;
    setError(null);
    setSide("front");
    setDishes([]);
    setIndex(0);
    setBusy("dishes");
    try {
      const found = await orGiveUp(post<{ dishes: string[] }>({
        action: "propose",
        proteins: ticked.proteins,
        // The kinds of dish narrow the search only in their own round.
        types: list === "types" ? ticked.types : [],
        refused: refused.current,
      }));
      setDishes(found.dishes);
    } catch (e) {
      // Back to the boxes, so that others can be ticked.
      setError((e as Error).message);
      setSide("back");
    } finally {
      setBusy(null);
    }
  }

  function closed() {
    if (done.current) return;
    done.current = true;
    if (refused.current.length > 0) post({ action: "close", refused: refused.current }).catch(() => undefined);
    onClose();
  }

  function onKey(e: ReactKeyboardEvent<HTMLDialogElement>) {
    if (!front || (e.target as HTMLElement).closest("input, textarea")) return;
    if (e.key === "ArrowRight") {
      e.preventDefault();
      void choose();
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      another();
    }
  }

  function swipeStart(e: ReactPointerEvent<HTMLDivElement>) {
    if (!canAct || (e.target as HTMLElement).closest("button")) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    swipe.current = { id: e.pointerId, x: e.clientX };
  }
  function swipeMove(e: ReactPointerEvent<HTMLDivElement>) {
    if (swipe.current?.id === e.pointerId) setDragX(e.clientX - swipe.current.x);
  }
  function swipeEnd(e: ReactPointerEvent<HTMLDivElement>, cancelled = false) {
    if (swipe.current?.id !== e.pointerId) return;
    const moved = e.clientX - swipe.current.x;
    swipe.current = null;
    setDragX(0);
    if (cancelled) return;
    if (moved >= SWIPE_PX) void choose();
    else if (moved <= -SWIPE_PX) another();
  }

  const where = (options?.slots ?? [slot]).map(slotLabel).join(" and ");
  const boxes = options?.[list] ?? [];
  const leaning = dragX >= SWIPE_PX ? "border-positive" : dragX <= -SWIPE_PX ? "border-danger" : "border-control";
  const status =
    busy === "options" ? "Opening…" : busy === "dishes" ? "Finding dishes… a few seconds" : busy === "choose" ? "Saving…" : dishes === null ? "In the plan now" : `Dish ${index + 1} of ${dishes.length}`;

  return (
    <dialog ref={dialog} aria-label={`Choose a dish for ${where}`} onClose={closed} onKeyDown={onKey}
      className="m-auto max-h-none max-w-none overflow-visible bg-transparent p-0 text-ink backdrop:bg-scrim">
      <div className="grid grid-cols-2 items-center justify-items-center gap-x-4 gap-y-4 sm:grid-cols-[auto_auto_auto] sm:gap-x-6">
        {/* The card. It follows the finger sideways; let go far enough and the swipe counts. */}
        <div
          className={`flip-card col-span-2 h-[26rem] w-[min(18rem,calc(100vw-2rem))] touch-pan-y select-none sm:order-2 sm:col-span-1 ${dragX !== 0 ? "" : "motion-safe:transition-transform motion-safe:duration-150"}`}
          data-side={side}
          style={dragX !== 0 ? { transform: `translateX(${dragX}px) rotate(${dragX / 30}deg)` } : undefined}
          onPointerDown={swipeStart} onPointerMove={swipeMove} onPointerUp={(e) => swipeEnd(e)} onPointerCancel={(e) => swipeEnd(e, true)}
        >
          <div className="flip-card-inner">
            {/* Front: one dish. */}
            <div inert={!front} className={`flip-card-face ${pickFace} ${leaning} ${canAct ? "cursor-grab active:cursor-grabbing" : ""}`}>
              <div className="flex items-start justify-between gap-2">
                <p className={eyebrow}>{where}</p>
                <CloseButton onClick={() => dialog.current?.close()} />
              </div>
              <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
                {dish && busy !== "dishes" && <p className="font-heading text-xl font-semibold text-ink">{dish}</p>}
                <p className={caption} aria-live="polite">{status}</p>
              </div>
              {front && error && <ErrorBox message={error} />}
            </div>

            {/* Reverse: what do you fancy? */}
            <div inert={front} className={`flip-card-face flip-card-back ${pickFace} border-control`}>
              <div className="flex items-start justify-between gap-2">
                <h2 className={subTitle}>{list === "proteins" ? "What do you fancy?" : "What kind of dish?"}</h2>
                <CloseButton onClick={() => dialog.current?.close()} />
              </div>
              <p className={caption}>Tick one or more. Nothing here is remembered after you choose a dish.</p>
              <div role="group" aria-label={list === "proteins" ? "Main protein" : "Kind of dish"} className="-mx-1 mt-1 flex-1 overflow-y-auto px-1">
                {boxes.map((name) => (
                  <div key={name}>
                    <Check
                      label={name}
                      checked={ticked[list].includes(name)}
                      onChange={(on) => setTicked({ ...ticked, [list]: on ? [...ticked[list], name] : ticked[list].filter((x) => x !== name) })}
                    >
                      {name}
                    </Check>
                  </div>
                ))}
                {options && boxes.length === 0 && <p className={helpText}>There is nothing left to offer here.</p>}
              </div>
              {!front && error && <ErrorBox message={error} />}
              <button type="button" className={`${btn} mt-3 w-full`} disabled={ticked[list].length === 0 || busy !== null} onClick={showDishes}>
                <span aria-hidden="true">✓&nbsp;</span>Show dishes
              </button>
            </div>
          </div>
        </div>

        {/* Left: not this one. Right: this one. Each is a colour, a sign and a word. */}
        <div className="flex flex-col items-center gap-1 justify-self-end sm:order-1 sm:justify-self-auto">
          <button type="button" aria-label="Show another dish" disabled={!canAct} onClick={another}
            className={pickNo}>
            <span aria-hidden="true">✕</span>
          </button>
          <span className={caption} aria-hidden="true">Another</span>
        </div>
        <div className="flex flex-col items-center gap-1 justify-self-start sm:order-3 sm:justify-self-auto">
          <button type="button" aria-label="Choose this dish" disabled={!canAct} onClick={choose}
            className={pickYes}>
            <span aria-hidden="true">✓</span>
          </button>
          <span className={caption} aria-hidden="true">Choose</span>
        </div>
      </div>
    </dialog>
  );
}

function CloseButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" aria-label="Close without changing the meal" onClick={onClick}
      className="-mr-2 -mt-2 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xl text-ink-2 hover:bg-fill hover:text-ink pointer-coarse:h-11 pointer-coarse:w-11">
      <span aria-hidden="true">×</span>
    </button>
  );
}
