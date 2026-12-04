import { latestPlanForWeek, listPlans } from "@/lib/db";
import { handle } from "@/lib/http";
import { withEstimatedPrevious } from "@/lib/previous-estimate";
import { renderPlan } from "@/lib/render";

export const dynamic = "force-dynamic";

// GET /api/plans               → all plans (history), newest week first
// GET /api/plans?week_start=…  → the latest plan for that week, or null
export async function GET(req: Request) {
  return handle(() => {
    const week = new URL(req.url).searchParams.get("week_start");
    if (week) {
      const [plan] = withEstimatedPrevious([latestPlanForWeek(week)].filter((one) => one !== null));
      return { plan: plan ? { ...plan, text: renderPlan(plan.meals) } : null };
    }
    return { plans: withEstimatedPrevious(listPlans()).map((plan) => ({ ...plan, text: renderPlan(plan.meals) })) };
  });
}
