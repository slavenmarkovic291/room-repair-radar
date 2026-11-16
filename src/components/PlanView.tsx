import { useActiveDept } from "@/lib/active-dept";
import { useMemo, useRef, useState } from "react";
import { format, addDays } from "date-fns";
import { enUS as de } from "date-fns/locale";
import { ArrowDownUp, CalendarIcon, ChevronLeft, ChevronRight, FileDown, FileSpreadsheet, ImageDown, Plus, Trash2 } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";
import { inDept, usePlanData, useDuties, useDepartments, useInvalidate, ABSENCE_LABEL, type Employee, type Shift } from "@/lib/data";
import { holidayMap } from "@/lib/holidays";
import {
  absenceOn, buildPersonList, buildTable, hm, periodTitle, rangeFor, shiftAnchor, shiftLabel, ymd, type Period, type Table,
} from "@/lib/plan";
import { exportExcel, exportPdf, exportPng } from "@/lib/export";
import { ORDER_LABELS, groupOf, planOrder, sameGroup, usePlanOrder, type PlanOrder } from "@/lib/plan-order";
import { hoursStatus, issueText, useCheckShifts, type HoursStatus } from "@/lib/hours-check";
import { rangeLabel } from "@/lib/hours";
import { checkRanges } from "@/lib/hours-check";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";

type Props = {
  editable?: boolean;
  onAdd?: (employeeId?: string, day?: string) => void;
  onEdit?: ((s: Shift) => void) | undefined;
  /** Department ids the viewer may see/manage; undefined = all. */
  allowed?: string[] | undefined;
  /** Fixed department (department portal): no department switcher. */
  lockDept?: string | undefined;
  /** Only superusers may clear a whole schedule. */
  canClear?: boolean | undefined;
};

