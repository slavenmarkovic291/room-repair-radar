import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { homePath } from "@/lib/portal";
import { staffEmail, staffPassword } from "@/lib/staff-login";
import brandIcon from '@/assets/room-repair-radar-icon.png.asset.json';

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in – Room Repair Radar" },
      { name: "description", content: "Staff sign in with username and PIN; supervisors and admins with email." },
      { property: "og:title", content: "Sign in – Room Repair Radar" },
      { property: "og:description", content: "Staff sign in with username and PIN; supervisors and admins with email." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"staff" | "login" | "signup">("staff");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    if (mode !== "signup") {
      const creds = mode === "staff" ? { email: staffEmail(email), password: staffPassword(password) } : { email, password };
      const { error } = await supabase.auth.signInWithPassword(creds);
      if (error) { setBusy(false); toast.error(mode === "staff" ? "Wrong username or PIN" : "Sign-in failed: " + error.message); return; }
      const home = await homePath();
      setBusy(false);
      navigate({ ...home, replace: true });
    } else {
      const { error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: `${window.location.origin}/admin` } });
      setBusy(false);
      if (error) { toast.error(error.message); return; }
      toast.success("Please confirm your email address via the link in your inbox.");
      setMode("login");
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-md border bg-card p-6">
        <img src={brandIcon.url} alt="" className="mx-auto size-20 rounded-md" />
        <h1 className="font-display text-2xl font-black tracking-tight">Room Repair Radar</h1>
        <div className="grid grid-cols-2 gap-1 rounded-md bg-muted p-1 text-sm">
          <button type="button" onClick={() => setMode("staff")} className={mode === "staff" ? "rounded bg-card py-1.5 font-semibold" : "py-1.5 text-muted-foreground"}>Employee</button>
          <button type="button" onClick={() => setMode("login")} className={mode !== "staff" ? "rounded bg-card py-1.5 font-semibold" : "py-1.5 text-muted-foreground"}>Supervisor / Admin</button>
        </div>
        <p className="text-sm text-muted-foreground">{mode === "staff" ? "Sign in with the username and PIN from your supervisor." : mode === "login" ? "Sign in to Room Repair Radar." : "New account. The first account automatically becomes admin."}</p>
        {mode === "staff" ? (<>
          <div className="grid gap-1.5"><Label>Username</Label><Input required autoCapitalize="none" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
          <div className="grid gap-1.5"><Label>PIN</Label><Input type="password" inputMode="numeric" required minLength={4} maxLength={8} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value.replace(/\D/g, ""))} /></div>
          <Button className="w-full" disabled={busy}>Sign in</Button>
        </>) : (<>
          <div className="grid gap-1.5"><Label>Email</Label><Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
          <div className="grid gap-1.5"><Label>Password</Label><Input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} /></div>
          <Button className="w-full" disabled={busy}>{mode === "login" ? "Sign in" : "Sign up"}</Button>
          <button type="button" className="w-full text-sm text-muted-foreground underline" onClick={() => setMode(mode === "login" ? "signup" : "login")}>
            {mode === "login" ? "No account yet? Sign up" : "Back to sign in"}
          </button>
        </>)}
      </form>
    </div>
  );
}
