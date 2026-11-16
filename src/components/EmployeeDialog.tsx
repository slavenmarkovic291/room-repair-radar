import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useDepartments, usePositions, useInvalidate, type Availability, type Employee } from "@/lib/data";
import { HOURS_RULE_LABEL } from "@/lib/hours";
import { breakFor } from "@/lib/plan";
import { setStaffLogin } from "@/lib/staff-login.functions";
import { PATTERN_PRESETS, patternTotal } from "@/lib/day-pattern";
import { format, startOfWeek } from "date-fns";
import type { ShiftTimes } from "@/lib/shift-times";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const SHIFT_ROWS: [Exclude<keyof ShiftTimes, "anchor" | "short">, string][] = [
  ["a", "Week A"], ["b", "Week B"], ["a_winter", "Week A (winter)"], ["b_winter", "Week B (winter)"], ["we", "Weekend"], ["we_winter", "Weekend (winter)"],
];
const toMin = (t: string) => { const [h, m] = t.split(":").map(Number); return (h ?? 0) * 60 + (m ?? 0); };

export function EmployeeDialog({ employee, onClose }: { employee: Employee | null; onClose: () => void }) {
  const departments = useDepartments();
  const invalidate = useInvalidate();
  const positions = usePositions();
  const [f, setF] = useState<Employee | null>(null);
  const [limited, setLimited] = useState(false);
  const [user, setUser] = useState("");
  const [pin, setPin] = useState("");
  const [usePattern, setUsePattern] = useState(false);
  useEffect(() => { setF(employee); setLimited(!!employee?.availability); setUser(employee?.username ?? ""); setPin(""); setUsePattern(!!employee?.day_hours && Object.keys(employee.day_hours).length > 0); }, [employee]);
  if (!f) return null;
  const set = (p: Partial<Employee>) => setF({ ...f, ...p });
  const av: Availability = f.availability ?? {};

  function applyPosition(code: string) {
    const p = positions.find((x) => x.code === code);
    if (!p) return set({ position_type: code || null });
    set({ position_type: code, weekly_hours: Number(p.normal_hours), max_hours: Number(p.max_hours), hours_rule: p.rule, holiday_region: p.region });
  }
  function setDay(i: number, win: [string, string] | null) {
    const next = { ...av };
    if (win) next[String(i)] = win; else delete next[String(i)];
    set({ availability: next });
  }
  const availHours = Object.values(av).reduce((s, [a, b]) => { const g = (toMin(b) - toMin(a)) / 60; return s + g - breakFor(g); }, 0);

  async function save() {
    if (!f) return;
    const { error } = await supabase.from("employees").update({
      name: f.name, position: f.position, position_type: f.position_type, department_id: f.department_id,
      weekly_hours: f.weekly_hours, max_hours: f.max_hours, hours_rule: f.hours_rule, holiday_region: f.holiday_region,
      availability: limited ? f.availability ?? {} : null, is_leader: f.is_leader, schedule_role: f.schedule_role,
      day_hours: usePattern ? f.day_hours ?? {} : null,
      manual_only: !!f.manual_only, shift_times: f.shift_times ?? null,
      default_start: f.default_start, default_end: f.default_end,
    }).eq("id", f.id);
    if (error) { toast.error(error.message); return; }
    if (user.trim() && (user.trim().toLowerCase() !== (f.username ?? "") || pin)) {
      try { await setStaffLogin({ data: { employeeId: f.id, username: user, pin: pin || undefined } }); }
      catch (e) { toast.error(e instanceof Error ? e.message : "Login could not be saved"); return; }
    }
    toast.success("Saved"); invalidate(); onClose();
  }

  return (
    <Dialog open={!!employee} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{f.name}</DialogTitle></DialogHeader>
        <div className="grid gap-3">
          <div className="grid grid-cols-2 gap-2">
            <div className="grid gap-1.5"><Label>Name</Label><Input value={f.name} onChange={(e) => set({ name: e.target.value })} /></div>
            <div className="grid gap-1.5"><Label>Job title</Label><Input value={f.position ?? ""} onChange={(e) => set({ position: e.target.value || null })} /></div>
            <div className="grid gap-1.5"><Label>Position</Label>
              <Input list="position-codes" value={f.position_type ?? ""} placeholder="e.g. LN 39, Flex 15" onChange={(e) => applyPosition(e.target.value)} />
              <datalist id="position-codes">{positions.map((p) => <option key={p.id} value={p.code}>{`${p.normal_hours} h · max ${p.max_hours}`}</option>)}</datalist>
              <span className="text-[11px] text-muted-foreground">Pick a saved position to fill the hours, or type any label. Hours below stay editable.</span></div>
            <div className="grid gap-1.5"><Label>Department</Label>
              <Select value={f.department_id ?? "none"} onValueChange={(v) => set({ department_id: v === "none" ? null : v })}><SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="none">None</SelectItem>{departments.map((d) => <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>)}</SelectContent></Select></div>
            <div className="grid gap-1.5"><Label>Target h/week</Label><Input type="number" step="0.5" value={f.weekly_hours ?? ""} onChange={(e) => set({ weekly_hours: e.target.value === "" ? null : Number(e.target.value) })} /></div>
            <div className="grid gap-1.5"><Label>Max h/week</Label><Input type="number" step="0.5" value={f.max_hours ?? ""} onChange={(e) => set({ max_hours: e.target.value === "" ? null : Number(e.target.value) })} /></div>
            <div className="grid gap-1.5"><Label>Pay rule</Label>
              <Select value={f.hours_rule === "month" ? "month" : "payperiod"} onValueChange={(v) => set({ hours_rule: v })}><SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{Object.entries(HOURS_RULE_LABEL).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent></Select></div>
            <div className="grid gap-1.5"><Label>Holidays</Label>
              <Select value={f.holiday_region} onValueChange={(v) => set({ holiday_region: v })}><SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="DE">German (Bavaria)</SelectItem><SelectItem value="US">US</SelectItem></SelectContent></Select></div>
            <div className="grid gap-1.5 col-span-2"><Label>Scheduling role</Label>
              <Select value={f.schedule_role} onValueChange={(v) => set({ schedule_role: v })}><SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="fixed">Fixed – same shift every day of the week</SelectItem>
                  <SelectItem value="filler">Filler – covers the times that are still open</SelectItem>
                </SelectContent></Select></div>
          </div>
          <div className="grid gap-2 rounded-md border p-2">
            <span className="text-sm font-medium">App login (employee sees only their department, read-only)</span>
            <div className="grid grid-cols-2 gap-2">
              <div className="grid gap-1.5"><Label>Username</Label><Input value={user} autoComplete="off" placeholder="e.g. tom.m" onChange={(e) => setUser(e.target.value)} /></div>
              <div className="grid gap-1.5"><Label>{f.user_id ? "New PIN (optional)" : "PIN"}</Label><Input value={pin} inputMode="numeric" autoComplete="new-password" maxLength={8} placeholder="4–8 digits" onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} /></div>
            </div>
            {f.user_id && <span className="text-[11px] text-muted-foreground">Login active. Leave PIN empty to keep the current one.</span>}
          </div>
          <Label className="flex items-center gap-2"><Checkbox checked={!!f.manual_only} onCheckedChange={(v) => set({ manual_only: !!v })} /> Manual only – auto-fill never plans this person</Label>
          <Label className="flex items-center gap-2"><Checkbox checked={f.is_leader} onCheckedChange={(v) => set({ is_leader: !!v })} /> Leader – chooses own shift</Label>
          {f.is_leader && (
            <div className="flex items-center gap-2 text-sm pl-6">
              <Input type="time" className="h-8 w-28" value={f.default_start ?? ""} onChange={(e) => set({ default_start: e.target.value || null })} aria-label="Leader shift start" />
              <span>–</span>
              <Input type="time" className="h-8 w-28" value={f.default_end ?? ""} onChange={(e) => set({ default_end: e.target.value || null })} aria-label="Leader shift end" />
            </div>
          )}

          <div className="flex items-center gap-2 text-sm">
            <span>Short day</span>
            <select className="h-8 rounded-md border bg-background px-2" aria-label="Short day"
              value={f.shift_times?.short ?? ""}
              onChange={(e) => { const n = { ...(f.shift_times ?? {}) }; if (e.target.value === "") delete n.short; else n.short = Number(e.target.value); set({ shift_times: Object.keys(n).length ? n : null }); }}>
              <option value="">Auto – last day before days off</option>
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((n, i) => <option key={i} value={i}>{n}</option>)}
            </select>
          </div>
          <Label className="flex items-center gap-2"><Checkbox checked={!!f.shift_times?.anchor} onCheckedChange={(v) => set({ shift_times: v ? { ...(f.shift_times ?? {}), anchor: format(startOfWeek(new Date(), { weekStartsOn: 1 }), "yyyy-MM-dd") } : (f.shift_times?.short != null ? { short: f.shift_times.short } : null) })} /> Own shift times (alternating weeks, winter, weekend)</Label>
          {f.shift_times?.anchor && (
            <div className="grid gap-1.5 rounded-md border p-2 text-sm">
              <div className="flex items-center gap-2"><span className="w-36">Week A starts (Mon)</span>
                <Input type="date" className="h-8 w-40" value={f.shift_times.anchor ?? ""} onChange={(e) => set({ shift_times: { ...f.shift_times, anchor: e.target.value } })} /></div>
              {SHIFT_ROWS.map(([key, label]) => {
                const w = f.shift_times?.[key] as [string, string] | undefined;
                const put = (v: [string, string] | undefined) => { const n = { ...f.shift_times }; if (v) n[key] = v; else delete n[key]; set({ shift_times: n }); };
                return (
                  <div key={key} className="flex items-center gap-2">
                    <Checkbox checked={!!w} onCheckedChange={(v) => put(v ? ["08:00", "16:30"] : undefined)} aria-label={label} />
                    <span className="w-32">{label}</span>
                    {w && <>
                      <Input type="time" className="h-8 w-28" value={w[0]} onChange={(e) => put([e.target.value, w[1]])} />
                      <span>–</span>
                      <Input type="time" className="h-8 w-28" value={w[1]} onChange={(e) => put([w[0], e.target.value])} />
                    </>}
                  </div>
                );
              })}
              <p className="text-xs text-muted-foreground">Week A and B swap every Monday. Winter times apply in the department's winter months. Weekend times are used when this person has the rotation weekend. Empty = department shifts.</p>
            </div>
          )}

          <Label className="flex items-center gap-2"><Checkbox checked={usePattern} onCheckedChange={(v) => setUsePattern(!!v)} /> Fixed hours per weekday (e.g. LN 39 short Friday)</Label>
          {usePattern && (
            <div className="grid gap-2 rounded-md border p-2">
              <div className="flex flex-wrap gap-1.5">
                {PATTERN_PRESETS.map((p) => (
                  <Button key={p.label} type="button" size="sm" variant="secondary" onClick={() => set({ day_hours: p.hours, weekly_hours: patternTotal(p.hours) })}>{p.label}</Button>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1">
                {[1, 2, 3, 4, 5, 6, 0].map((i) => (
                  <div key={i} className="grid gap-1 text-center text-xs">
                    <span>{DAYS[i]}</span>
                    <Input type="number" step="0.5" min="0" max="12" className="h-8 px-1 text-center" aria-label={`${DAYS[i]} hours`}
                      value={f.day_hours?.[String(i)] ?? ""}
                      onChange={(e) => { const next = { ...(f.day_hours ?? {}) }; const v = Number(e.target.value); if (e.target.value === "" || !v) delete next[String(i)]; else next[String(i)] = v; set({ day_hours: next, weekly_hours: patternTotal(next) }); }} />
                  </div>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">Total: {patternTotal(f.day_hours).toFixed(1)} paid h/week (sets the weekly target). Empty day = day off. Auto-fill plans exactly these hours; 30 min break is added on longer days.</p>
            </div>
          )}

          <Label className="flex items-center gap-2"><Checkbox checked={limited} onCheckedChange={(v) => setLimited(!!v)} /> Only available on certain days / times</Label>
          {limited && (
            <div className="grid gap-1.5 rounded-md border p-2">
              {DAYS.map((d, i) => {
                const w = av[String(i)];
                return (
                  <div key={d} className="flex items-center gap-2 text-sm">
                    <Checkbox checked={!!w} onCheckedChange={(v) => setDay(i, v ? ["08:00", "16:30"] : null)} aria-label={d} />
                    <span className="w-9">{d}</span>
                    {w && <>
                      <Input type="time" className="h-8 w-28" value={w[0]} onChange={(e) => setDay(i, [e.target.value, w[1]])} />
                      <span>–</span>
                      <Input type="time" className="h-8 w-28" value={w[1]} onChange={(e) => setDay(i, [w[0], e.target.value])} />
                    </>}
                  </div>
                );
              })}
              <p className="text-xs text-muted-foreground">Available: {availHours.toFixed(1)} paid h/week (30 min break deducted on days over 6 h). Auto-fill uses exactly these windows.</p>
            </div>
          )}
        </div>
        <DialogFooter><Button onClick={save}>Save</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
