import { useActiveDept } from "@/lib/active-dept";
import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { getAccess, homePath } from "@/lib/portal";
import { deptSlug } from "@/lib/staff-login";
import { ShiftsPanel } from "@/components/ShiftsPanel";
import { deptColor, inDept, ABSENCE_LABEL, useDepartments, useInvalidate, usePlanData, type Absence, type Employee } from "@/lib/data";
import { HoursTab } from "@/components/HoursTab";
import { ForecastTab } from "@/components/ForecastTab";
import { PositionsPanel } from "@/components/PositionsPanel";
import { DepartmentsTab } from "@/components/DepartmentsTab";
import { EmployeeDialog } from "@/components/EmployeeDialog";
import { bavarianHolidays, usFederalHolidays } from "@/lib/holidays";
import { SuiteModules } from "@/components/SuiteModules";
import { HOUSE, pill, solid, tone } from "@/lib/dept-tone";
import { ChangeOwnPassword } from '@/components/ChangeOwnPassword';
import brandIcon from '@/assets/room-repair-radar-icon.png.asset.json';
import { moduleSearch } from '@/lib/module-navigation';

export const Route = createFileRoute("/admin")({
  validateSearch: moduleSearch,
  ssr: false,
  head: () => ({
    meta: [
      { title: "Room Repair Radar – Management" },
      { name: "description", content: "Manage hotel room status, housekeeping, department schedules and employees." },
      { property: "og:title", content: "Room Repair Radar – Management" },
      { property: "og:description", content: "Hotel operations with room status, housekeeping and department schedules." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AdminPage,
});

function AdminPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [state, setState] = useState<"loading" | "ok" | "supervisor" | "staff" | "noadmin">("loading");
  const [allowed, setAllowed] = useState<string[]>([]);
  const [mtab, setMtab] = useState("plan");

  useEffect(() => {
    (async () => {
      const { userId, access } = await getAccess();
      if (!userId) return navigate({ to: "/auth", replace: true });
      if (access.kind === "admin") { setState("ok"); return; }
      if (access.kind === "supervisor" || access.kind === "staff") {
        const home = await homePath();
        // No department portal: stay here with the maintenance suite instead of redirect-looping.
        if (home.to === "/admin") { setState("staff"); return; }
        if (access.kind === "supervisor") setAllowed(access.deps);
        navigate({ ...home, replace: true }); return;
      }
      setState("noadmin");
    })();
  }, [navigate]);

  async function logout() {
    await qc.cancelQueries();
    qc.clear();
    Object.keys(localStorage).filter(k=>k.startsWith("cache:")).forEach(k=>localStorage.removeItem(k));
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  if (state === "loading") return <div className="p-8 text-muted-foreground">Loading…</div>;
  if (state === "noadmin")
    return (
      <div className="mx-auto max-w-md p-8 text-center">
        <h1 className="font-display text-2xl font-bold">No admin access</h1>
        <p className="mt-2 text-muted-foreground">Your account has no admin rights yet. An existing admin must grant access.</p>
        <Button className="mt-4" variant="outline" onClick={logout}>Sign out</Button>
      </div>
    );

  return (
    <div className="min-h-screen">
      <header className="border-b bg-primary text-primary-foreground">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-4 px-4 py-3">
          <img src={brandIcon.url} alt="" className="size-10 shrink-0 rounded-md" />
          <span className="min-w-0 font-display text-lg font-black tracking-tight">Room Repair Radar · {state === "ok" ? "Management" : state === "staff" ? "Maintenance" : "Supervisor"}</span>
          <PortalLinks />
          <div className="ml-auto flex shrink-0 items-center gap-2"><ChangeOwnPassword header /><Button size="sm" variant="secondary" onClick={logout}>Sign out</Button></div>
        </div>
      </header>
      <main className="mx-auto max-w-[1600px] p-4">
        <SuiteModules admin={state === "ok"}>
        {state === "staff" ? <div /> : state === "supervisor" ? (
          <Tabs value={mtab} onValueChange={setMtab}>
            <TabsList className="grid h-auto w-full grid-cols-2 gap-1.5 rounded-none bg-transparent p-0 sm:inline-flex sm:w-auto">
              <TabsTrigger value="plan" className="tone-pill min-h-10 rounded-lg" style={pill(HOUSE, mtab === "plan")}>Shifts</TabsTrigger>
              <TabsTrigger value="hours" className="tone-pill min-h-10 rounded-lg" style={pill(HOUSE, mtab === "hours")}>Hours</TabsTrigger>
            </TabsList>
            <TabsContent value="plan"><ShiftsPanel allowed={allowed} /></TabsContent>
            <TabsContent value="hours"><HoursTab allowed={allowed} /></TabsContent>
          </Tabs>
        ) : (
        <Tabs value={mtab} onValueChange={setMtab}>
          <TabsList className="grid h-auto w-full grid-cols-4 gap-1.5 rounded-none bg-transparent p-0 [&>button]:px-2 [&>button]:text-xs sm:[&>button]:text-sm sm:flex sm:w-auto sm:flex-wrap sm:justify-start">
            <TabsTrigger value="plan" className="tone-pill min-h-10 rounded-lg" style={pill(HOUSE, mtab === "plan")}>Plan</TabsTrigger>
            <TabsTrigger value="hours" className="tone-pill min-h-10 rounded-lg" style={pill(HOUSE, mtab === "hours")}>Hours</TabsTrigger>
            <TabsTrigger value="emp" className="tone-pill min-h-10 rounded-lg" style={pill(HOUSE, mtab === "emp")}>Employees</TabsTrigger>
            <TabsTrigger value="dep" className="tone-pill min-h-10 rounded-lg" style={pill(HOUSE, mtab === "dep")}>Departments</TabsTrigger>
            <TabsTrigger value="fc" className="tone-pill min-h-10 rounded-lg" style={pill(HOUSE, mtab === "fc")}>Forecast</TabsTrigger>
            <TabsTrigger value="abs" className="tone-pill min-h-10 rounded-lg" style={pill(HOUSE, mtab === "abs")}>Absences</TabsTrigger>
            <TabsTrigger value="hol" className="tone-pill min-h-10 rounded-lg" style={pill(HOUSE, mtab === "hol")}>Holidays</TabsTrigger>
          </TabsList>
          <TabsContent value="plan"><ShiftsPanel canClear /></TabsContent>
          <TabsContent value="hours"><HoursTab /></TabsContent>
          <TabsContent value="emp"><EmployeesTab /></TabsContent>
          <TabsContent value="dep"><DepartmentsTab /></TabsContent>
          <TabsContent value="fc"><ForecastTab /></TabsContent>
          <TabsContent value="abs"><AbsencesTab /></TabsContent>
          <TabsContent value="hol"><HolidaysTab /></TabsContent>
        </Tabs>
        )}
        </SuiteModules>
      </main>
    </div>
  );
}

const EPOCH = new Date(2000, 0, 1);
const FAR = new Date(2000, 0, 2);

function EmployeesTab() {
  const { employees: allEmps } = usePlanData(EPOCH, FAR);
  const departments = useDepartments();
  const roots = departments.filter((d) => !d.parent_id);
  const [depFilter, setDepFilter] = useActiveDept([...roots.map((d) => d.id), "none"]);
  const employees = depFilter === "none" ? allEmps.filter((e) => !e.department_id) : allEmps.filter((e) => inDept(e, depFilter, departments));
  const [editing, setEditing] = useState<Employee | null>(null);
  const invalidate = useInvalidate();
  const [name, setName] = useState("");
  const [position, setPosition] = useState("");
  const [color, setColor] = useState("#2563eb");

  async function add() {
    if (!name.trim()) return;
    if (allEmps.length >= 50) { toast.error("Maximum 50 employees"); return; }
    const { error } = await supabase.from("employees").insert({ name: name.trim(), position: position || null, color: depFilter !== "none" ? deptColor(depFilter, departments) : color, department_id: depFilter !== "none" ? depFilter : null });
    if (error) { toast.error(error.message); return; }
    setName(""); setPosition(""); invalidate();
  }
  async function update(id: string, patch: { active?: boolean; color?: string; department_id?: string | null; weekly_hours?: number | null; hours_rule?: string }) {
    const { error } = await supabase.from("employees").update(patch).eq("id", id);
    if (error) toast.error(error.message); else invalidate();
  }
  async function remove(id: string) {
    if (!confirm("Delete employee and all their shifts?")) return;
    const { error } = await supabase.from("employees").delete().eq("id", id);
    if (error) toast.error(error.message); else invalidate();
  }

  return (
    <div className="max-w-3xl space-y-4">
      <div className="flex flex-wrap items-end gap-2 rounded-md border bg-card p-4">
        <div className="grid gap-1.5"><Label>Name</Label><Input value={name} onChange={(e) => setName(e.target.value)} /></div>
        <div className="grid gap-1.5"><Label>Position</Label><Input value={position} onChange={(e) => setPosition(e.target.value)} placeholder="optional" /></div>
        <div className="grid gap-1.5"><Label>Color</Label><Input type="color" className="w-16 p-1" value={color} onChange={(e) => setColor(e.target.value)} /></div>
        <Button onClick={add}>Add</Button>
        <span className="ml-auto text-sm text-muted-foreground">{allEmps.length} / 50</span>
      </div>
      <div className="flex items-center gap-2">
        <Label>Department</Label>
        <Select value={depFilter} onValueChange={setDepFilter}><SelectTrigger className="w-56"><SelectValue /></SelectTrigger>
          <SelectContent>{roots.map((d) => <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>)}
            <SelectItem value="none">Without department</SelectItem></SelectContent></Select>
        <span className="text-sm text-muted-foreground">{employees.length} shown</span>
      </div>
      <div className="divide-y rounded-md border bg-card">
        {employees.map((e) => (
          <div key={e.id} className="flex flex-wrap items-center gap-3 border-l-4 p-3" style={{ borderLeftColor: deptColor(e.department_id, departments) }}>
            <input type="color" value={e.color} onChange={(ev) => update(e.id, { color: ev.target.value })} className="size-7 cursor-pointer rounded" aria-label="Color" />
            <div className="min-w-24 flex-1">
              <div className="font-medium">{e.name} <span className="text-xs font-semibold text-muted-foreground">{e.position_type}</span></div>
              <div className="text-xs text-muted-foreground">
                {[departments.find((d) => d.id === e.department_id)?.name, e.weekly_hours != null && `${e.weekly_hours} h/wk (max ${e.max_hours ?? "–"})`, e.hours_rule === "month" ? "Weekly Mon–Sun" : "Pay period", e.holiday_region === "DE" ? "DE holidays" : "US holidays", e.availability && "limited days"].filter(Boolean).join(" · ")}
              </div>
            </div>
            <Button size="sm" variant="outline" onClick={() => setEditing(e)}>Edit</Button>
            <Label className="flex items-center gap-2 text-sm">Active <Switch checked={e.active} onCheckedChange={(v) => update(e.id, { active: v })} /></Label>
            <Button size="icon" variant="ghost" onClick={() => remove(e.id)} aria-label="Delete"><Trash2 /></Button>
          </div>
        ))}
        {!employees.length && <p className="p-4 text-muted-foreground">No employees yet.</p>}
      </div>
      <EmployeeDialog employee={editing} onClose={() => setEditing(null)} />
      <PositionsPanel />
    </div>
  );
}

function AbsencesTab() {
  const { employees: allEmps, absences: allAbs } = usePlanData(EPOCH, FAR);
  const departments = useDepartments();
  const roots = departments.filter((d) => !d.parent_id);
  const [dep, setDepSel] = useActiveDept(roots.map((d) => d.id));
  const employees = dep ? allEmps.filter((e) => inDept(e, dep, departments)) : [];
  const absences = allAbs.filter((a) => employees.some((e) => e.id === a.employee_id));
  const invalidate = useInvalidate();
  const [emp, setEmp] = useState("");
  const [type, setType] = useState<Absence["type"]>("urlaub");
  const [from, setFrom] = useState(format(new Date(), "yyyy-MM-dd"));
  const [to, setTo] = useState(format(new Date(), "yyyy-MM-dd"));
  const [note, setNote] = useState("");

  async function add() {
    if (!emp) { toast.error("Select an employee"); return; }
    if (to < from) { toast.error("End date is before start date"); return; }
    const { error } = await supabase.from("absences").insert({ employee_id: emp, type, start_date: from, end_date: to, note: note || null });
    if (error) { toast.error(error.message); return; }
    setNote(""); invalidate(); toast.success("Saved");
  }
  async function remove(id: string) {
    const { error } = await supabase.from("absences").delete().eq("id", id);
    if (error) toast.error(error.message); else invalidate();
  }
  const name = (id: string) => employees.find((e) => e.id === id)?.name ?? "?";

  return (
    <div className="max-w-3xl space-y-4">
      <div className="flex items-center gap-2">
        <Label>Department</Label>
        <Select value={dep} onValueChange={(v) => { setDepSel(v); setEmp(""); }}><SelectTrigger className="w-56"><SelectValue /></SelectTrigger>
          <SelectContent>{roots.map((d) => <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>)}</SelectContent></Select>
      </div>
      <div className="grid gap-3 rounded-md border bg-card p-4 sm:grid-cols-2">
        <div className="grid gap-1.5"><Label>Employee</Label>
          <Select value={emp} onValueChange={setEmp}><SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
            <SelectContent>{employees.map((e) => <SelectItem key={e.id} value={e.id}>{e.name}</SelectItem>)}</SelectContent></Select></div>
        <div className="grid gap-1.5"><Label>Type</Label>
          <Select value={type} onValueChange={(v) => setType(v as Absence["type"])}><SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>{Object.entries(ABSENCE_LABEL).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent></Select></div>
        <div className="grid gap-1.5"><Label>From</Label><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
        <div className="grid gap-1.5"><Label>To</Label><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></div>
        <div className="grid gap-1.5 sm:col-span-2"><Label>Note</Label><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="optional" /></div>
        <Button onClick={add} className="sm:col-span-2">Save</Button>
      </div>
      <div className="divide-y rounded-md border bg-card">
        {[...absences].reverse().map((a) => (
          <div key={a.id} className="flex items-center gap-3 p-3 text-sm">
            <span className={`rounded px-2 py-0.5 text-xs font-semibold ${a.type === "krank" ? "bg-sick text-sick-foreground" : "bg-vacation text-vacation-foreground"}`}>{ABSENCE_LABEL[a.type]}</span>
            <span className="font-medium">{name(a.employee_id)}</span>
            <span className="font-mono">{format(new Date(a.start_date), "MM/dd/yyyy")} – {format(new Date(a.end_date), "MM/dd/yyyy")}</span>
            <span className="flex-1 text-muted-foreground">{a.note}</span>
            <Button size="icon" variant="ghost" onClick={() => remove(a.id)} aria-label="Delete"><Trash2 /></Button>
          </div>
        ))}
        {!absences.length && <p className="p-4 text-muted-foreground">No entries.</p>}
      </div>
    </div>
  );
}

function HolidaysTab() {
  const { custom } = usePlanData(EPOCH, FAR);
  const invalidate = useInvalidate();
  const [date, setDate] = useState("");
  const [name, setName] = useState("");
  const [year, setYear] = useState(new Date().getFullYear());

  async function add() {
    if (!date || !name.trim()) return;
    const { error } = await supabase.from("custom_holidays").insert({ date, name: name.trim() });
    if (error) { toast.error(error.message); return; }
    setDate(""); setName(""); invalidate();
  }
  async function remove(id: string) {
    const { error } = await supabase.from("custom_holidays").delete().eq("id", id);
    if (error) toast.error(error.message); else invalidate();
  }
  const fixed = [...bavarianHolidays(year), ...usFederalHolidays(year)].sort((a, b) => a.date.localeCompare(b.date));

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-4">
        <h3 className="font-display text-lg font-bold">Custom holidays</h3>
        <div className="flex flex-wrap items-end gap-2 rounded-md border bg-card p-4">
          <div className="grid gap-1.5"><Label>Date</Label><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
          <div className="grid flex-1 gap-1.5"><Label>Name</Label><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Company outing" /></div>
          <Button onClick={add}>Add</Button>
        </div>
        <div className="divide-y rounded-md border bg-card">
          {custom.map((c) => (
            <div key={c.id} className="flex items-center gap-3 p-3 text-sm">
              <span className="font-mono">{format(new Date(c.date), "MM/dd/yyyy")}</span><span className="flex-1">{c.name}</span>
              <Button size="icon" variant="ghost" onClick={() => remove(c.id)} aria-label="Delete"><Trash2 /></Button>
            </div>
          ))}
          {!custom.length && <p className="p-4 text-muted-foreground">No custom holidays.</p>}
        </div>
      </div>
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <h3 className="font-display text-lg font-bold">Automatic: Bavaria & USA</h3>
          <Input type="number" className="ml-auto w-24" value={year} onChange={(e) => setYear(Number(e.target.value))} />
        </div>
        <div className="divide-y rounded-md border bg-card text-sm">
          {fixed.map((h) => (
            <div key={h.region + h.date + h.name} className="flex gap-3 p-2">
              <span className="font-mono">{format(new Date(h.date + "T12:00"), "EEE MM/dd")}</span>
              <span className="w-8 text-xs font-semibold text-muted-foreground">{h.region}</span>
              <span>{h.name}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function PortalLinks() {
  const deps = useDepartments();
  return (
    <nav className="flex flex-wrap gap-1.5">
      {deps.filter((d) => !d.parent_id).map((d) => (
        <Link key={d.id} to="/$dept" params={{ dept: deptSlug(d.name) }} className="tone-pill min-h-8 rounded-full px-3 text-xs" style={solid(tone(d.color))}>{d.name}</Link>
      ))}
    </nav>
  );
}
