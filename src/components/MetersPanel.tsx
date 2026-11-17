import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Droplets, Flame, Image as ImageIcon, Plus, Trash2, Zap } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import { useInventoryManager } from '@/lib/inventory-data';
import { meterUsage } from '@/lib/kpi';
import { ACTION, pill } from '@/lib/dept-tone';

const TYPES = { water: { label: 'Water', unit: 'm³', icon: Droplets }, electricity: { label: 'Electricity', unit: 'kWh', icon: Zap }, gas: { label: 'Gas', unit: 'm³', icon: Flame } } as const;
type MeterType = keyof typeof TYPES;
const useReadings = () => useQuery({ queryKey: ['meter_readings'], queryFn: async () => { const { data, error } = await supabase.from('meter_readings').select('*').order('recorded_at', { ascending: false }).limit(500); if (error) throw error; return data; } });

export function MetersPanel() {
  const readings = useReadings(), role = useInventoryManager(), qc = useQueryClient();
  const [type, setType] = useState<MeterType>('water'), [adding, setAdding] = useState(false);
  if (readings.isLoading) return <p className="py-8 text-muted-foreground">Loading…</p>;
  if (readings.error) return <p role="alert" className="py-8">Readings could not be loaded. <Button onClick={() => readings.refetch()}>Retry</Button></p>;
  const rows = meterUsage((readings.data ?? []).filter(r => r.meter_type === type));
  const unit = TYPES[type].unit;
  async function photo(path: string) { const { data, error } = await supabase.storage.from('meter-photos').createSignedUrl(path, 300); if (error) { toast.error('Photo could not be opened'); return; } window.open(data.signedUrl, '_blank', 'noopener'); }
  async function remove(id: string) { if (!confirm('Delete this reading?')) return; const { error } = await supabase.from('meter_readings').delete().eq('id', id); if (error) { toast.error(error.message); return; } qc.invalidateQueries({ queryKey: ['meter_readings'] }); }
  return <section className="space-y-4 py-4">
    <div className="flex flex-wrap items-center gap-2"><h1 className="mr-auto font-display text-2xl font-bold">Meter readings</h1><Button onClick={() => setAdding(true)}><Plus />New reading</Button></div>
    <div className="flex flex-wrap gap-2">{(Object.keys(TYPES) as MeterType[]).map(t => { const I = TYPES[t].icon; return <Button key={t} size="sm" className="tone-pill min-h-10" style={pill(ACTION.primary, type === t)} onClick={() => setType(t)}><I />{TYPES[t].label}</Button>; })}</div>
    {rows[0]?.spike && <p role="alert" className="flex items-center gap-2 rounded-md border-2 border-destructive p-3 text-sm"><AlertTriangle className="size-5 text-destructive" /><b>Unusual consumption:</b> last period used {rows[0].usage} {unit}, more than 1.5× the earlier average. Check for leaks.</p>}
    <ul className="divide-y border-y">{rows.map(r => <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
      <span><b>{Number(r.reading_value).toLocaleString('en-US')} {unit}</b>{r.usage != null && <span className={`ml-2 rounded px-1.5 py-0.5 text-xs font-semibold ${r.spike ? 'bg-destructive text-destructive-foreground' : 'bg-neutral text-neutral-foreground'}`}>+{r.usage} {unit}</span>}{r.note && ` · ${r.note}`}</span>
      <span className="flex items-center gap-2 text-xs text-muted-foreground">{r.recorder_name} · {new Date(r.recorded_at).toLocaleString('en-US')}{r.photo_proof && <Button size="icon" variant="neutral" className="size-8" aria-label="Open photo" onClick={() => photo(r.photo_proof!)}><ImageIcon /></Button>}{role.data?.manager && <Button size="icon" variant="destructive" className="size-8" aria-label="Delete reading" onClick={() => remove(r.id)}><Trash2 /></Button>}</span>
    </li>)}</ul>
    {!rows.length && <p className="py-10 text-center text-muted-foreground">No {TYPES[type].label.toLowerCase()} readings yet.</p>}
    {adding && <AddDialog initial={type} close={() => setAdding(false)} done={() => qc.invalidateQueries({ queryKey: ['meter_readings'] })} />}
  </section>;
}

function AddDialog({ initial, close, done }: { initial: MeterType; close: () => void; done: () => void }) {
  const [type, setType] = useState<MeterType>(initial), [value, setValue] = useState(''), [note, setNote] = useState(''), [file, setFile] = useState<File | null>(null), [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    const n = Number(value); if (!Number.isFinite(n) || n < 0) { toast.error('Enter a valid reading'); return; }
    setBusy(true);
    try {
      let photo_proof: string | null = null;
      if (file) {
        const { data: s } = await supabase.auth.getSession(); const uid = s.session?.user.id; if (!uid) throw new Error('Please sign in again');
        const path = `${uid}/${crypto.randomUUID()}.${(file.name.split('.').pop() || 'jpg').toLowerCase().slice(0, 5)}`;
        const up = await supabase.storage.from('meter-photos').upload(path, file, { contentType: file.type || 'image/jpeg' }); if (up.error) throw up.error;
        photo_proof = path;
      }
      const { error } = await supabase.from('meter_readings').insert({ meter_type: type, reading_value: n, unit: TYPES[type].unit === 'kWh' ? 'kWh' : 'm3', note: note.trim(), photo_proof });
      if (error) throw error;
      toast.success('Reading saved'); done(); close();
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Could not save'); } finally { setBusy(false); }
  }
  return <Dialog open onOpenChange={v => { if (!v && !busy) close(); }}><DialogContent className="max-w-[calc(100%-2rem)] sm:max-w-md"><DialogTitle>New meter reading</DialogTitle><DialogDescription>Your name and the time are added automatically.</DialogDescription>
    <form onSubmit={submit} className="space-y-3">
      <div className="flex flex-wrap gap-2">{(Object.keys(TYPES) as MeterType[]).map(t => <Button key={t} type="button" size="sm" className="tone-pill min-h-10" style={pill(ACTION.primary, type === t)} onClick={() => setType(t)}>{TYPES[t].label}</Button>)}</div>
      <div className="space-y-1.5"><Label htmlFor="mv">Reading ({TYPES[type].unit})</Label><Input id="mv" inputMode="decimal" type="number" step="0.01" min={0} required value={value} onChange={e => setValue(e.target.value)} /></div>
      <div className="space-y-1.5"><Label htmlFor="mn">Note (optional)</Label><Input id="mn" maxLength={500} value={note} onChange={e => setNote(e.target.value)} placeholder="e.g. Main meter basement" /></div>
      <div className="space-y-1.5"><Label htmlFor="mp">Photo proof (optional)</Label><Input id="mp" type="file" accept="image/*" onChange={e => setFile(e.target.files?.[0] ?? null)} /></div>
      <div className="flex gap-2"><Button type="button" variant="neutral" onClick={close}>Cancel</Button><Button type="submit" className="flex-1" disabled={busy}>{busy ? 'Saving…' : 'Save reading'}</Button></div>
    </form></DialogContent></Dialog>;
}
