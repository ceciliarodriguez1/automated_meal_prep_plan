import { handle } from "@/lib/http";
import { createPlan } from "@/lib/service";

export const maxDuration = 300;

// POST /api/plans/generate  { week_start: "YYYY-MM-DD", attendance: {mon:[1,2,3],…}, use_up?: "chicken thighs, spinach" }
// use_up is the text of the "What do you want to use up?" box. It is used for this request only and never saved.
export async function POST(req: Request) {
  return handle(async () => {
    const body = await req.json();
    return createPlan(body.week_start, body.attendance, body.use_up);
  });
}
