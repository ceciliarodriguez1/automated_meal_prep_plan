"use client";

// The Recipes page and the Other recipes page are this one view. A recipe with no category is a
// lunch or dinner recipe (Recipes); a recipe with one is kept under that category (Other recipes).
import Link from "next/link";
import { Fragment, createContext, useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { api } from "@/lib/client";
import { computedPlate, samePlate } from "@/lib/plate";
import { NUTRITION_FIELDS, PLATE_PARTS, isAccompaniment, formatMinutes, totalMinutes, type NutritionKey, type PlatePart, type Recipe } from "@/lib/types";
import { useRatings } from "@/components/ratings";
import type { ImportResult, ImportedRecipe } from "@/lib/import-recipe";
import { KIND_WORDS, linkKind } from "@/lib/link-kind";
import { colourOf, tagColours, tagOutline } from "@/lib/tag-colour";
import { Badge, Check, DishStars, ErrorBox, type Ratings, Stars, Working, btn, btnQuiet, btnReject, btnTinted, caption, card, cardButton, eyebrow, helpText, input, pageTitle, sectionTitle, subTitle, tag, textLink, useLockPageScroll } from "@/components/ui";

// Every box of the form holds text, also the numbers: an empty box means "not known".
const TIME_FIELDS = [
  { key: "prep_minutes", label: "Preparation time", short: "Preparation" },
  { key: "cook_minutes", label: "Cooking time", short: "Cooking" },
  { key: "total_minutes", label: "Total time", short: "Total" },
] as const;
type TimeKey = (typeof TIME_FIELDS)[number]["key"];
type Fields = { name: string; tags: string; serves: string; ingredients: string; recipe: string } & Record<TimeKey | NutritionKey, string>;

const blank = <K extends string>(keys: readonly K[]) => Object.fromEntries(keys.map((key) => [key, ""])) as Record<K, string>;
const EMPTY: Fields = {
  name: "", tags: "", serves: "", ingredients: "", recipe: "",
  ...blank(TIME_FIELDS.map((f) => f.key)),
  ...blank(NUTRITION_FIELDS.map((f) => f.key)),
};
const shown = (value: number | null | undefined) => (value === null || value === undefined ? "" : String(value));

/** What is sent to the server: the nutrition values go together, as they are kept in the recipe file. */
function toBody(fields: Fields) {
  const { name, tags, serves, ingredients, recipe, prep_minutes, cook_minutes, total_minutes } = fields;
  const nutrition = Object.fromEntries(NUTRITION_FIELDS.map(({ key }) => [key, fields[key]]));
  return { name, tags, serves, ingredients, recipe, prep_minutes, cook_minutes, total_minutes, nutrition };
}
const label = "block space-y-1.5 text-body font-semibold text-ink";
// The same, for the "New recipe" form: Caption size, closer to its box.
const labelSmall = "block space-y-1 text-caption font-semibold text-ink";
const recipeName = "font-heading text-xl font-semibold text-ink";
/** The three ticks of "Plate" in an opened recipe. */
const PLATE_NAMES: Record<PlatePart, string> = { protein: "Protein", vegetables: "Vegetables", starch: "Starch" };
// The round "‹" and "›" of an opened recipe: the same buttons as in the calendar.
const roundArrow =
  "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xl leading-none text-ink-2 hover:bg-fill hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30 disabled:pointer-events-none disabled:opacity-40 pointer-coarse:h-11 pointer-coarse:w-11";

function fieldsOf(r: Recipe): Fields {
  return {
    name: r.name, tags: r.tags ?? "", serves: shown(r.serves), ingredients: r.ingredients, recipe: r.recipe,
    prep_minutes: shown(r.prep_minutes), cook_minutes: shown(r.cook_minutes), total_minutes: shown(r.total_minutes),
    ...(Object.fromEntries(NUTRITION_FIELDS.map(({ key }) => [key, shown(r.nutrition?.[key])])) as Record<NutritionKey, string>),
  };
}

/** A recipe read from a link, as the boxes of the form. What the source does not say stays empty. */
function fieldsOfImport(r: ImportedRecipe): Fields {
  return {
    ...EMPTY,
    name: r.name, tags: r.tags, serves: shown(r.serves), ingredients: r.ingredients, recipe: r.recipe,
    prep_minutes: shown(r.prep_minutes), cook_minutes: shown(r.cook_minutes), total_minutes: shown(r.total_minutes),
    ...(Object.fromEntries(NUTRITION_FIELDS.map(({ key }) => [key, shown(r.nutrition[key])])) as Record<NutritionKey, string>),
  };
}

const SOURCE_WORDS: Record<string, string> = { caption: "the caption", subtitles: "the subtitles", speech: "the speech" };

/**
 * A link to a cooking video (YouTube, Instagram, TikTok), a recipe web page or a PDF is read by
 * the project for that kind on this computer (url-link-parser, website-parser, pdf-parser), and
 * the recipe goes into the boxes below. The kind is read from the link (lib/link-kind.ts). Nothing is saved until
 * "Add recipe" is pressed.
 */
function ImportFromLink({ onRecipe, onRecipes }: {
  onRecipe: (fields: Fields) => void;
  /** A PDF with more than one recipe: each recipe gets its own boxes and its own "Add recipe". */
  onRecipes: (found: Fields[]) => void;
}) {
  const [url, setUrl] = useState("");
  // When the reading began; null when nothing is being read.
  const [since, setSince] = useState<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [needsLogin, setNeedsLogin] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  // What the link points to, read from the link itself: a video, a web page or a PDF.
  const kind = linkKind(url);
  // The name of the PDF from this computer that is being read; null while a link is read.
  const [fileName, setFileName] = useState<string | null>(null);
  // A file is held over the panel: the drop zone shows that it takes it.
  const [over, setOver] = useState(false);
  const overDepth = useRef(0);
  const picker = useRef<HTMLInputElement>(null);

  /** What a reading gave: the boxes are filled in, or the problem is shown. */
  function show(result: ImportResult) {
    if (!result.recipe) {
      setProblem(result.problem);
      setNeedsLogin(result.needs_login);
      return false;
    }
    const warnings = (result.warnings ?? []).map((warning) => ` Note: ${warning}`).join("");
    if (result.recipes && result.recipes.length > 1) {
      onRecipes(result.recipes.map(fieldsOfImport));
      setDone(`The PDF has ${result.recipes.length} recipes.${warnings}`);
      return true;
    }
    onRecipe(fieldsOfImport(result.recipe));
    const what = KIND_WORDS[result.kind ?? "video"];
    const from = result.text_sources.map((source) => SOURCE_WORDS[source] ?? source).join(" and ");
    const noSteps = result.recipe.recipe.trim() === "" ? ` ${what.charAt(0).toUpperCase()}${what.slice(1)} gives the ingredients but no steps, so the Recipe box is empty: you can save it like this or write the steps yourself.` : "";
    setDone(`The boxes are filled in from ${from ? `${from} of ` : ""}${what}.${noSteps}${warnings} Change anything you like, then press Add recipe: nothing is saved before that. A box is empty where ${what} does not say.`);
    return true;
  }

  /** A PDF from this computer, dropped on the panel or chosen with the button. */
  async function readFile(files: FileList | null) {
    if (since !== null || !files || files.length === 0) return;
    setProblem(null);
    setDone(null);
    setNeedsLogin(false);
    const file = files[0];
    if (files.length > 1) return setProblem("Drop one PDF at a time.");
    if (file.type !== "application/pdf" && !/\.pdf$/i.test(file.name)) return setProblem(`"${file.name}" is not a PDF. Only a PDF can be dropped here.`);
    if (file.size > 50 * 1024 * 1024) return setProblem(`"${file.name}" is larger than 50 MB.`);
    setFileName(file.name);
    setSince(Date.now());
    try {
      const body = new FormData();
      body.append("file", file);
      const res = await fetch("/api/recipes/import/file", { method: "POST", body, cache: "no-store" });
      const data = (await res.json().catch(() => null)) as (ImportResult & { error?: string }) | null;
      if (!res.ok || !data) throw new Error(data?.error ?? `Request failed (${res.status})`);
      show(data);
    } catch (e) {
      setProblem((e as Error).message);
    } finally {
      setSince(null);
      setFileName(null);
    }
  }
  const holdsFile = (e: React.DragEvent) => e.dataTransfer.types.includes("Files");

  async function read(useLogin: boolean) {
    if (!url.trim() || since !== null) return;
    setProblem(null);
    setDone(null);
    setNeedsLogin(false);
    setSince(Date.now());
    try {
      const result = await api<ImportResult>("/api/recipes/import", "POST", { url, use_login: useLogin });
      if (show(result)) setUrl("");
    } catch (e) {
      setProblem((e as Error).message);
    } finally {
      setSince(null);
    }
  }

  return (
    // A PDF can be let go anywhere on the panel: a near miss must not open the file in the browser.
    <div className="space-y-2 rounded-control bg-fill p-3"
      onDragEnter={(e) => {
        if (!holdsFile(e)) return;
        e.preventDefault();
        overDepth.current += 1;
        setOver(true);
      }}
      onDragOver={(e) => {
        if (!holdsFile(e)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = since === null ? "copy" : "none";
      }}
      onDragLeave={(e) => {
        if (!holdsFile(e)) return;
        overDepth.current = Math.max(0, overDepth.current - 1);
        if (overDepth.current === 0) setOver(false);
      }}
      onDrop={(e) => {
        if (!holdsFile(e)) return;
        e.preventDefault();
        overDepth.current = 0;
        setOver(false);
        void readFile(e.dataTransfer.files);
      }}>
      <label className={labelSmall} htmlFor="import-link">Import from a link</label>
      <div className="flex flex-wrap gap-2">
        <input id="import-link" type="url" inputMode="url" className={`${input} min-w-0 flex-1 basis-64 text-caption!`}
          value={url} disabled={since !== null}
          onChange={(e) => setUrl(e.target.value)}
          onKeyDown={(e) => {
            // Enter reads the link; it must not send the form below.
            if (e.key === "Enter") {
              e.preventDefault();
              void read(false);
            }
          }} />
        <button type="button" className={btnTinted} disabled={!url.trim() || since !== null} onClick={() => read(false)}>Import</button>
        {/* The place to drop a PDF from this computer. It is also a button, for those who do not drag. */}
        <button type="button" disabled={since !== null} onClick={() => picker.current?.click()}
          className={`inline-flex min-h-9 items-center gap-2 rounded-control border px-3 text-caption font-semibold pointer-coarse:min-h-11 disabled:cursor-not-allowed disabled:opacity-50 ${
            over && since === null ? "border-accent bg-tint text-accent-hover" : "border-dashed border-control text-ink-2 hover:bg-fill-hover hover:text-ink"
          }`}>
          <svg aria-hidden viewBox="0 0 16 16" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 1.75H4.5a1 1 0 0 0-1 1v10.5a1 1 0 0 0 1 1h7a1 1 0 0 0 1-1V5.25L9 1.75Z" />
            <path d="M9 1.75v3.5h3.5" />
          </svg>
          {over && since === null ? "Drop the PDF" : "Drop a PDF or choose one"}
        </button>
        <input ref={picker} type="file" accept="application/pdf,.pdf" className="hidden" tabIndex={-1} aria-hidden
          onChange={(e) => {
            void readFile(e.target.files);
            // The same file can be chosen again after a failure.
            e.target.value = "";
          }} />
      </div>
      {url.trim() && since === null && <p role="status" className={caption}>This link is read as {kind === "website" ? "a web page" : kind === "pdf" ? "a PDF" : "a video"}.</p>}
      {since !== null && <Working since={since}>{fileName ? `Reading "${fileName}".` : `Reading ${KIND_WORDS[kind]}.`} This can take a minute or more.</Working>}
      <ErrorBox message={problem} />
      {needsLogin && since === null && (
        <button type="button" className={btnQuiet} onClick={() => read(true)}>Try again with my browser login</button>
      )}
      {done && <p role="status" className={caption}>{done}</p>}
    </div>
  );
}

/** The categories offered before any is in use. More are made with "New category…". */
const STARTER_CATEGORIES = ["Desserts", "Cocktails", "Bread", "Snacks"];
const MEALS = "\u0000meals";
const NEW = "\u0000new";
const sameWords = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Every category in use, then the starter ones, each once, in the order of the alphabet. */
function categoriesOf(recipes: Recipe[]): string[] {
  const found: string[] = [];
  for (const name of [...recipes.map((r) => r.category ?? ""), ...STARTER_CATEGORIES]) {
    if (name && !found.some((have) => sameWords(have, name))) found.push(name);
  }
  // Capitals and accents do not change the order, and "Batch 2" comes before "Batch 10".
  return found.sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base", numeric: true }));
}

const tagsOf = (r: Recipe) => (r.tags ?? "").split(",").map((t) => t.trim()).filter(Boolean);
const linesOf = (text: string) => text.split("\n").map((l) => l.trim()).filter(Boolean);
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * The boxes of a recipe, in three groups. Each group has a sub-title, so the form is read by
 * its headings first: the names of the boxes are small and quiet (Caption, Ink 2), and what is
 * typed is the strongest text in a group. `tags` is off for a recipe with a category: tags are
 * for the lunch and dinner recipes only.
 */
function RecipeFields({ value, onChange, idPrefix, tags = true, about }: {
  value: Fields;
  onChange: (next: Fields) => void;
  idPrefix: string;
  tags?: boolean;
  /** One more control at the end of "About" (the parts of the plate, in an opened recipe). */
  about?: React.ReactNode;
}) {
  const set = (key: keyof Fields) => (e: { target: { value: string } }) => onChange({ ...value, [key]: e.target.value });
  const name = `${labelSmall} text-ink-2!`;
  const box = `${input} font-normal`;
  const group = "space-y-3";
  return (
    <div className="space-y-6">
      <section className={group} aria-labelledby={`${idPrefix}-about`}>
        <h3 id={`${idPrefix}-about`} className={subTitle}>About</h3>
        <div className={`grid gap-3 ${tags ? "sm:grid-cols-2" : ""}`}>
          <label className={name}>
            Recipe name
            <input id={`${idPrefix}-name`} className={`${box} text-meal! font-semibold!`} value={value.name} onChange={set("name")} />
          </label>
          {tags && (
            <label className={name}>
              Tags
              <input id={`${idPrefix}-tags`} className={box} value={value.tags} onChange={set("tags")} />
            </label>
          )}
        </div>
        {/* Each name stays on one line, so the four boxes are in one row at the same height. */}
        <div className="grid grid-cols-2 items-end gap-3 sm:grid-cols-4">
          <label className={name}>
            Servings
            <input id={`${idPrefix}-serves`} className={box} type="number" min={1} max={99} step={1} value={value.serves} onChange={set("serves")} />
          </label>
          {TIME_FIELDS.map((field) => (
            <label key={field.key} className={name}>
              <span className="block truncate">{field.short} (min)</span>
              <input id={`${idPrefix}-${field.key}`} aria-label={`${field.label} in minutes`} className={box} type="number" min={1} max={1440} step={1}
                value={value[field.key]} onChange={set(field.key)} />
            </label>
          ))}
        </div>
        {about}
      </section>
      <div className="grid gap-x-6 gap-y-6 border-t border-separator pt-5 md:grid-cols-[2fr_3fr]">
        <section className={group} aria-labelledby={`${idPrefix}-ingredients-title`}>
          <h3 id={`${idPrefix}-ingredients-title`} className={subTitle}>Ingredients</h3>
          <textarea id={`${idPrefix}-ingredients`} aria-labelledby={`${idPrefix}-ingredients-title`} className={`${box} min-h-[11rem]`} rows={7}
            value={value.ingredients} onChange={set("ingredients")} />
        </section>
        <section className={group} aria-labelledby={`${idPrefix}-recipe-title`}>
          <h3 id={`${idPrefix}-recipe-title`} className={subTitle}>Recipe</h3>
          <textarea id={`${idPrefix}-recipe`} aria-labelledby={`${idPrefix}-recipe-title`} className={`${box} min-h-[11rem]`} rows={7}
            value={value.recipe} onChange={set("recipe")} />
        </section>
      </div>
      <fieldset className={`${group} border-t border-separator pt-5`}>
        <legend className="contents">
          <span className={`${subTitle} flex items-baseline gap-2`}>Nutrition <span className={caption}>in one serving</span></span>
        </legend>
        <div className="grid grid-cols-2 items-end gap-3 sm:grid-cols-4">
          {NUTRITION_FIELDS.map((field) => (
            <label key={field.key} className={name}>
              {field.label} ({field.unit})
              <input id={`${idPrefix}-${field.key}`} className={box} type="number" min={0} max={5000} step="any"
                value={value[field.key]} onChange={set(field.key)} />
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}

/**
 * The "New recipe" form as a sheet over the page, made with the browser's own dialog as an opened
 * recipe is: the page behind is dimmed and blurred and cannot be pressed or scrolled. Escape and
 * a press on the dimmed page close it; what was typed is kept by the page.
 */
function NewRecipeSheet({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLockPageScroll();
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);
  return (
    <dialog ref={dialog} aria-label="New recipe"
      className="m-auto max-h-[calc(100dvh-2rem)] w-[min(48rem,calc(100vw-2rem))] max-w-none overflow-y-auto rounded-card bg-surface p-0 text-ink backdrop:bg-scrim dark:border dark:border-separator"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialog.current) onClose();
      }}>
      <div className="space-y-5 p-5 sm:p-6">{children}</div>
    </dialog>
  );
}

// How many recipe cards stand in one row. Fewer cards are larger and show more of the recipe.
const VIEWS = [
  { value: "1", label: "One recipe in a row", bars: 1 },
  { value: "3", label: "Three recipes in a row", bars: 3 },
  { value: "5", label: "Five recipes in a row", bars: 5 },
] as const;
type View = (typeof VIEWS)[number]["value"];
const VIEW_KEY = "recipes-view";
const DEFAULT_VIEW: View = "3";

// The chosen size is kept in this browser, for both recipe pages. Where the browser has no
// storage, it is kept until the page is left.
let viewNow: View | null = null;
const viewListeners = new Set<() => void>();
function readView(): View {
  if (viewNow === null) {
    viewNow = DEFAULT_VIEW;
    try {
      const kept = window.localStorage.getItem(VIEW_KEY);
      if (VIEWS.some((v) => v.value === kept)) viewNow = kept as View;
    } catch {
      /* no storage: three in a row */
    }
  }
  return viewNow;
}
function writeView(next: View) {
  viewNow = next;
  try {
    window.localStorage.setItem(VIEW_KEY, next);
  } catch {
    /* not kept for the next visit */
  }
  for (const tell of viewListeners) tell();
}
function watchView(tell: () => void) {
  viewListeners.add(tell);
  return () => {
    viewListeners.delete(tell);
  };
}
// A narrow window cannot hold five cards, or three: there the two smaller sizes have fewer in a row.
// Other recipes, from 768px: the categories stand in two columns, so a column holds fewer cards in a row.
const VIEW_GRID_HALF: Record<View, string> = {
  "1": "grid-cols-1 gap-4",
  "3": "grid-cols-2 gap-4",
  "5": "grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-3",
};
const VIEW_GRID: Record<View, string> = {
  "1": "grid-cols-1 gap-4",
  "3": "grid-cols-2 gap-4 md:grid-cols-3",
  "5": "grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5",
};

/**
 * The size of the cards: three small pictures of a row (one, three or five cards). The chosen
 * one has a Tint plate behind it, which slides to the picture that is pressed.
 */
function ViewPicker({ value, onChange }: { value: View; onChange: (next: View) => void }) {
  const at = VIEWS.findIndex((view) => view.value === value);
  return (
    <div role="group" aria-label="Size of the recipe cards" className="relative grid shrink-0 grid-cols-3 rounded-control bg-fill p-1">
      <span aria-hidden className="pointer-events-none absolute bottom-1 left-1 top-1 w-[calc((100%-0.5rem)/3)] rounded-tag bg-tint motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-out"
        style={{ transform: `translateX(${at * 100}%)` }} />
      {VIEWS.map((view) => {
        const on = view.value === value;
        return (
          <button key={view.value} type="button" aria-pressed={on} aria-label={view.label} title={view.label} onClick={() => onChange(view.value)}
            className={`relative inline-flex h-7 w-11 items-center justify-center rounded-tag pointer-coarse:h-9 ${on ? "text-accent-hover" : "text-ink-2 hover:text-ink"}`}>
            <svg aria-hidden viewBox="0 0 22 12" className="h-3 w-[1.375rem]" fill="currentColor">
              {Array.from({ length: view.bars }, (_, n) => {
                const gap = 2;
                const width = (22 - gap * (view.bars - 1)) / view.bars;
                return <rect key={n} x={n * (width + gap)} y={0} width={width} height={12} rx={1.5} />;
              })}
            </svg>
          </button>
        );
      })}
    </div>
  );
}

/** Where the browser keeps which categories of Other recipes are open. */
const OPEN_KEY = "other-recipes-open";

const menuItem =
  "flex min-h-8 w-full items-center rounded-tag px-3 text-left text-body hover:bg-fill focus-visible:bg-fill focus-visible:outline-none pointer-coarse:min-h-11";

/**
 * The menu of a card, opened with a right click, at the pointer: Open, Select, the places the
 * recipe can move to, and Delete. It saves the way to the sheet and back. A move from here is
 * done at once, because the place was pressed by name; the line with Undo follows it.
 */
function CardMenu({ x, y, recipe, other, categories, onClose, onOpen, onSelect, onMove, onDelete }: {
  x: number; y: number; recipe: Recipe; other: boolean; categories: string[];
  onClose: () => void; onOpen: () => void; onSelect: () => void; onMove: (category: string | null) => void; onDelete: () => void;
}) {
  const menu = useRef<HTMLDivElement>(null);
  const places = categories.filter((name) => !sameWords(name, recipe.category ?? ""));
  const items = () => [...(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];

  // Kept inside the window, 8px from its edges.
  useLayoutEffect(() => {
    const el = menu.current;
    if (!el) return;
    const box = el.getBoundingClientRect();
    el.style.left = `${Math.max(8, Math.min(x, window.innerWidth - box.width - 8))}px`;
    el.style.top = `${Math.max(8, Math.min(y, window.innerHeight - box.height - 8))}px`;
  }, [x, y]);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    items()[0]?.focus();
    const outside = (e: Event) => {
      if (!menu.current?.contains(e.target as Node)) onClose();
    };
    window.addEventListener("pointerdown", outside, true);
    window.addEventListener("scroll", outside, true);
    window.addEventListener("resize", onClose);
    window.addEventListener("blur", onClose);
    return () => {
      window.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("scroll", outside, true);
      window.removeEventListener("resize", onClose);
      window.removeEventListener("blur", onClose);
      if (before?.isConnected) before.focus();
    };
    // Opened one time for one card: the parent gives it a key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pick = (action: () => void) => () => {
    onClose();
    action();
  };
  return (
    <div ref={menu} role="menu" aria-label={recipe.name} style={{ left: x, top: y }}
      className="fixed z-40 max-h-[calc(100dvh-1rem)] w-56 overflow-y-auto rounded-card border border-separator p-1.5 text-ink glass"
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        const all = items();
        const at = all.indexOf(document.activeElement as HTMLElement);
        if (e.key === "Escape" || e.key === "Tab") {
          e.preventDefault();
          e.stopPropagation();
          onClose();
        } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          all[(at + (e.key === "ArrowDown" ? 1 : all.length - 1)) % all.length]?.focus();
        } else if (e.key === "Home" || e.key === "End") {
          e.preventDefault();
          all[e.key === "Home" ? 0 : all.length - 1]?.focus();
        }
      }}>
      <button type="button" role="menuitem" className={menuItem} onClick={pick(onOpen)}>Open</button>
      <button type="button" role="menuitem" className={menuItem} onClick={pick(onSelect)}>Select</button>
      {(other || places.length > 0) && (
        <div role="group" aria-label="Move to" className="mt-1 border-t border-separator pt-1">
          <p className={`${caption} px-3 py-1 font-semibold`}>Move to</p>
          {other && <button type="button" role="menuitem" className={menuItem} onClick={pick(() => onMove(null))}>Recipes (lunch and dinner)</button>}
          {places.map((name) => (
            <button key={name} type="button" role="menuitem" className={menuItem} onClick={pick(() => onMove(name))}>{name}</button>
          ))}
        </div>
      )}
      <div className="mt-1 border-t border-separator pt-1">
        <button type="button" role="menuitem" className={`${menuItem} text-danger`} onClick={pick(onDelete)}>Delete…</button>
      </div>
    </div>
  );
}

