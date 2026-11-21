export type PeriodPreset = "today" | "week" | "month" | "custom";

export function istToday(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function presetRange(
  preset: Exclude<PeriodPreset, "custom">,
  today = istToday(),
): { from: string; to: string } {
  const date = new Date(`${today}T00:00:00Z`);
  if (preset === "week")
    date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  if (preset === "month") date.setUTCDate(1);
  return { from: date.toISOString().slice(0, 10), to: today };
}

export function validRange(from: string, to: string): boolean {
  const valid = (value: string) =>
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) &&
    new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
  return (
    valid(from) &&
    valid(to) &&
    from <= to &&
    to <= istToday() &&
    Date.parse(to) - Date.parse(from) <= 366 * 86400000
  );
}
