import {
  addDays, addMonths, addWeeks, addYears, eachDayOfInterval, endOfMonth, endOfWeek, endOfYear,
  format, startOfDay, startOfMonth, startOfWeek, startOfYear, differenceInMinutes,
} from "date-fns";
import { enUS as de } from "date-fns/locale";
import type { Absence, Employee, Shift } from "./data";
import { ABSENCE_LABEL } from "./data";
import type { Holiday } from "./holidays";

export type Period = "tag" | "woche" | "monat" | "jahr";

export function rangeFor(period: Period, anchor: Date) {
  switch (period) {
    case "tag": return { start: startOfDay(anchor), end: addDays(startOfDay(anchor), 1) };
    case "woche": { const s = startOfWeek(anchor, { weekStartsOn: 1 }); return { start: s, end: addDays(endOfWeek(anchor, { weekStartsOn: 1 }), 1) }; }
    case "monat": return { start: startOfMonth(anchor), end: addDays(endOfMonth(anchor), 1) };
    case "jahr": return { start: startOfYear(anchor), end: addDays(endOfYear(anchor), 1) };
  }
}

export function shiftAnchor(period: Period, anchor: Date, dir: number) {
  if (period === "tag") return addDays(anchor, dir);
  if (period === "woche") return addWeeks(anchor, dir);
  if (period === "monat") return addMonths(anchor, dir);
  return addYears(anchor, dir);
}

export function periodTitle(period: Period, anchor: Date) {
  const { start, end } = rangeFor(period, anchor);
  if (period === "tag") return format(start, "EEEE, MMM d, yyyy", { locale: de });
  if (period === "woche") return `Week ${format(start, "II")} · ${format(start, "MMM d")} – ${format(addDays(end, -1), "MMM d, yyyy")}`;
  if (period === "monat") return format(start, "MMMM yyyy", { locale: de });
  return format(start, "yyyy");
}

export const ymd = (d: Date) => format(d, "yyyy-MM-dd");
export const hm = (iso: string) => format(new Date(iso), "HH:mm");
export const shiftLabel = (s: Shift) => `${hm(s.start_at)}–${hm(s.end_at)}`;
/** Paid hours: 30 min unpaid break is deducted when a shift is longer than 6 h. */
export const breakFor = (grossHours: number) => (grossHours > 6 ? 0.5 : 0);
export const shiftHours = (s: Shift) => { const g = differenceInMinutes(new Date(s.end_at), new Date(s.start_at)) / 60; return g - breakFor(g); };

export function absenceOn(absences: Absence[], empId: string, day: string) {
  return absences.find((a) => a.employee_id === empId && a.start_date <= day && a.end_date >= day);
}

export type Table = { title: string; head: string[]; body: string[][]; dayKeys?: string[] };

/** Builds a plain table usable for screen, PDF, Excel and image. */
export function buildTable(
  period: Period, anchor: Date, employees: Employee[], shifts: Shift[], absences: Absence[],
  holidays: Map<string, Holiday[]>, title: string,
): Table {
  const { start, end } = rangeFor(period, anchor);
  if (period === "jahr") {
    const head = ["Employee", ...Array.from({ length: 12 }, (_, m) => format(new Date(start.getFullYear(), m, 1), "MMM", { locale: de })), "Total hrs", "Vacation", "Sick"];
    const body = employees.map((e) => {
      const own = shifts.filter((s) => s.employee_id === e.id);
      const months = Array.from({ length: 12 }, (_, m) => {
        const h = own.filter((s) => new Date(s.start_at).getMonth() === m).reduce((a, s) => a + shiftHours(s), 0);
        return h ? `${h.toFixed(1)} h` : "–";
      });
      const total = own.reduce((a, s) => a + shiftHours(s), 0);
      const days = eachDayOfInterval({ start, end: addDays(end, -1) }).map(ymd);
      const count = (t: Absence["type"]) => days.filter((d) => absenceOn(absences, e.id, d)?.type === t).length;
      return [e.name, ...months, `${total.toFixed(1)} h`, `${count("urlaub")} d`, `${count("krank")} d`];
    });
    return { title, head, body };
  }
  const days = eachDayOfInterval({ start, end: addDays(end, -1) });
  const dayKeys = days.map(ymd);
  const head = ["Employee", ...days.map((d) => {
    const hol = holidays.get(ymd(d));
    const base = period === "monat" ? format(d, "EEEEEE d", { locale: de }) : format(d, "EEE MM/dd", { locale: de });
    return hol ? `${base} ★` : base;
  })];
  const body = employees.map((e) => [
    e.name,
    ...dayKeys.map((k) => {
      const ab = absenceOn(absences, e.id, k);
      const own = shifts.filter((s) => s.employee_id === e.id && ymd(new Date(s.start_at)) === k);
      const parts = own.map(shiftLabel);
      if (ab) parts.unshift(ABSENCE_LABEL[ab.type]);
      return parts.join("\n") || "";
    }),
  ]);
  return { title, head, body, dayKeys };
}

/** List for one person – best for WhatsApp. */
export function buildPersonList(emp: Employee, period: Period, anchor: Date, shifts: Shift[], absences: Absence[], holidays: Map<string, Holiday[]>, title: string): Table {
  const { start, end } = rangeFor(period, anchor);
  const days = eachDayOfInterval({ start, end: addDays(end, -1) });
  const body: string[][] = [];
  for (const d of days) {
    const k = ymd(d);
    const own = shifts.filter((s) => s.employee_id === emp.id && ymd(new Date(s.start_at)) === k);
    const ab = absenceOn(absences, emp.id, k);
    const hol = holidays.get(k)?.map((h) => h.name).join(", ") ?? "";
    if (!own.length && !ab && period === "jahr") continue;
    body.push([
      format(d, "EEE MM/dd/yyyy", { locale: de }),
      ab ? ABSENCE_LABEL[ab.type] : own.map(shiftLabel).join(", ") || "off",
      own.length ? `${own.reduce((a, s) => a + shiftHours(s), 0).toFixed(1)} h` : "",
      [hol, ...own.map((s) => s.note ?? "").filter(Boolean)].filter(Boolean).join(" · "),
    ]);
  }
  return { title, head: ["Date", "Shift", "Hours", "Note"], body };
}
