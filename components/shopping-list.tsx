"use client";

import { useRef, useState } from "react";
import { btnQuiet, card, checkbox, eyebrow, input, sectionTitle, textLink } from "@/components/ui";
import { addShopping, formatAmount, sortShopping, type ShoppingItem } from "@/lib/shopping";

type Item = ShoppingItem;

/** Every item starts with a capital letter, however it was typed: "oat milk" -> "Oat milk". */
const capital = (text: string) => text.charAt(0).toLocaleUpperCase() + text.slice(1);

// The list is kept in this browser only, one list per week, so that a reload does not empty it.
// It is never sent to the app's server: it is in no database and no file, and the planner never sees it.
const listKey = (week: string) => `shopping-list:${week}`;

function read(week: string): Item[] {
  try {
    const saved = JSON.parse(window.localStorage.getItem(listKey(week)) ?? "[]");
    if (!Array.isArray(saved)) return [];
    return saved
      .filter((item): item is Item => typeof item?.id === "string" && typeof item?.text === "string" && typeof item?.done === "boolean")
      // The amount was added later: a list kept from before has none.
      .map((item) => ({ ...item, qty: typeof item.qty === "number" && Number.isFinite(item.qty) ? item.qty : null, unit: typeof item.unit === "string" ? item.unit : "" }));
  } catch {
    return [];
  }
}

function write(week: string, items: Item[]) {
  try {
    if (items.length === 0) window.localStorage.removeItem(listKey(week));
    else window.localStorage.setItem(listKey(week), JSON.stringify(items));
  } catch {
    /* the list still works; it just will not survive a reload */
  }
}

/**
 * A shopping list for the week on show. Type the item, and how much if you like, and press Enter
 * (or Add) to put it on the list with a tick box. The same item again with the same unit is
 * added to the line that is there; another unit is a line of its own. The list is in alphabetical order. A ticked item stays where it is, greyed and crossed out. Give it a
 * `key` of the week, so each week starts from its own list.
 */
export function ShoppingList({ week }: { week: string }) {
  const [items, setItems] = useState<Item[]>(() => read(week));
  const [text, setText] = useState("");
  const [amount, setAmount] = useState("");
  const itemField = useRef<HTMLInputElement>(null);

  const change = (next: Item[]) => {
    setItems(next);
    write(week, next);
  };
  const typed = text.replace(/\s+/g, " ").trim();
  const ticked = items.filter((item) => item.done).length;

  return (
    <section className={`${card} space-y-4`}>
      <h2 className={sectionTitle}>Shopping list</h2>
      {/* Two columns from 768px: where you type on the left, the list as it grows on the right. Narrower, one under the other. */}
      <div className="grid items-start gap-x-8 gap-y-4 md:grid-cols-[5fr_6fr]">
      {/* Two fields on one line: what, and how much (which may be left empty). Enter in either adds the item. */}
      <form className="grid grid-cols-[minmax(0,1fr)_6rem_auto] items-end gap-x-2 gap-y-1"
        onSubmit={(e) => {
          e.preventDefault();
          if (!typed) return;
          change(addShopping(items, capital(typed), amount, `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`));
          setText("");
          setAmount("");
          itemField.current?.focus();
        }}>
        <label htmlFor="shopping-item" className={eyebrow}>Item</label>
        <label htmlFor="shopping-amount" className={`${eyebrow} col-span-2`}>Amount</label>
        <input id="shopping-item" ref={itemField} className={`${input} min-w-0`} maxLength={200} enterKeyHint="done"
          value={text} onChange={(e) => setText(e.target.value)} />
        <input id="shopping-amount" className={`${input} min-w-0`} maxLength={30} enterKeyHint="done" autoCapitalize="none"
          value={amount} onChange={(e) => setAmount(e.target.value)} />
        <button className={btnQuiet} disabled={!typed}>Add</button>
      </form>

      <div className="space-y-4">
      {items.length > 0 && (
        <ul className="divide-y divide-separator md:-mt-1.5">
          {/* In alphabetical order of what the item is: "500g mince" goes under M. */}
          {sortShopping(items).map((item) => (
            <li key={item.id} className="flex items-center gap-1">
              {/* The whole row ticks the item. Ticked: it stays in its place, greyed and crossed out. */}
              <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3 py-1.5">
                <input type="checkbox" className={checkbox} checked={item.done}
                  onChange={(e) => change(items.map((one) => (one.id === item.id ? { ...one, done: e.target.checked } : one)))} />
                <span className={`min-w-0 flex-1 break-words text-meal ${item.done ? "text-ink-2/60 line-through" : "text-ink"}`}>{capital(item.text)}</span>
                {/* How much, at the right of the row, so the amounts line up down the list. */}
                {formatAmount(item) && (
                  <span className={`shrink-0 pl-3 text-right text-body tabular-nums ${item.done ? "text-ink-2/60 line-through" : "text-ink-2"}`}>{formatAmount(item)}</span>
                )}
              </label>
              <button type="button" aria-label={`Remove ${capital(item.text)} from the list`}
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-ink-2 hover:bg-fill hover:text-danger pointer-coarse:h-11 pointer-coarse:w-11"
                onClick={() => change(items.filter((one) => one.id !== item.id))}>
                <span aria-hidden>×</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {ticked > 0 && (
        <button type="button" className={textLink} onClick={() => change(items.filter((item) => !item.done))}>
          Clear ticked
        </button>
      )}
      </div>
      </div>
    </section>
  );
}
