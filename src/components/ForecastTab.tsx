import { useMemo, useRef, useState } from "react";
import { Camera, Loader2 } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { readForecastPhoto } from "@/lib/forecast-ocr.functions";
import { planPeriod } from "@/lib/rotation";
import { periodRange } from "@/lib/hours";
import type { Absence, Department, DeptShift, Employee, Shift } from "@/lib/data";
import { addDays, format } from "date-fns";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useDepartments, useInvalidate, usePlanData } from "@/lib/data";
import { BASIS_LABEL, makeRequired, parseForecast, useForecast } from "@/lib/forecast";

const EPOCH = new Date(2000, 0, 1);
const FAR = new Date(2000, 0, 2);

export function ForecastTab() {
  const forecast = useForecast();
  const deps = useDepartments().filter((d) => !d.parent_id);
  const { custom } = usePlanData(EPOCH, FAR);
  const invalidate = useInvalidate();
  const [text, setText] = useState("");
  const [from, setFrom] = useState(format(new Date(), "yyyy-MM-dd"));
  const [days, setDays] = useState(14);

  const start = new Date(`${from}T12:00`);
  const list = Array.from({ length: days }, (_, i) => addDays(start, i));
  const byDate = new Map(forecast.map((f) => [f.date, f]));
  const req = useMemo(() => makeRequired(forecast, [start.getFullYear() - 1, start.getFullYear(), start.getFullYear() + 1], custom), [forecast, custom, from]); // eslint-disable-line react-hooks/exhaustive-deps

  const readPhoto = useServerFn(readForecastPhoto);
  const fileRef = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);

  async function onPhoto(file: File | undefined) {
    if (!file) return;
    setReading(true);
    try {
      const image = await shrink(file);
      const { rows } = await readPhoto({ data: { image } });
      invalidate();
      const dates = rows.map((r) => r.date).sort();
      toast.success(`${rows.length} days read from the photo (${dates[0]} – ${dates.at(-1)})`);
      setFrom(dates[0]!);
      if (confirm(`${rows.length} forecast days saved. Generate the shift plan from this forecast now?`)) await generate(dates[0]!, dates.at(-1)!);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not read the photo");
    } finally { setReading(false); if (fileRef.current) fileRef.current.value = ""; }
  }

  /** Runs the forecast-driven auto-fill for every pay period covering the imported dates. */
  async function generate(first: string, last: string) {
    const start = periodRange("payperiod", new Date(`${first}T12:00`)).start;
    const end = periodRange("payperiod", new Date(`${last}T12:00`)).end;
    const [emps, dps, cat, abs, fc, sh, cu] = await Promise.all([
      supabase.from("employees").select("*"), supabase.from("departments").select("*"), supabase.from("department_shifts").select("*").order("sort_order"),
      supabase.from("absences").select("*"), supabase.from("occupancy_forecast").select("*"),
      supabase.from("shifts").select("*").gte("start_at", addDays(start, -7).toISOString()).lt("start_at", addDays(end, 7).toISOString()).limit(10000),
      supabase.from("custom_holidays").select("*"),
    ]);
    const err = [emps, dps, cat, abs, fc, sh, cu].find((x) => x.error)?.error;
    if (err) { toast.error(err.message); return; }
    const required = makeRequired(fc.data ?? [], [start.getFullYear(), end.getFullYear()], cu.data ?? []);
    let existing = (sh.data ?? []) as Shift[];
    const all: { employee_id: string; start_at: string; end_at: string; note: string | null }[] = [];
    const short = new Map<string, number>(); const unc = new Set<string>();
    for (let a = start; a < end; a = addDays(a, 14)) {
      const r = planPeriod("payperiod", addDays(a, 1), (emps.data ?? []) as Employee[], (dps.data ?? []) as Department[], existing, (abs.data ?? []) as Absence[], (cat.data ?? []) as DeptShift[], required);
      all.push(...r.rows);
      existing = [...existing, ...r.rows.map((x, i) => ({ ...x, id: `n${a.getTime()}${i}` }))];
      r.short.forEach((x) => short.set(x.employee_id, (short.get(x.employee_id) ?? 0) + x.hours));
      r.uncovered.forEach((u) => unc.add(u));
    }
    if (!all.length) { toast.info("No new shifts needed – everyone already has their hours."); return; }
    const { error } = await supabase.from("shifts").insert(all);
    if (error) { toast.error(error.message); return; }
    invalidate();
    toast.success(`${all.length} shifts created from the forecast`);
    const name = (id: string) => (emps.data ?? []).find((e) => e.id === id)?.name;
    if (short.size) toast.warning(`Unassigned hours (weekly limit or no free days): ${[...short].map(([id, h]) => `${name(id)} ${h} h`).join(", ")}`, { duration: 15000 });
    if (unc.size) toast.warning(`Required staff not reached: ${[...unc].slice(0, 10).join(", ")}`, { duration: 15000 });
  }

  async function importText() {
    const rows = parseForecast(text);
    if (!rows.length) { toast.error("No forecast rows found. Paste the lines that start with a date like 10/12/2026."); return; }
    const { error } = await supabase.from("occupancy_forecast").upsert(rows.map((r) => ({ ...r, updated_at: new Date().toISOString() })));
    if (error) { toast.error(error.message); return; }
    setText(""); invalidate(); toast.success(`${rows.length} days imported`);
  }
  async function edit(date: string, patch: Record<string, number>) {
    const { error } = await supabase.from("occupancy_forecast").upsert({ date, ...(byDate.get(date) ?? {}), ...patch });
    if (error) toast.error(error.message); else invalidate();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 rounded-md border bg-card p-4">
        <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => onPhoto(e.target.files?.[0])} />
        <Button size="lg" onClick={() => fileRef.current?.click()} disabled={reading}>
          {reading ? <Loader2 className="animate-spin" /> : <Camera />} {reading ? "Reading photo…" : "Upload forecast photo"}
        </Button>
        <p className="min-w-0 flex-1 text-xs text-muted-foreground">Take or upload a photo of the printed Occupancy Forecast. The numbers are read automatically, saved, and you can then generate the shift plan in one step. Check the table below afterwards – you can correct any number by hand.</p>
      </div>
      <details className="rounded-md border bg-card p-4">
        <summary className="cursor-pointer text-sm font-medium">Or paste report text</summary>
        <div className="mt-2 grid gap-2">
        <Textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} className="font-mono text-xs"
          placeholder={"Paste rows from the reservation system report, e.g.\n10/12/2026 Mon 136 2 110 0 16 4 4 0 0 8 118 86.8 16 $25,842.00 ..."} />
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={importText}>Import</Button>
          <span className="text-xs text-muted-foreground">Columns read: Rooms, OOO, Due outs, Res total, Occ rooms, Occ %. Existing days are overwritten.</span>
        </div>
        </div>
      </details>

      <div className="flex flex-wrap items-end gap-2">
        <div className="grid gap-1.5"><Label>From</Label><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
        <div className="grid gap-1.5"><Label>Days</Label>
          <Select value={String(days)} onValueChange={(v) => setDays(Number(v))}><SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
            <SelectContent>{[7, 14, 28, 31].map((n) => <SelectItem key={n} value={String(n)}>{n}</SelectItem>)}</SelectContent></Select></div>
      </div>

      <div className="overflow-x-auto rounded-md border bg-card">
        <table className="w-full text-sm">
          <thead className="bg-muted text-left text-xs">
            <tr>
              <th className="p-2">Day</th><th className="p-2">Occ rooms</th><th className="p-2">Occ %</th><th className="p-2">Due outs</th><th className="p-2">Arrivals</th>
              {deps.map((d) => <th key={d.id} className="border-l p-2">{d.name}<div className="font-normal text-muted-foreground">{BASIS_LABEL[d.forecast_basis]?.split(" (")[0]}</div></th>)}
            </tr>
          </thead>
          <tbody>
            {list.map((d) => {
              const k = format(d, "yyyy-MM-dd");
              const f = byDate.get(k);
              const num = (field: "occ_rooms" | "occ_pct" | "due_outs" | "arrivals") => (
                <td className="p-1"><Input key={k + field + (f?.[field] ?? "")} type="number" className="h-7 w-16 px-1 font-mono text-xs" defaultValue={f?.[field] ?? ""}
                  onBlur={(e) => e.target.value !== String(f?.[field] ?? "") && edit(k, { [field]: Number(e.target.value) || 0 })} /></td>
              );
              const anyHol = deps.map((dp) => req(dp, d).holiday).find(Boolean);
              return (
                <tr key={k} className={`border-t ${[0, 6].includes(d.getDay()) ? "bg-weekend" : ""}`}>
                  <td className="whitespace-nowrap p-2 font-mono text-xs">{format(d, "EEE MM/dd")}{anyHol && <div className="font-sans text-[10px] font-semibold text-holiday-foreground"><span className="rounded bg-holiday px-1">{anyHol}</span></div>}</td>
                  {num("occ_rooms")}{num("occ_pct")}{num("due_outs")}{num("arrivals")}
                  {deps.map((dp) => {
                    const n = req(dp, d);
                    return (
                      <td key={dp.id} className="border-l p-2 text-xs">
                        <div className="font-semibold">{n.staff} {n.staff === 1 ? "person" : "people"} · {(n.staff * Number(dp.shift_hours)).toFixed(0)} h</div>
                        <div className="text-muted-foreground">{n.reason}</div>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">Required people = forecast value ÷ "units per person" (set per department in the Departments tab), never below the minimum staff and never above the maximum. On holidays the skeleton crew applies. Hours = people × the department's shift length. Turn on "Generate schedule from occupancy forecast" in the Hours tab to plan with these numbers.</p>
    </div>
  );
}

/** Downscale the photo so it uploads quickly but stays readable. */
async function shrink(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = url; });
    const scale = Math.min(1, 2400 / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.88);
  } finally { URL.revokeObjectURL(url); }
}
