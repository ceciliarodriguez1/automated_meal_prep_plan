"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

type Item = { href: string; label: string; about?: string };
type Entry = Item | { label: string; items: Item[]; end?: boolean };

const LINKS: Entry[] = [
  {
    label: "Plan",
    items: [
      { href: "/", label: "Plan" },
      { href: "/history", label: "History" },
    ],
  },
  {
    label: "Household",
    items: [
      { href: "/household", label: "Household" },
      { href: "/rules", label: "Rules" },
      { href: "/guidance", label: "Guidance" },
    ],
  },
  {
    label: "Recipes",
    end: true, // near the right edge: its menu lines up with the right side of the button
    items: [
      { href: "/recipes", label: "Lunch and dinner", about: "The recipes that the planner uses" },
      { href: "/other-recipes", label: "Other recipes", about: "Desserts, bread, sides and more" },
    ],
  },
  { href: "/find-recipe", label: "Find a recipe" },
];

const linkClass = (active: boolean) =>
  `inline-flex min-h-11 items-center rounded-control px-3.5 text-body font-semibold lg:min-h-9 lg:px-2.5 lg:pointer-coarse:min-h-11 ${
    active ? "bg-tint text-accent-hover hover:bg-tint-hover" : "text-ink-2 hover:bg-fill hover:text-ink"
  }`;

/** How long the menu stays after the pointer leaves it, so a short slip off its edge does not close it. */
const CLOSE_MS = 180;

/**
 * One entry of the header that holds several pages ("Plan", "Household", "Recipes"). On a wide screen it is a button:
 * resting the pointer on it opens a glass menu under it, and so does a press (for a touch screen
 * and the keyboard). Escape, a press elsewhere and leaving it close the menu. On a narrow screen
 * the header is a list already, so the pages are shown under the name with no menu to open.
 */
function Group({ label, items, end, pathname, onGo }: { label: string; items: Item[]; end?: boolean; pathname: string; onGo: () => void }) {
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const active = items.some((item) => item.href === pathname);
  const wait = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(() => wait, []);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);
  const id = `nav-${label.toLowerCase()}`;
  return (
    <div ref={box} className="relative flex flex-col lg:block"
      onPointerEnter={(e) => {
        // Only a mouse hovers. A finger opens the menu with a press.
        if (e.pointerType !== "mouse") return;
        wait();
        setOpen(true);
      }}
      onPointerLeave={(e) => {
        if (e.pointerType !== "mouse") return;
        wait();
        timer.current = setTimeout(() => setOpen(false), CLOSE_MS);
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(e) => {
        if (e.key !== "Escape" || !open) return;
        e.stopPropagation();
        setOpen(false);
        box.current?.querySelector("button")?.focus();
      }}>
      {/* Narrow screen: the name is a small heading and its pages follow it in the list. */}
      <span className="px-3.5 pt-2 text-caption font-semibold text-ink-2 lg:hidden">{label}</span>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}
        className={`${linkClass(active)} hidden gap-1 lg:inline-flex`}>
        {label}
        <svg aria-hidden viewBox="0 0 12 12" className={`h-3 w-3 motion-safe:transition-transform ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
          <path d="M2.5 4.5 6 8l3.5-3.5" />
        </svg>
      </button>
      <div id={id}
        className={`flex flex-col gap-1 lg:absolute ${end ? "lg:right-0" : "lg:left-0"} lg:top-full lg:z-30 lg:mt-2 lg:w-72 lg:rounded-card lg:border lg:border-separator lg:p-2 lg:glass ${open ? "" : "lg:hidden"}`}>
        {items.map((item) => {
          const here = item.href === pathname;
          return (
            <Link key={item.href} href={item.href} aria-current={here ? "page" : undefined}
              onClick={() => {
                setOpen(false);
                onGo();
              }}
              className={`flex min-h-11 flex-col justify-center rounded-control px-3.5 py-2 ${here ? "bg-tint hover:bg-tint-hover" : "hover:bg-fill"}`}>
              <span className={`text-body font-semibold lg:text-meal ${here ? "text-accent-hover" : "text-ink"}`}>{item.label}</span>
              {item.about && <span className="hidden text-caption text-ink-2 lg:block">{item.about}</span>}
            </Link>
          );
        })}
      </div>
    </div>
  );
}

/**
 * The page links. On a wide screen they sit in a row in the header. "Plan", "Household" and
 * "Recipes" each hold several pages and open a menu (see Group). Below the "lg" width (1024px) the row is replaced by a
 * three-bar button that opens the links as a list under the header.
 */
export function Nav() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-control text-ink hover:bg-fill active:bg-fill-press lg:hidden"
        aria-label={open ? "Close menu" : "Open menu"}
        aria-expanded={open}
        aria-controls="main-nav"
        onClick={() => setOpen(!open)}
      >
        <svg aria-hidden viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
          <path d="M4 7h16M4 12h16M4 17h16" />
        </svg>
      </button>
      <nav
        id="main-nav"
        aria-label="Main"
        className={`${open ? "flex" : "hidden"} w-full flex-col gap-1 pb-2 lg:flex lg:w-auto lg:flex-row lg:gap-0.5 lg:pb-0`}
        onKeyDown={(e) => {
          if (e.key === "Escape") setOpen(false);
        }}
      >
        {LINKS.map((entry) =>
          "items" in entry ? (
            <Group key={entry.label} label={entry.label} items={entry.items} end={entry.end} pathname={pathname} onGo={() => setOpen(false)} />
          ) : (
            <Link key={entry.href} href={entry.href} aria-current={pathname === entry.href ? "page" : undefined}
              onClick={() => setOpen(false)} className={linkClass(pathname === entry.href)}>
              {entry.label}
            </Link>
          ),
        )}
      </nav>
    </>
  );
}
