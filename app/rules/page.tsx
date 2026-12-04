"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { api } from "@/lib/client";
import type { Rule } from "@/lib/types";
import { LAYOUT_KEY, OTHER, type Category, type Layout, defaultLayout, groupRules, parseLayout, settleLayout } from "@/lib/rule-categories";
import { ErrorBox, btnMove, btnQuiet, card, helpText, input, pageTitle, pillOff, pillOn } from "@/components/ui";

type Write = (method: "POST" | "PATCH" | "DELETE", id: number | null, body?: unknown) => Promise<boolean>;

// One grid for every row: the number, the words, the controls. The controls go under the words
// when the card is narrow (under 448px inside, as it is in two columns or on a phone).
const rowBase = "grid grid-cols-[1.75rem_minmax(0,1fr)] gap-x-4 gap-y-2";
const rowGrid = `${rowBase} @md:grid-cols-[1.75rem_minmax(0,1fr)_auto]`;
// The "add" line is a card of its own, as wide as the page.
const addGrid = `${rowBase} sm:grid-cols-[1.75rem_minmax(0,1fr)_auto]`;
const roundButton =
  "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-ink-2 hover:bg-fill hover:text-danger pointer-coarse:h-11 pointer-coarse:w-11";
const heading = "font-heading text-xl font-semibold text-ink";
// Asked for in the "Move" list: a new category, with the rule in it.
const NEW = "+new";

// Dragging a rule, as a meal is dragged on the Plan page: press and hold this long to pick it up, and a
// finger that moves further than this before then is scrolling instead. A mouse just starts dragging.
const HOLD_MS = 400;
const HOLD_SLACK_PX = 8;
// While carrying a rule near the top or bottom of the window, the page scrolls.
const EDGE_PX = 64;
const EDGE_STEP_PX = 10;

/** The category card (or the "New category" box) at a point, other than the one the carried rule is in. */
function categoryAt(x: number, y: number, from: string): string | null {
  for (const element of document.elementsFromPoint(x, y)) {
    const cat = (element as HTMLElement).closest<HTMLElement>("[data-rule-cat]")?.dataset.ruleCat;
    if (cat !== undefined && cat !== from) return cat;
  }
  return null;
}

/** Put the typing point where the field was pressed, as a press on a field does by itself. */
function focusAt(field: HTMLTextAreaElement, x: number, y: number) {
  field.focus();
  const at = document.caretPositionFromPoint?.(x, y);
  const end = at?.offsetNode === field ? at.offset : field.value.length;
  field.setSelectionRange(end, end);
}

/** Where a rule is and where it can go. */
type Place = { cats: Category[]; current: string; move: (to: string) => void };

/** What a row needs to be picked up and carried. */
type Grab = {
  carried: boolean;
  style: CSSProperties | undefined;
  down: (e: ReactPointerEvent<HTMLElement>) => void;
  move: (e: ReactPointerEvent<HTMLElement>) => void;
  up: (e: ReactPointerEvent<HTMLElement>) => void;
  cancel: () => void;
  pressing: () => boolean;
};

const rowNumber = "pt-px font-heading text-meal font-semibold tabular-nums text-ink-2";

/**
 * One numbered rule. It reads as a sentence and can be typed over where it stands, like a
 * name on the Household page: it saves on Enter or when left, and Escape puts it back.
 */
function RuleRow(props: { rule: Rule; number: number; write: Write; place: Place; grab: Grab }) {
  // Start again from the saved words whenever they change.
  return <RuleRowInner key={props.rule.text} {...props} />;
}