export function PlanView({ editable, onAdd, onEdit, allowed, lockDept, canClear }: Props) {
  const [period, setPeriod] = useState<Period>("woche");
  const [anchor, setAnchor] = useState(() => new Date());
  const [person, setPerson] = useState<string>("alle");
  const [order, setOrder] = usePlanOrder();
  const { start, end } = rangeFor(period, anchor);
  const { employees, shifts, absences, custom, loading } = usePlanData(start, end);
  const today = useMemo(() => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; }, []);
  const todayEnd = useMemo(() => new Date(today.getTime() + 864e5 - 1), [today]);
  const todayShifts = usePlanData(today, todayEnd).shifts;
  const onToday = useMemo(() => new Set(todayShifts.filter((s) => ymd(new Date(s.start_at)) === ymd(today)).map((s) => s.employee_id)), [todayShifts, today]);
  const duties = useDuties();
  const deps = useDepartments();
  const captureRef = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const invalidate = useInvalidate();

  const depChoices = allowed ? deps.filter((d) => allowed.includes(d.id)) : deps.filter((d) => !d.parent_id);
  const [shared, setDep] = useActiveDept(depChoices.map((d) => d.id), allowed?.[0]);
  const dep = lockDept ?? shared;
  const visible = dep ? employees.filter((e) => inDept(e, dep, deps) && (!allowed || allowed.some((id) => inDept(e, id, deps)))) : [];
  const active = visible.filter((e) => e.active);
  const holidays = useMemo(
    () => holidayMap([start.getFullYear() - 1, start.getFullYear(), start.getFullYear() + 1], custom),
    [start.getFullYear(), custom],
  );
  const emp = visible.find((e) => e.id === person);
  const shown = emp ? [emp] : planOrder(order, active, onToday);
  const depName = deps.find((d) => d.id === dep)?.name;
  const title = `${emp ? emp.name + " · " : `Shift Plan${depName ? " " + depName : ""} · `}${periodTitle(period, anchor)}`;

  const table: Table = emp
    ? buildPersonList(emp, period, anchor, shifts, absences, holidays, title)
    : buildTable(period, anchor, shown, shifts, absences, holidays, title);

  const checkShifts = useCheckShifts(anchor);
  const status = useMemo(() => hoursStatus(active, deps, checkShifts, anchor), [active, deps, checkShifts, anchor]);
  const statusOf = new Map(status.map((x) => [x.employee.id, x]));
  const issues = status.filter((x) => Math.abs(x.diff) >= 0.05);
  const [pending, setPending] = useState<null | (() => Promise<void>)>(null);
  const [showIssues, setShowIssues] = useState(false);
  const exportRun = (fn: () => Promise<void>) => { if (editable && issues.length) setPending(() => fn); else run(fn); };
  const ranges = checkRanges(anchor);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    try { await fn(); } catch (e) { console.error(e); toast.error("Export failed"); } finally { setBusy(false); }
  }

  const days = period === "jahr" ? [] : Array.from({ length: Math.round((end.getTime() - start.getTime()) / 864e5) }, (_, i) => addDays(start, i));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <ToggleGroup type="single" value={period} onValueChange={(v) => v && setPeriod(v as Period)} variant="outline">
          <ToggleGroupItem value="tag">Day</ToggleGroupItem>
          <ToggleGroupItem value="woche">Week</ToggleGroupItem>
          <ToggleGroupItem value="monat">Month</ToggleGroupItem>
          <ToggleGroupItem value="jahr">Year</ToggleGroupItem>
        </ToggleGroup>
        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon" onClick={() => setAnchor(shiftAnchor(period, anchor, -1))} aria-label="Previous"><ChevronLeft /></Button>
          <Button variant="outline" onClick={() => setAnchor(new Date())}>Today</Button>
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" aria-label="Pick date"><CalendarIcon /> {format(anchor, "MMM d, yyyy")}</Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Calendar mode="single" selected={anchor} defaultMonth={anchor} captionLayout="dropdown" startMonth={new Date(2020, 0)} endMonth={new Date(new Date().getFullYear() + 2, 11)} onSelect={(d) => d && setAnchor(d)} className={cn("p-3 pointer-events-auto")} />
            </PopoverContent>
          </Popover>
          <Button variant="outline" size="icon" onClick={() => setAnchor(shiftAnchor(period, anchor, 1))} aria-label="Next"><ChevronRight /></Button>
        </div>
        {!lockDept && depChoices.length > 0 && (
          <Select value={dep} onValueChange={(v) => { setDep(v); setPerson("alle"); }}>
            <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
            <SelectContent>
              {depChoices.map((d) => <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
        <Select value={person} onValueChange={setPerson}>
          <SelectTrigger className="w-56"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="alle">All employees</SelectItem>
            {planOrder(order, visible).map((e) => <SelectItem key={e.id} value={e.id}>{e.name}</SelectItem>)}
          </SelectContent>
        </Select>
        {!emp && (
          <div className="flex items-center gap-1.5">
            <ArrowDownUp className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            <Select value={order} onValueChange={(v) => setOrder(v as PlanOrder)}>
              <SelectTrigger className="w-44" aria-label="Row order"><SelectValue /></SelectTrigger>
              <SelectContent>
                {(Object.keys(ORDER_LABELS) as PlanOrder[]).map((o) => <SelectItem key={o} value={o}>{ORDER_LABELS[o]}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        )}
        <div className="ml-auto flex flex-wrap gap-2">
          {editable && <Button onClick={() => onAdd?.(emp?.id)}><Plus /> Shift</Button>}
          {editable && canClear && <Button variant="destructive" disabled={busy} onClick={() => run(async () => {
            const ids = shown.map((e) => e.id);
            const del = shifts.filter((s) => ids.includes(s.employee_id)).map((s) => s.id);
            if (!del.length) { toast.info("No shifts in this view"); return; }
            if (!confirm(`Delete ${del.length} shifts of ${emp?.name ?? depName} in ${periodTitle(period, anchor)}?`)) return;
            const { error } = await supabase.from("shifts").delete().in("id", del);
            if (error) throw error;
            toast.success(`${del.length} shifts deleted`); invalidate();
          })}><Trash2 /> Clear schedule</Button>}
          <Button variant="outline" disabled={busy} onClick={() => exportRun(() => exportPdf(table))}><FileDown /> PDF</Button>
          <Button variant="outline" disabled={busy} onClick={() => exportRun(() => exportExcel(table))}><FileSpreadsheet /> Excel</Button>
          <Button variant="outline" disabled={busy} onClick={() => exportRun(async () => { if (captureRef.current) await exportPng(captureRef.current, title); })}><ImageDown /> Image</Button>
        </div>
      </div>

      {editable && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {issues.length === 0 ? (
            <span className="rounded-full bg-hours-ok px-3 py-1 font-semibold text-hours-ok-foreground">✓ All hours on target</span>
          ) : (
            <button type="button" onClick={() => setShowIssues((v) => !v)} className="rounded-full bg-hours-warn px-3 py-1 font-semibold text-hours-warn-foreground">
              ⚠ {issues.length} hours deviation{issues.length > 1 ? "s" : ""}
            </button>
          )}
          <span className="text-muted-foreground">Pay period {rangeLabel(ranges.pp)} · LN month {format(ranges.month.start, "MMMM yyyy")}</span>
        </div>
      )}
      {editable && showIssues && issues.length > 0 && <IssueList issues={issues} />}

      <AlertDialog open={!!pending} onOpenChange={(v) => !v && setPending(null)}>
        <AlertDialogContent className="max-h-[90vh] overflow-y-auto">
          <AlertDialogHeader>
            <AlertDialogTitle>Hours deviations – please acknowledge</AlertDialogTitle>
            <AlertDialogDescription>These employees are not on their target hours. You can still export the plan.</AlertDialogDescription>
          </AlertDialogHeader>
          <IssueList issues={issues} />
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => { const fn = pending; setPending(null); if (fn) run(fn); }}>Acknowledge &amp; continue</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <div className="overflow-auto rounded-md border bg-card">
        <div ref={captureRef} className="min-w-max bg-card p-4">
          <h2 className="mb-3 font-display text-xl font-bold tracking-tight">{title}</h2>
          {loading ? (
            <p className="text-muted-foreground">Loading…</p>
          ) : shown.length === 0 ? (
            <p className="text-muted-foreground">No employees added yet.</p>
          ) : emp || period === "jahr" ? (
            <PlainTable t={table} />
          ) : period === "tag" ? (
            <DayTimeline day={start} employees={shown} shifts={shifts} absences={absences} holidays={holidays} order={order} onToday={onToday} onEdit={editable ? onEdit : undefined} />
          ) : (
            <table className="border-collapse text-sm">
              <thead>
                <tr>
                  <th className="sticky left-0 z-10 bg-card p-2 text-left font-display">Employee</th>
                  {days.map((d) => {
                    const k = ymd(d);
                    const hol = holidays.get(k);
                    const we = d.getDay() === 0 || d.getDay() === 6;
                    return (
                      <th key={k} title={hol?.map((h) => `${h.name} (${h.region})`).join("\n")}
                        className={cn("border-l p-1.5 text-center align-bottom font-medium", period === "monat" ? "min-w-14" : "min-w-28", we && "bg-weekend", hol && "bg-holiday text-holiday-foreground")}>
                        <div className="text-xs uppercase">{format(d, "EEE", { locale: de })}</div>
                        <div className="font-mono">{format(d, period === "monat" ? "d" : "MM/dd")}</div>
                        {hol && <div className="max-w-28 truncate text-[10px] font-normal">{hol.map((h) => h.name).join(", ")}</div>}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {shown.map((e, i) => {
                  const boundary = order !== "name" && i > 0 && !sameGroup(order, shown[i - 1]!, e, onToday);
                  return (
                  <tr key={e.id} className={cn("border-t", boundary && "border-t-2 border-t-primary/40")}>
                    <td className={cn("sticky left-0 z-10 bg-card p-2 font-medium whitespace-nowrap", boundary && "border-t-2 border-t-primary/40")}>
                      <span className="mr-2 inline-block size-2.5 rounded-full" style={{ background: e.color }} />{e.name}
                      {groupOf(order, e, onToday) && <span className="mt-0.5 block text-[10px] font-normal text-muted-foreground">{groupOf(order, e, onToday)}</span>}
                      {editable && statusOf.get(e.id) && <HoursChip s={statusOf.get(e.id)!} />}
                    </td>
                    {days.map((d) => {
                      const k = ymd(d);
                      const ab = absenceOn(absences, e.id, k);
                      const own = shifts.filter((s) => s.employee_id === e.id && ymd(new Date(s.start_at)) === k);
                      const we = d.getDay() === 0 || d.getDay() === 6;
                      return (
                        <td key={k}
                          onClick={() => editable && !own.length && onAdd?.(e.id, k)}
                          className={cn("border-l p-1 align-top", we && "bg-weekend", holidays.get(k)?.some((h) => h.region === "Eigen" || h.region === (e.holiday_region ?? "US")) && "bg-holiday/40", editable && "cursor-pointer hover:bg-muted")}>
                          {ab && (
                            <div className={cn("mb-0.5 rounded px-1 text-[11px] font-semibold", ab.type === "krank" ? "bg-sick text-sick-foreground" : "bg-vacation text-vacation-foreground")}>
                              {period === "monat" ? ABSENCE_LABEL[ab.type][0] : ABSENCE_LABEL[ab.type]}
                            </div>
                          )}
                          {own.map((s) => {
                            const du = duties.find((x) => x.id === s.duty_id);
                            const wd = s.work_department_id && s.work_department_id !== e.department_id ? deps.find((x) => x.id === s.work_department_id) : undefined;
                            return (
                            <button key={s.id} type="button" title={[s.note, du?.name, wd && `in ${wd.name}`].filter(Boolean).join(" · ") || undefined}
                              onClick={(ev) => { ev.stopPropagation(); editable && onEdit?.(s); }}
                              className="mb-0.5 block w-full rounded border-l-4 bg-secondary px-1 text-left font-mono text-[11px] leading-tight"
                              style={{ borderLeftColor: e.color }}>
                              {period === "monat" ? <>{hm(s.start_at)}<br />{hm(s.end_at)}</> : shiftLabel(s)}
                              {du && <span className="mt-0.5 block truncate rounded px-0.5 font-sans text-[10px] font-semibold" style={{ background: du.color + "33" }}>{period === "monat" ? du.name.slice(0, 3) : du.name}</span>}
                              {wd && <span className="block truncate font-sans text-[10px] text-muted-foreground">→ {wd.name}</span>}
                              {s.note?.includes("Overtime") && <span className="mt-0.5 block truncate rounded bg-hours-warn px-0.5 font-sans text-[10px] font-semibold text-hours-warn-foreground">{period === "monat" ? "OT" : "Overtime – approval"}</span>}
                            </button>
                            );
                          })}
                        </td>
                      );
                    })}
                  </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          <Legend />
        </div>
      </div>
    </div>
  );
}

function HoursChip({ s }: { s: HoursStatus }) {
  const tone = Math.abs(s.diff) < 0.05 ? "bg-hours-ok text-hours-ok-foreground" : s.diff < -0.05 ? "bg-hours-under text-hours-under-foreground" : s.diff > 0.05 ? "bg-hours-warn text-hours-warn-foreground" : "bg-hours-ok text-hours-ok-foreground";
  return (
    <span title={issueText(s)} className={cn("ml-2 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold", tone)}>
      {s.actual.toFixed(1)} / {s.target} h {s.kind === "week" ? "Wk" : "PP"}{s.weeks.length ? ` · ${s.weeks.map((w) => w.actual.toFixed(0)).join("+")}` : ""}
    </span>
  );
}

function IssueList({ issues }: { issues: HoursStatus[] }) {
  return (
    <ul className="space-y-1 rounded-md border bg-card p-3 text-sm">
      {issues.map((i) => (
        <li key={i.employee.id} className="flex gap-2">
          <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", i.diff < 0 ? "bg-hours-under" : "bg-hours-warn")} />
          <span>{issueText(i)}</span>
        </li>
      ))}
    </ul>
  );
}

function Legend() {
  return (
    <div className="mt-3 flex flex-wrap gap-3 text-xs text-muted-foreground">
      <span className="flex items-center gap-1"><span className="size-3 rounded bg-holiday" /> Holiday (Bavaria / US / custom)</span>
      <span className="flex items-center gap-1"><span className="size-3 rounded bg-vacation" /> Vacation</span>
      <span className="flex items-center gap-1"><span className="size-3 rounded bg-sick" /> Sick</span>
      <span className="flex items-center gap-1"><span className="size-3 rounded bg-weekend border" /> Weekend</span>
    </div>
  );
}

function PlainTable({ t }: { t: Table }) {
  return (
    <table className="border-collapse text-sm">
      <thead><tr>{t.head.map((h, i) => <th key={i} className="border-b p-2 text-left font-display">{h}</th>)}</tr></thead>
      <tbody>
        {t.body.map((r, i) => (
          <tr key={i} className="border-b last:border-0">
            {r.map((c, j) => <td key={j} className={cn("p-2 whitespace-pre-line", j === 0 && "font-medium", j > 0 && "font-mono")}>{c}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function DayTimeline({ day, employees, shifts, absences, holidays, order, onToday, onEdit }: {
  day: Date; employees: Employee[]; shifts: Shift[];
  absences: Parameters<typeof absenceOn>[0]; holidays: ReturnType<typeof holidayMap>; order: PlanOrder; onToday: Set<string>; onEdit?: ((s: Shift) => void) | undefined;
}) {
  const k = ymd(day);
  const hol = holidays.get(k);
  const dayStart = day.getTime();
  return (
    <div className="w-[900px]">
      {hol && <div className="mb-2 rounded bg-holiday px-2 py-1 text-sm text-holiday-foreground">★ {hol.map((h) => `${h.name} (${h.region})`).join(" · ")}</div>}
      <div className="ml-40 flex font-mono text-[10px] text-muted-foreground">
        {Array.from({ length: 24 }, (_, h) => <div key={h} className="flex-1 border-l pl-0.5">{String(h).padStart(2, "0")}</div>)}
      </div>
      {employees.map((e, i) => {
        const boundary = order !== "name" && i > 0 && !sameGroup(order, employees[i - 1]!, e, onToday);
        const ab = absenceOn(absences, e.id, k);
        const own = shifts.filter((s) => s.employee_id === e.id && ymd(new Date(s.start_at)) === k);
        return (
          <div key={e.id} className={cn("flex items-center border-t py-1", boundary && "border-t-2 border-t-primary/40")}>
            <div className="w-40 truncate pr-2 text-sm font-medium">{e.name}
              {groupOf(order, e, onToday) && <span className="block truncate text-[10px] font-normal text-muted-foreground">{groupOf(order, e, onToday)}</span>}
            </div>
            <div className="relative h-7 flex-1 rounded bg-muted">
              {ab && <div className={cn("absolute inset-0 flex items-center px-2 text-xs font-semibold", ab.type === "krank" ? "bg-sick text-sick-foreground" : "bg-vacation text-vacation-foreground")}>{ABSENCE_LABEL[ab.type]}</div>}
              {own.map((s) => {
                const l = Math.max(0, (new Date(s.start_at).getTime() - dayStart) / 864e5) * 100;
                const r = Math.min(100, ((new Date(s.end_at).getTime() - dayStart) / 864e5) * 100);
                return (
                  <button key={s.id} type="button" onClick={() => onEdit?.(s)}
                    className="absolute top-0 h-full overflow-hidden rounded px-1 text-left font-mono text-[11px] text-primary-foreground"
                    style={{ left: `${l}%`, width: `${r - l}%`, background: e.color }}>
                    {shiftLabel(s)}{new Date(s.end_at).getTime() > dayStart + 864e5 && " →"}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
