import { handle, parseId } from "@/lib/http";
import { acceptAndRecord } from "@/lib/service";

// POST /api/plans/{id}/accept
// Marks the plan accepted and adds it to previous_meals_examples/past_week_plans_AI.txt
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { id } = await params;
    return acceptAndRecord(parseId(id));
  });
}
