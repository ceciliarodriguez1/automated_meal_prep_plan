import { handle, parseId } from "@/lib/http";
import { editMeal } from "@/lib/service";

// POST /api/plans/{id}/edit
//   { slot: "tue_dinner", text: "…", also?: ["mon_dinner"] }
// Writes a meal by hand, exactly as typed. `also` gives other meals the same dish.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { id } = await params;
    const body = await req.json();
    return editMeal(parseId(id), body.slot, body.text, body.also);
  });
}
