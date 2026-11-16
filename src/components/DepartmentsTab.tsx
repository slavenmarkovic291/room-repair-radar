import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DUTY_KIND, useDeptShifts, useDepartments, useDuties, useInvalidate, usePlanData, type Department, type Employee } from "@/lib/data";
import { STRATEGY_LABEL, isWeekendOnly, rotationList } from "@/lib/rotation";
import { BASIS_LABEL } from "@/lib/forecast";
import { useServerFn } from "@tanstack/react-start";
import { addManager, resetManagerPassword } from "@/lib/managers.functions";
import { KeyRound } from "lucide-react";
import { ChangeOwnPassword } from './ChangeOwnPassword';
import { EmailSettings, DepartmentEmail } from './EmailSettings';
import { useActiveDept } from "@/lib/active-dept";
import { SchedulingSettings } from './SchedulingSettings';

function ResetPw({ email }: { email: string }) {
  const reset$ = useServerFn(resetManagerPassword);
  async function go() {
    const pw = prompt(`New password for ${email} (min. 8 characters):`);
    if (!pw) return;
    try { await reset$({ data: { email, password: pw } }); toast.success("Password changed"); }
    catch (e) { toast.error((e as Error).message); }
  }
  return <Button size="icon" variant="ghost" onClick={go} aria-label="Reset password" title="Reset password"><KeyRound /></Button>;
}

const EPOCH = new Date(2000, 0, 1);
const FAR = new Date(2000, 0, 2);
const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const OFF: Record<string, string> = { mon_tue: "Mon + Tue", thu_fri: "Thu + Fri", none: "No extra days off" };

export function DepartmentsTab() {
  const deps = useDepartments();
  const { employees } = usePlanData(EPOCH, FAR);
  const invalidate = useInvalidate();
  const [name, setName] = useState("");
  const [parent, setParent] = useState("none");
  const roots = deps.filter((d) => !d.parent_id);
  const [cur, setShow] = useActiveDept(roots.map((r) => r.id));

  async function add() {
    if (!name.trim()) return;
    const { error } = await supabase.from("departments").insert({ name: name.trim(), parent_id: parent === "none" ? null : parent });
    if (error) { toast.error(error.message); return; }
    setName(""); setParent("none"); invalidate();
  }

  return (
    <div className="max-w-5xl space-y-6">
      <div className="flex flex-wrap items-end gap-2 rounded-md border bg-card p-4">
        <div className="grid gap-1.5"><Label>New department</Label><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Maintenance" /></div>
        <div className="grid gap-1.5"><Label>Belongs to group</Label>
          <Select value={parent} onValueChange={setParent}><SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="none">— own group —</SelectItem>{roots.map((d) => <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>)}</SelectContent></Select></div>
        <Button onClick={add}>Add</Button>
      </div>
      {roots.length > 0 && (
        <div className="flex items-center gap-2">
          <Label>Department</Label>
          <Select value={cur} onValueChange={setShow}><SelectTrigger className="w-56"><SelectValue /></SelectTrigger>
            <SelectContent>{roots.map((d) => <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>)}</SelectContent></Select>
        </div>
      )}
      {roots.filter((r) => r.id === cur).map((r) => <GroupCard key={r.id} root={r} deps={deps} employees={employees} />)}
      {!deps.length && <p className="text-muted-foreground">No departments yet.</p>}
      <SuperusersPanel />
      <SupervisorsPanel deps={deps} />
      <DutiesPanel />
      <EmailSettings />
    </div>
  );
}

