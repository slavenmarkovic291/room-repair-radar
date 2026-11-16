import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Department, Employee, Shift } from "./data";
import { addDays } from "date-fns";
import { actualHours, periodRange, ruleOf, targetHours } from "./hours";

export type HoursIssue = {
  employee: Employee; department: string; kind: "payperiod" | "week";
  actual: number; target: number; diff: number;
};
export type WeekCheck = { label: string; actual: number; target: number; diff: number };
export type HoursStatus = Omit<HoursIssue, "diff"> & { diff: number; weeks: WeekCheck[] };

/** Pay period (Thu 00:00 – Wed 23:59) and the LN pay-period span covered by Mon–Sun weeks. */
export function checkRanges(anchor: Date) {
  const pp = periodRange("payperiod", anchor);
  return { pp, month: { start: periodRange("week", pp.start, 1).start, end: periodRange("week", new Date(pp.end.getTime() - 1), 1).end } };
}

export function useCheckShifts(anchor: Date) {
  const { pp, month } = checkRanges(anchor);
  const start = pp.start < month.start ? pp.start : month.start;
  const end = pp.end > month.end ? pp.end : month.end;
  return useQuery({
    queryKey: ["shifts", "check", start.toISOString(), end.toISOString()],
    queryFn: async () => {
      const { data, error } = await supabase.from("shifts").select("*")
        .gte("start_at", start.toISOString()).lt("start_at", end.toISOString()).limit(10000);
      if (error) throw error;
      return data as Shift[];
    },
  }).data ?? [];
}

/** Hours of each employee against their target. Non-restrictive: only for warnings. */
export function hoursStatus(employees: Employee[], deps: Department[], shifts: Shift[], anchor: Date): HoursStatus[] {
  const { pp, month } = checkRanges(anchor);
  return employees.filter((e) => e.active && e.weekly_hours).map((e) => {
    const kind = ruleOf(e);
    void month;
    const range = kind === "week" ? periodRange("week", anchor, 1) : pp;
    const target = targetHours(kind, Number(e.weekly_hours), range, e.holiday_region);
    const actual = Math.round(actualHours(shifts, e.id, range) * 100) / 100;
    const r2 = (n: number) => Math.round(n * 100) / 100;
    const weekly = Number(e.weekly_hours);
    // Pay-period staff: each Thu–Wed week must carry its weekly hours too
    const weeks: WeekCheck[] = kind === "payperiod" ? [0, 7].map((o, i) => {
      const w = { start: addDays(pp.start, o), end: addDays(pp.start, o + 7) };
      const a = r2(actualHours(shifts, e.id, w));
      return { label: `W${i + 1}`, actual: a, target: weekly, diff: r2(a - weekly) };
    }) : [];
    const ppDiff = r2(actual - target);
    const worst = weeks.find((w) => Math.abs(w.diff) >= 0.05);
    return { employee: e, department: deps.find((d) => d.id === e.department_id)?.name ?? "–", kind, actual, target,
      diff: Math.abs(ppDiff) >= 0.05 ? ppDiff : worst?.diff ?? 0, weeks };
  });
}

export const issueText = (i: HoursStatus) => {
  const label = `${i.employee.name} (${i.department}${i.kind === "week" ? " · LN" : ""})`;
  const what = i.kind === "week" ? "week hours (Mon–Sun)" : "pay period hours";
  const verb = i.diff < 0 ? `below ${i.target} h` : `above ${i.target} h`;
  const ppOff = Math.abs(i.actual - i.target) >= 0.05;
  const wk = i.weeks.map((w) => `${w.label}: ${w.actual.toFixed(1)}/${w.target} h`).join(", ");
  const bad = i.weeks.filter((w) => Math.abs(w.diff) >= 0.05).map((w) => `${w.label} ${w.diff > 0 ? "+" : ""}${w.diff.toFixed(1)} h`).join(", ");
  const head = ppOff ? `${what} ${verb} (actual ${i.actual.toFixed(1)} h / target ${i.target.toFixed(1)} h, difference ${i.diff > 0 ? "+" : ""}${i.diff.toFixed(1)} h)`
    : `${what} OK (${i.actual.toFixed(1)} h)`;
  return `${label}: ${head}${wk ? ` · ${wk}` : ""}${bad ? ` · week off: ${bad}` : ""}`;
};