function RuleRowInner({ rule, number, write, place, grab }: { rule: Rule; number: number; write: Write; place: Place; grab: Grab }) {
  const [draft, setDraft] = useState(rule.text);
  const on = !!rule.active;
  const tone = on ? "text-ink" : "text-ink-2";
  // The same box for the words that are shown and the field that lies over them.
  const box = "col-start-1 row-start-1 min-w-0 whitespace-pre-wrap break-words rounded-control border px-2 py-0.5 text-meal";

  // Escape leaves the field without saving.
  const cancelled = useRef(false);

  function save() {
    const text = cancelled.current ? "" : draft.trim();
    cancelled.current = false;
    if (text && text !== rule.text) write("PATCH", rule.id, { text });
    else setDraft(rule.text);
  }

  return (
    <li style={grab.style}
      onPointerDown={grab.down} onPointerMove={grab.move} onPointerUp={grab.up} onPointerCancel={grab.cancel}
      // A long press must not open the browser's own menu.
      onContextMenu={(e) => {
        if (grab.pressing()) e.preventDefault();
      }}
      className={`${rowGrid} relative py-3.5 [-webkit-touch-callout:none] ${
        // Picked up: it follows the pointer, as a meal box does.
        grab.carried ? "z-20 -mx-2 cursor-grabbing rounded-control bg-surface px-2 opacity-80 outline-1 outline-accent ring-[3px] ring-accent/30" : "cursor-grab motion-safe:transition-transform motion-safe:duration-150"
      }`}>
      <span aria-hidden className={`${rowNumber} pt-[3px]`}>{number}</span>
      {/* An unseen copy of the words sets the height, and the field lies exactly over it, so the field
          is always the size of its words and grows as they are typed. */}
      <div className="-ml-2 grid">
        <p aria-hidden className={`${box} invisible border-transparent`}>
          {draft}
          {"\u200b"}
        </p>
        <textarea aria-label={`Rule ${number}`} rows={1} value={draft}
          className={`${box} ${tone} resize-none overflow-hidden border-transparent bg-transparent hover:border-separator focus:border-accent focus:bg-surface focus:outline-none focus:ring-2 focus:ring-accent/30`}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={save}
          // A press on a rule that is not being typed in may be the start of a drag, so it does not
          // start typing or select words by itself: the release does, if the rule was not carried.
          onMouseDown={(e) => {
            if (document.activeElement !== e.currentTarget) e.preventDefault();
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              e.currentTarget.blur();
            }
            if (e.key === "Escape") {
              cancelled.current = true;
              e.currentTarget.blur();
            }
          }} />
      </div>
      <div className="col-start-2 flex items-center gap-1 @md:col-start-3 @md:self-start">
        {/* "Move" opens the list of categories. The list itself lies unseen over the word. */}
        <label className={`${btnMove} relative mr-1 has-focus-visible:ring-2 has-focus-visible:ring-accent/30`}>
          <span aria-hidden>Move</span>
          <select aria-label={`Category of rule ${number}`} className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            value={place.current} onChange={(e) => place.move(e.target.value)}>
            {place.cats.map((cat) => <option key={cat.id} value={cat.id}>{cat.name}</option>)}
            <option value={OTHER}>Other</option>
            <option value={NEW}>New category…</option>
          </select>
        </label>
        <button type="button" aria-pressed={on} aria-label={`Rule ${number} is used`} className={on ? pillOn : pillOff}
          onClick={() => write("PATCH", rule.id, { active: !on })}>
          {on && <span aria-hidden className="mr-1">✓</span>}
          {on ? "On" : "Off"}
        </button>
        <button type="button" aria-label={`Delete rule ${number}`} className={roundButton}
          onClick={() => window.confirm("Delete this rule? To stop using it for a while, switch it off instead.") && write("DELETE", rule.id)}>
          <span aria-hidden>×</span>
        </button>
      </div>
    </li>
  );
}

/**
 * The name of a category, typed over where it stands like a rule. It is kept on Enter or when
 * left; Escape puts it back, and so does leaving it empty. A category just made starts selected.
 */
function CategoryName({ cat, fresh, rename }: { cat: Category; fresh: boolean; rename: (name: string) => void }) {
  const [draft, setDraft] = useState(cat.name);
  const field = useRef<HTMLInputElement>(null);
  const cancelled = useRef(false);

  useEffect(() => {
    if (fresh) field.current?.select();
  }, [fresh]);

  return (
    <input ref={field} aria-label={`Name of the category ${cat.name}`} maxLength={40} value={draft}
      className={`${heading} -ml-2 w-full min-w-0 rounded-control border border-transparent bg-transparent px-2 py-0.5 hover:border-separator focus:border-accent focus:bg-surface focus:outline-none focus:ring-2 focus:ring-accent/30`}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        const name = cancelled.current ? "" : draft.replace(/\s+/g, " ").trim();
        cancelled.current = false;
        setDraft(name || cat.name);
        rename(name || cat.name);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") cancelled.current = true;
        if (e.key === "Enter" || e.key === "Escape") e.currentTarget.blur();
      }} />
  );
}

