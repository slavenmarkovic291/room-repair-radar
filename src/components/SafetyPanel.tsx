import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCheck, Flame, Pencil, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { supabase } from '@/integrations/supabase/client';
import { serviceLevel } from '@/lib/inventory';
import { useInventoryManager } from '@/lib/inventory-data';
import { LevelBadge } from './LevelBadge';

export const SAFETY_KINDS: Record<string, { label: string; months: number }> = {
  extinguisher: { label: 'Fire extinguisher', months: 24 },
  emergency_light: { label: 'Emergency lighting', months: 12 },
  fire_door: { label: 'Fire door', months: 12 },
  smoke_damper: { label: 'Smoke / fire damper (RWA)', months: 12 },
  other: { label: 'Other', months: 12 },
};
export const useSafety = () => useQuery({ queryKey: ['safety_items'], queryFn: async () => { const { data, error } = await supabase.from('safety_items').select('*').order('next_due_date', { nullsFirst: true }); if (error) throw error; return data; } });
type Row = NonNullable<ReturnType<typeof useSafety>['data']>[number];
const today = () => new Date().toISOString().slice(0, 10);
const fmt = (d: string | null) => d ? new Date(d + 'T12:00').toLocaleDateString('en-US') : '—';

export function SafetyPanel() {
  const items = useSafety(), role = useInventoryManager(), qc = useQueryClient();
  const [editing, setEditing] = useState<Partial<Row> | null>(null), [inspecting, setInspecting] = useState<Row | null>(null), [kind, setKind] = useState('all');
  if (items.isLoading) return <p className="py-8 text-muted-foreground">Loading…</p>;
  if (items.error) return <p role="alert" className="py-8">Safety list could not be loaded. <Button onClick={() => items.refetch()}>Retry</Button></p>;
  const rows = (items.data ?? []).filter(r => kind === 'all' || r.kind === kind);
  const lv = (items.data ?? []).map(r => serviceLevel(r.next_due_date).level);
  return <section className="space-y-4 py-4">
    <div className="flex flex-wrap items-center gap-2"><h1 className="mr-auto flex items-center gap-2 font-display text-2xl font-bold"><Flame className="text-destructive" />Fire &amp; life safety</h1><Button onClick={() => setEditing({ kind: 'extinguisher', interval_months: 24 })}><Plus />Add item</Button></div>
    <div className="flex flex-wrap gap-2 text-sm"><LevelBadge level="red">{lv.filter(l => l === 'red' || l === null).length} overdue / never</LevelBadge><LevelBadge level="amber">{lv.filter(l => l === 'amber').length} due ≤ 30 days</LevelBadge><LevelBadge level="green">{lv.filter(l => l === 'green').length} valid</LevelBadge></div>
    <Select value={kind} onValueChange={setKind}><SelectTrigger className="w-60" aria-label="Filter type"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All types</SelectItem>{Object.entries(SAFETY_KINDS).map(([k, v]) => <SelectItem key={k} value={k}>{v.label}</SelectItem>)}</SelectContent></Select>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{rows.map(r => { const s = serviceLevel(r.next_due_date); return <article key={r.id} className="space-y-2 rounded-md border p-3">
      <div className="flex items-start justify-between gap-2"><div className="min-w-0"><h3 className="font-semibold">{r.item_name}</h3><p className="text-sm text-muted-foreground">{SAFETY_KINDS[r.kind]?.label} · {r.location}</p></div><LevelBadge level={s.level ?? 'red'}>{s.days == null ? 'Never inspected' : s.days < 0 ? `Overdue ${-s.days} d` : `Due in ${s.days} d`}</LevelBadge></div>
      <p className="text-xs text-muted-foreground">Last {fmt(r.last_inspection_date)}{r.inspector_name && ` by ${r.inspector_name}`} · next {fmt(r.next_due_date)} · every {r.interval_months} months</p>
      <div className="flex gap-2"><Button size="sm" variant="success" className="min-h-10" onClick={() => setInspecting(r)}><CheckCheck />Record inspection</Button><Button size="sm" variant="neutral" aria-label={`Edit ${r.item_name}`} onClick={() => setEditing(r)}><Pencil /></Button></div>
    </article>; })}</div>
    {!rows.length && <p className="py-10 text-center text-muted-foreground">No safety items yet.</p>}
    {editing && <EditDialog item={editing} manager={!!role.data?.manager} close={() => setEditing(null)} done={() => qc.invalidateQueries({ queryKey: ['safety_items'] })} />}
    {inspecting && <InspectDialog item={inspecting} close={() => setInspecting(null)} done={() => qc.invalidateQueries({ queryKey: ['safety_items'] })} />}
  </section>;
}

