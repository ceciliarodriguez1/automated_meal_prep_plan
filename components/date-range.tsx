"use client";

import { useEffect, useRef, useState } from "react";
import { textLink } from "@/components/ui";

// Dates are "2026-11-23" throughout, and the sums are done in UTC so that no time zone moves a day.
const utc = (date: string) => new Date(`${date}T00:00:00Z`);
const iso = (day: Date) => day.toISOString().slice(0, 10);
const addDays = (date: string, days: number) => {
  const day = utc(date);
  day.setUTCDate(day.getUTCDate() + days);
  return iso(day);
};
const addMonths = (date: string, months: number) => {
  const day = utc(date);
  const wanted = day.getUTCDate();
  day.setUTCDate(1);
  day.setUTCMonth(day.getUTCMonth() + months);
  // The 31st of a month with 30 days is its 30th.
  const last = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth() + 1, 0)).getUTCDate();
  day.setUTCDate(Math.min(wanted, last));
  return iso(day);
};
const today = () => {
  const now = new Date();
  return iso(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())));
};
const monthOf = (date: string) => date.slice(0, 7);
const shortDate = (date: string) => utc(date).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const longDate = (date: string) => utc(date).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const monthName = (month: string) => utc(`${month}-01`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

// The week starts on Monday, as the plans do.
const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** The days of a month in rows of seven, Monday first; null where the row belongs to another month. Always six rows, so the calendar keeps its height. */
function monthGrid(month: string): (string | null)[] {
  const first = `${month}-01`;
  const before = (utc(first).getUTCDay() + 6) % 7;
  return Array.from({ length: 42 }, (_, i) => {
    const day = addDays(first, i - before);
    return monthOf(day) === month ? day : null;
  });
}

const roundButton =
  "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ink-2 hover:bg-fill hover:text-ink pointer-coarse:h-11 pointer-coarse:w-11";

type End = "from" | "to";

/** Where a day stands in a band of days that belong together: at one of its ends, or inside it. */
type Band = "start" | "middle" | "end" | null;

/**
 * A month to choose a day from, in the app's own style. What the days mean is left to whoever
 * shows it: which are filled (chosen dates), which are joined by a band (the days between two
 * dates, or the days of a week), and which cannot be chosen. With `weeks`, a whole week is chosen
 * at once: the pointer lights up the row, Monday to Friday. Arrow keys move by a day or a week,
 * Page Up and Page Down by a month, Enter chooses, Escape closes.
 */
function Calendar({ label, start, place, weeks = false, allowed = () => true, filled, band, onPick, children }: {
  label: string;
  /** The day the keyboard starts on. Its month is shown first. */
  start: string;
  /** Where the panel stands against what opened it (Tailwind classes). */
  place: string;
  weeks?: boolean;
  allowed?: (day: string) => boolean;
  filled: (day: string) => boolean;
  band: (day: string) => Band;
  onPick: (day: string) => void;
  /** Shown under the days. */
  children?: React.ReactNode;
}) {
  const [now] = useState(today);
  // The day the keyboard is on. Its month is the month on show.
  const [cursor, setCursor] = useState(start);
  const grid = useRef<HTMLDivElement>(null);
  const month = monthOf(cursor);

  useEffect(() => {
    grid.current?.querySelector<HTMLElement>(`[data-day="${cursor}"]`)?.focus();
  }, [cursor]);

  const keys: Record<string, (day: string) => string> = {
    ArrowLeft: (day) => addDays(day, -1),
    ArrowRight: (day) => addDays(day, 1),
    ArrowUp: (day) => addDays(day, -7),
    ArrowDown: (day) => addDays(day, 7),
    PageUp: (day) => addMonths(day, -1),
    PageDown: (day) => addMonths(day, 1),
  };
  const days = monthGrid(month);
  const rows = [0, 1, 2, 3, 4, 5].map((row) => days.slice(row * 7, row * 7 + 7));

  return (
    <div role="dialog" aria-label={label}
      className={`absolute top-full z-30 mt-1 w-72 max-w-[calc(100vw-2rem)] rounded-card border border-control bg-surface p-3 pointer-coarse:w-[21rem] ${place}`}>
      <div className="flex items-center justify-between">
        <button type="button" aria-label="Previous month" className={roundButton} onClick={() => setCursor(addMonths(cursor, -1))}>
          <span aria-hidden>‹</span>
        </button>
        <p aria-live="polite" className="font-heading text-meal font-semibold text-ink">{monthName(month)}</p>
        <button type="button" aria-label="Next month" className={roundButton} onClick={() => setCursor(addMonths(cursor, 1))}>
          <span aria-hidden>›</span>
        </button>
      </div>

      <div className="mt-1 grid grid-cols-7 text-center">
        {WEEKDAYS.map((name) => (
          <span key={name} className="py-1 text-caption font-semibold text-ink-2">
            <span aria-hidden>{name[0]}</span>
            <span className="sr-only">{name}</span>
          </span>
        ))}
      </div>

      <div ref={grid} className="space-y-0.5"
        onKeyDown={(e) => {
          const step = keys[e.key];
          if (!step) return;
          e.preventDefault();
          // A day that cannot be chosen cannot be gone to either.
          if (allowed(step(cursor))) setCursor(step(cursor));
        }}>
        {rows.map((row, r) => (
          <div key={r} className="group grid grid-cols-7">
            {row.map((day, i) => {
              if (!day) return <span key={i} />;
              const part = band(day);
              const isFilled = filled(day);
              const off = !allowed(day);
              // Choosing by the week: the pointer lights up Monday to Friday of the row it is on.
              const lit = weeks && !part && i < 5 ? `group-hover:bg-fill ${i === 0 ? "rounded-l-full" : ""} ${i === 4 ? "rounded-r-full" : ""}` : "";
              return (
                // A band runs from cell to cell; its ends are rounded.
                <span key={day} className={`flex justify-center ${part ? "bg-tint" : lit} ${part === "start" ? "rounded-l-full" : ""} ${part === "end" ? "rounded-r-full" : ""}`}>
                  <button type="button" data-day={day} disabled={off} tabIndex={day === cursor ? 0 : -1}
                    aria-label={weeks ? `Week of ${longDate(addDays(day, -((utc(day).getUTCDay() + 6) % 7)))}` : longDate(day)}
                    aria-pressed={isFilled || (weeks && !!part)} aria-current={day === now ? "date" : undefined}
                    className={`relative inline-flex h-9 w-9 items-center justify-center rounded-full text-body tabular-nums focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent pointer-coarse:h-11 pointer-coarse:w-11 ${
                      isFilled
                        ? "bg-accent font-semibold text-on-accent"
                        : off
                          ? "cursor-not-allowed text-ink-2/50"
                          : `${part && weeks ? "font-semibold text-accent-hover" : weeks && i >= 5 ? "text-ink-2" : "text-ink"} ${weeks ? "" : "hover:bg-fill"} ${day === now ? "font-semibold ring-1 ring-inset ring-accent" : ""}`
                    }`}
                    onClick={() => onPick(day)}>
                    {utc(day).getUTCDate()}
                  </button>
                </span>
              );
            })}
          </div>
        ))}
      </div>
      {children}
    </div>
  );
}

/**
 * While something is open: a press anywhere outside `within` closes it, and so does Escape, wherever
 * the keyboard is. `close` is told whether it was the keyboard, so that focus can go back to the opener.
 */
function useClosing(open: boolean, within: React.RefObject<HTMLElement | null>, close: (byKey: boolean) => void) {
  const latest = useRef(close);
  useEffect(() => {
    latest.current = close;
  });
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!within.current?.contains(e.target as Node)) latest.current(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") latest.current(true);
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open, within]);
}

