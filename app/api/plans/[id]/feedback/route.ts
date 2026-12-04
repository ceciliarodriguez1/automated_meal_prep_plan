import { handle, parseId } from "@/lib/http";
import { applyFeedback } from "@/lib/service";

export const maxDuration = 300;

// POST /api/plans/{id}/feedback
//   { permanent?: "…", this_week?: "…", slots?: ["mon_lunch", …] }
// permanent = the "always" box: named dislikes are saved for good.
// this_week = the "this week only" box: used for this regeneration, never saved.
// slots     = the meals the user ticked: only those (and their batch partners) are regenerated.
// A single free-text { message, remember? } is also accepted; there the wording decides.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { id } = await params;
    const body = await req.json();
    return applyFeedback(parseId(id), body.message, {
      remember: body.remember !== false,
      slots: body.slots,
      permanent: body.permanent,
      thisWeek: body.this_week,
    });
  });
}
