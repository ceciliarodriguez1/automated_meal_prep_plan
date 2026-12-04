"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import type { Plan } from "@/lib/types";
import { formatWeekLong } from "@/lib/weeks";
import { useRatings } from "@/components/ratings";
import { DateRange } from "@/components/date-range";
import { DishStars, StatusBadge, CopyButton, ErrorBox, PlanGrid, Segmented, ORIGIN, card, helpText, pageTitle, subTitle } from "@/components/ui";

type HistoryPlan = Plan & { text: string };

/** "2026-11" for a week: a week belongs to the month its Monday is in. */
const monthOf = (week: string) => week.slice(0, 7);
const monthName = (month: string) => new Date(`${month}-01T00:00:00`).toLocaleDateString("en-GB", { month: "long", year: "numeric" });

const STATUSES: { value: Plan["status"]; label: string }[] = [
  { value: "accepted", label: "Accepted" },
  { value: "draft", label: "Drafts" },
  { value: "rejected", label: "Rejected" },
];

export default function HistoryPage() {
  const [plans, setPlans] = useState<HistoryPlan[] | null>(null);
  // Which plans to show: any mix of accepted, drafts and rejected. To begin with, the accepted ones.
  const [statuses, setStatuses] = useState<Plan["status"][]>(["accepted"]);
  const [view, setView] = useState<"weeks" | "dishes">("weeks");
  // Every dish in the two past-meals files, so each one can be rated.
  const [dishes, setDishes] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Show only the weeks between two dates. Either may be left empty.
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  // The months opened or folded away by hand. Nothing is kept: a reload goes back to the usual view.
  const [folded, setFolded] = useState<Record<string, boolean>>({}); // true: opened by hand, false: folded by hand
  const ratings = useRatings();

  /** Delete a plan for good, after asking: from the database, from the planner's history, and from this page. */
  async function remove(plan: HistoryPlan) {
    const what = `the ${plan.status === "draft" ? "draft" : plan.status} plan for the week of ${formatWeekLong(plan.week_start)}`;
    if (!window.confirm(`Delete ${what}? It is removed for good${plan.status === "accepted" ? ", and the planner will no longer count it as a past week" : ""}. This cannot be undone.`)) return;
    setError(null);
    try {
      await api(`/api/plans/${plan.id}`, "DELETE");
      setPlans((current) => (current ?? []).filter((one) => one.id !== plan.id));
      try {
        window.localStorage.removeItem(`plan-kitchen:${plan.id}`);
      } catch {
        /* nothing was kept */
      }
    } catch (e) {
      setError((e as Error).message);
    }
  }

  useEffect(() => {
    api<{ plans: HistoryPlan[] }>("/api/plans")
      .then((data) => setPlans(data.plans))
      .catch((e: Error) => setError(e.message));
    api<{ dishes: string[] }>("/api/history/dishes")
      .then((data) => setDishes(data.dishes))
      .catch((e: Error) => setError(e.message));
  }, []);

  const listed = (plans ?? []).filter((p) => statuses.includes(p.status));
  // A week is shown when any of its days, Monday to Friday, is between the two dates.
  const friday = (week: string) => {
    const day = new Date(`${week}T00:00:00Z`);
    day.setUTCDate(day.getUTCDate() + 4);
    return day.toISOString().slice(0, 10);
  };
  const visible = listed.filter((p) => (!from || friday(p.week_start) >= from) && (!to || p.week_start <= to));
  // The weeks month by month, in the order they came. Every month has a heading, also when there is only one.
  const months: { month: string; plans: HistoryPlan[] }[] = [];
  for (const plan of visible) {
    const last = months[months.length - 1];
    if (last?.month === monthOf(plan.week_start)) last.plans.push(plan);
    else months.push({ month: monthOf(plan.week_start), plans: [plan] });
  }

  // To begin with only one month is open: the month of the latest accepted plan. If that month is
  // not on show (no plan accepted yet, or the dates leave it out), the first month on show is open.
  const accepted = (plans ?? []).filter((p) => p.status === "accepted").map((p) => monthOf(p.week_start)).sort();
  const latest = accepted[accepted.length - 1];
  const openMonth = months.some((one) => one.month === latest) ? latest : months[0]?.month;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <h1 className={pageTitle}>History</h1>
        <div className="w-full max-w-xs">
          <Segmented label="What to show" value={view} onChange={setView}
            options={[{ value: "weeks", label: "Weeks" }, { value: "dishes", label: "All dishes" }]} />
        </div>
      </div>
      {/* One row for the weeks: which plans to show on the left, the dates to show on the right. */}
      {view === "weeks" && (plans ?? []).length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          {/* Like a segmented control, but each one is on or off by itself, so any mix can be shown. */}
          <div role="group" aria-label="Which plans to show" className="flex gap-1 rounded-control bg-fill p-1">
            {STATUSES.map(({ value, label }) => {
              const on = statuses.includes(value);
              return (
                <button key={value} type="button" aria-pressed={on}
                  onClick={() => setStatuses(on ? statuses.filter((one) => one !== value) : [...statuses, value])}
                  className={`inline-flex min-h-11 items-center justify-center rounded-tag px-3 text-body ${
                    on ? "bg-tint font-semibold text-accent-hover" : "text-ink hover:bg-fill-hover"
                  }`}>
                  {on && <span aria-hidden className="mr-1">✓</span>}
                  {label}
                </button>
              );
            })}
          </div>
          <DateRange from={from} to={to} onFrom={setFrom} onTo={setTo} start={(plans ?? [])[0]?.week_start} />
        </div>
      )}
      <ErrorBox message={error ?? ratings.error} />
      {view === "dishes" && dishes === null && !error && <p className={helpText}>Loading…</p>}
      {view === "dishes" && dishes !== null && dishes.length === 0 && <p className={helpText}>No dishes yet.</p>}
      {view === "dishes" && dishes !== null && dishes.length > 0 && (
        <section className={card}>
          {/* Every dish here has been made before, so each has the line of a previous meal. */}
          <ul className="grid gap-3 rounded-control bg-canvas p-3 sm:grid-cols-2 sm:p-4">
            {dishes.map((dish) => (
              <li key={dish} className={`rounded-control border bg-surface px-3.5 py-2.5 ${ORIGIN.previous.line}`}>
                <span className="block break-words text-body text-ink">{dish}</span>
                <span className="sr-only">{ORIGIN.previous.label}</span>
                <DishStars text={dish} ratings={ratings} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {view === "weeks" && plans === null && !error && <p className={helpText}>Loading…</p>}
      {view === "weeks" && plans !== null && visible.length === 0 && (
        <p className={helpText}>
          {plans.length === 0 ? "No plans yet. Generate one on the Plan page." : statuses.length === 0 ? "Choose Accepted, Drafts or Rejected to see plans." : listed.length === 0 ? "No plans of this kind yet." : "No weeks between these dates."}
        </p>
      )}
      {view === "weeks" && months.map(({ month, plans: weeks }) => {
        const open = folded[month] ?? month === openMonth;
        return (
          <div key={month} className="space-y-4">
            {/* The month, outside the cards: press it to fold its weeks away or bring them back. */}
            <button type="button" aria-expanded={open}
                className="-ml-2 inline-flex min-h-9 items-center gap-2 rounded-control px-2 font-heading text-xl font-semibold text-ink hover:bg-fill pointer-coarse:min-h-11"
                onClick={() => setFolded({ ...folded, [month]: !open })}>
                <span aria-hidden className={`inline-block text-ink-2 motion-safe:transition-transform ${open ? "rotate-90" : ""}`}>›</span>
                {monthName(month)}
              </button>
            {open && weeks.map((plan) => (
              <section key={plan.id} className={`${card} space-y-2 p-3! sm:p-3!`}>
                <div className="flex flex-wrap items-center gap-3">
                  <h2 className={subTitle}>Week of {formatWeekLong(plan.week_start)}</h2>
                  <StatusBadge status={plan.status} />
                  <div className="ml-auto flex items-center gap-1">
                    <CopyButton text={plan.text} />
                    <button type="button" aria-label={`Delete the plan for the week of ${formatWeekLong(plan.week_start)}`}
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ink-2 hover:bg-fill hover:text-danger pointer-coarse:h-11 pointer-coarse:w-11"
                      onClick={() => remove(plan)}>
                      <span aria-hidden>×</span>
                    </button>
                  </div>
                </div>
                <PlanGrid compact meals={plan.meals} ratings={ratings} previous={plan.attendance.previous} manual={plan.attendance.manual} />
              </section>
            ))}
          </div>
        );
      })}
    </div>
  );
}
