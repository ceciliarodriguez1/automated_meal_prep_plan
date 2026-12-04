"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/client";
import { ratingKey } from "@/lib/rating-key";
import { similarDishes } from "@/lib/similar";
import type { Dislike, DislikeKind, Favourite, Person } from "@/lib/types";
import { Picture } from "@/components/picture";
import { Check, Chip, ErrorBox, btnInline, btnQuiet, card, eyebrow, helpText, input, pageTitle, pillAdd, pillOff, pillOn } from "@/components/ui";

type Table = "people" | "dislikes" | "favourites";
type Write = (table: Table, method: "POST" | "PATCH" | "DELETE", id: number | null, body?: unknown) => Promise<boolean>;

/** What can be added to a card: a favourite meal, or a dislike of either kind. */
type AddKind = "favourite" | DislikeKind;

const GROUP_TITLE: Record<AddKind, string> = {
  favourite: "Favourite meals",
  ingredient: "Disliked ingredients",
  recipe: "Disliked recipes",
};
const ADD_LABEL: Record<AddKind, string> = {
  favourite: "favourite meal",
  ingredient: "disliked ingredient",
  recipe: "disliked recipe",
};

/** Everything on this page starts with a capital: "bok choi" is shown, and saved, as "Bok choi". */
const capital = (text: string) => text.charAt(0).toLocaleUpperCase() + text.slice(1);

/** Shown when the pointer rests on a dislike: why and when it was saved. */
function dislikeDetails(d: Dislike): string {
  return [
    d.reason,
    d.source === "feedback" ? "Learned from feedback" : "Added by hand",
    d.created_at.slice(0, 10),
  ]
    .filter(Boolean)
    .join(" · ");
}

/** A person's name as a heading that can be typed over. It saves on Enter or when left; Escape puts it back. */
function NameField({ person, onSave }: { person: Person; onSave: (name: string) => void }) {
  const [draft, setDraft] = useState(person.name);
  const save = () => {
    const name = draft.replace(/\s+/g, " ").trim();
    if (name && name !== person.name) onSave(name);
    else setDraft(person.name);
  };
  return (
    <input
      aria-label={`Name of ${person.name}`}
      className={
        "-ml-2 w-full min-w-0 rounded-control border border-transparent bg-transparent px-2 py-0.5 font-heading text-xl font-semibold text-ink " +
        "hover:border-separator focus:border-accent focus:bg-surface focus:outline-none focus:ring-2 focus:ring-accent/30"
      }
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={save}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") setDraft(person.name);
      }}
    />
  );
}

/**
 * The field that opens in a group when "+ Add" is pressed, with the list of what
 * fits the words typed floating under it. A favourite meal or a disliked recipe is
 * chosen from the dishes the household has had, a disliked ingredient from
 * ingredients of every kind; anything else is added as typed.
 */
