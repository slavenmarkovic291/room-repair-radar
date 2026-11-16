import { patternHoursFor, patternWorkDays } from "./day-pattern";
import { personalWindow } from "./shift-times";
import { addDays, differenceInCalendarDays, eachDayOfInterval, endOfMonth, format, startOfDay, startOfMonth } from "date-fns";
import type { Absence, Department, DeptShift, Employee, Shift } from "./data";
import { absenceOn, breakFor, shiftHours, ymd } from "./plan";
import { holidayMap } from "./holidays";
import { assignmentOrder,shiftMinimum,seasonalStart,fixedWeekend,catalogStart } from './scheduling-rules';

export const OVERTIME_NOTE = "auto · Overtime – approval required";

/** First day of a known pay period (Thursday). Periods repeat every 14 days. */
export const PAY_PERIOD_ANCHOR = new Date(2026, 9, 8);

export type HoursPeriod = "week" | "payperiod" | "month";
/** Stored value "month" is kept for existing LN records but now means: weekly contract hours, Mon–Sun week. */
export const HOURS_RULE_LABEL: Record<string, string> = {
  payperiod: "Pay period (2 weeks, Thu–Wed)",
  month: "Weekly (Mon–Sun, LN)",
};
export const ruleOf = (e: Employee): "week" | "payperiod" => (e.hours_rule === "month" ? "week" : "payperiod");

/** Pay-period people use Thu–Wed weeks (2 weeks = 1 pay period); LN weeks run Mon–Sun. */
export const weekStartFor = (e: Employee | undefined, dep: Department | undefined) =>
  e ? (ruleOf(e) === "payperiod" ? 4 : 1) : dep?.week_start ?? 1;

/** Gross shift length (incl. unpaid break) needed for the given paid hours. */
export const grossFor = (paid: number) => (paid > 5.5 ? paid + 0.5 : paid);

export function periodRange(kind: HoursPeriod, anchor: Date, weekStart = 1) {
  const d = startOfDay(anchor);
  if (kind === "week") {
    const diff = (d.getDay() - weekStart + 7) % 7;
    const s = addDays(d, -diff);
    return { start: s, end: addDays(s, 7) };
  }
  if (kind === "payperiod") {
    const n = Math.floor(differenceInCalendarDays(d, PAY_PERIOD_ANCHOR) / 14);
    const s = addDays(PAY_PERIOD_ANCHOR, n * 14);
    return { start: s, end: addDays(s, 14) };
  }
  return { start: startOfMonth(d), end: addDays(endOfMonth(d), 1) };
}

/** Mon–Fri days in the range that are not a holiday of the given region. */
export function workDaysIn(range: { start: Date; end: Date }, region = "US") {
  const hol = holidayMap([range.start.getFullYear(), range.end.getFullYear()], []);
  return eachDayOfInterval({ start: range.start, end: addDays(range.end, -1) })
    .filter((d) => d.getDay() !== 0 && d.getDay() !== 6 && !(hol.get(ymd(d)) ?? []).some((h) => h.region === region)).length;
}

export function targetHours(kind: HoursPeriod, weekly: number, range: { start: Date; end: Date }, region = "US") {
  if (kind === "week") return weekly;
  if (kind === "payperiod") return weekly * 2;
  // Whole month: weekly contract hours prorated over the days; the per-week cap still limits each week
  void region;
  return Math.round(weekly * (differenceInCalendarDays(range.end, range.start) / 7) * 100) / 100;
}

export function actualHours(shifts: Pick<Shift, "employee_id" | "start_at" | "end_at">[], empId: string, range: { start: Date; end: Date }) {
  return shifts
    .filter((s) => s.employee_id === empId && new Date(s.start_at) >= range.start && new Date(s.start_at) < range.end)
    .reduce((a, s) => a + shiftHours(s as Shift), 0);
}

