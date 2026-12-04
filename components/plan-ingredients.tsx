"use client";

import { useState } from "react";
import { ingredientLine, planDishes, recipesWithIngredients, type PlanDish } from "@/lib/plan-dishes";
import { scaleIngredients } from "@/lib/scale";
import { accompanimentsIn } from "@/lib/recipe-match";
import { slotLabel, type Person, type Plan, type Recipe, type SolvedDish } from "@/lib/types";
import { CopyButton, Stepper, caption, card, helpText, sectionTitle, subTitle } from "@/components/ui";

const linesOf = (text: string) => text.split("\n").map((line) => line.trim()).filter(Boolean);

/** The steps of a recipe, folded away behind the word "Recipe" (or behind the recipe's name, when a dish has two). */
function Steps({ steps, name = "Recipe" }: { steps: string; name?: string }) {
  return (
    <details className="group">
      <summary className="inline-flex min-h-7 cursor-pointer list-none items-center gap-1.5 rounded-tag text-body font-semibold text-ink-2 hover:text-ink pointer-coarse:min-h-11 [&::-webkit-details-marker]:hidden">
        <span aria-hidden className="transition-transform group-open:rotate-90 motion-reduce:transition-none">▸</span>
        {name}
      </summary>
      <p className="mt-1.5 whitespace-pre-line text-body text-ink">{steps}</p>
    </details>
  );
}

/** "About 610 kcal and 19 g of fat a portion", for a dish the solver worked on. */
const figures = (solved: SolvedDish) => `About ${solved.kcal} kcal and ${solved.fat} g of fat a portion`;

/**
 * One dish of a plan made with the solver: the amounts the solver chose, and the energy and
 * fat of a portion. The stepper cooks for more or fewer people; a portion stays the same.
 */
function SolvedRow({ dish, solved }: { dish: PlanDish; solved: SolvedDish }) {
  const [serves, setServes] = useState(solved.portions);
  // A dish that joins two recipes has the steps of each, under the recipe's name.
  const methods = dish.recipes.filter((recipe) => recipe.recipe.trim() !== "");
  return (
    <li className="grid gap-x-8 gap-y-3 py-5 first:pt-0 last:pb-0 md:grid-cols-[2fr_3fr]">
      <div className="space-y-2">
        <h3 className={subTitle}>{dish.text}</h3>
        <p className={caption}>{dish.slots.map(slotLabel).join(", ")}</p>
        <p className={caption}>
          {figures(solved)}
          {!solved.onTarget && ". Outside this week's target."}
        </p>
        <Stepper label="Serves" value={serves} onChange={setServes} />
      </div>
      <div className="space-y-3">
        <ul className="gap-x-8 text-body text-ink sm:columns-2">
          {solved.ingredients.map((item, i) => (
            <li key={`${i}-${item.name}`} className="break-inside-avoid py-0.5">{ingredientLine(item, serves / solved.portions)}</li>
          ))}
        </ul>
        {!solved.recipe && <p className={caption}>A temporary ingredient list: this dish is not in your recipes.</p>}
        {solved.labelled && <p className={caption}>The energy and fat are from the nutrition values in your recipe.</p>}
        {methods.map((recipe) => (
          <Steps key={recipe.id} steps={recipe.recipe.trim()} name={dish.recipes.length > 1 ? recipe.name : undefined} />
        ))}
      </div>
    </li>
  );
}

/**
 * One dish: its name and meals on the left, what goes in it on the right. A dish that joins two
 * recipes has one row for each, under the recipe's own name (`title`).
 */
function DishRow({ dish, recipe, note, title = dish.text }: { dish: PlanDish; recipe: Recipe; note?: string; title?: string }) {
  // How many to cook for. Starts at the portions the week needs; a recipe that does not say how many it serves is shown as written.
  const [serves, setServes] = useState(dish.serves);
  const scales = recipe.serves !== null;
  const lines = linesOf(scales ? scaleIngredients(recipe.ingredients, recipe.serves, serves) : recipe.ingredients);
  const steps = recipe.recipe.trim();
  return (
    <li className="grid gap-x-8 gap-y-3 py-5 first:pt-0 last:pb-0 md:grid-cols-[2fr_3fr]">
      <div className="space-y-2">
        <h3 className={subTitle}>{title}</h3>
        <p className={caption}>{dish.slots.map(slotLabel).join(", ")}</p>
        {note && <p className={caption}>{note}</p>}
        {scales && <Stepper label="Serves" value={serves} onChange={setServes} />}
      </div>
      <div className="space-y-3">
        <ul className="gap-x-8 text-body text-ink sm:columns-2">
          {lines.map((line, i) => <li key={`${i}-${line}`} className="break-inside-avoid py-0.5">{line}</li>)}
        </ul>
        {steps && <Steps steps={steps} />}
      </div>
    </li>
  );
}