function SupervisorsPanel({ deps }: { deps: Department[] }) {
  const [list, setList] = useState<{ id: string; email: string; department_id: string }[]>([]);
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [dep, setDep] = useState("");
  const add$ = useServerFn(addManager);
  const load = () => { supabase.rpc("list_supervisors").then(({ data }) => setList(data ?? [])); };
  useEffect(load, []);
  async function add() {
    try {
      const r = await add$({ data: { email, password: pw || undefined, role: "supervisor", departmentId: dep } });
      setEmail(""); setPw(""); load(); toast.success(r.created ? "Account created and supervisor added" : "Supervisor added");
    } catch (e) { toast.error((e as Error).message); }
  }
  async function remove(id: string) {
    const { error } = await supabase.rpc("remove_supervisor", { _id: id });
    if (error) toast.error(error.message); else load();
  }
  return (
    <div className="space-y-3 rounded-md border bg-card p-4">
      <h3 className="font-display text-lg font-bold">Department supervisors / leads</h3>
      <p className="text-sm text-muted-foreground">Several supervisors per department are possible. They only see and plan their own department. Enter a start password to create a new account (min. 8 characters); leave it empty for people who already have an account.</p>
      <div className="flex flex-wrap items-end gap-2">
        <div className="grid gap-1.5"><Label>Email</Label><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <div className="grid gap-1.5"><Label>Start password</Label><Input type="text" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="only for new accounts" /></div>
        <div className="grid gap-1.5"><Label>Department</Label>
          <Select value={dep} onValueChange={setDep}><SelectTrigger className="w-48"><SelectValue placeholder="Select" /></SelectTrigger>
            <SelectContent>{deps.map((d) => <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>)}</SelectContent></Select></div>
        <Button onClick={add}>Add</Button>
      </div>
      <div className="divide-y">
        {list.map((x) => (
          <div key={x.id} className="flex items-center gap-2 py-1.5 text-sm">
            <span className="min-w-0 flex-1 truncate">{x.email}</span>
            <span className="text-muted-foreground">{deps.find((d) => d.id === x.department_id)?.name}</span>
            <ResetPw email={x.email} />
            <Button size="icon" variant="ghost" onClick={() => remove(x.id)} aria-label="Delete"><Trash2 /></Button>
          </div>
        ))}
        {!list.length && <p className="text-sm text-muted-foreground">No supervisors yet.</p>}
      </div>
    </div>
  );
}

function SuperusersPanel() {
  const [list, setList] = useState<{ user_id: string; email: string }[]>([]);
  const [me, setMe] = useState("");
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const add$ = useServerFn(addManager);
  const load = () => { supabase.rpc("list_admins").then(({ data }) => setList(data ?? [])); };
  useEffect(() => { load(); supabase.auth.getUser().then(({ data }) => setMe(data.user?.id ?? "")); }, []);
  async function add() {
    try {
      const r = await add$({ data: { email, password: pw || undefined, role: "admin" } });
      setEmail(""); setPw(""); load(); toast.success(r.created ? "Account created and superuser added" : "Superuser added");
    } catch (e) { toast.error((e as Error).message); }
  }
  async function remove(id: string) {
    if (!confirm("Remove superuser access?")) return;
    const { error } = await supabase.rpc("remove_admin", { _user_id: id });
    if (error) toast.error(error.message); else load();
  }
  return (
    <div className="space-y-3 rounded-md border bg-card p-4">
      <h3 className="font-display text-lg font-bold">Superusers / Hotel management</h3>
      <p className="text-sm text-muted-foreground">Superusers see and manage all departments, supervisors and other superusers – e.g. as a stand-in during vacation or sickness.</p>
      <div className="flex flex-wrap items-end gap-2">
        <div className="grid gap-1.5"><Label>Email</Label><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <div className="grid gap-1.5"><Label>Start password</Label><Input type="text" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="only for new accounts" /></div>
        <Button onClick={add}>Add superuser</Button>
      </div>
      <div className="divide-y">
        {list.map((x) => (
          <div key={x.user_id} className="flex items-center gap-2 py-1.5 text-sm">
            <span className="min-w-0 flex-1 truncate">{x.email}{x.user_id === me && <span className="ml-2 text-xs text-muted-foreground">(you)</span>}</span>
            {x.user_id === me ? <ChangeOwnPassword /> : <ResetPw email={x.email} />}
            {x.user_id !== me && <Button size="icon" variant="ghost" onClick={() => remove(x.user_id)} aria-label="Remove"><Trash2 /></Button>}
          </div>
        ))}
      </div>
    </div>
  );
}

