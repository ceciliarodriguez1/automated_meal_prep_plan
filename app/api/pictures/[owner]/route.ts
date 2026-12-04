import { handle } from "@/lib/http";
import { getPicture, setPicture } from "@/lib/pictures";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ owner: string }> };

// owner is a person's id, or "everyone".
// GET /api/pictures/{owner}  ->  { photo, source, crop }   photo is the square shown; source and crop let it be adjusted again
export async function GET(_req: Request, { params }: Ctx) {
  return handle(async () => getPicture((await params).owner));
}

// PUT /api/pictures/{owner}  { photo, source, crop: { zoom, x, y } }   or { photo: null } to remove the picture
export async function PUT(req: Request, { params }: Ctx) {
  return handle(async () => setPicture((await params).owner, await req.json()));
}