const toMin = (t: string) => { const [h, m] = t.split(":").map(Number); return (h ?? 0) * 60 + (m ?? 0); };
type Row = { employee_id: string; start_at: string; end_at: string; note: string | null };
type Tpl = { start: number; gross: number; paid: number };

/**
 * Auto-planning:
 * 1. Cover the department's minimum staff on every day.
 * 2. Spread remaining hours over the days with the fewest people.
 * Weekly contract hours are a hard cap; what does not fit is reported in `short`.
 */
export function autoFill(
  kind: HoursPeriod, anchor: Date, employees: Employee[], departments: Department[], shifts: Shift[], absences: Absence[],
  blocked: Set<string> = new Set(), short: { employee_id: string; hours: number }[] = [],
  catalog: DeptShift[] = [], uncovered: string[] = [],
  required?: (root: Department, d: Date) => { staff: number; holiday?: string | undefined },
) {
  const need = (root: Department | undefined, d: Date) =>
    !root ? { staff: 0 } : required ? required(root, d) : { staff: Number(root.min_staff?.[d.getDay()] ?? 0) };
  const rows: Row[] = [];
  const pool: Row[] = shifts.map((s) => ({ employee_id: s.employee_id, start_at: s.start_at, end_at: s.end_at, note: s.note }));
  const depOf = (id: string | null) => departments.find((d) => d.id === id);
  const rootOf = (e: Employee) => { const d = depOf(e.department_id); return d?.parent_id ? depOf(d.parent_id) ?? d : d; };
  const staff = employees.filter((e) => e.active && e.weekly_hours && !e.manual_only);

  const info = new Map(staff.map((e) => {
    const dep = depOf(e.department_id);
    const range = periodRange(kind, anchor, weekStartFor(e, dep));
    const target = targetHours(kind, Number(e.weekly_hours), range, e.holiday_region);
    return [e.id, { dep, root: rootOf(e), range, rest: target - actualHours(pool, e.id, range), ws: weekStartFor(e, dep),
      workDays: patternWorkDays(e.day_hours) ? [...new Set([...(fixedWeekend(e) ? [0,6] : []), ...patternWorkDays(e.day_hours)!])] : fixedWeekend(e) ? [0,6] : (e.availability ? Object.keys(e.availability).map(Number) : dep?.work_days ?? [0, 1, 2, 3, 4, 5, 6]) }];
  }));

  const hasShift = (id: string, k: string) => pool.some((s) => s.employee_id === id && ymd(new Date(s.start_at)) === k);
  const weekUsed = (e: Employee, d: Date) => actualHours(pool, e.id, periodRange("week", d, info.get(e.id)!.ws));
  const room = (e: Employee, d: Date) => Math.min(info.get(e.id)!.rest, Number(e.weekly_hours) - weekUsed(e, d));
  const canWork = (e: Employee, d: Date) => {
    const i = info.get(e.id)!; const k = ymd(d);
    return d >= i.range.start && d < i.range.end && i.workDays.includes(d.getDay()) && !blocked.has(`${e.id}|${k}`)
      && !absenceOn(absences, e.id, k) && !hasShift(e.id, k);
  };
  const staffOn = (rootId: string | undefined, k: string) =>
    new Set(pool.filter((s) => ymd(new Date(s.start_at)) === k && rootOf(staff.find((x) => x.id === s.employee_id) ?? ({} as Employee))?.id === rootId)
      .map((s) => s.employee_id)).size;

  function templates(e: Employee, d: Date): Tpl[] {
    const i = info.get(e.id)!;
    const pw = personalWindow(e, i.dep ?? i.root, d);
    if (pw) {
      const ph0 = patternHoursFor(e.day_hours, d.getDay());
      if (ph0 !== undefined && ph0 <= 0) return [];
      let g = (toMin(pw[1]) - toMin(pw[0])) / 60; if (g <= 0) g += 24;
      return [{ start: toMin(pw[0]), gross: g, paid: g - breakFor(g) }];
    }
    const own = catalog.filter((c) => c.department_id === i.dep?.id);
    const list = own.length ? own : catalog.filter((c) => c.department_id === i.root?.id);
    let t: Tpl[] = list.map((c) => { const dep=i.dep??i.root;const start=toMin(dep?catalogStart(c,list,dep,d):c.start_time);let g = (toMin(c.end_time) - toMin(c.start_time)) / 60; if (g <= 0) g += 24; /* seasonal start keeps shift length */ return { start, gross: g, paid: g - breakFor(g) }; });
    if (!t.length) {
      const dep = i.dep;
      const starts = dep?.shift_starts?.length ? dep.shift_starts : [dep?.day_start ?? "07:30"];
      const seasonal = dep ? seasonalStart(dep,d) : null;
      const adjustedStarts = seasonal ? starts.map((s,index)=>index===0?seasonal:s) : starts;
      const blocks = dep?.shift_blocks?.length ? dep.shift_blocks.map(Number) : [Number(dep?.shift_hours ?? 8)];
      t = adjustedStarts.flatMap((s) => blocks.map((b) => ({ start: toMin(s), gross: grossFor(b), paid: b })))
        .filter((x) => x.start + x.gross * 60 <= toMin(dep?.day_end ?? "23:59"));
    }
    const ph = patternHoursFor(e.day_hours, d.getDay());
    if (ph !== undefined) {
      if (ph <= 0) return [];
      const exact = t.filter((x) => Math.abs(x.paid - ph) < 0.01);
      if (exact.length) t = exact;
      else { const starts = [...new Set(t.map((x) => x.start))]; t = (starts.length ? starts : [toMin(i.dep?.day_start ?? "07:30")]).map((s) => ({ start: s, gross: grossFor(ph), paid: ph })); }
    }
    const win = e.availability?.[String(d.getDay())];
    if (win) {
      const [a, b] = [toMin(win[0]), toMin(win[1])];
      const inside = t.filter((x) => x.start >= a && x.start + x.gross * 60 <= b);
      if (inside.length) return inside;
      const g = (b - a) / 60; return [{ start: a, gross: g, paid: g - breakFor(g) }];
    }
    return t;
  }

  function assign(e: Employee, d: Date, idx: number, coverage = false) {
    const r = room(e, d);
    if (r < 1) return false;
    const t = templates(e, d);
    if (!t.length) return false;
    const fit = t.filter((x) => x.paid <= r + 0.01);
    const minOf = (iso: string) => new Date(iso).getHours() * 60 + new Date(iso).getMinutes();
    const filler = e.schedule_role === "filler";
    // Fixed staff repeat the start of their nearest existing shift all week
    const ref = filler || e.is_leader ? undefined : pool.filter((s) => s.employee_id === e.id)
      .sort((a, b) => Math.abs(new Date(a.start_at).getTime() - d.getTime()) - Math.abs(new Date(b.start_at).getTime() - d.getTime()))[0];
    const refMin = ref ? minOf(ref.start_at) : undefined;
    // Fillers take the start time that is least covered in their group that day
    const k = ymd(d); const rootId = info.get(e.id)!.root?.id;
    const used = pool.filter((s) => ymd(new Date(s.start_at)) === k && rootOf(staff.find((x) => x.id === s.employee_id) ?? ({} as Employee))?.id === rootId).map((s) => minOf(s.start_at));
    const cover = (x: Tpl) => used.filter((m) => m === x.start).length;
    const order = (a: Tpl, b: Tpl) =>
      e.is_leader && !coverage ? a.start - b.start
      : filler || coverage ? cover(a) - cover(b) || (refMin != null ? Math.abs(a.start - refMin) - Math.abs(b.start - refMin) : 0) || a.start - b.start
      : refMin != null ? Math.abs(a.start - refMin) - Math.abs(b.start - refMin) : 0;
    // Leaders start first unless the earliest post is already taken
    const leaderOrder = (a: Tpl, b: Tpl) => (cover(a) > 0 ? 1 : 0) - (cover(b) > 0 ? 1 : 0) || a.start - b.start;
    const choose = (list: Tpl[]) => e.is_leader ? [...list].sort(coverage ? leaderOrder : order)[0]!
      : filler || coverage || refMin != null ? [...list].sort(order)[0]! : list[idx % list.length]!;
    // Only full shifts from the catalog – never 1-hour fragments or cut-off night shifts
    const startAt = (x: Tpl) => { const s0 = new Date(d); s0.setHours(0, x.start, 0, 0); return s0.getTime(); };
    let usable = fit.filter((x) => x.paid >= 4 - 0.01 && restOk(e.id, startAt(x), startAt(x) + x.gross * 36e5));
    // Odd weekly hours (e.g. 38.5): the remaining hours become one shortened shift at the usual start
    if (!usable.length && !fit.length && r >= 4 - 0.01 && patternHoursFor(e.day_hours, d.getDay()) === undefined) {
      const paid = Math.floor(r * 4 + 1e-6) / 4;
      usable = [...new Set(t.map((x) => x.start))].map((start) => ({ start, gross: grossFor(paid), paid }))
        .filter((x) => restOk(e.id, startAt(x), startAt(x) + x.gross * 36e5));
    }
    if (!usable.length) return false;
    const best = Math.max(...usable.map((x) => x.paid));
    const top = usable.filter((x) => Math.abs(x.paid - best) < 0.01).sort((a, b) => a.start - b.start);
    const pick: Tpl = choose(filler || coverage ? usable : top);
    const s = new Date(d); s.setHours(0, pick.start, 0, 0);
    const row = { employee_id: e.id, start_at: s.toISOString(), end_at: new Date(s.getTime() + pick.gross * 36e5).toISOString(), note: "auto" };
    rows.push(row); pool.push(row);
    info.get(e.id)!.rest -= pick.paid;
    return true;
  }

  const span = periodRange(kind, anchor, 4);
  const days = eachDayOfInterval({ start: addDays(span.start, -6), end: addDays(span.end, 6) });
  const roots = [...new Map(staff.map((e) => rootOf(e)).filter(Boolean).map((r) => [r!.id, r!])).values()];

  // 0) Round-the-clock posts (e.g. Front Desk Day / Late / Night audit): each must be staffed every day
  const REST = 8 * 36e5;
  const restOk = (id: string, s: number, en: number) => pool.every((p) => p.employee_id !== id
    || new Date(p.end_at).getTime() + REST <= s || en + REST <= new Date(p.start_at).getTime());
  for (const root of roots) {
    const posts = catalog.filter((c) => (c.required || c.min_staff_by_day?.some(n=>n>0)) && (c.department_id === root.id || depOf(c.department_id)?.parent_id === root.id))
      .sort((a, b) => Number(b.required)-Number(a.required) || toMin(b.start_time) - toMin(a.start_time));
    if (!posts.length) continue;
    // Night first, then late, then day: if hours run out, the gap lands on daytime where managers can step in
    for (const p of posts) for (const d of days.filter((x) => x >= span.start && x < span.end)) {
      const k = ymd(d);
      const minimum = shiftMinimum(p,d.getDay());
      if (minimum === 0) continue;
      const members = staff.filter((e) => rootOf(e)?.id === root.id && d >= info.get(e.id)!.range.start && d < info.get(e.id)!.range.end);
      if (!members.length) continue;
      for (let slot=0;slot<minimum;slot++) {
        const st = toMin(catalogStart(p,catalog,depOf(p.department_id)??root,d));
        let g = (toMin(p.end_time) - toMin(p.start_time)) / 60; if (g <= 0) g += 24;
        const paid = g - breakFor(g);
        const s = new Date(d); s.setHours(0, st, 0, 0);
        const en = s.getTime() + g * 36e5;
        const taken = new Set(pool.filter((x) => new Date(x.start_at).getTime() === s.getTime() && new Date(x.end_at).getTime() >= en
          && rootOf(employees.find((y) => y.id === x.employee_id) ?? ({} as Employee))?.id === root.id).map(x=>x.employee_id)).size;
        if (taken >= minimum) break;
        const prev = ymd(addDays(d, -1));
        const samePostYesterday = (e: Employee) => pool.some((x) => x.employee_id === e.id && ymd(new Date(x.start_at)) === prev
          && new Date(x.start_at).getHours() * 60 + new Date(x.start_at).getMinutes() === st);
        // Staff with their own shift times (A/B weeks, winter, weekend, leader) only take a post matching that day's own time
        // Fixed weekday hours (e.g. Quincy 5 h) only take a post of exactly that length
        const ownFits = (e: Employee) => {
          const ph = patternHoursFor(e.day_hours, d.getDay());
          if (ph !== undefined && Math.abs(ph - paid) > 0.01) return false;
          const i = info.get(e.id)!; const w = personalWindow(e, i.dep ?? i.root, d);
          return !w || (toMin(w[0]) === st && toMin(w[1]) === (st + g * 60) % 1440);
        };
        const c = members.filter((e) => ownFits(e) && canWork(e, d) && room(e, d) >= paid - 0.01 && restOk(e.id, s.getTime(), en)
          && (!e.availability?.[String(d.getDay())] || (toMin(e.availability[String(d.getDay())]![0]) <= st && st + g * 60 <= toMin(e.availability[String(d.getDay())]![1]))))
          .sort((a, b) => Number(samePostYesterday(b)) - Number(samePostYesterday(a))
            || assignmentOrder(a,b,root)
            || info.get(b.id)!.rest - info.get(a.id)!.rest);
        let e = c[0]; let over = false;
        if (!e) {
          // No one left within normal hours: use max hours (overtime, needs approval) so the post is never empty
          const ot = (x: Employee) => Number(x.max_hours ?? x.weekly_hours) - weekUsed(x, d);
          e = p.required ? members.filter((x) => ownFits(x) && canWork(x, d) && ot(x) >= paid - 0.01 && restOk(x.id, s.getTime(), en)
            && (!x.availability?.[String(d.getDay())] || (toMin(x.availability[String(d.getDay())]![0]) <= st && st + g * 60 <= toMin(x.availability[String(d.getDay())]![1]))))
            .sort((a, b) => assignmentOrder(a,b,root) || Number(samePostYesterday(b)) - Number(samePostYesterday(a)) || ot(b) - ot(a))[0] : undefined;
          over = !!e;
        }
        if (!e) { uncovered.push(`${root.name} ${format(d, "EEE MM/dd")} ${p.name || p.start_time} ${p.start_time}–${p.end_time}`); continue; }
        const row = { employee_id: e.id, start_at: s.toISOString(), end_at: new Date(en).toISOString(), note: over ? OVERTIME_NOTE : "auto" };
        rows.push(row); pool.push(row);
        info.get(e.id)!.rest -= paid;
      }
    }
  }

  // 0b) Fixed weekday patterns are placed on their own days before coverage and fillers
  for (const e of staff.filter((x) => patternWorkDays(x.day_hours))) {
    for (const d of days) if (d >= span.start && d < span.end && (patternHoursFor(e.day_hours, d.getDay()) ?? 0) > 0 && canWork(e, d)) assign(e, d, 0);
  }

  // 1) Minimum coverage on every day
  for (const d of days) {
    const k = ymd(d);
    for (const root of roots) {
      const members = staff.filter((e) => rootOf(e)?.id === root.id && d >= info.get(e.id)!.range.start && d < info.get(e.id)!.range.end);
      if (!members.length) continue;
      const min = need(root, d).staff;
      let count = staffOn(root.id, k);
      while (count < min) {
        const c = members.filter((e) => canWork(e, d) && room(e, d) >= 1)
          .sort((a, b) => assignmentOrder(a,b,root) || info.get(b.id)!.rest - info.get(a.id)!.rest || weekUsed(a, d) - weekUsed(b, d));
        if (!c.length || !assign(c[0]!, d, count, true)) { uncovered.push(`${root.name} ${format(d, "EEE MM/dd")}`); break; }
        count++;
      }
    }
  }

  // 2) Spread remaining hours: round-robin, always on the least staffed day
  const orderedStaff = [...staff].sort((a,b) => {
    const rootA = rootOf(a), rootB = rootOf(b);
    return rootA && rootA.id === rootB?.id ? assignmentOrder(a,b,rootA) : 0;
  });
  for (let guard = 0; guard < 60; guard++) {
    let progress = false;
    for (const e of orderedStaff) {
      if (info.get(e.id)!.rest < 1) continue;
      const root = info.get(e.id)!.root?.id;
      const opts = eachDayOfInterval({ start: info.get(e.id)!.range.start, end: addDays(info.get(e.id)!.range.end, -1) })
        .filter((d) => canWork(e, d) && room(e, d) >= 1)
        .map((d) => {
          const nd = need(info.get(e.id)!.root, d);
          const n = staffOn(root, ymd(d));
          // Days still below the required staff first; full days and holidays (skeleton crew) last
          return { d, n, w: weekUsed(e, d), over: (n >= nd.staff ? 1 : 0) + (nd.holiday ? 2 : 0), gap: nd.staff - n };
        })
        .sort((a, b) => a.over - b.over || b.gap - a.gap || a.n - b.n || a.w - b.w);
      if (opts[0] && assign(e, opts[0].d, opts[0].n)) progress = true;
    }
    if (!progress) break;
  }

  for (const e of staff) { const r = info.get(e.id)!.rest; if (r > 0.01) short.push({ employee_id: e.id, hours: Math.round(r * 100) / 100 }); }
  moveShortDay(rows, pool, staff, (e) => info.get(e.id)!.ws);
  return rows;
}

