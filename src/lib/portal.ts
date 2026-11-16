import { supabase } from "@/integrations/supabase/client";
import { deptSlug } from "./staff-login";

export type Access = { kind: "admin" } | { kind: "supervisor"; deps: string[] } | { kind: "staff"; dep: string | null } | { kind: "none" };

/** Who is signed in and what they may see. */
export async function getAccess(): Promise<{ userId: string | null; access: Access }> {
  const { data } = await supabase.auth.getUser();
  const uid = data.user?.id;
  if (!uid) return { userId: null, access: { kind: "none" } };
  const { data: isAdmin } = await supabase.rpc("has_role", { _user_id: uid, _role: "admin" });
  if (isAdmin) return { userId: uid, access: { kind: "admin" } };
  const { data: sup } = await supabase.from("department_supervisors").select("department_id").eq("user_id", uid);
  if (sup?.length) return { userId: uid, access: { kind: "supervisor", deps: sup.map((x) => x.department_id) } };
  const { data: emp } = await supabase.from("employees").select("department_id").eq("user_id", uid).maybeSingle();
  if (emp) return { userId: uid, access: { kind: "staff", dep: emp.department_id } };
  return { userId: uid, access: { kind: "none" } };
}

/** Root department (group) of a department id. */
export async function rootDept(id: string | null) {
  if (!id) return null;
  const { data } = await supabase.from("departments").select("id, name, parent_id").eq("id", id).maybeSingle();
  if (!data) return null;
  if (!data.parent_id) return data;
  const { data: p } = await supabase.from("departments").select("id, name, parent_id").eq("id", data.parent_id).maybeSingle();
  return p ?? data;
}

/** Where a user lands after sign-in. */
export type Home = { to: "/admin" } | { to: "/$dept"; params: { dept: string } };
export async function homePath(): Promise<Home> {
  const { access } = await getAccess();
  if (access.kind === "admin") return { to: "/admin" };
  const id = access.kind === "supervisor" ? access.deps[0]! : access.kind === "staff" ? access.dep : null;
  const r = await rootDept(id ?? null);
  return r ? { to: "/$dept", params: { dept: deptSlug(r.name) } } : { to: "/admin" };
}
