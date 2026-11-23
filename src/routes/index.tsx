import { useEffect } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { homePath } from "@/lib/portal";

export const Route = createFileRoute("/")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Room Repair Radar – Rooms & Repairs" },
      { name: "description", content: "Hotel room status, housekeeping and private department schedules." },
      { property: "og:title", content: "Room Repair Radar – Rooms & Repairs" },
      { property: "og:description", content: "Hotel operations with room status, housekeeping and separate department areas." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  const navigate = useNavigate();
  useEffect(() => {
    (async () => {
      const module = new URLSearchParams(location.search).get('module');
      if (module && ['messenger','housekeeping','maintenance','supply'].includes(module)) sessionStorage.setItem('suite-open-module',module);
      const { data } = await supabase.auth.getSession();
      if (!data.session) { navigate({ to: "/auth", replace: true }); return; }
      navigate({ ...(await homePath()), replace: true });
    })();
  }, [navigate]);
  return <div className="p-8 text-muted-foreground">Loading…</div>;
}
