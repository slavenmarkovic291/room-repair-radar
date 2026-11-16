import { useEffect, useMemo, useState } from "react";
import { addDays, format } from "date-fns";
import { AlertTriangle, Info } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { periodRange, weekStartFor } from "@/lib/hours";
import { ABSENCE_LABEL, useApprovals, useDepartments, useDuties, useDeptShifts, DUTY_KIND, useInvalidate, usePresets, type Absence, type CustomHoliday, type Employee, type Shift } from "@/lib/data";
import { holidayMap } from "@/lib/holidays";
import { absenceOn, shiftHours } from "@/lib/plan";

type Props = {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  shift?: Shift | null;
  defaults?: { employeeId?: string | undefined; day?: string | undefined };
  employees: Employee[];
  absences: Absence[];
  custom: CustomHoliday[];
};

export function ShiftDialog({ open, onOpenChange, shift, defaults, employees, absences, custom }: Props) {
  const invalidate = useInvalidate();
  const [emp, setEmp] = useState("");
  const [day, setDay] = useState("");
  const [from, setFrom] = useState("06:00");
  const [to, setTo] = useState("14:00");
  const [repeat, setRepeat] = useState(1);
  const [note, setNote] = useState("");
  const [dutyId, setDutyId] = useState("none");
  const [workDep, setWorkDep] = useState("home");
  const duties = useDuties();
  const [overlaps, setOverlaps] = useState<Shift[]>([]);
  const [saving, setSaving] = useState(false);

  const presets = usePresets();

  useEffect(() => {
    if (!open) return;
    if (shift) {
      setEmp(shift.employee_id);
      setDay(format(new Date(shift.start_at), "yyyy-MM-dd"));
      setFrom(format(new Date(shift.start_at), "HH:mm"));
      setTo(format(new Date(shift.end_at), "HH:mm"));
      setNote(shift.note ?? "");
      setDutyId(shift.duty_id ?? "none");
      setWorkDep(shift.work_department_id ?? "home");
    } else {
      setDutyId("none"); setWorkDep("home");
      setEmp(defaults?.employeeId ?? "");
      setDay(defaults?.day ?? format(new Date(), "yyyy-MM-dd"));
      setNote("");
    }
    setRepeat(1);
  }, [open, shift, defaults]);

  // Prefill the employee's last used times for new shifts
  useEffect(() => {
    if (!open || shift || !emp) return;
    const e = employees.find((x) => x.id === emp);
    if (e?.default_start && e.default_end) { setFrom(e.default_start); setTo(e.default_end); }
  }, [open, shift, emp, employees]);

  const times = useMemo(() => {
    if (!day) return null;
    const s = new Date(`${day}T${from}`);
    let e = new Date(`${day}T${to}`);
    if (e <= s) e = addDays(e, 1);
    return { s, e, overnight: format(e, "yyyy-MM-dd") !== day };
  }, [day, from, to]);

  const holidays = useMemo(() => {
    if (!day) return [];
    const y = Number(day.slice(0, 4));
    const region = employees.find((x) => x.id === emp)?.holiday_region ?? "US";
    return (holidayMap([y], custom).get(day) ?? []).filter((h) => h.region === "Eigen" || h.region === region);
  }, [day, custom, emp, employees]);

  // Weekly hours check (normal / approved / max)
  const departments = useDepartments();
  const approvals = useApprovals();
  const [weekShifts, setWeekShifts] = useState<Shift[]>([]);
  const [approveOk, setApproveOk] = useState(false);
  const empObj = employees.find((x) => x.id === emp);
  const week = times ? periodRange("week", times.s, weekStartFor(empObj, departments.find((d) => d.id === empObj?.department_id))) : null;
  const catalog = useDeptShifts();
  const empDep = departments.find((d) => d.id === empObj?.department_id);
  const depShifts = (() => {
    const own = catalog.filter((c) => c.department_id === empDep?.id);
    return own.length ? own : catalog.filter((c) => c.department_id === empDep?.parent_id);
  })();
  const weekKey = week ? format(week.start, "yyyy-MM-dd") : "";
  useEffect(() => {
    if (!emp || !week) { setWeekShifts([]); return; }
    supabase.from("shifts").select("*").eq("employee_id", emp).gte("start_at", week.start.toISOString()).lt("start_at", week.end.toISOString())
      .then(({ data }) => setWeekShifts((data ?? []) as Shift[]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [emp, weekKey, open]);
  useEffect(() => setApproveOk(false), [emp, weekKey, from, to, repeat]);
  const paid = times ? shiftHours({ start_at: times.s.toISOString(), end_at: times.e.toISOString() } as Shift) : 0;
  const newCount = !times || !week ? 0 : shift ? 1 : Array.from({ length: Math.max(1, repeat) }, (_, i) => addDays(times.s, i)).filter((d) => d < week.end).length;
  const weekTotal = weekShifts.filter((x) => x.id !== shift?.id).reduce((a, x) => a + shiftHours(x), 0) + paid * newCount;
  const normal = empObj?.weekly_hours != null ? Number(empObj.weekly_hours) : null;
  const maxH = empObj?.max_hours != null ? Number(empObj.max_hours) : null;
  const approved = approvals.filter((a) => a.employee_id === emp && a.week_start === weekKey).reduce((a, x) => a + Number(x.extra_hours), 0);
  const overMax = maxH != null && weekTotal > maxH + 0.01;
  const needsApproval = normal != null && !overMax && weekTotal > normal + approved + 0.01;
  const absence = emp && day ? absenceOn(absences, emp, day) : undefined;
  const weekend = day ? [0, 6].includes(new Date(`${day}T12:00`).getDay()) : false;

  useEffect(() => {
    if (!emp || !times) { setOverlaps([]); return; }
    supabase.from("shifts").select("*").eq("employee_id", emp)
      .lt("start_at", times.e.toISOString()).gt("end_at", times.s.toISOString())
      .then(({ data }) => setOverlaps(((data ?? []) as Shift[]).filter((x) => x.id !== shift?.id)));
  }, [emp, times, shift?.id]);

  async function save() {
    if (!emp || !times) { toast.error("Please select employee and date"); return; }
    if (overMax) { toast.error(`Above maximum of ${maxH} h this week`); return; }
    if (needsApproval && !approveOk) { toast.error("Extra hours need prior approval – tick the box"); return; }
    setSaving(true);
    if (needsApproval && normal != null) {
      await supabase.from("overtime_approvals").insert({ employee_id: emp, week_start: weekKey, extra_hours: Math.round((weekTotal - normal - approved) * 100) / 100, note: note || null });
    }
    const extra = { duty_id: dutyId === "none" ? null : dutyId, work_department_id: workDep === "home" ? null : workDep };
    const dur = times.e.getTime() - times.s.getTime();
    let error;
    if (shift) {
      ({ error } = await supabase.from("shifts").update({
        employee_id: emp, start_at: times.s.toISOString(), end_at: times.e.toISOString(), note: note || null, ...extra,
      }).eq("id", shift.id));
    } else {
      const rows = Array.from({ length: Math.max(1, repeat) }, (_, i) => {
        const s = addDays(times.s, i);
        return { employee_id: emp, start_at: s.toISOString(), end_at: new Date(s.getTime() + dur).toISOString(), note: note || null, ...extra };
      });
      ({ error } = await supabase.from("shifts").insert(rows));
    }
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Saved");
    await Promise.all([
      supabase.from("shift_presets").upsert({ start_time: from, end_time: to }, { onConflict: "start_time,end_time", ignoreDuplicates: true }),
      supabase.from("employees").update({ default_start: from, default_end: to }).eq("id", emp),
    ]);
    invalidate();
    onOpenChange(false);
  }

  async function remove() {
    if (!shift) return;
    const { error } = await supabase.from("shifts").delete().eq("id", shift.id);
    if (error) { toast.error(error.message); return; }
    invalidate();
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>{shift ? "Edit shift" : "New shift"}</DialogTitle></DialogHeader>
        <div className="grid gap-3">
          <div className="grid gap-1.5">
            <Label>Employee</Label>
            <Select value={emp} onValueChange={setEmp}>
              <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
              <SelectContent>{employees.filter((e) => e.active).map((e) => <SelectItem key={e.id} value={e.id}>{e.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div className="grid gap-1.5"><Label>Date</Label><Input type="date" value={day} onChange={(e) => setDay(e.target.value)} /></div>
            <div className="grid gap-1.5"><Label>From</Label><Input type="time" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
            <div className="grid gap-1.5"><Label>To</Label><Input type="time" value={to} onChange={(e) => setTo(e.target.value)} /></div>
          </div>
          {depShifts.length > 0 && (
            <div className="grid gap-1">
              <Label className="text-xs text-muted-foreground">{empDep?.name} shifts</Label>
              <div className="flex flex-wrap gap-1">
                {depShifts.map((c) => (
                  <Button key={c.id} type="button" size="sm" variant={from === c.start_time && to === c.end_time ? "default" : "outline"} className="text-xs" onClick={() => { setFrom(c.start_time); setTo(c.end_time); }}>
                    {c.name && <span className="font-semibold">{c.name}</span>}<span className="font-mono">{c.start_time}–{c.end_time}</span>
                  </Button>
                ))}
              </div>
            </div>
          )}
          <div className="flex flex-wrap gap-1">
            {Array.from(new Map(([["06:00","14:00"],["14:00","22:00"],["22:00","06:00"],["08:00","16:30"],["07:00","19:00"],["19:00","07:00"],["00:00","00:00"], ...presets.map((p) => [p.start_time, p.end_time])] as [string, string][]).map((p) => [p.join("-"), p])).values()).map(([a,b]) => (
              <Button key={a+b} type="button" size="sm" variant="secondary" className="font-mono text-xs" onClick={() => { setFrom(a); setTo(b); }}>
                {a === b ? "24 h" : `${a}–${b}`}
              </Button>
            ))}
          </div>
          {!shift && (
            <div className="grid gap-1.5"><Label>Repeat for how many consecutive days?</Label>
              <Input type="number" min={1} max={31} value={repeat} onChange={(e) => setRepeat(Number(e.target.value))} /></div>
          )}
          <div className="grid grid-cols-2 gap-2">
            <div className="grid gap-1.5"><Label>Duty / task</Label>
              <Select value={dutyId} onValueChange={setDutyId}><SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="none">Regular shift</SelectItem>
                  {duties.map((d) => <SelectItem key={d.id} value={d.id}>{d.name} · {DUTY_KIND[d.kind] ?? d.kind}</SelectItem>)}</SelectContent></Select></div>
            <div className="grid gap-1.5"><Label>Works today in</Label>
              <Select value={workDep} onValueChange={setWorkDep}><SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="home">Own department</SelectItem>
                  {departments.filter((d) => d.id !== empObj?.department_id).map((d) => <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>)}</SelectContent></Select></div>
          </div>
          <div className="grid gap-1.5"><Label>Note</Label><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="optional" /></div>

          <div className="space-y-1.5 text-sm">
            {times?.overnight && <Hint icon="info">Shift ends the next day ({format(times.e, "MM/dd HH:mm")}) · {((times.e.getTime() - times.s.getTime()) / 36e5).toFixed(1)} h</Hint>}
            {holidays.map((h) => <Hint key={h.name} icon="warn" tone="holiday">Holiday: {h.name} ({h.region === "DE" ? "Bavaria" : h.region === "US" ? "USA" : "custom"})</Hint>)}
            {weekend && <Hint icon="info">Weekend</Hint>}
            {absence && <Hint icon="warn" tone="sick">Employee is marked on this day as: {ABSENCE_LABEL[absence.type]}</Hint>}
            {normal != null && times && <Hint icon="info">Week of {format(week!.start, "MM/dd")}: {weekTotal.toFixed(1)} h of {normal} h normal{approved ? ` (+${approved} approved)` : ""}{maxH != null ? ` · max ${maxH}` : ""} · this shift {paid.toFixed(1)} h paid</Hint>}
            {overMax && <Hint icon="warn" tone="sick">Above the maximum of {maxH} h/week – cannot save</Hint>}
            {needsApproval && (
              <label className="flex items-center gap-2 rounded bg-sick px-2 py-1 text-sick-foreground">
                <Checkbox checked={approveOk} onCheckedChange={(v) => setApproveOk(!!v)} />
                {(weekTotal - normal! - approved).toFixed(1)} h above normal – approved in advance
              </label>
            )}
            {overlaps.length > 0 && <Hint icon="warn" tone="sick">Overlaps with {overlaps.length} existing shift(s)</Hint>}
          </div>
        </div>
        <DialogFooter className="gap-2">
          {shift && <Button variant="destructive" onClick={remove}>Delete</Button>}
          <Button onClick={save} disabled={saving}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Hint({ children, icon, tone }: { children: React.ReactNode; icon: "info" | "warn"; tone?: "holiday" | "sick" }) {
  const cls = tone === "holiday" ? "bg-holiday text-holiday-foreground" : tone === "sick" ? "bg-sick text-sick-foreground" : "bg-muted text-muted-foreground";
  return (
    <div className={`flex items-center gap-2 rounded px-2 py-1 ${cls}`}>
      {icon === "warn" ? <AlertTriangle className="size-4" /> : <Info className="size-4" />}{children}
    </div>
  );
}
