import { loadHistory, uniqueRecipes } from "@/lib/history";
import { handle } from "@/lib/http";

export const dynamic = "force-dynamic";

// GET /api/history/dishes  ->  every distinct dish in the two past-meals files, A to Z
export async function GET() {
  return handle(() => {
    const { lunch, dinner } = uniqueRecipes(loadHistory());
    const seen = new Set<string>();
    const dishes = [...lunch, ...dinner].filter((dish) => {
      const key = dish.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    return { dishes: dishes.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" })) };
  });
}
