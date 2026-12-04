import { knownDishes, knownIngredients } from "@/lib/dishes";
import { handle } from "@/lib/http";

export const dynamic = "force-dynamic";

// GET /api/dishes  ->  { dishes: [...], ingredients: [...] }
// dishes: every dish known by name, from the history files, the recipes, every plan, the favourites and the ratings.
// ingredients: a general list of cooking ingredients, plus those in the household's recipes and earlier dislikes.
// Both are used to suggest a favourite or a dislike as it is typed.
export async function GET() {
  return handle(() => ({ dishes: knownDishes(), ingredients: knownIngredients() }));
}
