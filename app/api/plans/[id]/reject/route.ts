import { handle, parseId } from "@/lib/http";
import { rejectAndRecord } from "@/lib/service";

// POST /api/plans/{id}/reject
// Marks the whole plan as rejected. If it had been accepted, its week is removed
// from previous_meals_examples/past_week_plans_AI.txt.
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { id } = await params;
    return rejectAndRecord(parseId(id));
  });
}
