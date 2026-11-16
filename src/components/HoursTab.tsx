import { useState } from "react";
import { addDays, format } from "date-fns";
import { Trash2, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { inDept, useApprovals, useDeptShifts, useDepartments, useInvalidate, usePlanData } from "@/lib/data";
import { planPeriod } from "@/lib/rotation";
import { makeRequired, useForecast } from "@/lib/forecast";
import { Switch } from "@/components/ui/switch";
import { useActiveDept } from "@/lib/active-dept";
import { weekStartFor, ruleOf, actualHours, periodRange, rangeLabel, targetHours, type HoursPeriod } from "@/lib/hours";

const PERIOD_LABEL: Partial<Record<HoursPeriod, string>> = { week: "Week", payperiod: "Pay period", month: "Whole month" };
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function HoursTab({ allowed }: { allowed?: string[] }) {
  const [anchor, setAnchor] = useState(format(new Date(), "yyyy-MM-dd"));
  const [kind, setKind] = useState<HoursPeriod>("payperiod");
  const a = new Date(`${anchor}T12:00`);
  const wide = { start: addDays(a, -45), end: addDays(a, 45) };
  const { employees, shifts, absences, custom } = usePlanData(wide.start, wide.end);
  const departments = useDepartments();
  const catalog = useDeptShifts();
  const approvals = useApprovals();
  const invalidate = useInvalidate();
  const [busy, setBusy] = useState(false);
  const forecast = useForecast();
  const [useFc, setUseFc] = useState(false);
  const depChoices = allowed ? departments.filter((d) => allowed.includes(d.id)) : departments.filter((d) => !d.parent_id);
  const [dep, setDep] = useActiveDept(depChoices.map((d) => d.id), allowed?.[0]);
  const scoped = dep ? employees.filter((e) => inDept(e, dep, departments) && (!allowed || allowed.some((id) => inDept(e, id, departments)))) : [];
  const staff = scoped.filter((e) => e.active && e.weekly_hours);

  async function fill() {
    const { rows, short, uncovered } = planPeriod(kind, a, scoped, departments, shifts, absences, catalog,
      useFc ? makeRequired(forecast, [a.getFullYear() - 1, a.getFullYear(), a.getFullYear() + 1], custom) : undefined);
    if (uncovered.length) toast.warning(`Minimum staffing not reached: ${[...new Set(uncovered)].slice(0, 10).join(", ")}`, { duration: 15000 });
    const shortTxt = short.map((x) => `${employees.find((e) => e.id === x.employee_id)?.name}: ${x.hours} h`).join(", ");
    if (!rows.length) { short.length ? toast.warning(`Unassigned (weekly limit or no free days): ${shortTxt}`) : toast.info("Everyone already has their hours"); return; }
    if (!confirm(`Create ${rows.length} shifts automatically?`)) return;
    setBusy(true);
    const { error } = await supabase.from("shifts").insert(rows);
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success(`${rows.length} shifts created`); invalidate();
    if (short.length) toast.warning(`Left unassigned – weekly contract limit or no free days: ${shortTxt}`, { duration: 15000 });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-2 rounded-md border bg-card p-4">
        <div className="grid gap-1.5"><Label>Date in period</Label><Input type="date" value={anchor} onChange={(e) => setAnchor(e.target.value)} /></div>
        <div className="grid gap-1.5"><Label>Department</Label>
          <Select value={dep} onValueChange={setDep}><SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
            <SelectContent>{depChoices.map((d) => <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>)}</SelectContent></Select></div>
        <div className="grid gap-1.5"><Label>Fill period</Label>
          <Select value={kind} onValueChange={(v) => setKind(v as HoursPeriod)}><SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
            <SelectContent>{Object.entries(PERIOD_LABEL).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent></Select></div>
        <Label className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm">
          <Switch checked={useFc} onCheckedChange={setUseFc} /> Generate schedule from occupancy forecast
        </Label>
        <Button onClick={fill} disabled={busy}><Wand2 /> Auto-fill missing hours</Button>
        <p className="w-full text-xs text-muted-foreground">Pay period ({rangeLabel(periodRange("payperiod", a))}) · Week 1 + Week 2 = pay period (Thu–Wed). LN staff are checked per week (Mon–Sun) against their weekly contract hours; everyone else per pay period (2 × weekly hours). "Whole month" fills the calendar month at once; each week still gets exactly its weekly hours (LN Mon–Sun, others Thu–Wed). Auto-fill first covers each department's minimum staff on every day, then spreads the remaining hours over the least staffed days, using the department's shift catalog. Days with vacation/sick or an existing shift are skipped. Weekly contract hours are never exceeded – anything that does not fit is reported as unassigned. Auto shifts are marked "auto".</p>
      </div>
      <div className="overflow-x-auto rounded-md border bg-card">
        <table className="w-full text-sm">
          <thead className="bg-muted text-left"><tr>
            <th className="p-2">Employee</th><th className="p-2">h/week</th>
            <th className="p-2">Week 1</th><th className="p-2">Week 2</th><th className="p-2">Pay period</th>
          </tr></thead>
          <tbody>
            {staff.map((e) => {
              const ws = weekStartFor(e, departments.find((d) => d.id === e.department_id));
              const pp = periodRange("payperiod", a);
              const w1Start = ruleOf(e) === "payperiod" ? pp.start : periodRange("week", a, ws).start;
              const cell = (k: HoursPeriod, at: Date = a) => {
                const r = periodRange(k, at, ws);
                const t = targetHours(k, Number(e.weekly_hours), r, e.holiday_region); const act = actualHours(shifts, e.id, r);
                const relevant = k === "week" || k === ruleOf(e);
                const appr = approvals.filter((x) => x.employee_id === e.id && new Date(`${x.week_start}T12:00`) >= r.start && new Date(`${x.week_start}T12:00`) < r.end).reduce((s, x) => s + Number(x.extra_hours), 0);
                const ok = act >= t - 0.01 && act <= t + appr + 0.01;
                return <td className={`p-2 font-mono ${relevant ? (ok ? "text-green-700" : "font-bold text-destructive") : "text-muted-foreground"}`}>{act.toFixed(1)} / {t.toFixed(1)}{appr ? ` (+${appr} ok)` : ""}</td>;
              };
              return <tr key={e.id} className="border-t"><td className="p-2 font-medium">{e.name} <span className="text-xs text-muted-foreground">{e.position_type}</span></td><td className="p-2 font-mono">{e.weekly_hours}</td>{cell("week", w1Start)}{cell("week", addDays(w1Start, 7))}{cell("payperiod")}</tr>;
            })}
            {!staff.length && <tr><td colSpan={5} className="p-4 text-muted-foreground">Set weekly hours for employees in the Employees tab.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