/**
 * The ingredients of the dishes in the plan, each beside its dish, with the steps behind "Recipe".
 *
 * Without the solver: only the dishes that are the household's own recipes, as written in the
 * recipe. A dish whose ingredients are not known is not listed, and nothing is written by the planner.
 *
 * In a plan made with the solver: every dish the solver worked on, with the amounts it chose and
 * the energy and fat of a portion. A dish that was changed afterwards has no figures any more and
 * is shown as above. With nothing to list, the card is not shown at all.
 */
export function PlanIngredients({ plan, people, recipes, sides = [] }: { plan: Plan; people: Person[]; recipes: Recipe[]; sides?: Recipe[] }) {
  const nutrition = plan.attendance.nutrition;
  const dishes = planDishes(plan, people, recipes);
  // The household's sides, dips and sauces named in a meal line, each once, with every meal they go with.
  const sideRows = new Map<number, PlanDish>();
  for (const dish of dishes) {
    for (const side of accompanimentsIn(dish.text, sides)) {
      if (!side.ingredients.trim()) continue;
      const row = sideRows.get(side.id) ?? { text: side.name, slots: [], serves: 0, recipes: [side] };
      sideRows.set(side.id, { ...row, slots: [...row.slots, ...dish.slots], serves: row.serves + dish.serves });
    }
  }
  const extras = [...sideRows.values()];
  const rows = dishes
    .map((dish) => ({ dish, solved: nutrition?.dishes.find((solved) => solved.text === dish.text) }))
    // Without the solver's figures, one row for each recipe of the dish that says what goes in it.
    .flatMap(({ dish, solved }): Array<{ dish: PlanDish; solved: SolvedDish | undefined; recipe: Recipe | null; title: string }> =>
      solved
        ? [{ dish, solved, recipe: null, title: dish.text }]
        : recipesWithIngredients(dish).map((recipe) => ({ dish, solved, recipe, title: dish.recipes.length > 1 ? recipe.name : dish.text })),
    );
  if (rows.length === 0 && extras.length === 0 && !nutrition?.note) return null;
  const anySolved = rows.some(({ solved }) => solved !== undefined);
  // As plain text, for the portions the week needs.
  const text = rows
    .map(({ dish, solved, recipe, title }) =>
      solved
        ? `${dish.text}\n${figures(solved)}\n${solved.ingredients.map((item) => ingredientLine(item)).join("\n")}`
        : `${title}\n${scaleIngredients(recipe!.ingredients, recipe!.serves, dish.serves)}`,
    )
    .concat(extras.map((side) => `${side.text}\n${scaleIngredients(side.recipes[0].ingredients, side.recipes[0].serves, side.serves)}`))
    .join("\n\n");
  return (
    <section className={`${card} space-y-5`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-3">
        <h2 className={sectionTitle}>Ingredients</h2>
        {rows.length + extras.length > 0 && <div className="ml-auto"><CopyButton text={text} /></div>}
      </div>
      {nutrition && anySolved && (
        <p className={helpText}>
          Solver: a portion aims for about {nutrition.target.kcal} kcal, with at most {nutrition.target.fat} g of fat. The amounts are set to that. Every figure is an estimate.
        </p>
      )}
      {nutrition?.note && <p className={helpText}>{nutrition.note}</p>}
      {rows.length + extras.length > 0 && (
        <ul className="divide-y divide-separator">
          {/* The key holds the portions, so the stepper starts again when who is home changes. */}
          {rows.map(({ dish, solved, recipe, title }) =>
            solved ? (
              <SolvedRow key={`${dish.text}|solved`} dish={dish} solved={solved} />
            ) : (
              <DishRow key={`${dish.text}|${recipe!.id}|${dish.serves}`} dish={dish} recipe={recipe!} title={title} />
            ),
          )}
          {extras.map((side) => (
            <DishRow key={`side|${side.text}|${side.serves}`} dish={side} recipe={side.recipes[0]} note="A side, dip or sauce from your Other recipes. The solver does not count it." />
          ))}
        </ul>
      )}
    </section>
  );
}
