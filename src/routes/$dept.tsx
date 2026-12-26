import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PlanView } from "@/components/PlanView";
import { ShiftsPanel } from "@/components/ShiftsPanel";
import { StaffLoginsPanel } from "@/components/StaffLoginsPanel";
import { HoursTab } from "@/components/HoursTab";
import { onColor, useDepartments } from "@/lib/data";
import { deptSlug } from "@/lib/staff-login";
import { getAccess, homePath, rootDept, type Access } from "@/lib/portal";
import { SuiteModules } from "@/components/SuiteModules";
import { pill, tone as makeTone } from "@/lib/dept-tone";
import brandIcon from '@/assets/room-repair-radar-icon.png.asset.json';
import { moduleSearch } from '@/lib/module-navigation';

export const Route = createFileRoute("/$dept")({
  validateSearch: moduleSearch,
  ssr: false,
  head: ({ params }) => ({
    meta: [
      { title: `${params.dept} – Room Repair Radar` },
      { name: "description", content: "Department schedules, hotel room status and housekeeping tasks." },
      { property: "og:title", content: `${params.dept} – Room Repair Radar` },
      { property: "og:description", content: "Hotel room status, housekeeping and this department's schedule." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Portal,
});

function Portal() {
  const { dept } = Route.useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const deps = useDepartments();
  const root = deps.find((d) => !d.parent_id && deptSlug(d.name) === dept);
  const [access, setAccess] = useState<Access | null>(null);
  const [mayEdit, setMayEdit] = useState(false);
  const [tab, setTab] = useState("plan");
  const deptTone = makeTone(root?.color ?? "#64748b");

  useEffect(() => {
    (async () => {
      const { userId, access } = await getAccess();
      if (!userId) { navigate({ to: "/auth", replace: true }); return; }
      setAccess(access);
    })();
  }, [navigate]);

  useEffect(() => {
    if (!access || !root) return;
    (async () => {
      if (access.kind === "admin") { setMayEdit(true); return; }
      if (access.kind === "supervisor") {
        const roots = await Promise.all(access.deps.map((id) => rootDept(id)));
        if (roots.some((r) => r?.id === root.id)) { setMayEdit(true); return; }
      }
      if (access.kind === "staff") {
        const r = await rootDept(access.dep);
        if (r?.id === root.id) { setMayEdit(false); return; }
      }
      // Not this department: go to the user's own place
      navigate({ ...(await homePath()), replace: true });
    })();
  }, [access, root, navigate]);

  async function logout() {
    await qc.cancelQueries(); qc.clear();
    Object.keys(localStorage).filter(k=>k.startsWith("cache:")).forEach(k=>localStorage.removeItem(k));
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  if (!access || (deps.length && !root && access.kind !== "none")) {
    if (deps.length && !root) return <div className="p-8 text-center text-muted-foreground">Department “{dept}” not found. <Link to="/auth" className="underline">Sign in</Link></div>;
    return <div className="p-8 text-muted-foreground">Loading…</div>;
  }
  if (access.kind === "none") return (
    <div className="mx-auto max-w-md p-8 text-center">
      <p className="text-muted-foreground">Your account is not linked to a department yet.</p>
      <Button className="mt-4" variant="outline" onClick={logout}>Sign out</Button>
    </div>
  );
  if (!root) return <div className="p-8 text-muted-foreground">Loading…</div>;

  return (
    <div className="min-h-screen" style={{ ["--dept" as string]: root.color, ["--primary" as string]: root.color, ["--primary-foreground" as string]: onColor(root.color), ["--ring" as string]: root.color }}>
      <header className="border-b" style={{ background: root.color, color: onColor(root.color) }}>
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-4 px-4 py-3">
          <img src={brandIcon.url} alt="" className="size-10 shrink-0 rounded-md" />
          <span className="min-w-0 font-display text-lg font-black tracking-tight">Room Repair Radar · {root.name}</span>
          <span className="text-sm opacity-75">{mayEdit ? "Planning" : "View only"}</span>
          {access.kind === "admin" && <Link to="/admin" className="text-sm underline-offset-4 hover:underline">Hotel overview</Link>}
          <Button size="sm" variant="secondary" className="ml-auto" onClick={logout}>Sign out</Button>
        </div>
      </header>
      <main className="mx-auto max-w-[1600px] p-4">
        <SuiteModules admin={access.kind === "admin"}>
        {mayEdit ? (
          <Tabs value={tab} onValueChange={setTab}>
            <TabsList className="grid h-auto w-full grid-cols-3 gap-1.5 rounded-none bg-transparent p-0 sm:inline-flex sm:w-auto">
              <TabsTrigger value="plan" className="tone-pill min-h-10 rounded-lg" style={pill(deptTone, tab === "plan")}>Shifts</TabsTrigger>
              <TabsTrigger value="hours" className="tone-pill min-h-10 rounded-lg" style={pill(deptTone, tab === "hours")}>Hours</TabsTrigger>
              <TabsTrigger value="logins" className="tone-pill min-h-10 rounded-lg" style={pill(deptTone, tab === "logins")}>Staff logins</TabsTrigger>
            </TabsList>
            <TabsContent value="plan"><ShiftsPanel lockDept={root.id} canClear={access.kind === "admin"} /></TabsContent>
            <TabsContent value="hours"><HoursTab allowed={[root.id]} /></TabsContent>
            <TabsContent value="logins"><StaffLoginsPanel dept={root.id} /></TabsContent>
          </Tabs>
        ) : (
          <PlanView lockDept={root.id} />
        )}
        </SuiteModules>
      </main>
    </div>
  );
}