function Adder({ kind, who, pool, already, onAdd, onClose }: {
  kind: AddKind;
  who: string;
  /** What can be chosen from. */
  pool: string[];
  /** What this card already has, so it is not offered again. */
  already: string[];
  /** Saves one thing; true when it worked. */
  onAdd: (item: string) => Promise<boolean>;
  onClose: () => void;
}) {
  const [text, setText] = useState("");
  // The rows ticked in the list. Nothing is ticked until the user ticks it.
  const [chosen, setPicked] = useState<string[]>([]);
  // The last row of that list: keep the words exactly as typed.
  const [asTyped, setAsTyped] = useState(false);
  // The list stays open while boxes are ticked; Escape or a press anywhere else closes it. What was ticked is kept.
  const [open, setOpen] = useState(true);
  const formRef = useRef<HTMLFormElement>(null);

  const typed = text.replace(/\s+/g, " ").trim();
  const has = new Set(already.map(ratingKey));
  const matches = typed.length >= 2 ? similarDishes(typed, pool.filter((name) => !has.has(ratingKey(name)))) : [];
  const typedIsListed = matches.some((name) => ratingKey(name) === ratingKey(typed));
  // Rows ticked earlier stay in the list while the words are changed to find another.
  const rows = [...chosen.filter((name) => !matches.includes(name)), ...matches];
  const choosing = rows.length > 0;
  const toAdd = choosing ? [...chosen, ...(asTyped && typed && !typedIsListed ? [typed] : [])] : typed ? [typed] : [];

  useEffect(() => {
    const outside = (e: PointerEvent) => {
      if (formRef.current?.contains(e.target as Node)) return;
      // Nothing typed or ticked: the field goes away again. Otherwise only the list closes.
      if (toAdd.length === 0 && typed === "") onClose();
      else setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  });

  const toggle = (name: string, on: boolean) => setPicked(on ? [...chosen.filter((n) => n !== name), name] : chosen.filter((n) => n !== name));

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (toAdd.length === 0) return;
    let ok = true;
    for (const item of toAdd) ok = (await onAdd(item)) && ok;
    if (ok) {
      // Ready for the next one: the field stays, empty.
      setText("");
      setPicked([]);
      setAsTyped(false);
    }
  }

  return (
    <form ref={formRef} className="relative flex min-w-[min(14rem,100%)] flex-1 gap-2" onSubmit={add}>
      <input autoFocus aria-label={`Add a ${ADD_LABEL[kind]} for ${who}`} className={`${input} min-w-0 flex-1`}
        value={text} onFocus={() => setOpen(true)}
        onChange={(e) => {
          setText(e.target.value);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key !== "Escape") return;
          // Escape closes the list first, then the field.
          if (open && choosing) setOpen(false);
          else onClose();
        }} />
      <button className={btnQuiet} disabled={toAdd.length === 0}>{choosing && toAdd.length > 1 ? `Add ${toAdd.length}` : "Add"}</button>
      {/* What fits the words typed, best first, narrowing with every letter. It lies over the page below
          the field, so the cards keep their size; a long list scrolls inside itself. */}
      {choosing && open && (
        <ul aria-label={`${kind === "ingredient" ? "Ingredients" : "Dishes"} like "${typed}"`}
          className="absolute inset-x-0 top-full z-30 mt-1 max-h-72 divide-y divide-separator overflow-y-auto overscroll-contain rounded-control border border-control bg-surface px-3">
          {rows.map((name) => (
            <li key={name}>
              <Check label={name} checked={chosen.includes(name)} onChange={(on) => toggle(name, on)}>
                <span className="break-words py-1.5">{capital(name)}</span>
              </Check>
            </li>
          ))}
          {typed && !typedIsListed && (
            <li>
              <Check label={`${typed}, as typed`} checked={asTyped} onChange={setAsTyped}>
                <span className="break-words py-1.5 text-ink-2">“{capital(typed)}”, as typed</span>
              </Check>
            </li>
          )}
        </ul>
      )}
    </form>
  );
}

/**
 * Everything the planner remembers about one person (or, with no person, about
 * the whole household): when they are home, favourites and dislikes. Each group
 * is a row of chips ending in "+ Add", which opens a field in that row.
 */
