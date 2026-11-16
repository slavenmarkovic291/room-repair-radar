import { addDays, differenceInCalendarDays, eachDayOfInterval } from "date-fns";
import type { Absence, Department, DeptShift, Employee, Shift } from "./data";
import { absenceOn, ymd } from "./plan";
import { autoFill, periodRange, type HoursPeriod } from "./hours";
import { fixedWeekend, seasonalStart, compensatoryOffsets } from './scheduling-rules';
import { patternWorkDays, patternHoursFor } from './day-pattern';
import { personalWindow } from './shift-times';
const toM = (t: string) => { const [h, m] = t.split(':').map(Number); return (h ?? 0) * 60 + (m ?? 0); };
const fromM = (n: number) => { const x = ((n % 1440) + 1440) % 1440; return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`; };

type Row = { employee_id: string; start_at: string; end_at: string; note: string | null };

export const groupRoot = (depId: string | null, deps: Department[]) => {
  const d = deps.find((x) => x.id === depId);
  if (!d) return undefined;
  return d.parent_id ? deps.find((x) => x.id === d.parent_id) ?? d : d;
};
export const groupMembers = (root: Department, emps: Employee[], deps: Department[]) =>
  emps.filter((e) => e.active && groupRoot(e.department_id, deps)?.id === root.id);
export const isWeekendOnly = fixedWeekend;
export const rotationList = (root: Department, emps: Employee[], deps: Department[]) =>
  groupMembers(root, emps, deps).filter((e) => e.rotation_order != null && !isWeekendOnly(e))
    .sort((a, b) => (a.rotation_order ?? 0) - (b.rotation_order ?? 0));

const at = (day: Date, t: string) => { const [h, m] = t.split(":").map(Number); const x = new Date(day); x.setHours(h ?? 0, m ?? 0, 0, 0); return x; };

export const STRATEGY_LABEL: Record<string, string> = {
  chain: "Chain – one person per weekend, in order",
  alternate: "Alternating – rotation staff work every 2nd weekend (half each weekend)",
  leaders: "Leaders only – supervisors in a chain, other staff by demand",
  demand: "By demand – no weekend rotation lock",
};

function weekIndex(root: Department, sat: Date) {
  const s0 = new Date(`${root.rotation_start}T00:00`);
  const firstSat = addDays(s0, (6 - s0.getDay() + 7) % 7);
  return Math.floor(differenceInCalendarDays(sat, firstSat) / 7);
}

/** Rotation members on duty for the weekend that contains this Saturday. */
export function onDuty(root: Department, sat: Date, emps: Employee[], deps: Department[]) {
  const list = rotationList(root, emps, deps).filter(e=>root.rotation_strategy!=='leaders'||e.is_leader);
  if (!root.rotation || !root.rotation_start || !list.length || root.rotation_strategy === 'demand') return [];
  const n = weekIndex(root, sat);
  if (root.rotation_strategy === "alternate") return list.filter((_, i) => ((i % 2) + 2) % 2 === ((n % 2) + 2) % 2);
  const person = list[((n % list.length) + list.length) % list.length];
  return person ? [person] : [];
}
/** Who has the rotation weekend that contains this Saturday (first on duty). */
export function rotationPerson(root: Department, sat: Date, emps: Employee[], deps: Department[]) {
  return onDuty(root, sat, emps, deps)[0];
}

/**
 * Weekend rotation rows + days auto-fill must not use.
 * Only people in the rotation list are blocked on their off-weekends; everyone else
 * ("jumpers") stays available so auto-fill can cover weekend demand.
 */
export function weekendPlan(range: { start: Date; end: Date }, emps: Employee[], deps: Department[], shifts: Shift[], absences: Absence[], catalog: DeptShift[] = []) {
  const rows: Row[] = [];
  const blocked = new Set<string>();
  const busy = (id: string, k: string) => !!absenceOn(absences, id, k) || shifts.some((s) => s.employee_id === id && ymd(new Date(s.start_at)) === k);
  // Departments with round-the-clock posts plan weekends through those posts instead
  const has24 = (r: Department) => catalog.some((c) => c.required && (c.department_id === r.id || deps.find((x) => x.id === c.department_id)?.parent_id === r.id));
  const roots = deps.filter((d) => !d.parent_id && d.rotation && !has24(d));
  const days = eachDayOfInterval({ start: range.start, end: addDays(range.end, -1) });
  for (const root of roots) {
    const members = groupMembers(root, emps, deps);
    const list = rotationList(root, emps, deps);
    for (const d of days) {
      const wd = d.getDay();
      if (wd !== 0 && wd !== 6) continue;
      const sat = wd === 6 ? d : addDays(d, -1);
      const k = ymd(d);
      const duty = onDuty(root, sat, emps, deps);
      // Chain: only the person on duty + weekend-only staff work weekends (jumpers too are blocked)
      const lock = root.rotation_strategy === 'demand' ? [] : root.rotation_strategy === "chain" ? members.filter((m) => !isWeekendOnly(m)) : list;
      for (const m of lock) if (!duty.some((x) => x.id === m.id)) blocked.add(`${m.id}|${k}`);
      duty.forEach((rp, i) => {
        if (busy(rp.id, k)) return;
        // Manual-only staff keep their rotation slot; their weekend is entered by hand
        if (rp.manual_only) { blocked.add(`${rp.id}|${k}`); return; }
        const early = seasonalStart(root,d) ?? root.early_start;
        const len = (toM(root.early_end) - toM(root.early_start) + 1440) % 1440 || 510;
        const earlyEnd = early === root.early_start ? root.early_end : fromM(toM(early) + len);
        const own = personalWindow({ ...rp, is_leader: false }, deps.find((x) => x.id === rp.department_id) ?? root, d);
        const [a, b] = own ?? (i % 2 === 0 ? [early, earlyEnd] : [root.late_start, root.late_end]);
        rows.push({ employee_id: rp.id, start_at: at(d, a).toISOString(), end_at: at(d, b).toISOString(), note: "weekend" });
        blocked.add(`${rp.id}|${k}`);
      });
      for (const w of members.filter(isWeekendOnly)) {
        if (busy(w.id, k)) continue;
        if (w.manual_only) continue;
        const win = w.availability?.[String(wd)];
        const ph = patternHoursFor(w.day_hours, wd);
        if (ph !== undefined && ph <= 0) continue;
        const pw = personalWindow({ ...w, is_leader: false }, deps.find((x) => x.id === w.department_id) ?? root, d);
        const [a, b] = win ?? pw ?? (ph ? [root.early_start, fromM(toM(root.early_start) + Math.round((ph + (ph > 6 ? 0.5 : 0)) * 60))] : [root.late_start, root.late_end]);
        rows.push({ employee_id: w.id, start_at: at(d, a).toISOString(), end_at: at(d, b).toISOString(), note: "weekend" });
        blocked.add(`${w.id}|${k}`);
      }
      if (root.rotation_strategy !== "alternate") {
        for (const rp of duty) {
          const own = patternWorkDays(rp.day_hours) ?? []; const off = compensatoryOffsets(rp,root).filter((o) => !own.includes(addDays(sat,o).getDay()));
          for (const o of off) blocked.add(`${rp.id}|${ymd(addDays(sat, o))}`);
        }
      }
      // Explicit compensatory settings apply to fixed weekend workers as well.
      for (const w of members.filter(isWeekendOnly)) {
        if (w.compensatory_days == null && root.compensatory_days == null) continue;
        const own = patternWorkDays(w.day_hours) ?? []; for (const o of compensatoryOffsets(w,root)) { const day = addDays(sat,o); if (day.getDay()===0||day.getDay()===6||own.includes(day.getDay())) continue; blocked.add(`${w.id}|${ymd(day)}`); }
      }
    }
  }
  return { rows, blocked };
}

/** Full plan for a period: weekend rotation first, then fill remaining normal hours. */
export function planPeriod(kind: HoursPeriod, anchor: Date, emps: Employee[], deps: Department[], shifts: Shift[], absences: Absence[], catalog: DeptShift[] = [], required?: Parameters<typeof autoFill>[10]) {
  const range = periodRange(kind, anchor, 1);
  const wide = { start: addDays(range.start, -7), end: addDays(range.end, 7) };
  const wk = weekendPlan(wide, emps, deps, shifts, absences, catalog);
  const inRange = wk.rows.filter((r) => new Date(r.start_at) >= range.start && new Date(r.start_at) < range.end);
  const all = [...shifts, ...inRange.map((r, i) => ({ ...r, id: `new${i}` }))];
  const short: { employee_id: string; hours: number }[] = [];
  const uncovered: string[] = [];
  const rows = [...inRange, ...autoFill(kind, anchor, emps, deps, all, absences, wk.blocked, short, catalog, uncovered, required)];
  return { rows, short, uncovered };
}
