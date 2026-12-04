import { handle, parseId } from "@/lib/http";
import { chooseDish, closePicker, pickerOptions, proposeDishes } from "@/lib/picker";
import { InputError } from "@/lib/service";

export const maxDuration = 300;

// POST /api/plans/{id}/pick   The dish picker: the card that opens when one meal is changed a third time.
//   { action: "options", slot }                              what the card can offer for the meal
//   { action: "propose", slot, proteins, types, refused }    a batch of dishes (one planner call)
//   { action: "choose",  slot, text }                        the dish goes into the plan; everything temporary about the meal is deleted
//   { action: "close",   slot, refused }                     the card was closed: the refused dishes are kept, for this week only
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { id } = await params;
    const body = await req.json();
    const planId = parseId(id);
    switch (body.action) {
      case "options":
        return pickerOptions(planId, body.slot);
      case "propose":
        return proposeDishes(planId, body.slot, body);
      case "choose":
        return chooseDish(planId, body.slot, body.text);
      case "close":
        return closePicker(planId, body.slot, body.refused);
      default:
        throw new InputError("Unknown action.");
    }
  });
}
