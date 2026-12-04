"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "@/lib/client";
import { ratedAs, ratingKey } from "@/lib/rating-key";
import type { Recipe } from "@/lib/types";
import type { Ratings } from "@/components/ui";

/**
 * The star ratings, for any page that names dishes. A meal made from one of the
 * household's recipes is rated as that recipe, so its stars are the same wherever
 * it appears. Changing a rating shows at once and is then saved; if saving fails
 * the page goes back to what is stored.
 */
export function useRatings(): Ratings & { error: string | null } {
  const [stored, setStored] = useState<Record<string, number>>({});
  const [recipes, setRecipes] = useState<Pick<Recipe, "name">[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<Record<string, number>>("/api/ratings").then(setStored).catch((e: Error) => setError(e.message));
    api<Recipe[]>("/api/household/recipes")
      .then(setRecipes)
      .catch(() => {
        /* without the recipe list a meal is simply rated under its own line */
      });
  }, []);

  const starsFor = useCallback((text: string) => stored[ratingKey(ratedAs(text, recipes))] ?? null, [stored, recipes]);

  const rate = useCallback(
    (text: string, stars: number | null) => {
      const name = ratedAs(text, recipes);
      const key = ratingKey(name);
      if (!key) return;
      setError(null);
      setStored((current) => {
        const next = { ...current };
        if (stars !== null) next[key] = stars;
        else delete next[key];
        return next;
      });
      api<Record<string, number>>("/api/ratings", "PUT", { name, stars })
        .then(setStored)
        .catch((e: Error) => {
          setError(e.message);
          api<Record<string, number>>("/api/ratings").then(setStored).catch(() => {});
        });
    },
    [recipes],
  );

  return useMemo(() => ({ starsFor, rate, error }), [starsFor, rate, error]);
}
