import { handle, parseId } from "@/lib/http";
import { swapMeals } from "@/lib/service";

// POST /api/plans/{id}/swap
//   { a: "mon_dinner", b: "wed_lunch" }
// The two meals change places (a box was dragged onto another). The planner is not involved.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { id } = await params;
    const body = await req.json();
    return swapMeals(parseId(id), body.a, body.b);
  });
}
