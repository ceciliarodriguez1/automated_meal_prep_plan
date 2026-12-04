import { AiError } from "./ai";
import { BadRequest } from "./household";
import { InputError } from "./service";
import { RatingError } from "./ratings";
import { SuggestError } from "./suggest";

/** Run a route handler body and turn known errors into JSON error responses. */
export async function handle(fn: () => Promise<unknown> | unknown): Promise<Response> {
  try {
    return Response.json((await fn()) ?? { ok: true });
  } catch (error) {
    if (error instanceof InputError || error instanceof SuggestError || error instanceof RatingError || error instanceof BadRequest || error instanceof SyntaxError) {
      return Response.json({ error: error.message }, { status: 400 });
    }
    if (error instanceof AiError) {
      return Response.json({ error: error.message }, { status: 502 });
    }
    console.error(error);
    return Response.json({ error: "Something went wrong on the server. See the terminal for details." }, { status: 500 });
  }
}

export function parseId(raw: string): number {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) throw new BadRequest("Invalid id.");
  return id;
}
