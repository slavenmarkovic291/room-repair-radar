import { useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { useQueryClient } from '@tanstack/react-query';
import { ClipboardList, LoaderCircle, ScanLine, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { readGuestListPhoto, saveGuestList } from '@/lib/inhouse-import.functions';
import { guestDecision, missingCheckouts, type GuestRow, type GuestReport } from '@/lib/inhouse-import';
import { hotelToday, type Room } from '@/lib/housekeeping';

const NAMES: Record<GuestReport, string> = { inhouse: 'In-House list', arrivals: 'Arrivals list', departures: 'Departures list' };
const toData = (f: File) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => typeof r.result === 'string' ? res(r.result) : rej(new Error('Could not read photo')); r.onerror = () => rej(new Error('Could not read photo')); r.readAsDataURL(f); });

export function GuestListImport({ rooms }: { rooms: Room[] }) {
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [report, setReport] = useState<GuestReport | null>(null), [date, setDate] = useState<string | null>(null);
  const [rows, setRows] = useState<GuestRow[]>([]), [complete, setComplete] = useState(false), [selected, setSelected] = useState<Set<string>>(new Set()), [error, setError] = useState('');
  const file = useRef<HTMLInputElement>(null), read = useServerFn(readGuestListPhoto), save = useServerFn(saveGuestList), qc = useQueryClient();
  const today = hotelToday();
  const missing = report === 'inhouse' && complete ? missingCheckouts(rows, rooms) : [];
  function reset() { setReport(null); setRows([]); setSelected(new Set()); setError(''); setComplete(false); setDate(null); }
  async function scan(photos: File[]) {
    setBusy(true); setError('');
    try {
      let kind = report, merged = [...rows], printed = date;
      for (const p of photos) {
        if (!['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(p.type) || p.size > 10000000) throw new Error('Choose JPG, PNG, WEBP or PDF files under 10 MB.');
        const r = await read({ data: { image: await toData(p) } });
        if (kind && r.report !== kind) throw new Error(`This page is a ${NAMES[r.report]}, not a ${NAMES[kind]}. Import one list type at a time.`);
        kind = r.report; printed = printed ?? r.date;
        for (const row of r.rows) merged = [...merged.filter(m => m.number !== row.number), row];
      }
      if (!kind) return;
      merged.sort((a, b) => a.number.localeCompare(b.number, undefined, { numeric: true }));
      setReport(kind); setRows(merged); setDate(printed);
      setSelected(new Set(merged.filter(r => guestDecision(kind!, r, rooms.find(x => x.number === r.number), today).patch).map(r => r.number)));
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not read photo'); } finally { setBusy(false); }
  }
  async function apply() {
    if (!report) return; setBusy(true); setError('');
    try {
      const pick = [...selected, ...missing.map(m => m.number)];
      const result = await save({ data: { report, complete, rows, selected: pick } });
      await qc.invalidateQueries({ queryKey: ['hotel_rooms'] });
      toast.success(`${result.saved.length} rooms updated`);
      if (result.skipped.length) setError(result.skipped.map(s => `${s.number}: ${s.reason}`).join('; ')); else { reset(); setOpen(false); }
    } catch (e) { setError(e instanceof Error ? e.message : 'Import failed'); } finally { setBusy(false); }
  }
  const stale = !!date && date !== today;
  return <>
    <Button variant="outline" onClick={() => { reset(); setOpen(true); }}><ClipboardList />Import in-house / arrivals / departures</Button>
    <Dialog open={open} onOpenChange={v => { if (!busy) setOpen(v); }}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-3xl">
        <DialogTitle>Import guest lists</DialogTitle>
        <DialogDescription>{report ? `${NAMES[report]} · ${rows.length} rooms${date ? ` · ${date}` : ''}` : 'In-House, Arrivals or Departures list photo'}</DialogDescription>
        <p className="text-sm text-muted-foreground">Only room numbers, room types and dates are read. Guest names are never saved and the photo is not stored. Several pages of the same list can be added.</p>
        <input ref={file} type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf,.pdf" className="hidden" onChange={e => { const f = [...(e.target.files ?? [])]; if (f.length) void scan(f); e.target.value = ''; }} />
        <Button variant={rows.length ? 'outline' : 'default'} disabled={busy} onClick={() => file.current?.click()}>{busy ? <LoaderCircle className="animate-spin" /> : <ScanLine />}{busy ? 'Reading photos…' : rows.length ? 'Add more pages' : 'Choose photos or PDF'}</Button>
        {stale && <p className="text-sm text-destructive">Report date {date} is not today ({today}). Check that this is today’s list.</p>}
        {report === 'inhouse' && !!rows.length && <div className="flex items-start gap-3"><Checkbox id="complete" checked={complete} disabled={busy} onCheckedChange={v => setComplete(v === true)} /><Label htmlFor="complete" className="leading-snug">All pages added — occupied rooms missing from this list have checked out (set Free dirty).</Label></div>}
        {!!rows.length && report && <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b"><th className="p-2">Select</th><th className="p-2">Room</th><th className="p-2">Arrive</th><th className="p-2">Depart</th><th className="p-2">Result</th></tr></thead><tbody>
          {rows.map(r => { const room = rooms.find(x => x.number === r.number), d = guestDecision(report, r, room, today); return <tr key={r.number} className="border-b">
            <td className="p-2"><Checkbox aria-label={`Import room ${r.number}`} disabled={!d.patch || busy} checked={selected.has(r.number)} onCheckedChange={v => setSelected(p => { const n = new Set(p); if (v === true) n.add(r.number); else n.delete(r.number); return n; })} /></td>
            <td className="p-2 font-mono">{r.number}<span className="block text-xs text-muted-foreground">{r.code ?? ''}</span></td><td className="p-2">{r.arrive ?? '—'}</td><td className="p-2">{r.depart ?? '—'}</td><td className="min-w-40 p-2 text-xs">{d.label}</td></tr>; })}
          {missing.map(m => <tr key={`m${m.number}`} className="border-b"><td className="p-2">✓</td><td className="p-2 font-mono">{m.number}</td><td className="p-2" colSpan={2}>Not on list</td><td className="p-2 text-xs">Check-out · Free dirty</td></tr>)}
        </tbody></table></div>}
        {!!rows.length && <Button disabled={busy || !(selected.size + missing.length)} onClick={() => void apply()}>{busy ? <LoaderCircle className="animate-spin" /> : <Upload />}Update {selected.size + missing.length} rooms</Button>}
        {error && <p role="alert" className="break-words text-sm text-destructive">{error}</p>}
      </DialogContent>
    </Dialog>
  </>;
}
