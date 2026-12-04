"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import type { Recipe } from "@/lib/types";
import type { SuggestKind, SuggestedRecipe } from "@/lib/suggest";
import { scaleIngredients } from "@/lib/scale";
import { useRatings } from "@/components/ratings";
import { Badge, CopyButton, DishStars, ErrorBox, type Ratings, Segmented, Stepper, btn, btnTinted, caption, card, eyebrow, originCard, helpText, input, pageTitle, tag } from "@/components/ui";

// Three recipes for whatever you feel like. Nothing here touches a week's plan;
// a recipe is only kept if you press Save, which adds it to the recipe list.

const recipeName = "font-heading text-xl font-semibold text-ink";
const linesOf = (text: string) => text.split("\n").map((l) => l.trim()).filter(Boolean);
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/** A request without its extra spaces and capitals, to tell whether the words were changed. */
const wording = (text: string) => text.replace(/\s+/g, " ").trim().toLowerCase();
const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** A recipe as plain text: the title, the ingredients and the steps. Tags and serves are left out. */
function recipeAsText(recipe: SuggestedRecipe): string {
  return `${recipe.name}\n\nIngredients\n${recipe.ingredients}\n\nRecipe\n${recipe.recipe}\n`;
}

/** One suggested recipe, written out in full, with its Copy and Save buttons. */
function SuggestionCard({ recipe: written, origin, ratings, saved, saving, onSave, onRemove }: {
  recipe: SuggestedRecipe;
  /** Something made before (asked for under "Old recipes"), or a new recipe. */
  origin: "previous" | "new";
  ratings: Ratings;
  saved: boolean;
  saving: boolean;
  onSave: (recipe: SuggestedRecipe) => void;
  /** Takes the card off the page. Nothing is written anywhere. */
  onRemove: () => void;
}) {
  // How many to cook for. The ingredients follow it, and so do Copy and Save.
  const [serves, setServes] = useState(written.serves);
  const recipe: SuggestedRecipe =
    serves === null ? written : { ...written, serves, ingredients: scaleIngredients(written.ingredients, written.serves, serves) };
  const ingredients = linesOf(recipe.ingredients);
  // The steps are stored numbered ("1. …"); the list below numbers them itself.
  const steps = linesOf(recipe.recipe).map((step) => step.replace(/^\d+\.\s*/, ""));
  const tags = recipe.tags.split(",").map((t) => t.trim()).filter(Boolean);
  const facts = [count(ingredients.length, "ingredient", "ingredients"), count(steps.length, "step", "steps")];
  return (
    <article className={`${card} ${originCard[origin]} space-y-4`}>
      <span className="sr-only">{origin === "previous" ? "Old recipe" : "New recipe"}</span>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="min-w-0 space-y-1.5">
          <h2 className={recipeName}>{recipe.name}</h2>
          <DishStars text={recipe.name} ratings={ratings} />
          <p className={caption}>{facts.join(" · ")}</p>
          {tags.length > 0 && (
            <p className="flex flex-wrap gap-1.5">
              {tags.map((t) => <span key={t} className={tag}>{t}</span>)}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <CopyButton text={recipeAsText(recipe)} />
          {saved ? (
            <Badge tone="accepted">In your recipes</Badge>
          ) : (
            <button type="button" className={btnTinted} onClick={() => onSave(recipe)} disabled={saving} aria-label={`Save ${recipe.name}`}>
              {saving ? "Saving…" : "Save"}
            </button>
          )}
          <button type="button" aria-label={`Remove ${recipe.name} from this page`} onClick={onRemove}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xl text-ink-2 hover:bg-fill hover:text-danger active:bg-fill-press pointer-coarse:h-11 pointer-coarse:w-11">
            <span aria-hidden>×</span>
          </button>
        </div>
      </div>
      <div className="grid gap-x-8 gap-y-4 border-t border-separator pt-4 md:grid-cols-[2fr_3fr]">
        <div className="space-y-2">
          <h3 className={eyebrow}>Ingredients</h3>
          {serves !== null && <Stepper label="Serves" value={serves} onChange={setServes} />}
          <ul className="space-y-1 text-body text-ink">
            {ingredients.map((line) => <li key={line}>{line}</li>)}
          </ul>
        </div>
        <div className="space-y-1.5">
          <h3 className={eyebrow}>Recipe</h3>
          <ol className="list-decimal space-y-1.5 pl-5 text-body text-ink marker:text-ink-2">
            {steps.map((step) => <li key={step}>{step}</li>)}
          </ol>
        </div>
      </div>
    </article>
  );
}

export default function FindRecipePage() {
  const [request, setRequest] = useState("");
  // Old: dishes made before. New: dishes not made before.
  const [kind, setKind] = useState<SuggestKind>("new");
  const [askedKind, setAskedKind] = useState<SuggestKind>("new");
  const [recipes, setRecipes] = useState<SuggestedRecipe[] | null>(null);
  // What the recipes on the page were asked for, and every name shown for it (also the ones removed with ×).
  const [askedFor, setAskedFor] = useState<string | null>(null);
  const [shown, setShown] = useState<string[]>([]);
  // Names already in the recipe list, so a recipe cannot be saved twice.
  const [known, setKnown] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ratings = useRatings();

  useEffect(() => {
    api<Recipe[]>("/api/household/recipes")
      .then((list) => setKnown(list.map((r) => r.name)))
      .catch(() => {
        /* the list only stops double saving; the page works without it */
      });
  }, []);

  // "Find three more" only while the box still says what the recipes were asked for.
  const sameRequest = askedFor !== null && wording(request) === askedFor && kind === askedKind;

  async function find() {
    if (!request.trim() || busy) return;
    // The same words again means "three more": the new ones are added under the ones
    // already there. Different words start again from an empty page.
    const more = sameRequest;
    setError(null);
    setBusy(true);
    try {
      const result = await api<{ recipes: SuggestedRecipe[] }>("/api/recipes/suggest", "POST", {
        request,
        kind,
        avoid: more ? shown : [],
      });
      const kept = more ? (recipes ?? []) : [];
      const fresh = result.recipes.filter((r) => !kept.some((k) => sameName(k.name, r.name)));
      setRecipes([...kept, ...fresh]);
      setShown([...(more ? shown : []), ...fresh.map((r) => r.name)]);
      setAskedFor(wording(request));
      setAskedKind(kind);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function save(recipe: SuggestedRecipe) {
    setError(null);
    setSaving(recipe.name);
    try {
      const list = await api<Recipe[]>("/api/household/recipes", "POST", recipe);
      setKnown(list.map((r) => r.name));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(null);
    }
  }

  return (
    <div className="space-y-6">
      <h1 className={pageTitle}>Find a recipe</h1>

      <form
        className={`${card} space-y-3`}
        onSubmit={(e) => {
          e.preventDefault();
          find();
        }}
      >
        <label htmlFor="feel-like" className="block text-meal font-semibold text-ink">What do you feel like?</label>
        <textarea
          id="feel-like"
          className={input}
          rows={2}
          maxLength={500}
          placeholder="e.g. something warm with chickpeas"
          value={request}
          disabled={busy}
          onChange={(e) => setRequest(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              find();
            }
          }}
        />
        <div className="sm:max-w-sm">
          <Segmented label="Which recipes" value={kind} onChange={setKind} disabled={busy}
            options={[{ value: "old", label: "Old recipes" }, { value: "new", label: "New recipes" }]} />
        </div>
        <button className={btn} disabled={busy || !request.trim()}>
          {busy ? "Finding…" : sameRequest ? "Find three more" : "Find recipes"}
        </button>
      </form>

      <ErrorBox message={error ?? ratings.error} />
      {busy && <p role="status" className={helpText}>{kind === "old" ? "Looking through what you have made before." : "Writing three new recipes."} This can take a minute.</p>}

      {recipes?.map((recipe) => (
        <SuggestionCard
          key={recipe.name}
          recipe={recipe}
          origin={askedKind === "old" ? "previous" : "new"}
          ratings={ratings}
          saved={known.some((name) => sameName(name, recipe.name))}
          saving={saving === recipe.name}
          onSave={save}
          onRemove={() => setRecipes((current) => (current ?? []).filter((r) => r.name !== recipe.name))}
        />
      ))}
    </div>
  );
}
