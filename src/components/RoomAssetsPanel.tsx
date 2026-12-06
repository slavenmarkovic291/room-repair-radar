import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, FileSpreadsheet, FileText, LayoutGrid, List, Loader2, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';
import { useInventoryManager, useRoomOptions } from '@/lib/inventory-data';
import { ASSET_CATEGORIES, ASSET_STATUSES, EMPTY_ASSET_FILTERS, filterAssets, groupAssets, assetReport, assetService, validAsset, type AssetFilters } from '@/lib/room-assets';
import { fetchAllPages } from '@/lib/management-reports';
import { deliverReport } from '@/lib/report-files';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from './ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';
type Asset = Database['public']['Tables']['room_assets']['Row'];
type RoomAsset = Asset & { hotel_rooms: { number: string; floor: number; category: string } | null };
export function RoomAssetsPanel() {
  const qc = useQueryClient(), role = useInventoryManager();
  const assets = useQuery({ queryKey: ['room_assets'], queryFn: () => fetchAllPages<RoomAsset>(async (from, to) => {
    const { data, error } = await supabase.from('room_assets').select('*,hotel_rooms(number,floor,category)').order('id').range(from, to);
    return { data, error };
  }) });
  const [filters, setFilters] = useState<AssetFilters>(EMPTY_ASSET_FILTERS);
  const [view, setView] = useState<'rooms' | 'devices'>('rooms');
  const [dueOnly, setDueOnly] = useState(false);
  const [editing, setEditing] = useState<Partial<Asset> | null>(null);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState<{ blob: Blob; filename: string; format: 'pdf' | 'xlsx'; count: number } | null>(null);
  const rooms = useRoomOptions();
  const allRows = filterAssets(assets.data ?? [], filters);
  const rows = dueOnly ? allRows.filter(a => ['due', 'overdue'].includes(assetService(a).state)) : allRows;
  const dueCount = (assets.data ?? []).filter(a => ['due', 'overdue'].includes(assetService(a).state)).length;
  const groups = groupAssets(rows);
  const setFilter = (key: keyof AssetFilters, value: string) => { setFilters(f => ({ ...f, [key]: value })); setReady(null); };
  const floors = [...new Set((assets.data ?? []).flatMap(a => a.hotel_rooms ? [String(a.hotel_rooms.floor)] : []))].sort((a,b) => Number(a)-Number(b));
  const roomTypes = [...new Set((assets.data ?? []).flatMap(a => a.hotel_rooms ? [a.hotel_rooms.category] : []))].sort();
  const categories = [...new Set([...ASSET_CATEGORIES, ...(assets.data ?? []).map(a => a.category)])];
  async function prepare(format: 'pdf' | 'xlsx') {
    setBusy(true); setReady(null);
    try {
      const { generateReportFile } = await import('@/lib/report-files');
      const report = assetReport(rows);
      const blob = await generateReportFile([report], format);
      setReady({ blob, filename: `Room_Repair_Radar_Equipment_${new Date().toISOString().slice(0,10)}.${format}`, format, count: report.rows.length });
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Export could not be prepared'); }
    finally { setBusy(false); }
  }
  async function markChecked(a: RoomAsset) {
    const { error } = await supabase.from('room_assets').update({ last_service_date: new Date().toISOString().slice(0, 10) }).eq('id', a.id);
    if (error) { toast.error(error.message); return; }
    toast.success('Check recorded'); setReady(null); void qc.invalidateQueries({ queryKey: ['room_assets'] });
  }
  const device = (a: RoomAsset, showRoom = false) => <div key={a.id} className="min-w-0 space-y-2 py-3">
    <div className="flex items-start justify-between gap-2"><div className="min-w-0">{showRoom && <p className="text-sm font-semibold text-action">Room {a.hotel_rooms?.number}</p>}<h3 className="break-words font-semibold">{a.name}</h3></div><span className={`shrink-0 rounded px-2 py-1 text-xs font-semibold ${a.status === 'working' ? 'bg-success text-success-foreground' : a.status === 'defective' ? 'bg-destructive text-destructive-foreground' : 'bg-neutral text-neutral-foreground'}`}>{a.status}</span></div>
    <p className="break-words text-sm text-muted-foreground">{a.category} · {a.brand} {a.model}</p><p className="break-all font-mono text-sm">S/N {a.serial_number}</p>
    <p className="text-xs text-muted-foreground">Installed {a.installed_on ?? '—'} · Warranty {a.warranty_until ?? '—'}</p>{(() => { const sv = assetService(a); return sv.state !== 'none' && <div className="flex flex-wrap items-center gap-2 text-xs"><span className={`rounded px-2 py-1 font-semibold ${sv.state === 'overdue' ? 'bg-destructive text-destructive-foreground' : sv.state === 'due' ? 'bg-warning text-warning-foreground' : 'bg-success text-success-foreground'}`}>{sv.state === 'overdue' ? 'Check overdue' : sv.state === 'due' ? 'Check due soon' : 'Check OK'}</span><span className="text-muted-foreground">Every {a.service_interval_months} mo · Last {a.last_service_date ?? '—'} · Next {sv.next ?? 'now'}</span><Button size="sm" variant="success" disabled={busy} onClick={() => void markChecked(a)}>Mark checked today</Button></div>; })()}{a.note && <p className="break-words text-sm">{a.note}</p>}
    <div className="flex items-center justify-between gap-2"><p className="min-w-0 break-words text-xs text-muted-foreground">{a.updated_by_name} · {new Date(a.updated_at).toLocaleString('en-GB')}</p><Button variant="neutral" size="icon" aria-label={`Edit ${a.name} in Room ${a.hotel_rooms?.number}`} onClick={() => setEditing(a)}><Pencil /></Button></div>
  </div>;
  return <section className="space-y-4 py-4">
    <div className="flex flex-wrap items-center justify-between gap-2"><h1 className="font-display text-2xl font-bold">Room equipment &amp; serial numbers</h1><Button onClick={() => setEditing({})}><Plus />Add appliance</Button></div>
    <fieldset disabled={busy} className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-5">
      <div className="relative min-w-0 sm:col-span-2 lg:col-span-5"><Search className="absolute left-3 top-3 size-4 text-muted-foreground" /><Input aria-label="Search equipment" className="pl-9" placeholder="Room, serial number, device, brand…" value={filters.search} onChange={e => setFilter('search', e.target.value)} /></div>
      <AssetFilter label="Device category" value={filters.category} all="All device types" values={categories.map(c => ({ value: c, label: c }))} change={v => setFilter('category',v)} />
      <AssetFilter label="Floor" value={filters.floor} all="All floors" values={floors.map(f => ({ value: f, label: `Floor ${f}` }))} change={v => setFilter('floor',v)} />
      <AssetFilter label="Room type" value={filters.roomType} all="All room types" values={roomTypes.map(c => ({ value: c, label: c || 'Unspecified' }))} change={v => setFilter('roomType',v)} />
      <AssetFilter label="Room number" value={filters.room} all="All rooms" values={(rooms.data ?? []).map(r => ({ value: r.id, label: `Room ${r.number}` }))} change={v => setFilter('room',v)} />
      <Button variant="neutral" onClick={() => { setFilters(EMPTY_ASSET_FILTERS); setReady(null); }}>Clear filters</Button>
    </fieldset>
    {dueCount > 0 && <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-warning bg-warning/10 p-3"><p className="text-sm font-semibold">{dueCount} appliance check{dueCount === 1 ? '' : 's'} due or overdue</p><Button size="sm" variant={dueOnly ? 'default' : 'warning'} aria-pressed={dueOnly} onClick={() => { setDueOnly(v => !v); setReady(null); }}>{dueOnly ? 'Show all' : 'Show due checks'}</Button></div>}
    <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-muted-foreground">{rows.length} appliances · {groups.length} rooms</p><div className="flex flex-wrap gap-2"><Button variant={view === 'rooms' ? 'default' : 'neutral'} aria-pressed={view === 'rooms'} onClick={() => setView('rooms')}><LayoutGrid />By room</Button><Button variant={view === 'devices' ? 'default' : 'neutral'} aria-pressed={view === 'devices'} onClick={() => setView('devices')}><List />By device</Button></div></div>
    {role.data?.manager && <div className="flex flex-wrap items-center gap-2 border-y py-3"><Button variant="neutral" disabled={busy || assets.isPending || !!assets.error || !rows.length} onClick={() => void prepare('pdf')}><FileText />Prepare PDF</Button><Button variant="success" disabled={busy || assets.isPending || !!assets.error || !rows.length} onClick={() => void prepare('xlsx')}><FileSpreadsheet />Prepare Excel</Button>{busy && <Loader2 aria-label="Preparing export" className="size-5 animate-spin" />}{ready && <Button variant="success" onClick={() => { void deliverReport(ready.blob,ready.filename).catch(() => toast.error('Download failed')); }}><Download />Download {ready.format === 'pdf' ? 'PDF' : 'Excel'} ({ready.count})</Button>}</div>}
    {assets.isPending ? <p>Loading equipment…</p> : assets.error ? <p role="alert">Equipment could not be loaded. <Button onClick={() => void assets.refetch()}>Retry</Button></p> : <>
      {view === 'rooms' ? <div className="grid items-start gap-4 lg:grid-cols-2">{groups.map(g => <article key={g.roomId} aria-label={`Equipment in Room ${g.room?.number}`} className="min-w-0 rounded-md border bg-card px-4"><header className="flex items-center justify-between gap-3 border-b py-3"><div className="min-w-0"><h2 className="font-display text-lg font-bold">Room {g.room?.number}</h2><p className="text-sm text-muted-foreground">Floor {g.room?.floor} · {g.room?.category || 'Unspecified'} · {g.assets.length} appliances</p></div><Button size="icon" aria-label={`Add appliance to Room ${g.room?.number}`} title="Add appliance" onClick={() => setEditing({ room_id: g.roomId, ...(filters.category !== 'all' ? { category: filters.category } : {}) })}><Plus /></Button></header><div className="divide-y">{g.assets.map(a => device(a))}</div></article>)}</div> : <div className="divide-y border-y">{rows.map(a => device(a,true))}</div>}
      {!rows.length && <p className="py-8 text-center text-muted-foreground">No appliances found.</p>}
    </>}
    {editing && <AssetDialog asset={editing} manager={!!role.data?.manager} close={() => setEditing(null)} done={() => { setReady(null); void qc.invalidateQueries({ queryKey: ['room_assets'] }); }} />}
  </section>;
}
function AssetFilter({ label, value, all, values, change }: { label: string; value: string; all: string; values: { value: string; label: string }[]; change: (value: string) => void }) {
  return <div className="min-w-0 space-y-1"><Label>{label}</Label><Select value={value} onValueChange={change}><SelectTrigger className="w-full min-w-0" aria-label={`Filter ${label.toLowerCase()}`}><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">{all}</SelectItem>{values.filter(v => v.value).map(v => <SelectItem key={v.value} value={v.value}>{v.label}</SelectItem>)}</SelectContent></Select></div>;
}
function AssetDialog({ asset, manager, close, done }: { asset: Partial<Asset>; manager: boolean; close: () => void; done: () => void }) {
  const rooms = useRoomOptions();
  const [f, setF] = useState({ room_id: asset.room_id ?? '', category: asset.category ?? 'TV', name: asset.name ?? '', brand: asset.brand ?? '', model: asset.model ?? '', serial_number: asset.serial_number ?? '', status: asset.status ?? 'working', installed_on: asset.installed_on ?? '', warranty_until: asset.warranty_until ?? '', service_interval_months: asset.service_interval_months ? String(asset.service_interval_months) : '', last_service_date: asset.last_service_date ?? '', note: asset.note ?? '' });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f, value: string) => setF(prev => ({ ...prev, [k]: value }));
  async function save(e: FormEvent) {
    e.preventDefault(); if (!validAsset(f)) { toast.error('Select a room and enter a device name and serial number'); return; }
    setBusy(true);
    try { const row = { ...f, installed_on: f.installed_on || null, warranty_until: f.warranty_until || null, service_interval_months: f.service_interval_months ? Number(f.service_interval_months) : null, last_service_date: f.last_service_date || null }; const { error } = asset.id ? await supabase.from('room_assets').update(row).eq('id', asset.id) : await supabase.from('room_assets').insert(row); if (error) throw error; done(); close(); toast.success('Appliance saved'); } catch (e) { toast.error(e instanceof Error ? e.message : 'Could not save appliance'); } finally { setBusy(false); }
  }
  async function remove() { if (!asset.id || !confirm('Delete this appliance?')) return; setBusy(true); const { error } = await supabase.from('room_assets').delete().eq('id', asset.id); setBusy(false); if (error) { toast.error(error.message); return; } done(); close(); }
  return <Dialog open onOpenChange={v => { if (!v && !busy) close(); }}><DialogContent className="max-h-[90dvh] overflow-y-auto"><DialogTitle>{asset.id ? 'Edit appliance' : 'Add appliance'}</DialogTitle><DialogDescription>Room equipment register</DialogDescription><form onSubmit={save} className="space-y-3">
    <div className="space-y-1"><Label>Room</Label><Select value={f.room_id} onValueChange={v => set('room_id', v)}><SelectTrigger aria-label="Appliance room"><SelectValue placeholder="Select room" /></SelectTrigger><SelectContent>{rooms.data?.map(r => <SelectItem key={r.id} value={r.id}>Room {r.number}</SelectItem>)}</SelectContent></Select></div>
    <div className="grid grid-cols-2 gap-3"><div className="space-y-1"><Label>Device type</Label><Select value={f.category} onValueChange={v => set('category', v)}><SelectTrigger aria-label="Device type"><SelectValue /></SelectTrigger><SelectContent>{ASSET_CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select></div><div className="space-y-1"><Label>Condition</Label><Select value={f.status} onValueChange={v => set('status', v)}><SelectTrigger aria-label="Appliance condition"><SelectValue /></SelectTrigger><SelectContent>{ASSET_STATUSES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select></div></div>
    {(['name', 'brand', 'model', 'serial_number', 'installed_on', 'warranty_until', 'service_interval_months', 'last_service_date', 'note'] as const).map(k => <div key={k} className="space-y-1"><Label htmlFor={`asset-${k}`}>{({ name: 'Device name', brand: 'Brand', model: 'Model', serial_number: 'Serial number', installed_on: 'Installation date', warranty_until: 'Warranty until', service_interval_months: 'Check interval (months, optional)', last_service_date: 'Last check', note: 'Notes' })[k]}</Label><Input id={`asset-${k}`} required={k === 'name' || k === 'serial_number'} maxLength={k === 'note' ? 1000 : k === 'brand' || k === 'model' ? 120 : 160} min={k === 'service_interval_months' ? 1 : undefined} max={k === 'service_interval_months' ? 120 : undefined} type={k === 'installed_on' || k === 'warranty_until' || k === 'last_service_date' ? 'date' : k === 'service_interval_months' ? 'number' : 'text'} value={f[k]} onChange={e => set(k, e.target.value)} /></div>)}
    <div className="flex flex-wrap gap-2">{asset.id && manager && <Button type="button" variant="destructive" disabled={busy} onClick={remove}><Trash2 /></Button>}<Button type="button" variant="neutral" disabled={busy} onClick={close}>Cancel</Button><Button disabled={busy} type="submit" className="flex-1">{busy ? 'Saving…' : 'Save appliance'}</Button></div>
  </form></DialogContent></Dialog>;
}