function TasteCard({ person, favourites, dislikes, write, dishes, ingredients, everyonePhoto, onPicture }: {
  /** For the Everyone card only: its picture. */
  everyonePhoto?: string | null;
  /** Called once this card's picture has been saved or removed. */
  onPicture: (photo: string | null) => void;
  person: Person | null;
  favourites: Favourite[];
  dislikes: Dislike[];
  write: Write;
  /** Every dish the app knows by name, to choose a favourite meal or a disliked recipe from. */
  dishes: string[];
  /** Ingredients of every kind, to choose a disliked ingredient from. */
  ingredients: string[];
}) {
  const kinds: AddKind[] = person ? ["favourite", "ingredient", "recipe"] : ["ingredient", "recipe"];
  // The group whose "+ Add" was pressed. One at a time.
  const [adding, setAdding] = useState<AddKind | null>(null);
  const who = person ? person.name : "everyone";
  const of = (kind: AddKind) =>
    kind === "favourite" ? favourites.map((f) => f.meal) : dislikes.filter((d) => (d.kind ?? "ingredient") === kind).map((d) => d.item);

  const chips = (kind: AddKind) =>
    kind === "favourite"
      ? favourites.map((f) => (
          <Chip key={f.id} removeLabel={`Remove favourite ${f.meal}`} onRemove={() => write("favourites", "DELETE", f.id)}>
            {capital(f.meal)}
          </Chip>
        ))
      : dislikes
          .filter((d) => (d.kind ?? "ingredient") === kind)
          .map((d) => (
            <Chip key={d.id} title={dislikeDetails(d)} removeLabel={`Remove dislike ${d.item}`}
              onRemove={() => write("dislikes", "DELETE", d.id)}>
              {capital(d.item)}
            </Chip>
          ));

  return (
    <section className={`${card} relative flex flex-col gap-6`}>
      <div className="flex items-center gap-3">
        {person ? (
          <Picture owner={person.id} name={person.name} letter={person.name.trim().charAt(0).toUpperCase() || "?"}
            photo={person.photo} onSaved={onPicture} />
        ) : (
          <Picture owner="everyone" name="everyone" letter="All" photo={everyonePhoto} onSaved={onPicture} />
        )}
        {person ? (
          <>
            <div className="min-w-0 flex-1">
              <NameField key={person.name} person={person} onSave={(name) => write("people", "PATCH", person.id, { name })} />
            </div>
            <button className={`${btnInline} absolute right-3 top-3 text-small! text-danger! hover:bg-danger-tint!`} aria-label={`Remove ${person.name}`}
              onClick={() => {
                if (window.confirm(`Remove ${person.name}? Their dislikes are kept as household dislikes.`)) {
                  write("people", "DELETE", person.id);
                }
              }}>
              Remove
            </button>
          </>
        ) : (
          <h3 className="min-w-0 font-heading text-xl font-semibold text-ink">Everyone</h3>
        )}
      </div>

      {person && (
        <div className="space-y-2">
          <h4 className={eyebrow}>Usually home for</h4>
          <div className="flex flex-wrap gap-2">
            {([["Lunch", "eats_lunch"], ["Dinner", "eats_dinner_default"]] as const).map(([meal, field]) => {
              const on = !!person[field];
              return (
                <button key={meal} type="button" aria-pressed={on} aria-label={`${person.name} is usually home for ${meal.toLowerCase()}`}
                  className={on ? pillOn : pillOff} onClick={() => write("people", "PATCH", person.id, { [field]: !on })}>
                  {on && <span aria-hidden className="mr-1">✓</span>}
                  {meal}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* A person's groups run down the card. The Everyone card has only two, so they sit side by side. */}
      <div className={person ? "contents" : "grid gap-6 sm:grid-cols-2"}>
      {kinds.map((kind) => (
        <div key={kind} className="min-w-0 space-y-2">
          <h4 className={eyebrow}>{GROUP_TITLE[kind]}</h4>
          {/* As tall as the field that "+ Add" turns into, so opening it does not move anything. */}
          <div className="flex min-h-9 flex-wrap items-center gap-2">
            {chips(kind)}
            {adding === kind ? (
              <Adder kind={kind} who={who} pool={kind === "ingredient" ? ingredients : dishes} already={of(kind)}
                onClose={() => setAdding(null)}
                onAdd={(item) =>
                  kind === "favourite"
                    ? write("favourites", "POST", null, { person_id: person!.id, meal: item })
                    : write("dislikes", "POST", null, { person_id: person?.id ?? null, kind, item })
                } />
            ) : (
              <button type="button" className={pillAdd} aria-label={`Add a ${ADD_LABEL[kind]} for ${who}`} onClick={() => setAdding(kind)}>
                <span aria-hidden className="mr-1">+</span>Add
              </button>
            )}
          </div>
        </div>
      ))}
      </div>
    </section>
  );
}

export default function HouseholdPage() {
  const [people, setPeople] = useState<Person[]>([]);
  const [dislikes, setDislikes] = useState<Dislike[]>([]);
  const [favourites, setFavourites] = useState<Favourite[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Every dish and ingredient known by name, to choose from while typing. Without them, things are simply added as typed.
  const [names, setNames] = useState<{ dishes: string[]; ingredients: string[] }>({ dishes: [], ingredients: [] });

  // The picture on the Everyone card; null shows "All".
  const [everyonePhoto, setEveryonePhoto] = useState<string | null>(null);

  // New-row drafts
  const [newPerson, setNewPerson] = useState("");

  const setters = { people: setPeople, dislikes: setDislikes, favourites: setFavourites } as Record<
    Table,
    (rows: never[]) => void
  >;

  useEffect(() => {
    api<{ dishes: string[]; ingredients: string[] }>("/api/dishes").then(setNames).catch(() => {});
    api<{ photo: string | null }>("/api/pictures/everyone").then((data) => setEveryonePhoto(data.photo)).catch(() => {});
    Promise.all([
      api<Person[]>("/api/household/people"),
      api<Dislike[]>("/api/household/dislikes"),
      api<Favourite[]>("/api/household/favourites"),
    ])
      .then(([p, d, f]) => {
        setPeople(p);
        setDislikes(d);
        setFavourites(f);
        setLoaded(true);
      })
      .catch((e: Error) => setError(e.message));
  }, []);

  /** Every write returns the fresh list for that table. */
  const write: Write = async (table, method, id, body) => {
    setError(null);
    try {
      const url = `/api/household/${table}${id === null ? "" : `/${id}`}`;
      const rows = await api<never[]>(url, method, body);
      setters[table](rows);
      // Deleting a person turns their dislikes into household ones: refresh those too.
      if (table === "people" && method === "DELETE") {
        setDislikes(await api<Dislike[]>("/api/household/dislikes"));
        setFavourites(await api<Favourite[]>("/api/household/favourites"));
      }
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    }
  };

  if (!loaded) {
    return (
      <div className="space-y-4">
        <p className={helpText}>Loading…</p>
        <ErrorBox message={error} />
      </div>
    );
  }

  const known = new Set(people.map((p) => p.id));
  // Dislikes with no person (or whose person was removed) belong to everyone.
  const shared = dislikes.filter((d) => d.person_id === null || !known.has(d.person_id));

  return (
    <div className="space-y-6">
      <h1 className={pageTitle}>Household</h1>
      <ErrorBox message={error} />

      {/* One card per person, one for everyone, and a place to add someone. */}
      <div className="grid gap-4 md:grid-cols-2">
        {people.map((p) => (
          <TasteCard key={p.id} person={p} write={write} dishes={names.dishes} ingredients={names.ingredients}
            onPicture={(photo) => setPeople((all) => all.map((one) => (one.id === p.id ? { ...one, photo } : one)))}
            favourites={favourites.filter((f) => f.person_id === p.id)}
            dislikes={dislikes.filter((d) => d.person_id === p.id)} />
        ))}
        <TasteCard person={null} write={write} dishes={names.dishes} ingredients={names.ingredients} favourites={[]} dislikes={shared}
          everyonePhoto={everyonePhoto} onPicture={setEveryonePhoto} />
        <form className="flex items-center gap-2 self-start rounded-card border border-dashed border-control p-5 sm:p-6"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await write("people", "POST", null, { name: newPerson })) setNewPerson("");
          }}>
          <input aria-label="Name of the new person" className={`${input} min-w-0 flex-1`} placeholder="Add a person" value={newPerson}
            onChange={(e) => setNewPerson(e.target.value)} />
          <button className={`${btnQuiet} whitespace-nowrap`} disabled={!newPerson.trim()}>Add</button>
        </form>
      </div>
    </div>
  );
}