export const rangeLabel = (r: { start: Date; end: Date }) =>
  `${format(r.start, "EEE MM/dd")} – ${format(addDays(r.end, -1), "EEE MM/dd/yyyy")}`;

/**
 * The shortened shift of a week belongs on the last workday before the days off
 * (Fri with a free weekend, Wed when Thu/Fri are off), or on the employee's chosen short day.
 * Only lengths of new auto rows are swapped; start times stay.
 */
export function moveShortDay(rows: Row[], pool: Row[], staff: Employee[], wsOf: (e: Employee) => number) {
  const len = (r: Row) => new Date(r.end_at).getTime() - new Date(r.start_at).getTime();
  for (const e of staff) {
    if (patternWorkDays(e.day_hours)) continue;
    const mine = rows.filter((r) => r.employee_id === e.id && r.note === "auto");
    const weeks = new Map<string, Row[]>();
    for (const r of mine) { const k = ymd(periodRange("week", new Date(r.start_at), wsOf(e)).start); weeks.set(k, [...(weeks.get(k) ?? []), r]); }
    const days = new Set(pool.filter((p) => p.employee_id === e.id).map((p) => ymd(new Date(p.start_at))));
    const pref = (e.shift_times as { short?: number } | null)?.short;
    for (const list of weeks.values()) {
      list.sort((a, b) => a.start_at.localeCompare(b.start_at));
      const max = Math.max(...list.map(len));
      const shorty = list.filter((r) => len(r) < max - 6e4);
      if (shorty.length !== 1) continue;
      const s = shorty[0]!;
      const target = pref != null ? list.find((r) => new Date(r.start_at).getDay() === pref)
        : list.find((r) => !days.has(ymd(addDays(new Date(r.start_at), 1))));
      if (!target || target === s || len(target) !== max) continue;
      const ls = len(s), lt = len(target);
      s.end_at = new Date(new Date(s.start_at).getTime() + lt).toISOString();
      target.end_at = new Date(new Date(target.start_at).getTime() + ls).toISOString();
    }
  }
}
