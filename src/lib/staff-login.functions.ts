import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { staffEmail, staffPassword, validPin, validUsername } from "./staff-login";

/** Supervisor/admin sets the username + PIN an employee signs in with. */
export const setStaffLogin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { employeeId: string; username: string; pin?: string | undefined }) => {
    if (!validUsername(d.username)) throw new Error("Username: 3–30 letters, digits, . _ -");
    if (d.pin && !validPin(d.pin)) throw new Error("PIN: 4–8 digits");
    return d;
  })
  .handler(async ({ data, context }) => {
    const { data: ok } = await context.supabase.rpc("can_manage_employee", { _user_id: context.userId, _employee_id: data.employeeId });
    if (!ok) throw new Error("Not allowed for this employee");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: emp, error } = await supabaseAdmin.from("employees").select("id, user_id").eq("id", data.employeeId).single();
    if (error || !emp) throw new Error("Employee not found");
    const email = staffEmail(data.username);
    let userId = emp.user_id;
    if (userId) {
      const patch: { email: string; password?: string } = { email };
      if (data.pin) patch.password = staffPassword(data.pin);
      const r = await supabaseAdmin.auth.admin.updateUserById(userId, { ...patch, email_confirm: true });
      if (r.error) throw new Error(r.error.message);
    } else {
      if (!data.pin) throw new Error("Set a PIN for the first login");
      const r = await supabaseAdmin.auth.admin.createUser({ email, password: staffPassword(data.pin), email_confirm: true, user_metadata: { staff: true } });
      if (r.error) throw new Error(r.error.message.includes("already") ? "Username already taken" : r.error.message);
      userId = r.data.user.id;
    }
    const u = await supabaseAdmin.from("employees").update({ username: data.username.trim().toLowerCase(), user_id: userId }).eq("id", data.employeeId);
    if (u.error) throw new Error(u.error.message.includes("duplicate") ? "Username already taken" : u.error.message);
    return { ok: true };
  });
