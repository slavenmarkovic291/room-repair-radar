import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';
import { useInventoryManager, useRoomOptions } from '@/lib/inventory-data';
import { ASSET_CATEGORIES, ASSET_STATUSES, matchesAsset, validAsset } from '@/lib/room-assets';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from './ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';
type Asset = Database['public']['Tables']['room_assets']['Row'];
export function RoomAssetsPanel() {
  const qc = useQueryClient(), role = useInventoryManager();
  const assets = useQuery({ queryKey: ['room_assets'], queryFn: async () => { const { data, error } = await supabase.from('room_assets').select('*,hotel_rooms(number)').order('updated_at', { ascending: false }); if (error) throw error; return data; } });
  const [search, setSearch] = useState(''), [room, setRoom] = useState('all'), [editing, setEditing] = useState<Partial<Asset> | null>(null);
  const rooms = useRoomOptions();
  const rows = (assets.data ?? []).filter(a => (room === 'all' || a.room_id === room) && matchesAsset(a, search));
  return <section className="space-y-4 py-4">
    <div className="flex flex-wrap items-center justify-between gap-2"><h1 className="font-display text-2xl font-bold">Room equipment &amp; serial numbers</h1><Button onClick={() => setEditing({})}><Plus />Add appliance</Button></div>
    <div className="flex flex-wrap gap-2"><div className="relative min-w-0 flex-1"><Search className="absolute left-3 top-3 size-4 text-muted-foreground" /><Input aria-label="Search equipment" className="pl-9" placeholder="Room, serial number, device, brand…" value={search} onChange={e => setSearch(e.target.value)} /></div><Select value={room} onValueChange={setRoom}><SelectTrigger className="w-40" aria-label="Filter room"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All rooms</SelectItem>{rooms.data?.map(r => <SelectItem key={r.id} value={r.id}>Room {r.number}</SelectItem>)}</SelectContent></Select></div>
    {assets.isLoading ? <p>Loading equipment…</p> : assets.error ? <p role="alert">Equipment could not be loaded. <Button onClick={() => assets.refetch()}>Retry</Button></p> : <><p className="text-sm text-muted-foreground">{rows.length} appliances</p><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{rows.map(a => <article key={a.id} className="space-y-2 rounded-md border p-3"><div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="text-sm font-semibold text-action">Room {a.hotel_rooms?.number}</p><h2 className="break-words font-semibold">{a.name}</h2></div><span className={`rounded px-2 py-1 text-xs font-semibold ${a.status === 'working' ? 'bg-success text-success-foreground' : a.status === 'defective' ? 'bg-destructive text-destructive-foreground' : 'bg-neutral text-neutral-foreground'}`}>{a.status}</span></div><p className="text-sm text-muted-foreground">{a.category} · {a.brand} {a.model}</p><p className="break-all font-mono text-sm">S/N {a.serial_number}</p><p className="text-xs text-muted-foreground">Installed {a.installed_on ?? '—'} · Warranty {a.warranty_until ?? '—'}</p>{a.note && <p className="break-words text-sm">{a.note}</p>}<div className="flex items-center justify-between gap-2"><p className="text-xs text-muted-foreground">{a.updated_by_name} · {new Date(a.updated_at).toLocaleString('en-GB')}</p><Button variant="neutral" size="icon" aria-label={`Edit ${a.name}`} onClick={() => setEditing(a)}><Pencil /></Button></div></article>)}</div>{!rows.length && <p className="py-8 text-center text-muted-foreground">No appliances found.</p>}</>}
    {editing && <AssetDialog asset={editing} manager={!!role.data?.manager} close={() => setEditing(null)} done={() => void qc.invalidateQueries({ queryKey: ['room_assets'] })} />}
  </section>;
}
function AssetDialog({ asset, manager, close, done }: { asset: Partial<Asset>; manager: boolean; close: () => void; done: () => void }) {
  const rooms = useRoomOptions();
  const [f, setF] = useState({ room_id: asset.room_id ?? '', category: asset.category ?? 'TV', name: asset.name ?? '', brand: asset.brand ?? '', model: asset.model ?? '', serial_number: asset.serial_number ?? '', status: asset.status ?? 'working', installed_on: asset.installed_on ?? '', warranty_until: asset.warranty_until ?? '', note: asset.note ?? '' });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f, value: string) => setF(prev => ({ ...prev, [k]: value }));
  async function save(e: FormEvent) {
    e.preventDefault(); if (!validAsset(f)) { toast.error('Select a room and enter a device name and serial number'); return; }
    setBusy(true);
    try { const row = { ...f, installed_on: f.installed_on || null, warranty_until: f.warranty_until || null }; const { error } = asset.id ? await supabase.from('room_assets').update(row).eq('id', asset.id) : await supabase.from('room_assets').insert(row); if (error) throw error; done(); close(); toast.success('Appliance saved'); } catch (e) { toast.error(e instanceof Error ? e.message : 'Could not save appliance'); } finally { setBusy(false); }
  }
  async function remove() { if (!asset.id || !confirm('Delete this appliance?')) return; setBusy(true); const { error } = await supabase.from('room_assets').delete().eq('id', asset.id); setBusy(false); if (error) { toast.error(error.message); return; } done(); close(); }
  return <Dialog open onOpenChange={v => { if (!v && !busy) close(); }}><DialogContent className="max-h-[90dvh] overflow-y-auto"><DialogTitle>{asset.id ? 'Edit appliance' : 'Add appliance'}</DialogTitle><DialogDescription>Room equipment register</DialogDescription><form onSubmit={save} className="space-y-3">
    <div className="space-y-1"><Label>Room</Label><Select value={f.room_id} onValueChange={v => set('room_id', v)}><SelectTrigger aria-label="Appliance room"><SelectValue placeholder="Select room" /></SelectTrigger><SelectContent>{rooms.data?.map(r => <SelectItem key={r.id} value={r.id}>Room {r.number}</SelectItem>)}</SelectContent></Select></div>
    <div className="grid grid-cols-2 gap-3"><div className="space-y-1"><Label>Device type</Label><Select value={f.category} onValueChange={v => set('category', v)}><SelectTrigger aria-label="Device type"><SelectValue /></SelectTrigger><SelectContent>{ASSET_CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select></div><div className="space-y-1"><Label>Condition</Label><Select value={f.status} onValueChange={v => set('status', v)}><SelectTrigger aria-label="Appliance condition"><SelectValue /></SelectTrigger><SelectContent>{ASSET_STATUSES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select></div></div>
    {(['name', 'brand', 'model', 'serial_number', 'installed_on', 'warranty_until', 'note'] as const).map(k => <div key={k} className="space-y-1"><Label htmlFor={`asset-${k}`}>{({ name: 'Device name', brand: 'Brand', model: 'Model', serial_number: 'Serial number', installed_on: 'Installation date', warranty_until: 'Warranty until', note: 'Notes' })[k]}</Label><Input id={`asset-${k}`} required={k === 'name' || k === 'serial_number'} maxLength={k === 'note' ? 1000 : k === 'brand' || k === 'model' ? 120 : 160} type={k === 'installed_on' || k === 'warranty_until' ? 'date' : 'text'} value={f[k]} onChange={e => set(k, e.target.value)} /></div>)}
    <div className="flex flex-wrap gap-2">{asset.id && manager && <Button type="button" variant="destructive" disabled={busy} onClick={remove}><Trash2 /></Button>}<Button type="button" variant="neutral" disabled={busy} onClick={close}>Cancel</Button><Button disabled={busy} type="submit" className="flex-1">{busy ? 'Saving…' : 'Save appliance'}</Button></div>
  </form></DialogContent></Dialog>;
}