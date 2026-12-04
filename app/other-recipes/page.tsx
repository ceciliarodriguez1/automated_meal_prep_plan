import { RecipesView } from "@/components/recipes-view";

/** Recipes that are not a lunch or a dinner, each under its category. Never planned as a meal; the sides, dips and sauces may be added to one. */
export default function OtherRecipesPage() {
  return <RecipesView other />;
}
