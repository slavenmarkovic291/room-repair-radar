import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

type Input = { email: string; password?: string | undefined; role: "supervisor" | "admin"; departmentId?: string | undefined };

/** Superuser adds a department supervisor or another superuser; creates the account with the given password if needed. */
export const addManager = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: Input) => {
    const email = d.email?.trim().toLowerCase();
    if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error("Enter a valid email");
    if (d.password && d.password.length < 8) throw new Error("Password: at least 8 characters");
    if (d.role === "supervisor" && !d.departmentId) throw new Error("Select a department");
    return { ...d, email };
  })
  .handler(async ({ data, context }) => {
    const { data: isAdmin } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
    if (!isAdmin) throw new Error("Only superusers can do this");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: existing } = await supabaseAdmin.rpc("user_id_by_email", { _email: data.email });
    let uid = existing as string | null;
    if (uid) {
      const { data: owner } = await supabaseAdmin.rpc("is_owner", { _user_id: uid });
      if (owner && uid !== context.userId) throw new Error("This email cannot be used");
    }
    let created = false;
    if (!uid) {
      if (!data.password) throw new Error("No account yet – enter a start password");
      const r = await supabaseAdmin.auth.admin.createUser({ email: data.email, password: data.password, email_confirm: true });
      if (r.error) throw new Error(r.error.message);
      uid = r.data.user.id;
      created = true;
    } else if (data.password) {
      const r = await supabaseAdmin.auth.admin.updateUserById(uid, { password: data.password });
      if (r.error) throw new Error(r.error.message);
    }
    if (data.role === "admin") {
      const r = await supabaseAdmin.from("user_roles").upsert({ user_id: uid, role: "admin" }, { onConflict: "user_id,role", ignoreDuplicates: true });
      if (r.error) throw new Error(r.error.message);
    } else {
      const r = await supabaseAdmin.from("department_supervisors").upsert({ user_id: uid, department_id: data.departmentId! }, { onConflict: "user_id,department_id", ignoreDuplicates: true });
      if (r.error) throw new Error(r.error.message);
    }
    return { created };
  });

/** Superuser/owner sets a new password for a management account. The protected recovery account can never be changed here. */
export const resetManagerPassword = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { email: string; password: string }) => {
    const email = d.email?.trim().toLowerCase();
    if (!email) throw new Error("Missing email");
    if (!d.password || d.password.length < 8) throw new Error("Password: at least 8 characters");
    return { email, password: d.password };
  })
  .handler(async ({ data, context }) => {
    const { data: isAdmin } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
    if (!isAdmin) throw new Error("Only superusers can do this");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: uid } = await supabaseAdmin.rpc("user_id_by_email", { _email: data.email });
    if (!uid) throw new Error("No account found");
    const { data: owner } = await supabaseAdmin.rpc("is_owner", { _user_id: uid as string });
    if (owner && uid !== context.userId) throw new Error("No account found");
    const r = await supabaseAdmin.auth.admin.updateUserById(uid as string, { password: data.password });
    if (r.error) throw new Error(r.error.message);
    return { ok: true };
  });