/** How long a press on a card is held before it starts the selection. */
const HOLD_MS = 500;

/** The colour of a tag as a dot, beside its name: the key to the lines round the cards. */
/** The colour of each tag on the page (lib/tag-colour.ts), for the dots and the lines of the cards. */
const TagColours = createContext<ReadonlyMap<string, string>>(new Map());

function TagDot({ tag: name, named = false, large = false }: { tag: string; named?: boolean; large?: boolean }) {
  const colours = useContext(TagColours);
  return <span role={named ? "img" : undefined} aria-hidden={named ? undefined : true} aria-label={named ? `Tag: ${name}` : undefined} title={named ? name : undefined}
    className={`inline-block shrink-0 rounded-full ${large ? "h-3 w-3" : "h-2.5 w-2.5"}`} style={{ background: colourOf(colours, name) }} />;
}

/**
 * "Move to": a pop-up button. A press opens a glass menu above the button with the places a
 * recipe can go: the lunch and dinner recipes (from Other recipes), the categories in the order
 * of the alphabet, and "New category…", each group under a line. The place that is chosen has a
 * tick. Choosing a place moves nothing: the button names it, and Save or Move confirms.
 * Keys: the arrows, Home and End move through the rows, Return chooses, Escape closes the menu.
 */
function MoveMenu({ label, place, name, other, categories, disabled, onChange }: {
  label: string;
  place: string;
  /** The words for the chosen place, or null when none is chosen. */
  name: string | null;
  other: boolean;
  categories: string[];
  disabled: boolean;
  onChange: (place: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const close = (refocus: boolean) => {
    setOpen(false);
    if (refocus) button.current?.focus();
  };
  useEffect(() => {
    if (!open) return;
    const rows = box.current?.querySelectorAll<HTMLElement>('[role="menuitemradio"]');
    (box.current?.querySelector<HTMLElement>('[aria-checked="true"]') ?? rows?.[0])?.focus();
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    // In a sheet, Escape closes this menu and not the sheet.
    const sheet = box.current?.closest("dialog");
    const keep = (e: Event) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", away);
    sheet?.addEventListener("cancel", keep, true);
    return () => {
      document.removeEventListener("pointerdown", away);
      sheet?.removeEventListener("cancel", keep, true);
    };
  }, [open]);
  const groups: { value: string; text: string }[][] = [
    place === "" ? [] : [{ value: "", text: "Do not move" }],
    other ? [{ value: MEALS, text: "Recipes (lunch and dinner)" }] : [],
    categories.map((category) => ({ value: category, text: category })),
    [{ value: NEW, text: "New category…" }],
  ].filter((group) => group.length > 0);
  return (
    <div ref={box} className="relative"
      onBlur={(e) => {
        if (open && !e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(e) => {
        if (!open) return;
        const rows = [...(box.current?.querySelectorAll<HTMLElement>('[role="menuitemradio"]') ?? [])];
        const at = rows.indexOf(document.activeElement as HTMLElement);
        const to = e.key === "ArrowDown" ? (at + 1) % rows.length : e.key === "ArrowUp" ? (at - 1 + rows.length) % rows.length
          : e.key === "Home" ? 0 : e.key === "End" ? rows.length - 1 : -1;
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          close(true);
        } else if (to >= 0) {
          // The arrows move in the menu. They do not go to the next recipe.
          e.preventDefault();
          e.stopPropagation();
          rows[to]?.focus();
        } else if (e.key === "Enter" || e.key === "ArrowLeft" || e.key === "ArrowRight" || (e.key.toLowerCase() === "s" && (e.metaKey || e.ctrlKey))) {
          // Return chooses the row (its own press). Nothing here saves the recipe behind the menu.
          e.stopPropagation();
        }
      }}>
      <button ref={button} type="button" aria-label={name ? `${label}: ${name}` : label} aria-haspopup="menu" aria-expanded={open} disabled={disabled}
        className={`${name ? btnTinted : btnQuiet} gap-1.5 aria-expanded:ring-2 aria-expanded:ring-accent/30`} onClick={() => setOpen(!open)}>
        {name ? `Move to: ${name}` : "Move to"}
        {/* The two small arrows of a pop-up button: it opens a list of places, it does not act at once. */}
        <svg aria-hidden viewBox="0 0 10 14" className={`h-3.5 w-2.5 ${name ? "" : "text-ink-2"}`} fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
          <path d="M2 5.5 5 2.5l3 3M2 8.5l3 3 3-3" />
        </svg>
      </button>
      {open && (
        <div role="menu" aria-label={label}
          className="absolute bottom-full right-0 z-30 mb-2 max-h-[min(20rem,60dvh)] w-64 max-w-[calc(100vw-3rem)] overflow-y-auto overscroll-contain rounded-card border border-separator p-1.5 text-left glass">
          {groups.map((group, g) => (
            <div key={group[0].value} role="group" className={g > 0 ? "mt-1.5 border-t border-separator pt-1.5" : ""}>
              {group.map((row) => {
                const on = row.value !== "" && row.value === place;
                return (
                  <button key={row.value} type="button" role="menuitemradio" aria-checked={on} tabIndex={-1}
                    className={`flex min-h-9 w-full items-center gap-2 rounded-tag px-2 text-left text-body pointer-coarse:min-h-11 hover:bg-fill focus-visible:bg-fill focus-visible:outline-none ${
                      on ? "font-semibold text-accent-hover" : row.value === "" || row.value === NEW ? "text-ink-2" : "text-ink"
                    }`}
                    onClick={() => {
                      onChange(row.value);
                      close(true);
                    }}>
                    {/* The tick has its own column, so the names line up whether or not one is chosen. */}
                    <svg aria-hidden viewBox="0 0 16 16" className={`h-4 w-4 shrink-0 ${on ? "" : "invisible"}`} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                      <path d="m3.5 8.5 3 3 6-7" />
                    </svg>
                    <span className="min-w-0 flex-1 truncate">{row.text}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** The round tick of a card while recipes are being selected: an empty ring, or Accent with a white tick. */
function PickMark({ on }: { on: boolean }) {
  return (
    <span aria-hidden className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-[1.5px] ${on ? "border-accent bg-accent text-on-accent" : "border-control bg-surface"}`}>
      {on && (
        <svg viewBox="0 0 12 12" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <path d="M2.5 6.5 5 9l4.5-5.5" />
        </svg>
      )}
    </span>
  );
}

/**
 * The bar of the selected recipes. It stays at the bottom of the window while recipes are being
 * selected. It says how many are ticked and holds the only two things that can be done with
 * them: "Move to" and Delete. As in an opened recipe, choosing a place moves nothing yet: the
 * Filled button, at the right of Delete, confirms it.
 */
function SelectionBar({ count: ticked, allTicked, other, categories, busy, onAll, onDone, onMove, onDelete }: {
  count: number;
  allTicked: boolean;
  other: boolean;
  categories: string[];
  busy: boolean;
  /** Tick every recipe on show, or none. */
  onAll: (on: boolean) => void;
  onDone: () => void;
  /** null: back to the Recipes page. */
  onMove: (category: string | null) => void;
  onDelete: () => void;
}) {
  const [place, setPlace] = useState("");
  const [newCategory, setNewCategory] = useState("");
  const typed = newCategory.trim();
  const destination: string | null | undefined =
    place === "" ? undefined : place === MEALS ? null : place === NEW ? (typed ? (categories.find((name) => sameWords(name, typed)) ?? typed) : undefined) : place;
  const destinationName = destination === null ? "Recipes" : (destination ?? "");
  const none = ticked === 0;
  const canMove = destination !== undefined && !none && !busy;
  const move = () => {
    if (canMove) onMove(destination);
  };
  return (
    <section aria-label="Selected recipes" className="sticky bottom-4 z-20 space-y-3 rounded-card border border-control bg-surface px-4 py-3">
      {place === NEW && (
        <div className="flex flex-wrap items-end gap-2 rounded-control bg-fill p-4">
          <label className={`${label} min-w-0 flex-1 basis-56`}>
            Name of the new category
            <input autoFocus className={`${input} font-normal`} maxLength={40} value={newCategory} list="selection-categories"
              onChange={(e) => setNewCategory(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") move();
                if (e.key === "Escape") {
                  // Escape here takes the new category away; the recipes stay selected.
                  e.preventDefault();
                  setPlace("");
                }
              }} />
          </label>
          <datalist id="selection-categories">
            {categories.map((name) => <option key={name} value={name} />)}
          </datalist>
          <button type="button" className={btnQuiet} onClick={() => setPlace("")}>Cancel</button>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <p role="status" className="text-body font-semibold text-ink">{none ? "Select recipes" : `${ticked} selected`}</p>
        <button type="button" className={textLink} onClick={() => onAll(!allTicked)}>{allTicked ? "Select none" : "Select all"}</button>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <MoveMenu label="Move the selected recipes to" place={place} name={destination !== undefined ? destinationName : null}
            other={other} categories={categories} disabled={none || busy} onChange={setPlace} />
          <button type="button" className={btnReject} disabled={none || busy} onClick={onDelete}>Delete</button>
          {place !== "" && (
            <button type="button" className={btn} disabled={!canMove} onClick={move}>
              {busy ? "Moving…" : `Move ${count(ticked, "recipe", "recipes")}`}
            </button>
          )}
          <button type="button" className={btnQuiet} disabled={busy} onClick={onDone}>Done</button>
        </div>
      </div>
    </section>
  );
}

/**
 * A recipe as a card in the grid. Click to open it. What it shows goes with its size:
 * one in a row: the name, stars, a line of facts, the ingredients, the first steps and the tags;
 * three in a row: the name, stars, the facts, two lines of ingredients and the tags;
 * five in a row: the name and how long it takes.
 */
function RecipeCard({ recipe, ratings, other, view, onOpen, picked, onPick, onHold, onMenu }: {
  recipe: Recipe; ratings: Ratings; other: boolean; view: View; onOpen: () => void;
  /** While recipes are being selected: whether this one is ticked. Undefined when they are not. */
  picked?: boolean;
  onPick: () => void;
  /** A press held for half a second: start selecting, with this card ticked. */
  onHold: () => void;
  /** A right click, at this place in the window. */
  onMenu: (x: number, y: number) => void;
}) {
  const picking = picked !== undefined;
  const hold = useRef<{ timer: ReturnType<typeof setTimeout> | null; x: number; y: number; done: boolean }>({ timer: null, x: 0, y: 0, done: false });
  const endHold = () => {
    if (hold.current.timer) clearTimeout(hold.current.timer);
    hold.current.timer = null;
  };
  useEffect(() => endHold, []);
  // Active is about the planner, which never uses a recipe that has a category.
  const dimmed = !other && !recipe.active;
  const ingredients = linesOf(recipe.ingredients);
  const steps = linesOf(recipe.recipe);
  const total = totalMinutes(recipe);
  const facts = [
    recipe.serves ? `Serves ${recipe.serves}` : "",
    total !== null ? formatMinutes(total) : "",
    recipe.nutrition?.kcal ? `${recipe.nutrition.kcal} kcal a serving` : "",
    ingredients.length > 0 ? count(ingredients.length, "ingredient", "ingredients") : "",
    steps.length > 0 ? count(steps.length, "step", "steps") : "",
  ].filter(Boolean);
  const small = view === "5";
  const large = view === "1";
  // The line round the card has the colour of its tag; a selected card has the Accent line.
  // Tags are for the lunch and dinner recipes only. A recipe with a category shows none.
  const tags = other ? [] : tagsOf(recipe);
  const colours = useContext(TagColours);
  const outline = picked ? null : tagOutline(tags, colours);
  const nameSize = small ? "text-body" : large ? "text-xl" : "text-meal";
  return (
    // The name is the button; its "after" layer covers the whole card, so pressing anywhere opens
    // the recipe. The stars sit above that layer and are pressed on their own.
    <div data-recipe-card={recipe.id}
      onPointerDown={(e) => {
        hold.current.done = false;
        // Control and a click is a right click on a Mac: that is the menu, not a hold.
        if (picking || e.button !== 0 || e.ctrlKey) return;
        endHold();
        hold.current.x = e.clientX;
        hold.current.y = e.clientY;
        hold.current.timer = setTimeout(() => {
          hold.current.timer = null;
          hold.current.done = true;
          // A short buzz where the device has one, as the sign that the hold was read.
          if (typeof navigator.vibrate === "function") navigator.vibrate(10);
          onHold();
        }, HOLD_MS);
      }}
      onPointerMove={(e) => {
        // A finger that moves is a scroll, not a hold.
        if (hold.current.timer && Math.hypot(e.clientX - hold.current.x, e.clientY - hold.current.y) > 10) endHold();
      }}
      onPointerUp={endHold} onPointerCancel={endHold} onPointerLeave={endHold}
      onClickCapture={(e) => {
        // The press that ends a hold is not also a press on the card, which would untick it.
        if (!hold.current.done) return;
        hold.current.done = false;
        e.preventDefault();
        e.stopPropagation();
      }}
      onContextMenu={(e) => {
        // A held finger does not also bring up the menu of the browser.
        if (hold.current.timer || hold.current.done) return e.preventDefault();
        // A right click: the things that can be done with this recipe, at the pointer.
        if (picking) return;
        e.preventDefault();
        const box = e.currentTarget.getBoundingClientRect();
        // From the keyboard there is no pointer: the menu opens on the card.
        const byPointer = e.clientX > 0 || e.clientY > 0;
        onMenu(byPointer ? e.clientX : box.left + 16, byPointer ? e.clientY : box.top + 16);
      }}
      style={outline ? { background: outline, borderColor: "transparent" } : undefined}
      className={`${cardButton} ${outline ? "border-2!" : ""} relative flex h-full flex-col ${small ? "gap-1.5 p-3!" : "gap-3"} ${picked ? "border-accent! bg-tint!" : ""} pointer-coarse:select-none [-webkit-touch-callout:none]`}>
      <span className="flex items-start justify-between gap-3">
        {/* While recipes are being selected, a press ticks the card and does not open it. */}
        <button type="button" onClick={picking ? onPick : onOpen} aria-pressed={picking ? picked : undefined}
          aria-label={`${picking ? "Select" : "Open"} ${recipe.name}${dimmed ? ", not active" : ""}`}
          className={`font-heading font-semibold ${nameSize} text-left after:absolute after:inset-0 after:rounded-card ${dimmed ? "text-ink-2" : "text-ink"} ${small ? "line-clamp-3 break-words" : ""}`}>
          {recipe.name}
        </button>
        {dimmed && !small && <Badge tone="draft">Not active</Badge>}
        {picking && <PickMark on={!!picked} />}
      </span>
      {small ? (
        <span className={`${caption} mt-auto flex items-center gap-1.5`}>
          {/* The small card has no room for the names of its tags: their dots, with the names for a screen reader and on hover. */}
          {tags.map((t) => <TagDot key={t} tag={t} named />)}
          {dimmed ? "Not active" : total !== null ? formatMinutes(total) : ""}
        </span>
      ) : (
        <>
          <span className={`relative -mt-2 self-start ${picking ? "pointer-events-none" : "z-10"}`}><DishStars text={recipe.name} ratings={ratings} /></span>
          <span className={caption}>{facts.length > 0 ? facts.join(" · ") : "Name only. Open it to add the ingredients and steps."}</span>
          {ingredients.length > 0 && <span className={`${large ? "line-clamp-4" : "line-clamp-2"} text-body text-ink-2`}>{ingredients.join(", ")}</span>}
          {large && steps.length > 0 && <span className="line-clamp-3 text-body text-ink">{steps.join(" ")}</span>}
          {tags.length > 0 && (
            <span className="mt-auto flex flex-wrap gap-1.5 pt-1">
              {tags.map((t) => <span key={t} className={`${tag} gap-1.5`}><TagDot tag={t} />{t}</span>)}
            </span>
          )}
        </>
      )}
    </div>
  );
}

/**
 * What takes the place of a recipe that just left the list: one line that says where it went,
 * in the very spot its card had, so the cards round it do not move.
 */
/** How long the message of a moved or deleted recipe stays. */
const NOTICE_MS = 5_000;

interface Notice {
  text: string;
  link?: { href: string; label: string };
  /** Put the recipe back where it was (after a move; a deleted file cannot be brought back). */
  undo?: () => void;
  /** The cards that stood after and before the recipe: where the line is shown. */
  beforeId: number | null;
  afterId: number | null;
}

function NoticeLine({ notice, onDismiss, onHold }: { notice: Notice; onDismiss: () => void; onHold: (held: boolean) => void }) {
  return (
    // While the pointer or the keyboard is on it, it does not go: there is time to press Undo.
    <div role="status" onPointerEnter={() => onHold(true)} onPointerLeave={() => onHold(false)} onFocus={() => onHold(true)} onBlur={() => onHold(false)}
      className={`${helpText} flex flex-wrap items-center gap-x-3 gap-y-1 rounded-card border border-dashed border-control p-5`}>
      <span className="min-w-0 flex-1 basis-48">{notice.text}</span>
      {notice.undo && <button type="button" className={textLink} onClick={notice.undo}>Undo</button>}
      {notice.link && <Link href={notice.link.href} className={textLink}>{notice.link.label}</Link>}
      <button type="button" className={textLink} onClick={onDismiss}>Hide</button>
    </div>
  );
}

/**
 * An opened recipe: a sheet over the dimmed list. The list behind it does not change or move, so
 * closing the sheet is a return to exactly where the card was pressed. The name and Close stay
 * at the top and the buttons at the bottom; the boxes scroll between them.
 *
 * The buttons, at the right, always in this order: "Move to" (a menu of the places the recipe
 * can go), Delete, and Save. Choosing a place moves nothing yet: the button then names the
 * place, and Save confirms it, together with any change in the boxes. Save closes the sheet.
 * Delete asks first because the file cannot be brought back. Close, Escape and a press outside
 * the sheet ask first only when a box was changed.
 */
function RecipeEditor({ recipe, ratings, other, categories, onSave, onActive, onDelete, onClose, onPrevious, onNext, position, cameBy }: {
  ratings: Ratings;
  recipe: Recipe;
  other: boolean;
  categories: string[];
  /**
   * fields: null when no box was changed. category: undefined to stay, null for the Recipes page.
   * plate: the parts of the plate set by hand, null to follow the recipe's own words, undefined to leave them.
   */
  onSave: (fields: Fields | null, category: string | null | undefined, plate: PlatePart[] | null | undefined) => Promise<boolean>;
  onActive: (active: boolean) => void;
  onDelete: () => void;
  onClose: () => void;
  /** The recipe before and after this one on the page. Undefined at the two ends. */
  onPrevious?: () => void;
  onNext?: () => void;
  /** "3 of 427": where this recipe is among the ones on the page. */
  position: string;
  /** The arrow that brought this recipe: it keeps the keyboard focus, so it can be pressed again. */
  cameBy: "previous" | "next" | null;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const previousButton = useRef<HTMLButtonElement>(null);
  const nextButton = useRef<HTMLButtonElement>(null);
  const saved = fieldsOf(recipe);
  const [draft, setDraft] = useState(saved);
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  // The place chosen in "Move to", not yet confirmed. "": none. NEW: the name typed below.
  const [place, setPlace] = useState("");
  const [newCategory, setNewCategory] = useState("");
  const boxesChanged = (Object.keys(saved) as (keyof Fields)[]).some((k) => draft[k].trim() !== saved[k]);
  // The parts of the plate. The ticks start at what the recipe's own words give (lib/plate.ts) and
  // follow them as the boxes are edited, until one is changed by hand. Only a hand-set value that
  // differs from the worked-out one is kept, and only on Save.
  const [plateByHand, setPlateByHand] = useState<PlatePart[] | null>(recipe.plate ?? null);
  const worked = computedPlate({ name: draft.name, tags: draft.tags, ingredients: draft.ingredients, serves: Number(draft.serves) || null });
  const plate = plateByHand ?? worked;
  const plateToSave = plateByHand !== null && !samePlate(plateByHand, worked) ? plateByHand : null;
  const plateWas = recipe.plate ?? null;
  const plateChanged = !other && (plateToSave === null ? plateWas !== null : plateWas === null || !samePlate(plateToSave, plateWas));
  const changed = boxesChanged || plateChanged;
  const places = categories.filter((name) => !sameWords(name, recipe.category ?? ""));
  const typed = newCategory.trim();
  // A name that is in use already, in other capitals, is that category.
  const destination: string | null | undefined =
    place === "" ? undefined : place === MEALS ? null : place === NEW ? (typed ? (categories.find((name) => sameWords(name, typed)) ?? typed) : undefined) : place;
  // Typing the name of the category the recipe is in already moves nothing.
  const moving = destination !== undefined && !sameWords(destination ?? "", recipe.category ?? "");
  const destinationName = destination === null ? "Recipes" : (destination ?? "");
  const canSave = (changed || moving) && !saving && !!draft.name.trim() && !(place === NEW && !typed);

  useLockPageScroll();
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
    const arrow = cameBy === "previous" ? previousButton.current : cameBy === "next" ? nextButton.current : null;
    // At the end of the list that arrow is disabled: the other one takes the focus.
    (arrow && !arrow.disabled ? arrow : cameBy ? (previousButton.current?.disabled ? nextButton.current : previousButton.current) : null)?.focus();
  }, [cameBy]);

  /** To the recipe before or after. What was typed is not thrown away without a question. */
  function go(to: (() => void) | undefined) {
    if (!to || saving) return;
    if ((changed || moving) && !window.confirm(`Leave "${recipe.name}" without saving? Your changes are lost.`)) return;
    to();
  }

  async function save() {
    if (!canSave) return;
    setSaving(true);
    // A save that worked closes the sheet (the parent does); one that failed leaves it open, with the error.
    const ok = await onSave(boxesChanged ? draft : null, moving ? destination : undefined, other || moving ? undefined : plateToSave);
    setSaving(false);
    // Reached with an arrow, the sheet stays open after a save: the button says "Saved".
    setJustSaved(ok);
  }

  /** Close, Escape or a press outside. What was typed is not thrown away without a question. */
  function leave() {
    if (saving) return;
    if ((changed || moving) && !window.confirm(`Close "${recipe.name}" without saving? Your changes are lost.`)) return;
    onClose();
  }

  return (
    <dialog ref={dialog} aria-label={recipe.name}
      className="m-auto max-h-none w-[min(48rem,calc(100vw-2rem))] max-w-none overflow-hidden rounded-card bg-surface p-0 text-ink backdrop:bg-scrim dark:border dark:border-separator"
      onCancel={(e) => {
        // Escape: the same question as Close.
        e.preventDefault();
        leave();
      }}
      onKeyDown={(e) => {
        const box = (e.target as HTMLElement).closest("input, textarea, select");
        // Command-S (Ctrl+S) and Command-Return save from anywhere in the sheet.
        if ((e.metaKey || e.ctrlKey) && !e.altKey && (e.key.toLowerCase() === "s" || e.key === "Enter")) {
          e.preventDefault();
          void save();
          return;
        }
        // Return in a box of one line is Save, the main button. In a tall box it is a new line.
        if (e.key === "Enter" && !e.shiftKey && !e.altKey && box?.tagName === "INPUT" && !e.nativeEvent.isComposing) {
          e.preventDefault();
          void save();
          return;
        }
        // The arrow keys go to the next recipe, but not while they move the cursor in a box.
        if ((e.key !== "ArrowLeft" && e.key !== "ArrowRight") || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
        if (box) return;
        e.preventDefault();
        go(e.key === "ArrowLeft" ? onPrevious : onNext);
      }}
      onClick={(e) => {
        if (e.target === dialog.current) leave();
      }}>
      <div className="flex max-h-[calc(100dvh-2rem)] flex-col">
        <div className="flex items-start justify-between gap-3 border-b border-separator px-5 py-4 sm:px-6">
          <div className="min-w-0 space-y-1">
            <p className={eyebrow}>{recipe.category ?? "Lunch and dinner"}</p>
            <h2 className={pageTitle}>{recipe.name}</h2>
            <DishStars text={recipe.name} ratings={ratings} />
          </div>
          <span className={`${caption} shrink-0 pt-1.5 tabular-nums`} aria-live="polite">{position}</span>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5 sm:p-6">
          <RecipeFields value={draft} onChange={setDraft} idPrefix={`recipe-${recipe.id}`} tags={!other}
            about={other ? undefined : (
              <fieldset>
                <legend className={`${labelSmall} text-ink-2!`}>Plate</legend>
                <div className="flex flex-wrap gap-x-5">
                  {PLATE_PARTS.map((part) => (
                    <Check key={part} label={PLATE_NAMES[part]} checked={plate.includes(part)}
                      onChange={(on) => setPlateByHand(PLATE_PARTS.filter((one) => (one === part ? on : plate.includes(one))))}>
                      {PLATE_NAMES[part]}
                    </Check>
                  ))}
                </div>
              </fieldset>
            )} />
        </div>

        <div className="space-y-3 border-t border-separator px-5 py-4 sm:px-6">
          {place === NEW && (
            <div className="flex flex-wrap items-end gap-2 rounded-control bg-fill p-4">
              <label className={`${label} min-w-0 flex-1 basis-56`}>
                Name of the new category
                <input autoFocus className={`${input} font-normal`} maxLength={40} value={newCategory} list={`recipe-${recipe.id}-categories`}
                  onChange={(e) => setNewCategory(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      // Escape here takes the new category away; it does not close the recipe.
                      e.preventDefault();
                      setPlace("");
                    }
                  }} />
              </label>
              {/* The categories there are already, in the order of the alphabet, so one is not made twice. */}
              <datalist id={`recipe-${recipe.id}-categories`}>
                {places.map((name) => <option key={name} value={name} />)}
              </datalist>
              <button type="button" className={btnQuiet} onClick={() => setPlace("")}>Cancel</button>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
            {/* Active is about the planner, which uses only a recipe with no category: the tick goes
                as soon as a category is chosen, and shows when the recipe is on its way back to Recipes. */}
            {(moving ? destination === null : !other) && (
              <Check label={`${recipe.name} active`} checked={!!recipe.active} onChange={onActive}>
                Active (the planner may use it)
              </Check>
            )}
            {/* Every button of the sheet is in this one row, so the pointer stays in one place. */}
            <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
              <span className="flex items-center gap-1">
                <button ref={previousButton} type="button" aria-label="Previous recipe" title="Previous recipe (left arrow key)" className={roundArrow} disabled={!onPrevious || saving} onClick={() => go(onPrevious)}>
                  <span aria-hidden>‹</span>
                </button>
                <button ref={nextButton} type="button" aria-label="Next recipe" title="Next recipe (right arrow key)" className={roundArrow} disabled={!onNext || saving} onClick={() => go(onNext)}>
                  <span aria-hidden>›</span>
                </button>
              </span>
              <button type="button" className={btnQuiet} title="Close (Escape)" onClick={leave}>Close</button>
              <MoveMenu label={`Move ${recipe.name} to`} place={place} name={moving ? destinationName : null}
                other={other} categories={places} disabled={saving} onChange={setPlace} />
              <button type="button" className={btnReject} disabled={saving}
                onClick={() => {
                  if (window.confirm(`Delete "${recipe.name}"? Its file is removed for good. This cannot be undone.${other ? "" : " To stop the planner using it, clear Active instead."}`)) onDelete();
                }}>
                Delete
              </button>
              <button type="button" className={btn} disabled={!canSave} onClick={save} title="Save (Command-S or Ctrl+S)">
                {saving ? "Saving…" : justSaved && !changed && !moving ? "Saved" : "Save"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </dialog>
  );
}

export function RecipesView({ other = false }: { other?: boolean }) {
  const [recipes, setRecipes] = useState<Recipe[] | null>(null);
  const [newRecipe, setNewRecipe] = useState<Fields>(EMPTY);
  const [adding, setAdding] = useState(false);
  // The rating given while adding a recipe. null means not rated, which is not a low rating.
  const [newStars, setNewStars] = useState<number | null>(null);
  // The recipes of a PDF that has more than one, each with a key that stays its own. null: the one form.
  const [found, setFound] = useState<{ key: number; fields: Fields }[] | null>(null);
  const foundKey = useRef(0);
  const [openId, setOpenId] = useState<number | null>(null);
  // The arrow of the sheet that brought the opened recipe, if one did.
  const [cameBy, setCameBy] = useState<"previous" | "next" | null>(null);
  const [search, setSearch] = useState("");
  // How many cards stand in a row.
  const view = useSyncExternalStore(watchView, readView, () => DEFAULT_VIEW);
  // Set when the size is changed: where each card in sight was, and the card the eye was on.
  const moving = useRef<{ from: Map<string, DOMRect>; anchor: string | null } | null>(null);

  // What was just moved or deleted, said in words in the place where its card was.
  const [notice, setNotice] = useState<Notice | null>(null);
  // The pointer or the keyboard is on the message: its five seconds wait.
  const [noticeHeld, setNoticeHeld] = useState(false);
  // The recipes ticked while "Select" is on. null: recipes are not being selected.
  const [selected, setSelected] = useState<Set<number> | null>(null);
  const [busy, setBusy] = useState(false);
  const selecting = selected !== null;
  // Other recipes: the categories that are open, by name in small letters. Kept in the browser.
  const [openCategories, setOpenCategories] = useState<Set<string>>(() => {
    try {
      const kept: unknown = JSON.parse((typeof window === "undefined" ? null : window.localStorage.getItem(OPEN_KEY)) ?? "[]");
      return new Set(Array.isArray(kept) ? kept.filter((name): name is string => typeof name === "string") : []);
    } catch {
      return new Set();
    }
  });
  // The card that was right-clicked, and where: its menu is open there.
  const [menu, setMenu] = useState<{ id: number; x: number; y: number } | null>(null);

  // Escape ends the selection, as Done does.
  useEffect(() => {
    if (!selecting) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) setSelected(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selecting]);

  /** Where every card in sight is now, so that it can glide from there after the list changes. */
  function remember(keepPlace: boolean) {
    const from = new Map<string, DOMRect>();
    let anchor: string | null = null;
    for (const item of document.querySelectorAll<HTMLElement>("[data-recipe-card]")) {
      const box = item.getBoundingClientRect();
      if (box.bottom < 0 || box.top > window.innerHeight) continue;
      from.set(item.dataset.recipeCard!, box);
      // The first card whose top is in sight is the one that stays put.
      if (anchor === null && box.top >= 0) anchor = item.dataset.recipeCard!;
    }
    moving.current = { from, anchor: keepPlace ? (anchor ?? [...from.keys()][0] ?? null) : null };
  }

  function changeView(next: View) {
    if (next === view) return;
    remember(true);
    writeView(next);
  }

  /** The message goes, and the cards close up over the place it held. */
  function dismissNotice() {
    remember(false);
    setNoticeHeld(false);
    setNotice(null);
  }

  // The message, with its Undo, stays for five seconds. Then it goes by itself.
  useEffect(() => {
    if (!notice || noticeHeld) return;
    const timer = setTimeout(() => {
      remember(false);
      setNotice(null);
    }, NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice, noticeHeld]);

  // After the size changes, the card the eye was on is kept at its height in the window, and
  // every card in sight glides and grows or shrinks from where it was to where it is now.
  // The same glide closes the cards up when the message of a moved or deleted recipe goes.
  useLayoutEffect(() => {
    const moved = moving.current;
    moving.current = null;
    if (!moved) return;
    const card = (id: string) => document.querySelector<HTMLElement>(`[data-recipe-card="${id}"]`);
    const kept = moved.anchor ? card(moved.anchor) : null;
    if (kept && moved.anchor) {
      const shift = kept.getBoundingClientRect().top - moved.from.get(moved.anchor)!.top;
      window.scrollBy(0, shift);
    }
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timing = { duration: 380, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" };
    for (const item of document.querySelectorAll<HTMLElement>("[data-recipe-card]")) {
      const now = item.getBoundingClientRect();
      if (now.bottom < 0 || now.top > window.innerHeight) continue;
      const was = moved.from.get(item.dataset.recipeCard!);
      if (was && now.width > 0 && now.height > 0) {
        item.animate(
          [
            { transformOrigin: "0 0", transform: `translate(${was.left - now.left}px, ${was.top - now.top}px) scale(${was.width / now.width}, ${was.height / now.height})` },
            { transformOrigin: "0 0", transform: "none" },
          ],
          timing,
        );
      } else {
        // A card that was out of sight before comes in softly.
        item.animate([{ opacity: 0 }, { opacity: 1 }], timing);
      }
    }
  }, [view, notice]);
  // The chosen tags. A card is shown only if it has each of them.
  const [tagFilter, setTagFilter] = useState<string[]>([]);
  // "No tag": only the recipes with no tag at all. It cannot be on together with a tag.
  const [noTag, setNoTag] = useState(false);
  // "Not active": only the recipes that the planner does not use. It can be on together with tags.
  const [notActive, setNotActive] = useState(false);
  // Other recipes only: the one category shown, and the category of the recipe being added.
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  const [newCategory, setNewCategory] = useState("");
  const [error, setError] = useState<string | null>(null);
  const ratings = useRatings();

  useEffect(() => {
    api<Recipe[]>("/api/household/recipes")
      .then(setRecipes)
      .catch((e: Error) => setError(e.message));
  }, []);

  /** Every write returns the fresh list of recipes. */
  async function write(method: "POST" | "PATCH" | "DELETE", id: number | null, body: unknown) {
    setError(null);
    try {
      setRecipes(await api<Recipe[]>(`/api/household/recipes${id === null ? "" : `/${id}`}`, method, body));
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    }
  }

  const everything = recipes ?? [];
  const categories = categoriesOf(everything);
  // This page's own recipes: the ones with a category, or the ones without.
  const all = everything.filter((r) => !!r.category === other);
  const inUse = categories.filter((name) => all.some((r) => sameWords(r.category ?? "", name)));
  const allTags = [...new Set(all.flatMap(tagsOf).map((t) => t.toLowerCase()))].sort();
  // Tags have colours on the Recipes page only.
  const colours = tagColours(other ? [] : allTags);
  const anyNoTag = all.some((r) => tagsOf(r).length === 0);
  const anyNotActive = all.some((r) => !r.active);
  const words = search.trim().toLowerCase();
  const visible = all.filter(
    (r) =>
      (!noTag || tagsOf(r).length === 0) &&
      (!notActive || !r.active) &&
      tagFilter.every((chosen) => tagsOf(r).some((t) => t.toLowerCase() === chosen)) &&
      (!categoryFilter || sameWords(r.category ?? "", categoryFilter)) &&
      (!words || `${r.name}\n${r.tags ?? ""}\n${r.category ?? ""}\n${r.ingredients}`.toLowerCase().includes(words)),
  );
  const filtered = words !== "" || tagFilter.length > 0 || noTag || notActive || categoryFilter !== null;
  const clearFilter = () => {
    setSearch("");
    setTagFilter([]);
    setNoTag(false);
    setNotActive(false);
    setCategoryFilter(null);
  };
  // Under Other recipes the cards stand under the name of their category.
  // A category is closed until it is opened: the page is then a short list of every category.
  // A search or a filter opens them all, because what was looked for must be in sight.
  const groups = (other
    ? inUse.map((name) => ({ name, recipes: visible.filter((r) => sameWords(r.category ?? "", name)) })).filter((g) => g.recipes.length > 0)
    : [{ name: "", recipes: visible }]
  ).map((group) => ({ ...group, open: !other || filtered || openCategories.has(group.name.trim().toLowerCase()) }));
  const allOpen = groups.every((group) => group.open);
  // Other recipes: the categories stand in two columns. Each follows the one above it in its own
  // column, whatever the other column holds. They are shared out by how tall each is when open
  // (its rows of cards, and half a row for its name), so that the two columns are about as long:
  // the tallest first, each to the column that is shorter so far. Inside a column the order of
  // the alphabet is kept.
  const twoColumns = other && groups.length > 1;
  const columnOf = new Map<string, number>();
  if (twoColumns) {
    const inRow = { "1": 1, "3": 2, "5": 3 }[view];
    const tall = (group: (typeof groups)[number]) => Math.ceil(group.recipes.length / inRow) + 0.5;
    const height = [0, 0];
    for (const group of [...groups].sort((a, b) => tall(b) - tall(a))) {
      const to = height[1] < height[0] ? 1 : 0;
      columnOf.set(group.name, to);
      height[to] += tall(group);
    }
  }
  function setOpen(names: string[], open: boolean) {
    const next = new Set(openCategories);
    for (const name of names) {
      if (open) next.add(name.trim().toLowerCase());
      else next.delete(name.trim().toLowerCase());
    }
    setOpenCategories(next);
    try {
      window.localStorage.setItem(OPEN_KEY, JSON.stringify([...next]));
    } catch {
      /* The choice is then kept only until the page is left. */
    }
  }
  const typedCategory = newCategory.trim();
  const pillClass = (on: boolean) =>
    `inline-flex min-h-8 items-center rounded-full px-3 text-body font-semibold pointer-coarse:min-h-11 ${
      on ? "bg-tint text-accent-hover hover:bg-tint-hover" : "bg-fill text-ink-2 hover:bg-fill-hover hover:text-ink"
    }`;

  const opened = openId === null ? undefined : everything.find((r) => r.id === openId);
  // The cards on the page: the ones of a closed category are not.
  const shownCards = groups.flatMap((group) => (group.open ? group.recipes : []));
  const menuRecipe = menu ? all.find((r) => r.id === menu.id) : undefined;
  const openedAt = opened ? shownCards.findIndex((r) => r.id === opened.id) : -1;
  // The line stands where the card was, when one of its two neighbours is on the page.
  const noticeBefore = notice && shownCards.some((r) => r.id === notice.beforeId) ? notice.beforeId : null;
  const noticeAfter = notice && noticeBefore === null && shownCards.some((r) => r.id === notice.afterId) ? notice.afterId : null;
  const lone = notice && noticeBefore === null && noticeAfter === null && (
    <div className={`grid ${VIEW_GRID[view]}`}>
      <NoticeLine notice={notice} onDismiss={dismissNotice} onHold={setNoticeHeld} />
    </div>
  );

  /** The cards on each side of a recipe in its group, read before the recipe leaves the list. */
  function neighbours(recipe: Recipe) {
    const cards = groups.find((group) => group.recipes.some((r) => r.id === recipe.id))?.recipes ?? [];
    const at = cards.findIndex((r) => r.id === recipe.id);
    return { beforeId: cards[at + 1]?.id ?? null, afterId: at > 0 ? cards[at - 1].id : null };
  }

  /** Save of an opened recipe: the boxes that changed and, if a place was chosen in "Move to", the move. Then the sheet closes. */
  async function save(recipe: Recipe, fields: Fields | null, category: string | null | undefined, plate?: PlatePart[] | null) {
    const where = neighbours(recipe);
    const ok = await write("PATCH", recipe.id, { ...(fields ? toBody(fields) : {}), ...(category === undefined ? {} : { category }), ...(plate === undefined ? {} : { plate }) });
    if (!ok) return false;
    // A recipe reached with an arrow stays open after a save, so the next one is one press away.
    if (category !== undefined || cameBy === null) setOpenId(null);
    if (category === undefined) return true;
    const name = fields?.name.trim() || recipe.name;
    const back = recipe.category ?? null;
    setNotice({
      ...where,
      ...(category === null
        ? { text: `"${name}" is on the Recipes page again.`, link: { href: "/recipes", label: "Open Recipes" } }
        : other
          ? { text: `"${name}" is now under ${category}.` }
          : { text: `"${name}" is now under ${category}. ${isAccompaniment({ category }) ? "The planner no longer plans it as a meal, but can add it to one." : "The planner no longer uses it."}`, link: { href: "/other-recipes", label: "Open Other recipes" } }),
      undo: async () => {
        if (await write("PATCH", recipe.id, { category: back })) dismissNotice();
      },
    });
    return true;
  }

  /** Where the line of several recipes stands: the place of the first of them on the page. */
  function neighboursOfMany(chosen: Recipe[]) {
    const ids = new Set(chosen.map((r) => r.id));
    for (const group of groups) {
      const at = group.recipes.findIndex((r) => ids.has(r.id));
      if (at < 0) continue;
      return { beforeId: group.recipes.slice(at + 1).find((r) => !ids.has(r.id))?.id ?? null, afterId: at > 0 ? group.recipes[at - 1].id : null };
    }
    return { beforeId: null, afterId: null };
  }

  /** One write for each recipe. Returns the recipes that were written; the first error stops it. */
  async function writeEach(chosen: Recipe[], method: "PATCH" | "DELETE", body: (recipe: Recipe) => unknown) {
    setError(null);
    setBusy(true);
    const done: Recipe[] = [];
    let list: Recipe[] | null = null;
    try {
      for (const recipe of chosen) {
        list = await api<Recipe[]>(`/api/household/recipes/${recipe.id}`, method, body(recipe));
        done.push(recipe);
      }
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
    if (list) {
      remember(false);
      setRecipes(list);
    }
    return done;
  }

  const ticked = all.filter((r) => selected?.has(r.id));
  const named = (list: Recipe[]) => (list.length === 1 ? `"${list[0].name}" is` : `${list.length} recipes are`);

  async function moveSelected(category: string | null) {
    const chosen = ticked.filter((r) => !sameWords(r.category ?? "", category ?? ""));
    if (chosen.length === 0) return setSelected(null);
    const where = neighboursOfMany(chosen);
    const done = await writeEach(chosen, "PATCH", () => ({ category }));
    if (done.length === 0) return;
    setSelected(null);
    setNotice({
      ...where,
      ...(category === null
        ? { text: `${named(done)} on the Recipes page again.`, link: { href: "/recipes", label: "Open Recipes" } }
        : other
          ? { text: `${named(done)} now under ${category}.` }
          : { text: `${named(done)} now under ${category}.`, link: { href: "/other-recipes", label: "Open Other recipes" } }),
      // Each recipe goes back to the place it had.
      undo: async () => {
        const back = await writeEach(done, "PATCH", (recipe) => ({ category: recipe.category ?? null }));
        if (back.length === done.length) dismissNotice();
      },
    });
  }

  async function removeSelected() {
    if (ticked.length === 0) return;
    const what = ticked.length === 1 ? `"${ticked[0].name}"? Its file is` : `${ticked.length} recipes? Their files are`;
    if (!window.confirm(`Delete ${what} removed for good. This cannot be undone.`)) return;
    const where = neighboursOfMany(ticked);
    const done = await writeEach(ticked, "DELETE", () => undefined);
    if (done.length === 0) return;
    setSelected(null);
    setNotice({ ...where, text: `${named(done)} deleted.` });
  }

  async function remove(recipe: Recipe) {
    const where = neighbours(recipe);
    if (!(await write("DELETE", recipe.id, undefined))) return;
    setOpenId(null);
    setNotice({ ...where, text: `"${recipe.name}" is deleted.` });
  }

  return (
    <TagColours value={colours}>
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className={pageTitle}>{other ? "Other recipes" : "Recipes"}</h1>
          {/* Other recipes has no line under its title. */}
          {recipes !== null && !other && <p className={helpText}>{`${count(all.length, "recipe", "recipes")}, ${all.filter((r) => r.active).length} active.`}</p>}
        </div>
        {recipes !== null && (
          <button type="button" className={btn} onClick={() => setAdding(true)} aria-haspopup="dialog">New recipe</button>
        )}
      </div>
      <ErrorBox message={error ?? ratings.error} />
      {recipes === null && !error && <p className={helpText}>Loading…</p>}

      {recipes !== null && adding && (
        <NewRecipeSheet onClose={() => setAdding(false)}>
          <div className="space-y-1">
            <p className={eyebrow}>{other ? "Other recipes" : "Lunch and dinner"}</p>
            <h2 className={pageTitle}>New recipe</h2>
          </div>
          <form className="space-y-6"
            onSubmit={async (e) => {
              e.preventDefault();
              // With the recipes of a PDF in the sheet, each has its own button: Enter in a box adds nothing.
              if (found !== null) return;
              const category = other ? (categories.find((name) => sameWords(name, typedCategory)) ?? typedCategory) : null;
              if (await write("POST", null, { ...toBody(newRecipe), category })) {
                // The new recipe is in sight: its category is opened.
                if (category) setOpen([category], true);
                if (newStars !== null) ratings.rate(newRecipe.name.trim(), newStars);
                setNewStars(null);
                setNewRecipe(EMPTY);
                setNewCategory("");
                setNotice(null);
                setAdding(false);
              }
            }}>
            <ImportFromLink
              onRecipe={(fields) => {
                setFound(null);
                setNewRecipe(fields);
              }}
              onRecipes={(list) => setFound(list.map((fields) => ({ key: (foundKey.current += 1), fields })))} />
            {other && (
              <label className="flex flex-wrap items-center gap-x-4 gap-y-1 text-meal font-semibold text-ink">
                Category
                {/* Choose one from the list, or type a new one. The word and the box are 16px apart. */}
                <input className={`${input} font-normal sm:max-w-xs`} list="recipe-categories" maxLength={40}
                  value={newCategory} onChange={(e) => setNewCategory(e.target.value)} />
                <datalist id="recipe-categories">
                  {categories.map((name) => <option key={name} value={name} />)}
                </datalist>
              </label>
            )}
            {found === null ? (
              <>
                <RecipeFields value={newRecipe} onChange={setNewRecipe} idPrefix="new-recipe" tags={!other} />
                <div className="space-y-2 border-t border-separator pt-5">
                  <span className={`${subTitle} block`}>Rating</span>
                  <Stars name="New recipe" value={newStars} onChange={setNewStars} />
                </div>
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button type="button" className={btnQuiet} onClick={() => setAdding(false)}>Close</button>
                  <button className={btn} disabled={!newRecipe.name.trim() || (other && !typedCategory)}>Add recipe</button>
                </div>
              </>
            ) : (
              <>
                {/* Each recipe of the PDF: its own boxes and its own buttons. The sheet scrolls. */}
                {found.map((item, index) => {
                  // The recipe leaves the list when it is added or removed. The last one gives the one form back.
                  const drop = () => setFound((list) => {
                    const rest = (list ?? []).filter((other) => other.key !== item.key);
                    return rest.length > 0 ? rest : null;
                  });
                  return (
                    <section key={item.key} aria-label={`Recipe ${index + 1} of ${found.length}`} className="space-y-6 border-t border-separator pt-5">
                      <p className={eyebrow}>Recipe {index + 1} of {found.length}</p>
                      <RecipeFields idPrefix={`found-${item.key}`} tags={!other} value={item.fields}
                        onChange={(fields) => setFound((list) => (list ?? []).map((other) => (other.key === item.key ? { ...other, fields } : other)))} />
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <button type="button" className={btnQuiet} onClick={drop}>Remove</button>
                        <button type="button" className={btn} disabled={!item.fields.name.trim() || (other && !typedCategory)}
                          onClick={async () => {
                            const category = other ? (categories.find((name) => sameWords(name, typedCategory)) ?? typedCategory) : null;
                            if (!(await write("POST", null, { ...toBody(item.fields), category }))) return;
                            if (category) setOpen([category], true);
                            setNotice(null);
                            drop();
                            if (found.length === 1) setAdding(false);
                          }}>Add recipe</button>
                      </div>
                    </section>
                  );
                })}
                <div className="flex justify-end border-t border-separator pt-5">
                  <button type="button" className={btnQuiet} onClick={() => setAdding(false)}>Close</button>
                </div>
              </>
            )}
          </form>
        </NewRecipeSheet>
      )}

      {menuRecipe && menu && (
        <CardMenu key={`${menu.id}-${menu.x}-${menu.y}`} x={menu.x} y={menu.y} recipe={menuRecipe} other={other} categories={categories}
          onClose={() => setMenu(null)}
          onOpen={() => {
            setNotice(null);
            setCameBy(null);
            setOpenId(menuRecipe.id);
          }}
          onSelect={() => {
            setNotice(null);
            setSelected(new Set([menuRecipe.id]));
          }}
          onMove={(category) => void save(menuRecipe, null, category)}
          onDelete={() => {
            if (window.confirm(`Delete "${menuRecipe.name}"? Its file is removed for good. This cannot be undone.${other ? "" : " To stop the planner using it, clear Active instead."}`)) void remove(menuRecipe);
          }} />
      )}

      {opened && (
        <RecipeEditor key={opened.id} recipe={opened} ratings={ratings} other={other} categories={categories}
          onSave={(fields, category, plate) => save(opened, fields, category, plate)}
          onActive={(active) => write("PATCH", opened.id, { active })}
          onDelete={() => remove(opened)}
          onClose={() => setOpenId(null)}
          position={openedAt < 0 ? "" : `${openedAt + 1} of ${shownCards.length}`} cameBy={cameBy}
          onPrevious={openedAt > 0 ? () => { setCameBy("previous"); setOpenId(shownCards[openedAt - 1].id); } : undefined}
          onNext={openedAt >= 0 && openedAt < shownCards.length - 1 ? () => { setCameBy("next"); setOpenId(shownCards[openedAt + 1].id); } : undefined} />
      )}

      {all.length === 0 && lone}

      {recipes !== null && all.length === 0 && !adding && (
        <section className={`${card} space-y-3 py-10 text-center sm:py-12`}>
          <h2 className={recipeName}>{other ? "Nothing here yet" : "No recipes yet"}</h2>
          <p className={`${helpText} mx-auto max-w-md`}>
            {other
              ? "Desserts, cocktails, bread, snacks and anything else that is not a lunch or a dinner. Add one here, or open a recipe on the Recipes page and press Move to."
              : "The planner invents every dish until you add some. Start with the ones you already love to cook."}
          </p>
          <button type="button" className={btnTinted} onClick={() => setAdding(true)}>{other ? "Add a recipe" : "Add your first recipe"}</button>
        </section>
      )}

      {all.length > 0 && (
        <div className="space-y-6">
          {/* The search and the filters are the controls of this page: one glass bar that stays at
              the top of the window from 768px, with the cards going under it. Its words are one
              colour. The only colours on it are the dots of the tags and the one chosen filter. */}
          <div className="z-20 space-y-3 rounded-card border border-separator p-3 glass md:sticky md:top-2">
            <div className="flex items-center gap-3">
              <input type="search" aria-label="Search recipes" className={`${input} min-w-0 flex-1`} placeholder={other ? "Search by name or ingredient" : "Search by name, tag or ingredient"}
                value={search} onChange={(e) => setSearch(e.target.value)} />
              <button type="button" className={selecting ? btnTinted : btnQuiet} aria-pressed={selecting} disabled={busy}
                onClick={() => {
                  setNotice(null);
                  setSelected(selecting ? null : new Set());
                }}>
                {selecting ? "Done" : "Select"}
              </button>
              <ViewPicker value={view} onChange={changeView} />
            </div>
            {other && inUse.length > 1 && (
              <div className="flex flex-wrap gap-2" role="group" aria-label="Show one category">
                {inUse.map((name) => {
                  const on = categoryFilter !== null && sameWords(categoryFilter, name);
                  return (
                    <button key={name} type="button" aria-pressed={on} onClick={() => setCategoryFilter(on ? null : name)} className={pillClass(on)}>
                      {on && <span aria-hidden className="mr-1">✓</span>}
                      {name}
                    </button>
                  );
                })}
              </div>
            )}
            {!other && (allTags.length > 0 || anyNotActive) && (
              <div className="flex flex-wrap gap-2" role="group" aria-label="Show the recipes that have each chosen tag">
                {/* "No tag" and "Not active" are not tags: more space after the pair sets it apart
                    from the tags, and each has a ring where a tag has its colour. */}
                {(anyNoTag || anyNotActive) && (
                  <span className="mr-4 flex flex-wrap gap-2">
                    {anyNoTag && (
                      <button type="button" aria-pressed={noTag} className={pillClass(noTag)}
                        onClick={() => {
                          setNoTag(!noTag);
                          setTagFilter([]);
                        }}>
                        {noTag && <span aria-hidden className="mr-1">✓</span>}
                        <span aria-hidden className="mr-1.5 inline-block h-3 w-3 rounded-full border-[1.5px] border-current" />
                        No tag
                      </button>
                    )}
                    {anyNotActive && (
                      <button type="button" aria-pressed={notActive} className={pillClass(notActive)} onClick={() => setNotActive(!notActive)}>
                        {notActive && <span aria-hidden className="mr-1">✓</span>}
                        <svg aria-hidden viewBox="0 0 12 12" className="mr-1.5 h-3 w-3" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round">
                          <circle cx="6" cy="6" r="5.25" />
                          <path d="M2.3 9.7 9.7 2.3" />
                        </svg>
                        Not active
                      </button>
                    )}
                  </span>
                )}
                {allTags.map((t) => {
                  const on = tagFilter.includes(t);
                  return (
                    <button key={t} type="button" aria-pressed={on} className={pillClass(on)}
                      onClick={() => {
                        setNoTag(false);
                        setTagFilter(on ? tagFilter.filter((x) => x !== t) : [...tagFilter, t]);
                      }}>
                      {on && <span aria-hidden className="mr-1">✓</span>}
                      <span className="mr-1.5 inline-flex"><TagDot tag={t} large /></span>
                      {t}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {visible.length === 0 && (
            <p className={helpText}>
              No recipes match.{" "}
              <button type="button" className={textLink} onClick={clearFilter}>Show all recipes</button>
            </p>
          )}

          {/* No card stands beside the place any more: the line stands by itself, in a cell of the grid. */}
          {lone}

          {other && !filtered && groups.length > 1 && (
            // No negative margin here: it put the categories over the lower part of this button, and they took its presses.
            <div className="mb-1 flex justify-end">
              <button type="button" className={`${textLink} -mr-2 inline-flex min-h-9 items-center rounded-control px-2 hover:bg-fill pointer-coarse:min-h-11`} onClick={() => setOpen(groups.map((group) => group.name), !allOpen)}>
                {allOpen ? "Close all categories" : "Open all categories"}
              </button>
            </div>
          )}

          <div className={twoColumns ? "grid items-start gap-x-8 md:grid-cols-2" : undefined}>
          {(twoColumns ? [0, 1].map((to) => groups.filter((group) => columnOf.get(group.name) === to)) : [groups]).map((column, n) => (
           <div key={n} className="min-w-0">
           {column.map((group) => (
            <section key={group.name} className={group.open ? "mb-6 space-y-3" : "mb-1"} aria-label={group.name || undefined}>
              {/* The name of a category opens and closes it. While a search or a filter is on, all are open. */}
              {group.name && (
                <h2>
                  <button type="button" aria-expanded={group.open} disabled={filtered}
                    className={`-ml-2 inline-flex min-h-9 items-center gap-2 rounded-control px-2 ${sectionTitle} hover:bg-fill disabled:hover:bg-transparent pointer-coarse:min-h-11`}
                    onClick={() => setOpen([group.name], !group.open)}>
                    {!filtered && <span aria-hidden className={`inline-block text-ink-2 motion-safe:transition-transform ${group.open ? "rotate-90" : ""}`}>›</span>}
                    {group.name}
                    <span className={`${caption} font-normal tabular-nums`}>{group.recipes.length}</span>
                  </button>
                </h2>
              )}
              <div className={group.open ? `grid ${twoColumns ? VIEW_GRID_HALF[view] : VIEW_GRID[view]}` : "hidden"}>
                {group.open && group.recipes.map((r) => (
                  <Fragment key={r.id}>
                    {notice && noticeBefore === r.id && <NoticeLine notice={notice} onDismiss={dismissNotice} onHold={setNoticeHeld} />}
                    <RecipeCard recipe={r} ratings={ratings} other={other} view={view}
                      picked={selected ? selected.has(r.id) : undefined}
                      onHold={() => {
                        setNotice(null);
                        setSelected(new Set([r.id]));
                      }}
                      onMenu={(x, y) => setMenu({ id: r.id, x, y })}
                      onPick={() => {
                        const next = new Set(selected);
                        if (!next.delete(r.id)) next.add(r.id);
                        setSelected(next);
                      }}
                      onOpen={() => {
                        setNotice(null);
                        setCameBy(null);
                        setOpenId(r.id);
                      }} />
                    {notice && noticeAfter === r.id && <NoticeLine notice={notice} onDismiss={dismissNotice} onHold={setNoticeHeld} />}
                  </Fragment>
                ))}
              </div>
            </section>
           ))}
           </div>
          ))}
          </div>

          {selecting && (
            <SelectionBar count={ticked.length} allTicked={shownCards.length > 0 && shownCards.every((r) => selected.has(r.id))}
              other={other} categories={categories} busy={busy}
              onAll={(on) => {
                const next = new Set(selected);
                for (const r of shownCards) if (on) next.add(r.id); else next.delete(r.id);
                setSelected(next);
              }}
              onDone={() => setSelected(null)}
              onMove={moveSelected} onDelete={removeSelected} />
          )}
        </div>
      )}
    </div>
    </TagColours>
  );
}