/**
 * A grey square button with a calendar on it, which opens the calendar to go straight to any
 * week. `week` is the Monday of the week on show: its five days are joined by a band. A press on
 * any day chooses the week that day is in.
 */
export function WeekPicker({ week, onPick, disabled = false }: { week: string; onPick: (monday: string) => void; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const close = (refocus = true) => {
    setOpen(false);
    if (refocus) box.current?.querySelector("button")?.focus();
  };
  useClosing(open, box, close);
  const mondayOf = (day: string) => addDays(day, -((utc(day).getUTCDay() + 6) % 7));

  return (
    <div ref={box} className="relative">
      <button type="button" aria-label="Choose a week" aria-haspopup="dialog" aria-expanded={open} disabled={disabled}
        onClick={() => setOpen(!open)}
        className={`inline-flex h-9 w-9 items-center justify-center rounded-control bg-fill text-ink hover:bg-fill-hover active:bg-fill-press disabled:cursor-not-allowed disabled:text-ink-2/60 pointer-coarse:h-11 pointer-coarse:w-11 ${
          open ? "ring-2 ring-accent/30" : ""
        }`}>
        <svg aria-hidden viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="4.5" width="14" height="12.5" rx="2.5" />
          <path d="M3 8.5h14M7 2.75v3M13 2.75v3" />
        </svg>
      </button>
      {open && (
        <Calendar label="Choose a week" weeks start={week} place="right-0"
          filled={() => false}
          band={(day) => (day < week || day > addDays(week, 4) ? null : day === week ? "start" : day === addDays(week, 4) ? "end" : "middle")}
          onPick={(day) => {
            close();
            if (mondayOf(day) !== week) onPick(mondayOf(day));
          }} />
      )}
    </div>
  );
}

/**
 * The dates to show, as one grey bar like a segmented control: "From" and "To", each a button
 * that opens the calendar under the bar, and a × that clears both. One calendar is open at a
 * time; it closes when a day is chosen, on Escape, or on a press anywhere else.
 */
export function DateRange({ from, to, onFrom, onTo, start }: {
  from: string;
  to: string;
  onFrom: (date: string) => void;
  onTo: (date: string) => void;
  /** The day the calendar opens on when no date is set (the latest plan). Today if left out. */
  start?: string;
}) {
  const [open, setOpen] = useState<End | null>(null);
  const bar = useRef<HTMLDivElement>(null);

  const close = (end: End | null) => {
    setOpen(null);
    if (end) bar.current?.querySelector<HTMLElement>(`[data-end="${end}"]`)?.focus();
  };
  useClosing(open !== null, bar, (byKey) => close(byKey ? open : null));

  const pick = (date: string) => {
    if (!open) return;
    (open === "from" ? onFrom : onTo)(date);
    close(open);
  };

  const ends: { end: End; label: string; value: string }[] = [
    { end: "from", label: "From", value: from },
    { end: "to", label: "To", value: to },
  ];

  return (
    <div ref={bar} role="group" aria-label="Show the weeks between two dates" className="relative flex items-center gap-1 rounded-control bg-fill p-1">
      {ends.map(({ end, label, value }) => (
        <button key={end} type="button" data-end={end} aria-haspopup="dialog" aria-expanded={open === end}
          onClick={() => setOpen(open === end ? null : end)}
          className={`flex min-h-11 items-center gap-2 rounded-tag px-3 text-body ${
            value ? "bg-tint font-semibold text-accent-hover" : open === end ? "bg-fill-hover text-ink" : "text-ink hover:bg-fill-hover"
          } ${open === end ? "ring-2 ring-accent/30" : ""}`}>
          <span className={`text-caption font-semibold ${value ? "text-accent-hover" : "text-ink-2"}`}>{label}</span>
          <span className="whitespace-nowrap tabular-nums">{value ? shortDate(value) : "Any"}</span>
        </button>
      ))}
      {(from || to) && (
        <button type="button" aria-label="Clear the dates" className={roundButton}
          onClick={() => {
            onFrom("");
            onTo("");
            setOpen(null);
          }}>
          <span aria-hidden>×</span>
        </button>
      )}
      {open && (
        <Calendar key={open} label={`${open === "from" ? "From" : "To"} date`} place="left-0 sm:right-0 sm:left-auto"
          start={(open === "from" ? from || to : to || from) || start || today()}
          // "From" cannot be after "To", nor "To" before "From".
          allowed={(day) => (open === "from" ? !to || day <= to : !from || day >= from)}
          filled={(day) => day === from || day === to}
          band={(day) => (!from || !to || from === to || day < from || day > to ? null : day === from ? "start" : day === to ? "end" : "middle")}
          onPick={pick}>
          {(open === "from" ? from : to) && (
            <div className="mt-2 border-t border-separator pt-2 text-center">
              <button type="button" className={textLink} onClick={() => pick("")}>Any date</button>
            </div>
          )}
        </Calendar>
      )}
    </div>
  );
}