export default function RulesPage() {
  const [rules, setRules] = useState<Rule[] | null>(null);
  // The categories are kept in this browser only: they are for reading, and the planner never sees them.
  const [layout, setLayout] = useState<Layout>(defaultLayout);
  // The category that was just made, so its name can be typed straight away.
  const [fresh, setFresh] = useState<string | null>(null);
  // A rule being carried: where the pointer is, and the category it is over.
  const [drag, setDrag] = useState<{ id: number; x: number; y: number; fromX: number; fromY: number; over: string | null } | null>(null);
  const press = useRef<{ id: number; number: number; from: string; pointerId: number; row: HTMLElement; x: number; y: number; pageX: number; pageY: number; timer: number; lifted: boolean } | null>(null);
  // Said aloud by a screen reader as a rule is picked up and dropped.
  const [spoken, setSpoken] = useState("");
  const [newRule, setNewRule] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<Rule[]>("/api/household/rules")
      .then((list) => {
        let kept = defaultLayout();
        try {
          kept = parseLayout(window.localStorage.getItem(LAYOUT_KEY));
        } catch {
          /* the usual categories are shown */
        }
        setLayout(settleLayout(kept, list));
        setRules(list);
      })
      .catch((e: Error) => setError(e.message));
  }, []);

  /** Every write returns the fresh list of rules. */
  const write: Write = async (method, id, body) => {
    setError(null);
    try {
      const list = await api<Rule[]>(`/api/household/rules${id === null ? "" : `/${id}`}`, method, body);
      // A new rule starts in "Other". A category whose last rule was deleted goes with it.
      const known = new Set((rules ?? []).map((rule) => rule.id));
      const added = Object.fromEntries(list.filter((rule) => !known.has(rule.id)).map((rule) => [rule.id, OTHER]));
      arrange({ ...layout, of: { ...layout.of, ...added } }, list);
      setRules(list);
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    }
  };

  /** Keep a new arrangement, in this browser only. A category left without a rule is taken away. */
  function arrange(next: Layout, list: Rule[] = rules ?? []) {
    const settled = settleLayout(next, list);
    setLayout(settled);
    try {
      window.localStorage.setItem(LAYOUT_KEY, JSON.stringify(settled));
    } catch {
      /* the categories still work; they just will not survive a reload */
    }
  }

  /** Put a rule in a category, or in a new one that is then ready to be named. */
  function moveRule(rule: number, to: string) {
    if (to !== NEW) return arrange({ ...layout, of: { ...layout.of, [rule]: to } });
    // The first free number, counting past every category in this layout.
    const used = layout.cats.map((cat) => Number(cat.id.replace(/^c-/, ""))).filter(Number.isFinite);
    const id = `c-${Math.max(0, ...used) + 1}`;
    arrange({ cats: [...layout.cats, { id, name: "New category" }], of: { ...layout.of, [rule]: id } });
    setFresh(id);
  }

  const categoryName = (id: string) => (id === NEW ? "a new category" : id === OTHER ? "Other" : layout.cats.find((cat) => cat.id === id)?.name ?? "");

  /** Stop carrying a rule, or waiting to pick one up. */
  const endPress = useCallback(() => {
    const current = press.current;
    if (!current) return;
    window.clearTimeout(current.timer);
    if (current.lifted && current.row.hasPointerCapture(current.pointerId)) current.row.releasePointerCapture(current.pointerId);
    press.current = null;
    setDrag(null);
  }, []);

  // Press and hold a rule to pick it up, or with a mouse just start dragging it. A press without
  // movement on the words starts typing, and a finger that moves first is scrolling the page.
  function pressDown(e: ReactPointerEvent<HTMLElement>, rule: Rule, number: number, from: string) {
    if (press.current || (e.pointerType === "mouse" && e.button !== 0)) return;
    const target = e.target as HTMLElement;
    if (target.closest("button, select, label, input") || target === document.activeElement) return;
    const { clientX: x, clientY: y, pointerId } = e;
    const timer = window.setTimeout(lift, HOLD_MS);
    press.current = { id: rule.id, number, from, pointerId, row: e.currentTarget, x, y, pageX: x + window.scrollX, pageY: y + window.scrollY, timer, lifted: false };
  }

  /** Pick up the rule that is being pressed. */
  function lift() {
    const current = press.current;
    if (!current || current.lifted) return;
    window.clearTimeout(current.timer);
    current.lifted = true;
    current.row.setPointerCapture(current.pointerId);
    setDrag({ id: current.id, x: current.x, y: current.y, fromX: current.pageX, fromY: current.pageY, over: null });
    setSpoken(`Picked up rule ${current.number}. Drop it on another category to move it there.`);
  }

  function pressMove(e: ReactPointerEvent<HTMLElement>) {
    const current = press.current;
    if (!current || e.pointerId !== current.pointerId) return;
    if (!current.lifted) {
      if (Math.hypot(e.clientX - current.x, e.clientY - current.y) <= HOLD_SLACK_PX) return;
      // Moved before the hold was over. A finger is scrolling the page, so let it.
      // A mouse cannot scroll by dragging, so it is starting to drag: pick the rule up now.
      if (e.pointerType !== "mouse") return endPress();
      lift();
    }
    current.x = e.clientX;
    current.y = e.clientY;
    setDrag({ id: current.id, x: e.clientX, y: e.clientY, fromX: current.pageX, fromY: current.pageY, over: categoryAt(e.clientX, e.clientY, current.from) });
  }

  function pressUp(e: ReactPointerEvent<HTMLElement>) {
    const current = press.current;
    if (!current || e.pointerId !== current.pointerId) return;
    const target = current.lifted ? categoryAt(e.clientX, e.clientY, current.from) : null;
    // Not carried: a press on the words starts typing there.
    if (!current.lifted && e.target instanceof HTMLTextAreaElement) focusAt(e.target, e.clientX, e.clientY);
    if (current.lifted) setSpoken(target === null ? `Rule ${current.number} was put back.` : `Rule ${current.number} moved to ${categoryName(target)}.`);
    const id = current.id;
    endPress();
    if (target !== null) moveRule(id, target);
  }

  // While a rule is carried: the page must not scroll under the finger, Escape puts
  // the rule back, and holding it near the top or bottom of the window scrolls the page.
  const carrying = drag !== null;
  useEffect(() => {
    const blockScroll = (e: TouchEvent) => {
      if (press.current?.lifted) e.preventDefault();
    };
    // Registered all the time: a listener added in the middle of a touch is too late on some phones.
    document.addEventListener("touchmove", blockScroll, { passive: false });
    return () => document.removeEventListener("touchmove", blockScroll);
  }, []);
  useEffect(() => {
    if (!carrying) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && endPress();
    document.addEventListener("keydown", onKey);
    const edge = window.setInterval(() => {
      const current = press.current;
      if (!current?.lifted) return;
      const step = current.y < EDGE_PX ? -EDGE_STEP_PX : current.y > window.innerHeight - EDGE_PX ? EDGE_STEP_PX : 0;
      if (step === 0) return;
      window.scrollBy(0, step);
      setDrag({ id: current.id, x: current.x, y: current.y, fromX: current.pageX, fromY: current.pageY, over: categoryAt(current.x, current.y, current.from) });
    }, 16);
    return () => {
      document.removeEventListener("keydown", onKey);
      window.clearInterval(edge);
    };
  }, [carrying, endPress]);

  // Where the carried rule would land: outlined only while it is over that card.
  const dropLine = "outline-2 outline-offset-2 outline-dashed outline-accent";

  const groups = groupRules(layout, rules ?? []);
  // The numbers follow the order on the page, running on from one category to the next.
  const numbers = new Map(groups.flatMap((group) => group.rules).map((rule, i) => [rule.id, i + 1]));

  return (
    <div data-wide className="space-y-6">
      <h1 className={pageTitle}>Rules</h1>
      <ErrorBox message={error} />
      <span className="sr-only" aria-live="polite">{spoken}</span>
      {rules === null && !error && <p className={helpText}>Loading…</p>}
      {/* From 768px the categories stand in two columns (three from 1536px), filled one after the other. The columns mean nothing: they only shorten the page. */}
      {rules !== null && groups.length > 0 && (
      <div className="md:columns-2 md:gap-6 2xl:columns-3">
      {groups.map((group) => (
        <section key={group.cat?.id ?? OTHER} data-rule-cat={group.cat?.id ?? OTHER}
          className={`${card} @container mb-6 break-inside-avoid last:mb-0 ${drag?.over === (group.cat?.id ?? OTHER) ? dropLine : ""} ${
            // The card holding the carried rule lies over the others, so the rule is not hidden behind them.
            group.rules.some((r) => r.id === drag?.id) ? "relative z-20" : ""
          }`}>
          {/* The heading: a category's name can be typed over, and its × takes the category away (its rules go to "Other"). */}
          {group.cat ? (
            <div className="flex items-center gap-2">
              <h2 className="min-w-0 flex-1">
                <CategoryName key={group.cat.name} cat={group.cat} fresh={fresh === group.cat.id}
                  rename={(name) => {
                    setFresh(null);
                    if (name !== group.cat!.name) arrange({ ...layout, cats: layout.cats.map((cat) => (cat.id === group.cat!.id ? { ...cat, name } : cat)) });
                  }} />
              </h2>
              <button type="button" aria-label={`Remove the category ${group.cat.name}`} className={roundButton}
                onClick={() => arrange({ ...layout, cats: layout.cats.filter((cat) => cat.id !== group.cat!.id) })}>
                <span aria-hidden>×</span>
              </button>
            </div>
          ) : (
            layout.cats.length > 0 && <h2 className={heading}>Other</h2>
          )}
          {group.rules.length > 0 && (
            <ol className={`divide-y divide-separator ${group.cat || layout.cats.length > 0 ? "mt-1" : "[&>li:first-child]:pt-0"} [&>li:last-child]:pb-0`}>
              {group.rules.map((r) => {
                return (
                  <RuleRow key={r.id} rule={r} number={numbers.get(r.id) ?? 0} write={write}
                    place={{ cats: layout.cats, current: group.cat?.id ?? OTHER, move: (to) => moveRule(r.id, to) }}
                    grab={{
                      carried: drag?.id === r.id,
                      style: drag?.id === r.id ? { transform: `translate(${drag.x + window.scrollX - drag.fromX}px, ${drag.y + window.scrollY - drag.fromY}px)` } : undefined,
                      down: (e) => pressDown(e, r, numbers.get(r.id) ?? 0, group.cat?.id ?? OTHER),
                      move: pressMove,
                      up: pressUp,
                      cancel: endPress,
                      pressing: () => press.current !== null,
                    }} />
                );
              })}
            </ol>
          )}
        </section>
      ))}
      </div>
      )}
      {/* Only while a rule is carried: dropping it here makes a category for it. */}
      {carrying && (
        <div data-rule-cat={NEW} className={`flex min-h-16 items-center justify-center rounded-card border border-dashed border-control text-body font-semibold text-ink-2 ${drag.over === NEW ? dropLine : ""}`}>
          New category
        </div>
      )}
      {rules !== null && (
        <>
          {/* A new rule, on the same grid as the rules: it will take the next number. */}
          <form className={`${card} ${addGrid} items-center`}
            onSubmit={async (e) => {
              e.preventDefault();
              if (await write("POST", null, { text: newRule })) setNewRule("");
            }}>
            <span aria-hidden className={`${rowNumber} pt-0`}>{rules.length + 1}</span>
            <input aria-label="New rule" className={input} value={newRule} onChange={(e) => setNewRule(e.target.value)} />
            <button className={`${btnQuiet} col-start-2 justify-self-start whitespace-nowrap sm:col-start-3`} disabled={!newRule.trim()}>Add rule</button>
          </form>
        </>
      )}
    </div>
  );
}
