import { useState } from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useInvalidate, usePositions, type Position } from "@/lib/data";

/** Admin-managed position list (e.g. LN 39, Flex 15). Picking one fills an employee's hours; all stay editable. */
export function PositionsPanel() {
  const positions = usePositions();
  const invalidate = useInvalidate();
  const [code, setCode] = useState("");
  const [normal, setNormal] = useState("20");
  const [max, setMax] = useState("39");
  const [rule, setRule] = useState("payperiod");
  const [region, setRegion] = useState("US");

  async function add() {
    if (!code.trim()) return;
    const { error } = await supabase.from("positions").insert({ code: code.trim(), normal_hours: Number(normal) || 0, max_hours: Number(max) || 0, rule, region });
    if (error) { toast.error(error.message.includes("duplicate") ? "This position already exists" : error.message); return; }
    setCode(""); invalidate();
  }
  async function upd(id: string, patch: Partial<Position>) {
    const { error } = await supabase.from("positions").update(patch).eq("id", id);
    if (error) toast.error(error.message); else invalidate();
  }
  async function remove(id: string) {
    const { error } = await supabase.from("positions").delete().eq("id", id);
    if (error) toast.error(error.message); else invalidate();
  }
  const ruleSel = (v: string, on: (v: string) => void) => (
    <Select value={v} onValueChange={on}><SelectTrigger className="h-8 w-32"><SelectValue /></SelectTrigger>
      <SelectContent><SelectItem value="payperiod">Pay period</SelectItem><SelectItem value="month">Weekly (Mon–Sun, LN)</SelectItem></SelectContent></Select>
  );
  const regSel = (v: string, on: (v: string) => void) => (
    <Select value={v} onValueChange={on}><SelectTrigger className="h-8 w-20"><SelectValue /></SelectTrigger>
      <SelectContent><SelectItem value="US">US</SelectItem><SelectItem value="DE">DE</SelectItem></SelectContent></Select>
  );

  return (
    <div className="space-y-3 rounded-md border bg-card p-4">
      <h3 className="font-display text-lg font-bold">Positions</h3>
      <p className="text-xs text-muted-foreground">Create any position. Choosing it for an employee fills target hours, max hours, pay rule and holidays – you can still change them per person.</p>
      <div className="space-y-1">
        <div className="grid grid-cols-[8rem_5rem_5rem_8rem_5rem_2rem] gap-1 text-xs text-muted-foreground"><span>Position</span><span>Target h/wk</span><span>Max h/wk</span><span>Pay rule</span><span>Holidays</span></div>
        {positions.map((p) => (
          <div key={p.id} className="grid grid-cols-[8rem_5rem_5rem_8rem_5rem_2rem] items-center gap-1">
            <Input className="h-8" defaultValue={p.code} onBlur={(e) => e.target.value.trim() && e.target.value !== p.code && upd(p.id, { code: e.target.value.trim() })} />
            <Input className="h-8" type="number" step="0.5" defaultValue={p.normal_hours} onBlur={(e) => upd(p.id, { normal_hours: Number(e.target.value) || 0 })} />
            <Input className="h-8" type="number" step="0.5" defaultValue={p.max_hours} onBlur={(e) => upd(p.id, { max_hours: Number(e.target.value) || 0 })} />
            {ruleSel(p.rule, (v) => upd(p.id, { rule: v }))}
            {regSel(p.region, (v) => upd(p.id, { region: v }))}
            <Button size="icon" variant="ghost" className="size-8" onClick={() => remove(p.id)} aria-label="Delete"><Trash2 /></Button>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-end gap-1 border-t pt-3">
        <div className="grid gap-1"><Label className="text-xs">New position</Label><Input className="h-8 w-32" value={code} onChange={(e) => setCode(e.target.value)} placeholder="e.g. LN 39" /></div>
        <div className="grid gap-1"><Label className="text-xs">Target</Label><Input className="h-8 w-20" type="number" step="0.5" value={normal} onChange={(e) => setNormal(e.target.value)} /></div>
        <div className="grid gap-1"><Label className="text-xs">Max</Label><Input className="h-8 w-20" type="number" step="0.5" value={max} onChange={(e) => setMax(e.target.value)} /></div>
        {ruleSel(rule, setRule)}{regSel(region, setRegion)}
        <Button size="sm" onClick={add}>Add</Button>
      </div>
    </div>
  );
}
