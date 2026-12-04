import { handle, parseId } from "@/lib/http";
import { deleteAndForget } from "@/lib/service";

// DELETE /api/plans/{id}
// Deletes the plan for good. If it had been accepted, its week is also removed
// from previous_meals_examples/past_week_plans_AI.txt.
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { id } = await params;
    return deleteAndForget(parseId(id));
  });
}
