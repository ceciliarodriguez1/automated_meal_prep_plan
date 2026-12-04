import { handle } from "@/lib/http";
import { suggestRecipes } from "@/lib/suggest";

export const maxDuration = 300;

// POST /api/recipes/suggest  { request: "something warm with chickpeas", avoid?: ["names already shown"], kind?: "old" | "new" }
// "old": only dishes the household has made before. "new" (when left out): only dishes it has not.
// Returns three recipes. Nothing is saved and no plan is touched.
export async function POST(req: Request) {
  return handle(async () => {
    const body = await req.json();
    return suggestRecipes(body.request, body.avoid, body.kind);
  });
}
