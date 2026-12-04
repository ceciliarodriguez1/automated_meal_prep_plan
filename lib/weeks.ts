// Date helpers. Dates are plain "YYYY-MM-DD" strings; maths is done in UTC so
// the local time zone can never shift a day.

function toUtc(date: string): Date {
  return new Date(`${date}T00:00:00Z`);
}

function fmt(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function isMonday(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const d = toUtc(date);
  return !Number.isNaN(d.getTime()) && fmt(d) === date && d.getUTCDay() === 1;
}

export function addDays(date: string, days: number): string {
  const d = toUtc(date);
  d.setUTCDate(d.getUTCDate() + days);
  return fmt(d);
}

/** The first Monday strictly after `today` (a local Date). */
export function nextMonday(today: Date = new Date()): string {
  const local = fmt(new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())));
  const dow = toUtc(local).getUTCDay(); // 0 = Sunday
  const ahead = ((8 - dow) % 7) || 7;
  return addDays(local, ahead);
}

/** "2026-11-16" -> "16 November 2026" */
export function formatWeekLong(date: string): string {
  return toUtc(date).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}
