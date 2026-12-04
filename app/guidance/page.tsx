"use client";

import { EXERCISE_LEVELS, GOALS, effectiveGoal, type Exercise, type WeightGoal } from "@/lib/types";
import { platePortions, type Plate } from "@/lib/nutrition";
import { caption, card, homeSwatch, pageTitle, subTitle } from "@/components/ui";

// For testing: a picture of what each weight goal and exercise level asks of the plate.
// The shares come from platePortions (lib/nutrition.ts) and illustrate the planner's wording.

const GOAL_LABEL: Record<WeightGoal, string> = {
  maintain: "Maintain",
  lose_gently: "Lose gently",
  lose_steadily: "Lose steadily",
};
const EXERCISE_LABEL: Record<Exercise, { label: string; detail: string }> = {
  little: { label: "Little", detail: "under 2½ hours" },
  moderate: { label: "Moderate", detail: "2½ to 5 hours" },
  high: { label: "A lot", detail: "over 5 hours" },
};

const PARTS = [
  { key: "veg", name: "Vegetables or salad", fill: "fill-plate-veg", swatch: "bg-plate-veg", text: "fill-on-accent" },
  { key: "protein", name: "Protein", fill: "fill-plate-protein", swatch: "bg-plate-protein", text: "fill-ink" },
  { key: "starch", name: "Starchy carbohydrate", fill: "fill-plate-starch", swatch: "bg-plate-starch", text: "fill-ink" },
] as const;

const R = 56;
/** A point on the plate, `share` percent of the way round clockwise from the top. */
function at(share: number, radius: number): string {
  const angle = (share / 100) * 2 * Math.PI - Math.PI / 2;
  return `${(radius * Math.cos(angle)).toFixed(2)} ${(radius * Math.sin(angle)).toFixed(2)}`;
}

/** One plate: three parts clockwise from the top, each with its share written on it. */
function PlateChart({ plate }: { plate: Plate }) {
  const label = PARTS.map((p) => `${p.name} ${plate[p.key]}%`).join(", ");
  const slices = PARTS.map((part, i) => ({
    part,
    share: plate[part.key],
    start: PARTS.slice(0, i).reduce((sum, p) => sum + plate[p.key], 0),
  }));
  return (
    <svg role="img" aria-label={label} viewBox="-60 -60 120 120" className="mx-auto block w-full max-w-36">
      {slices.map(({ part, share, start }) => (
        <path key={part.key} className={`${part.fill} stroke-surface`} strokeWidth={2} strokeLinejoin="round"
          d={`M0 0 L${at(start, R)} A${R} ${R} 0 ${share > 50 ? 1 : 0} 1 ${at(start + share, R)} Z`} />
      ))}
      {slices.map(({ part, share, start }) => {
        const [x, y] = at(start + share / 2, R * 0.62).split(" ");
        return (
          <text key={part.key} x={x} y={y} textAnchor="middle" dominantBaseline="central"
            className={`${part.text} text-caption font-semibold tabular-nums`}>
            {share}%
          </text>
        );
      })}
    </svg>
  );
}

export default function GuidancePage() {
  return (
    <div className="space-y-8">
      <h1 className={pageTitle}>Guidance</h1>

      <section className={`${card} space-y-5`}>
        <table className="w-full table-fixed border-collapse">
          <thead>
            <tr>
              <td className="w-20 sm:w-28" />
              {EXERCISE_LEVELS.map((e) => (
                <th key={e} scope="col" className="px-1 pb-3 text-center align-bottom font-normal">
                  <span className={`${subTitle} block`}>{EXERCISE_LABEL[e].label}</span>
                  <span className={`${caption} block`}>{EXERCISE_LABEL[e].detail}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {GOALS.map((g) => (
              <tr key={g} className="border-t border-separator">
                <th scope="row" className={`${subTitle} pr-2 text-left align-middle`}>{GOAL_LABEL[g]}</th>
                {EXERCISE_LEVELS.map((e) => {
                  const planned = effectiveGoal(g, e);
                  return (
                    <td key={e} className="px-1 py-4 text-center align-top sm:px-3">
                      <PlateChart plate={platePortions(g, e)} />
                      {planned !== g && <p className={`${caption} mt-2`}>Planned as {GOAL_LABEL[planned]}</p>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>

        <div className="space-y-2 border-t border-separator pt-4">
          <ul className="flex flex-wrap gap-x-5 gap-y-1 text-caption text-ink-2">
            {PARTS.map((p) => (
              <li key={p.key} className="flex items-center gap-2">
                <span className={`${homeSwatch} border-transparent ${p.swatch}`} />
                {p.name}
              </li>
            ))}
          </ul>
          <p className={caption}>Approximate shares of the plate. The planner is told these in words, not numbers.</p>
        </div>
      </section>
    </div>
  );
}
