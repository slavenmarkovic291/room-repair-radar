import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { inDept, useDepartments, useInvalidate, usePlanData, type Employee } from "@/lib/data";
import { setStaffLogin } from "@/lib/staff-login.functions";

const EPOCH = new Date(2000, 0, 1);
const FAR = new Date(2000, 0, 2);

/** Supervisor sets username + PIN for the employees of their department. */
export function StaffLoginsPanel({ dept }: { dept: string }) {
  const { employees } = usePlanData(EPOCH, FAR);
  const deps = useDepartments();
  const list = employees.filter((e) => e.active && inDept(e, dept, deps));
  return (
    <div className="max-w-3xl space-y-3">
      <p className="text-sm text-muted-foreground">Employees sign in with this username and PIN and see only this department's plan (read-only).</p>
      <div className="divide-y rounded-md border bg-card">
        {list.map((e) => <Row key={e.id} e={e} />)}
        {!list.length && <p className="p-4 text-muted-foreground">No employees in this department.</p>}
      </div>
    </div>
  );
}

function Row({ e }: { e: Employee }) {
  const invalidate = useInvalidate();
  const [user, setUser] = useState(e.username ?? "");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    try { await setStaffLogin({ data: { employeeId: e.id, username: user, pin: pin || undefined } }); toast.success(`Login saved for ${e.name}`); setPin(""); invalidate(); }
    catch (err) { toast.error(err instanceof Error ? err.message : "Could not save"); }
    finally { setBusy(false); }
  }
  return (
    <div className="flex flex-wrap items-center gap-2 p-3">
      <span className="min-w-32 flex-1 font-medium">{e.name}{e.user_id && <span className="ml-2 text-xs text-muted-foreground">login active</span>}</span>
      <Input className="w-36" placeholder="Username" autoComplete="off" value={user} onChange={(v) => setUser(v.target.value)} />
      <Input className="w-28" placeholder={e.user_id ? "New PIN" : "PIN"} inputMode="numeric" autoComplete="new-password" maxLength={8} value={pin} onChange={(v) => setPin(v.target.value.replace(/\D/g, ""))} />
      <Button size="sm" disabled={busy || !user.trim()} onClick={save}>Save</Button>
    </div>
  );
}