function InspectDialog({ item, close, done }: { item: Row; close: () => void; done: () => void }) {
  const [date, setDate] = useState(today()), [who, setWho] = useState(item.inspector_name), [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true);
    const { error } = await supabase.from('safety_items').update({ last_inspection_date: date, next_due_date: null, inspector_name: who.trim() }).eq('id', item.id);
    setBusy(false); if (error) { toast.error(error.message); return; } toast.success('Inspection recorded'); done(); close();
  }
  return <Dialog open onOpenChange={v => { if (!v && !busy) close(); }}><DialogContent className="max-w-[calc(100%-2rem)] sm:max-w-md"><DialogTitle>Inspection: {item.item_name}</DialogTitle><DialogDescription>Next due date is set {item.interval_months} months after the inspection.</DialogDescription>
    <form onSubmit={submit} className="space-y-3"><div className="space-y-1.5"><Label htmlFor="sd">Inspection date</Label><Input id="sd" type="date" max={today()} required value={date} onChange={e => setDate(e.target.value)} /></div>
      <div className="space-y-1.5"><Label htmlFor="si">Inspector / company</Label><Input id="si" maxLength={120} value={who} onChange={e => setWho(e.target.value)} placeholder="e.g. Fire safety contractor" /></div>
      <div className="flex gap-2"><Button type="button" variant="neutral" onClick={close}>Cancel</Button><Button type="submit" variant="success" className="flex-1" disabled={busy}>Save inspection</Button></div></form></DialogContent></Dialog>;
}

function EditDialog({ item, manager, close, done }: { item: Partial<Row>; manager: boolean; close: () => void; done: () => void }) {
  const [f, setF] = useState({ kind: item.kind ?? 'extinguisher', item_name: item.item_name ?? '', location: item.location ?? '', interval_months: String(item.interval_months ?? 12), next_due_date: item.next_due_date ?? '' });
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true);
    const row = { kind: f.kind, item_name: f.item_name.trim(), location: f.location.trim(), interval_months: Math.max(1, Math.round(Number(f.interval_months) || 12)), next_due_date: f.next_due_date || null };
    const { error } = item.id ? await supabase.from('safety_items').update(row).eq('id', item.id) : await supabase.from('safety_items').insert(row);
    setBusy(false); if (error) { toast.error(error.message); return; } toast.success('Saved'); done(); close();
  }
  async function remove() { if (!item.id || !confirm(`Delete ${item.item_name}?`)) return; const { error } = await supabase.from('safety_items').delete().eq('id', item.id); if (error) { toast.error(error.message); return; } done(); close(); }
  return <Dialog open onOpenChange={v => { if (!v && !busy) close(); }}><DialogContent className="max-h-[90dvh] max-w-[calc(100%-2rem)] overflow-y-auto sm:max-w-md"><DialogTitle>{item.id ? 'Edit safety item' : 'Add safety item'}</DialogTitle><DialogDescription>Legal inspection interval, e.g. extinguishers every 24 months.</DialogDescription>
    <form onSubmit={submit} className="space-y-3">
      <div className="space-y-1.5"><Label>Type</Label><Select value={f.kind} onValueChange={k => setF({ ...f, kind: k, interval_months: item.id ? f.interval_months : String(SAFETY_KINDS[k]!.months) })}><SelectTrigger aria-label="Type"><SelectValue /></SelectTrigger><SelectContent>{Object.entries(SAFETY_KINDS).map(([k, v]) => <SelectItem key={k} value={k}>{v.label}</SelectItem>)}</SelectContent></Select></div>
      <div className="space-y-1.5"><Label htmlFor="sn">Name / number</Label><Input id="sn" required maxLength={160} value={f.item_name} onChange={e => setF({ ...f, item_name: e.target.value })} placeholder="e.g. FE-12 CO₂ 5 kg" /></div>
      <div className="space-y-1.5"><Label htmlFor="sl">Location</Label><Input id="sl" required maxLength={160} value={f.location} onChange={e => setF({ ...f, location: e.target.value })} placeholder="e.g. 2nd floor stairwell" /></div>
      <div className="grid grid-cols-2 gap-2"><div className="space-y-1.5"><Label htmlFor="sm">Interval (months)</Label><Input id="sm" type="number" min={1} max={120} value={f.interval_months} onChange={e => setF({ ...f, interval_months: e.target.value })} /></div><div className="space-y-1.5"><Label htmlFor="sx">Next due</Label><Input id="sx" type="date" value={f.next_due_date} onChange={e => setF({ ...f, next_due_date: e.target.value })} /></div></div>
      <div className="flex gap-2">{item.id && manager && <Button type="button" variant="destructive" onClick={remove}>Delete</Button>}<Button type="button" variant="neutral" onClick={close}>Cancel</Button><Button type="submit" className="flex-1" disabled={busy}>Save</Button></div>
    </form></DialogContent></Dialog>;
}
