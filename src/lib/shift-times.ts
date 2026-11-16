import { differenceInCalendarDays, startOfWeek } from "date-fns";
import type { Department, Employee } from "./data";

export type Win = [string, string];
/** Personal shift times. A/B alternate every week (Mon–Sun) starting with A in the anchor week. */
/** `short`: weekday (0=Sun) that takes the shortened shift for odd weekly hours; unset = last day before days off. */
export type ShiftTimes = { anchor?: string; a?: Win; b?: Win; a_winter?: Win; b_winter?: Win; we?: Win; we_winter?: Win; short?: number };

export const isWinter = (dep: Department | undefined, d: Date) =>
  (dep?.season_months ?? [11, 12, 1, 2, 3]).includes(d.getMonth() + 1);

/** True when the date falls in week B of the employee's alternating cycle. */
export function isWeekB(anchor: string | undefined, d: Date) {
  if (!anchor) return false;
  const a = startOfWeek(new Date(`${anchor}T00:00`), { weekStartsOn: 1 });
  const w = Math.floor(differenceInCalendarDays(startOfWeek(d, { weekStartsOn: 1 }), a) / 7);
  return ((w % 2) + 2) % 2 === 1;
}

/** The employee's own shift for this day, or undefined to use department shifts. */
export function personalWindow(e: Employee, dep: Department | undefined, d: Date): Win | undefined {
  const t = e.shift_times as ShiftTimes | null | undefined;
  const winter = isWinter(dep, d);
  if (t) {
    const wd = d.getDay();
    if (wd === 0 || wd === 6) { const w = (winter && t.we_winter) || t.we; if (w) return w; }
    const b = isWeekB(t.anchor, d) && (t.b || t.b_winter);
    const w = b ? (winter && t.b_winter) || t.b : (winter && t.a_winter) || t.a;
    if (w) return w;
  }
  // Leader chooses their own shift: their default times are used every day
  if (e.is_leader && e.default_start && e.default_end) return [e.default_start, e.default_end];
  return undefined;
}