function GroupCard({ root, deps, employees }: { root: Department; deps: Department[]; employees: Employee[] }) {
  const invalidate = useInvalidate();
  const subs = deps.filter((d) => d.parent_id === root.id);
  const groupIds = [root.id, ...subs.map((s) => s.id)];
  const members = employees.filter((e) => e.active && e.department_id && groupIds.includes(e.department_id));
  const rot = rotationList(root, employees, deps);
  const notInRot = members.filter((e) => e.rotation_order == null && !isWeekendOnly(e));

  async function upd(id: string, patch: Partial<Department>) {
    const { error } = await supabase.from("departments").update(patch).eq("id", id);
    if (error) toast.error(error.message); else invalidate();
  }
  async function del(d: Department) {
    if (!confirm(`Delete department "${d.name}"? Employees stay but lose their department.`)) return;
    await supabase.from("departments").update({ parent_id: null }).eq("parent_id", d.id);
    await supabase.from("employees").update({ department_id: null }).eq("department_id", d.id);
    const { error } = await supabase.from("departments").delete().eq("id", d.id);
    if (error) toast.error(error.message); else invalidate();
  }
  async function setOrder(list: Employee[]) {
    await Promise.all(list.map((e, i) => supabase.from("employees").update({ rotation_order: i + 1 }).eq("id", e.id)));
    invalidate();
  }
  async function empUpd(id: string, patch: Partial<Employee>) {
    const { error } = await supabase.from("employees").update(patch).eq("id", id);
    if (error) toast.error(error.message); else invalidate();
  }
  const move = (i: number, dir: number) => {
    const l = [...rot]; const j = i + dir; if (j < 0 || j >= l.length) return;
    [l[i], l[j]] = [l[j]!, l[i]!]; setOrder(l);
  };

  return (
    <div className="space-y-4 rounded-md border bg-card p-4">
      <div className="flex items-center gap-2">
        <input type="color" aria-label="Department color" title="Department color – also applied to its employees" value={root.color} className="size-9 cursor-pointer rounded"
          onChange={async (e) => {
            const color = e.target.value;
            const ids = [root.id, ...subs.map((s) => s.id)];
            const r1 = await supabase.from("departments").update({ color }).in("id", ids);
            const r2 = await supabase.from("employees").update({ color }).in("department_id", ids);
            if (r1.error || r2.error) toast.error((r1.error ?? r2.error)!.message);
            invalidate();
          }} />
        <Input className="max-w-xs font-display text-lg font-bold" defaultValue={root.name} onBlur={(e) => e.target.value.trim() && e.target.value !== root.name && upd(root.id, { name: e.target.value.trim() })} />
        {subs.length > 0 && <span className="text-sm text-muted-foreground">Group with: {subs.map((s) => s.name).join(", ")}</span>}
        <Button size="icon" variant="ghost" className="ml-auto" onClick={() => del(root)} aria-label="Delete"><Trash2 /></Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-4">
        <Field label="Week starts"><Select value={String(root.week_start)} onValueChange={(v) => upd(root.id, { week_start: Number(v) })}><SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>{WD.map((w, i) => <SelectItem key={i} value={String(i)}>{w}</SelectItem>)}</SelectContent></Select></Field>
        <Field label="Earliest start"><Input type="time" defaultValue={root.day_start} onBlur={(e) => upd(root.id, { day_start: e.target.value })} /></Field>
        <Field label="Latest end"><Input type="time" defaultValue={root.day_end} onBlur={(e) => upd(root.id, { day_end: e.target.value })} /></Field>
        <Field label="Shift length (h, paid)"><Input type="number" step="0.5" defaultValue={root.shift_hours} onBlur={(e) => upd(root.id, { shift_hours: Number(e.target.value) })} /></Field>
        <Field label="Weekend early shift"><div className="flex gap-1"><Input type="time" defaultValue={root.early_start} onBlur={(e) => upd(root.id, { early_start: e.target.value })} /><Input type="time" defaultValue={root.early_end} onBlur={(e) => upd(root.id, { early_end: e.target.value })} /></div></Field>
        <Field label="Weekend late shift"><div className="flex gap-1"><Input type="time" defaultValue={root.late_start} onBlur={(e) => upd(root.id, { late_start: e.target.value })} /><Input type="time" defaultValue={root.late_end} onBlur={(e) => upd(root.id, { late_end: e.target.value })} /></div></Field>
        <Field label="Seasonal early start"><Input type="time" defaultValue={root.winter_early_start ?? ""} onBlur={(e) => upd(root.id, { winter_early_start: e.target.value || null })} /></Field>
        <Field label="Work days">
          <div className="flex flex-wrap gap-1">{WD.map((w, i) => {
            const on = root.work_days.includes(i);
            return <button key={i} type="button" onClick={() => upd(root.id, { work_days: on ? root.work_days.filter((x) => x !== i) : [...root.work_days, i].sort() })}
              className={`rounded px-1.5 py-0.5 text-xs ${on ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>{w[0]}</button>;
          })}</div>
        </Field>
      </div>

      <StaffingFields dep={root} upd={upd} />
      <SchedulingSettings dep={root} employees={members} update={upd} updateEmployee={empUpd} />
      {[root, ...subs].map(d=><DepartmentEmail key={d.id} dep={d} update={upd}/>)}
      {[root, ...subs].map((d) => <ShiftCatalog key={d.id} dep={d} />)}

      <div className="rounded-md border p-3">
        <div className="flex flex-wrap items-center gap-4">
          <Label className="flex items-center gap-2 font-semibold">Weekend rotation <Switch checked={root.rotation} onCheckedChange={(v) => upd(root.id, { rotation: v, rotation_start: root.rotation_start ?? new Date().toISOString().slice(0, 10) })} /></Label>
          {root.rotation && <>
            <Label className="flex items-center gap-2 text-sm">First rotation week starts <Input type="date" className="w-40" defaultValue={root.rotation_start ?? ""} onBlur={(e) => upd(root.id, { rotation_start: e.target.value || null })} /></Label>
            <Label className="flex items-center gap-2 text-sm">Strategy
              <Select value={root.rotation_strategy} onValueChange={(v) => upd(root.id, { rotation_strategy: v })}><SelectTrigger className="w-72"><SelectValue /></SelectTrigger>
                <SelectContent>{Object.entries(STRATEGY_LABEL).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent></Select></Label>
            <Label className="flex items-center gap-2 text-sm">Days off after weekend
              <Select value={root.off_days} onValueChange={(v) => upd(root.id, { off_days: v })}><SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
                <SelectContent>{Object.entries(OFF).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent></Select></Label>
          </>}
        </div>
        {root.rotation && (
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            <div>
              <div className="mb-1 text-xs font-semibold uppercase text-muted-foreground">Order (one per weekend, then repeats)</div>
              {rot.map((e, i) => (
                <div key={e.id} className="flex items-center gap-2 border-b py-1 text-sm">
                  <span className="w-5 font-mono">{i + 1}.</span><span className="flex-1">{e.name}</span>
            <Button size="icon" variant="ghost" className="size-7" onClick={() => move(i, -1)} aria-label="Up"><ArrowUp /></Button>
                  <Button size="icon" variant="ghost" className="size-7" onClick={() => move(i, 1)} aria-label="Down"><ArrowDown /></Button>
                  <Button size="sm" variant="ghost" onClick={() => empUpd(e.id, { rotation_order: null })}>Remove</Button>
                </div>
              ))}
              {!rot.length && <p className="text-sm text-muted-foreground">Nobody in the rotation yet.</p>}
            </div>
            <div>
              <div className="mb-1 text-xs font-semibold uppercase text-muted-foreground">Not in rotation / Jumpers</div>
              <p className="mb-1 text-[11px] text-muted-foreground">Jumpers are not in the fixed chain – auto-fill uses them on any day (also weekends) where staff is needed.{root.rotation_strategy === "alternate" ? " Tip: put full-time staff (RFT) in the rotation, part-time/Flex here." : root.rotation_strategy === "leaders" ? " Tip: put only supervisors/leaders in the rotation." : ""}</p>
              {notInRot.map((e) => (
                <div key={e.id} className="flex items-center gap-2 border-b py-1 text-sm">
                  <span className="flex-1">{e.name}</span>
                  <Button size="sm" variant="outline" onClick={() => setOrder([...rot, e])}>Add to rotation</Button>
                </div>
              ))}
              {members.filter(isWeekendOnly).map((e) => (
                <div key={e.id} className="border-b py-1 text-sm">{e.name} <span className="text-xs text-muted-foreground">· weekend-only, works every weekend</span></div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div>
        <div className="mb-1 text-xs font-semibold uppercase text-muted-foreground">Employees</div>
        {[root, ...subs].map((d) => (
          <div key={d.id} className="mb-2">
            <div className="flex items-center gap-2 text-sm font-semibold">
              {d.name}
              {d.id !== root.id && <Button size="icon" variant="ghost" className="size-6" onClick={() => del(d)} aria-label="Delete"><Trash2 /></Button>}
            </div>
            <div className="flex flex-wrap gap-1">
              {employees.filter((e) => e.department_id === d.id).map((e) => (
                <span key={e.id} className="inline-flex items-center gap-1 rounded bg-secondary px-2 py-0.5 text-xs">
                  <span className="size-2 rounded-full" style={{ background: e.color }} />{e.name} {e.position_type && <b>{e.position_type}</b>}
                  <button type="button" className="ml-1 text-muted-foreground" onClick={() => empUpd(e.id, { department_id: null, rotation_order: null })} aria-label="Remove">×</button>
                </span>
              ))}
              <Select value="" onValueChange={(v) => empUpd(v, { department_id: d.id })}>
                <SelectTrigger className="h-6 w-36 text-xs"><SelectValue placeholder="+ Add employee" /></SelectTrigger>
                <SelectContent>{employees.filter((e) => e.department_id !== d.id).map((e) => <SelectItem key={e.id} value={e.id}>{e.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="grid gap-1.5"><Label className="text-xs">{label}</Label>{children}</div>;
}

function DutiesPanel() {
  const duties = useDuties();
  const invalidate = useInvalidate();
  const [name, setName] = useState("");
  const [kind, setKind] = useState("task");
  const [color, setColor] = useState("#f59e0b");
  async function add() {
    if (!name.trim()) return;
    const { error } = await supabase.from("duties").insert({ name: name.trim(), kind, color });
    if (error) { toast.error(error.message); return; }
    setName(""); invalidate();
  }
  async function remove(id: string) {
    const { error } = await supabase.from("duties").delete().eq("id", id);
    if (error) toast.error(error.message); else invalidate();
  }
  return (
    <div className="space-y-3 rounded-md border bg-card p-4">
      <h3 className="font-display text-lg font-bold">Duties & tasks</h3>
      <div className="flex flex-wrap items-end gap-2">
        <div className="grid gap-1.5"><Label>Name</Label><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Pool check" /></div>
        <div className="grid gap-1.5"><Label>Type</Label>
          <Select value={kind} onValueChange={setKind}><SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
            <SelectContent>{Object.entries(DUTY_KIND).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent></Select></div>
        <div className="grid gap-1.5"><Label>Color</Label><Input type="color" className="w-16 p-1" value={color} onChange={(e) => setColor(e.target.value)} /></div>
        <Button onClick={add}>Add</Button>
      </div>
      <div className="flex flex-wrap gap-2">
        {duties.map((d) => (
          <span key={d.id} className="inline-flex items-center gap-1 rounded px-2 py-1 text-sm" style={{ background: d.color + "33" }}>
            {d.name} <span className="text-xs text-muted-foreground">{DUTY_KIND[d.kind]}</span>
            <button type="button" onClick={() => remove(d.id)} aria-label="Delete" className="ml-1"><Trash2 className="size-3.5" /></button>
          </span>
        ))}
      </div>
    </div>
  );
}

function StaffingFields({ dep, upd }: { dep: Department; upd: (id: string, p: Partial<Department>) => void }) {
  const min = dep.min_staff?.length === 7 ? dep.min_staff : [1, 1, 1, 1, 1, 1, 1];
  return (
    <div className="grid gap-3 rounded-md border p-3 md:grid-cols-[auto_1fr_1fr]">
      <div>
        <div className="mb-1 text-xs font-semibold uppercase text-muted-foreground">Minimum staff per day</div>
        <div className="flex gap-1">{WD.map((w, i) => (
          <label key={i} className="grid w-11 gap-0.5 text-center text-xs">{w}
            <Input type="number" min={0} className="h-8 px-1 text-center" defaultValue={min[i]}
              onBlur={(e) => { const n = [...min]; n[i] = Math.max(0, Number(e.target.value) || 0); upd(dep.id, { min_staff: n }); }} /></label>
        ))}</div>
      </div>
      <Field label="Shift blocks in hours (fallback, comma separated)">
        <Input defaultValue={(dep.shift_blocks ?? []).join(", ")} placeholder="8, 6, 4"
          onBlur={(e) => upd(dep.id, { shift_blocks: e.target.value.split(",").map((x) => Number(x.trim())).filter((x) => x > 0) })} />
      </Field>
      <Field label="Staggered start times (fallback)">
        <Input defaultValue={(dep.shift_starts ?? []).join(", ")} placeholder="06:00, 08:30, 10:00"
          onBlur={(e) => upd(dep.id, { shift_starts: e.target.value.split(",").map((x) => x.trim()).filter((x) => /^\d{1,2}:\d{2}$/.test(x)).map((x) => x.padStart(5, "0")) })} />
      </Field>
      <Field label="Staffing from forecast">
        <Select value={dep.forecast_basis} onValueChange={(v) => upd(dep.id, { forecast_basis: v })}><SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>{Object.entries(BASIS_LABEL).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent></Select>
      </Field>
      <Field label="Units per person (e.g. 15 rooms)"><Input type="number" min={1} defaultValue={dep.units_per_staff} onBlur={(e) => upd(dep.id, { units_per_staff: Number(e.target.value) || 1 })} /></Field>
      <Field label="Maximum staff per day"><Input type="number" min={0} defaultValue={dep.max_staff ?? ""} placeholder="no limit" onBlur={(e) => upd(dep.id, { max_staff: e.target.value === "" ? null : Number(e.target.value) })} /></Field>
      <Field label="Holiday skeleton crew (people)"><Input type="number" min={0} defaultValue={dep.holiday_staff} onBlur={(e) => upd(dep.id, { holiday_staff: Number(e.target.value) || 0 })} /></Field>
      <Field label="Holidays used for skeleton crew">
        <Select value={dep.holiday_region} onValueChange={(v) => upd(dep.id, { holiday_region: v })}><SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="US">US holidays</SelectItem><SelectItem value="DE">German (Bavaria) holidays</SelectItem></SelectContent></Select>
      </Field>
      <p className="text-xs text-muted-foreground md:col-span-3">Auto-fill first makes sure this many people work each day, then spreads the remaining hours. It uses the shift list below; blocks and start times are only used when a department has no shifts listed.</p>
    </div>
  );
}

function ShiftCatalog({ dep }: { dep: Department }) {
  const all = useDeptShifts();
  const list = all.filter((c) => c.department_id === dep.id);
  const invalidate = useInvalidate();
  const [name, setName] = useState("");
  const [from, setFrom] = useState("08:00");
  const [to, setTo] = useState("16:30");
  async function add() {
    const { error } = await supabase.from("department_shifts").insert({ department_id: dep.id, name: name.trim(), start_time: from, end_time: to, sort_order: (list.at(-1)?.sort_order ?? 0) + 1 });
    if (error) { toast.error(error.message); return; }
    setName(""); invalidate();
  }
  async function upd(id: string, patch: { name?: string; start_time?: string; end_time?: string; sort_order?: number; required?: boolean; min_staff_by_day?: number[] }) {
    const { error } = await supabase.from("department_shifts").update(patch).eq("id", id);
    if (error) toast.error(error.message); else invalidate();
  }
  async function remove(id: string) {
    const { error } = await supabase.from("department_shifts").delete().eq("id", id);
    if (error) toast.error(error.message); else invalidate();
  }
  async function move(i: number, dir: number) {
    const a = list[i], b = list[i + dir]; if (!a || !b) return;
    await Promise.all([upd(a.id, { sort_order: b.sort_order }), upd(b.id, { sort_order: a.sort_order })]);
  }
  return (
    <div className="rounded-md border p-3">
      <div className="mb-2 text-xs font-semibold uppercase text-muted-foreground">Shifts · {dep.name}</div>
      <div className="space-y-1">
        {list.map((c, i) => (
          <div key={c.id} className="flex flex-wrap items-center gap-1">
            <Input className="h-8 w-32" defaultValue={c.name} placeholder="Name" onBlur={(e) => e.target.value !== c.name && upd(c.id, { name: e.target.value })} />
            <Input type="time" className="h-8 w-28" defaultValue={c.start_time} onBlur={(e) => e.target.value && upd(c.id, { start_time: e.target.value })} />
            <Input type="time" className="h-8 w-28" defaultValue={c.end_time} onBlur={(e) => e.target.value && upd(c.id, { end_time: e.target.value })} />
            <Label className="flex items-center gap-1 text-xs"><Switch checked={!!c.required} onCheckedChange={(v) => upd(c.id, { required: v })} />Must cover</Label>
            <div className="flex max-w-full gap-1 overflow-x-auto">{WD.map((w,day)=><Label key={day} className="grid w-10 shrink-0 gap-1 text-center text-xs">{w}<Input aria-label={`${c.name} ${w} minimum staff`} type="number" min={0} max={50} className="h-8 px-1" defaultValue={c.min_staff_by_day?.[day]??(c.required?1:0)} onBlur={e=>{const n=[...(c.min_staff_by_day??Array(7).fill(c.required?1:0))];n[day]=Math.min(50,Math.max(0,Number(e.target.value)||0));void upd(c.id,{min_staff_by_day:n});}}/></Label>)}</div>
            <Button size="icon" variant="ghost" className="size-7" onClick={() => move(i, -1)} aria-label="Up"><ArrowUp /></Button>
            <Button size="icon" variant="ghost" className="size-7" onClick={() => move(i, 1)} aria-label="Down"><ArrowDown /></Button>
            <Button size="icon" variant="ghost" className="size-7" onClick={() => remove(c.id)} aria-label="Delete"><Trash2 /></Button>
          </div>
        ))}
        {!list.length && <p className="text-sm text-muted-foreground">No shifts yet.</p>}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">Shifts marked "Must be staffed every day" are filled first, every day including weekends (e.g. 24/7 Front Desk). Nobody gets two shifts with less than 8 hours rest between them.</p>
      <div className="mt-2 flex flex-wrap items-end gap-1 border-t pt-2">
        <Input className="h-8 w-32" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Early" />
        <Input type="time" className="h-8 w-28" value={from} onChange={(e) => setFrom(e.target.value)} />
        <Input type="time" className="h-8 w-28" value={to} onChange={(e) => setTo(e.target.value)} />
        <Button size="sm" onClick={add}>Add shift</Button>
      </div>
    </div>
  );
}
