import { ImportError, importRecipe } from "@/lib/import-recipe";

// Reading a video can take minutes when its speech has to be turned into text.
export const maxDuration = 600;

// POST /api/recipes/import  { url: "https://…", use_login?: true }
// Sees from the link whether it is a video, a web page or a PDF, runs the project for that kind
// on this computer (url-link-parser, website-parser or pdf-parser) and returns one recipe for
// the boxes of the "New recipe" form, or { recipe: null, problem, needs_login }. Both answers
// carry "kind". use_login reads a video with the login of the household's browser. Nothing is saved.
export async function POST(req: Request) {
  try {
    const body = await req.json();
    return Response.json(await importRecipe(body.url, body.use_login === true));
  } catch (error) {
    if (error instanceof ImportError || error instanceof SyntaxError) return Response.json({ error: error.message }, { status: 400 });
    console.error(error);
    return Response.json({ error: "Something went wrong on the server. See the terminal for details." }, { status: 500 });
  }
}
