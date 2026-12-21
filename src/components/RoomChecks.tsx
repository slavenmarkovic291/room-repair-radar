import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check as CheckIcon, CloudOff, RefreshCw, Search, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import { CHECK_ITEMS, parseRoomList, isOpen, latestByItem, roomState, type Check } from '@/lib/room-checks';
import { cacheGet, cacheSet, enqueue, flushQueue, readQueue } from '@/lib/offline-store';
import { pill, ACTION } from '@/lib/dept-tone';
import { STATUS_LABEL, type Room } from '@/lib/housekeeping';
import { useRoomPermissions } from '@/lib/rooms-data';
import { GuestListImport } from './GuestListImport';
import { VacantImport } from './VacantImport';
const fmt = (iso: string) => new Date(iso).toLocaleString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export function RoomChecks() {
  const tone = ACTION.primary, qc = useQueryClient(), permissions = useRoomPermissions();
  const rooms = useQuery({ queryKey: ['mt_rooms'], queryFn: async () => { const { data, error } = await supabase.from('hotel_rooms').select('*').order('number'); if (error) throw error; cacheSet('rooms-v2', data); return data; }, initialData: () => cacheGet<Room[]>('rooms-v2'), networkMode: 'always', retry: false });
  const checks = useQuery({ queryKey: ['room_checks'], queryFn: async () => { const { data, error } = await supabase.from('room_checks').select('room_id,item,status,note,size,checker_name,checked_at').order('checked_at', { ascending: false }).limit(5000); if (error) throw error; cacheSet('checks', data); return data as Check[]; }, initialData: () => cacheGet<Check[]>('checks'), networkMode: 'always', retry: false, refetchInterval: 30000 });
  const [queue, setQueue] = useState(0), [online, setOnline] = useState(true), [me, setMe] = useState('Me');
  const [floor, setFloor] = useState<number | 'all'>('all'), [search, setSearch] = useState(''), [openOnly, setOpenOnly] = useState(false), [vacantOnly, setVacantOnly] = useState(false);
  const [sel, setSel] = useState<Room | null>(null), [size, setSize] = useState<Record<string, string>>({}), [note, setNote] = useState<Record<string, string>>({});
  const [customItem, setCustomItem] = useState('');
  const [adding, setAdding] = useState(false), [newRooms, setNewRooms] = useState(''), [admin, setAdmin] = useState(false);
  useEffect(() => { void supabase.auth.getUser().then(async ({ data }) => { if (!data.user) return; const { data: a } = await supabase.rpc('has_role', { _user_id: data.user.id, _role: 'admin' }); setAdmin(!!a); }); }, []);
  async function addRooms() {
    const existing = new Set((rooms.data ?? []).map(r => r.number));
    const rows = parseRoomList(newRooms).filter(r => !existing.has(r.number));
    if (!rows.length) { toast.error('No new valid room numbers (e.g. 101-157, 201, HSE01)'); return; }
    const { error } = await supabase.from('hotel_rooms').insert(rows);
    if (error) { toast.error(error.message); return; }
    toast.success(`${rows.length} rooms added`); setNewRooms(''); setAdding(false);
    void qc.invalidateQueries({ queryKey: ['mt_rooms'] });
  }
  useEffect(() => {
    const sync = async () => { setOnline(navigator.onLine); const left = await flushQueue(); setQueue(left); if (navigator.onLine) void qc.invalidateQueries({ queryKey: ['room_checks'] }); };
    const q = () => setQueue(readQueue().length);
    void sync(); void supabase.auth.getUser().then(({ data }) => { const n = data.user?.user_metadata?.['name'] ?? data.user?.email?.split('@')[0]; if (n) setMe(n); });
    window.addEventListener('online', sync); window.addEventListener('offline', sync); window.addEventListener('room-queue', q);
    const t = setInterval(sync, 20000);
    return () => { window.removeEventListener('online', sync); window.removeEventListener('offline', sync); window.removeEventListener('room-queue', q); clearInterval(t); };
  }, [qc]);
  // merge pending local ticks so they show immediately
  const all: Check[] = useMemo(() => [...(checks.data ?? []), ...readQueue().map(c => ({ ...c, checker_name: `${me} (pending)` }))], [checks.data, queue, me]);
  const latest = useMemo(() => latestByItem(all), [all]);
  const list = (rooms.data ?? []).filter(r => (floor === 'all' || r.floor === floor) && r.number.toLowerCase().includes(search.toLowerCase()) && (!openOnly || roomState(r.id, latest) === 'open') && (!vacantOnly || r.status !== 'occupied'));
  const floors = [...new Set((rooms.data ?? []).map(r => r.floor))].sort();

  async function tick(item: string, status: string) {
    if (!sel) return;
    enqueue({ room_id: sel.id, item, status, note: note[item] ?? '', size: size[item] ?? null });
    setQueue(readQueue().length);
    const left = await flushQueue(); setQueue(left);
    if (navigator.onLine && !left) void qc.invalidateQueries({ queryKey: ['room_checks'] });
    toast.success(`${item.replace('_', ' ')}: ${status}${left ? ' · saved offline' : ''}`);
  }
  async function allOk() { for (const i of CHECK_ITEMS) await tick(i.key, 'OK'); }
  const history = sel ? all.filter(c => c.room_id === sel.id).sort((a, b) => b.checked_at.localeCompare(a.checked_at)) : [];
  const customOpen = sel ? [...latest.values()].filter(c => c.room_id === sel.id && !CHECK_ITEMS.some(i => i.key === c.item)) : [];

  return <section className="space-y-4 py-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div><h1 className="font-display text-2xl font-bold">Room maintenance</h1><p className="text-sm text-muted-foreground">{(rooms.data ?? []).length} rooms · tap a room to tick items</p></div>
      <div className="flex items-center gap-2 text-sm">{admin && <Button size="sm" className="tone-pill" style={pill(tone, true)} onClick={() => setAdding(true)}><Plus />Add room</Button>}{!online ? <span className="flex items-center gap-1 font-semibold"><CloudOff className="size-4" />Offline</span> : null}{queue > 0 && <span className="flex items-center gap-1"><RefreshCw className="size-4 animate-spin" />{queue} to sync</span>}</div>
    </div>
    {permissions.data?.edit && <div className="flex flex-wrap gap-2 rounded-lg border bg-card p-3"><span className="flex items-center text-sm font-semibold">Infor HMS reports</span><GuestListImport rooms={rooms.data ?? []} /><VacantImport rooms={rooms.data ?? []} admin={admin} inspect={!!permissions.data.inspect} /></div>}
    <div className="flex flex-wrap gap-2">
      <Button size="sm" className="tone-pill" style={pill(tone, floor === 'all')} onClick={() => setFloor('all')}>All floors</Button>
      {floors.map(f => <Button key={f} size="sm" className="tone-pill" style={pill(tone, floor === f)} onClick={() => setFloor(f)}>{f === 0 ? 'House' : `Floor ${f}`}</Button>)}
      <Button size="sm" className="tone-pill" style={pill(ACTION.danger, openOnly)} onClick={() => setOpenOnly(!openOnly)}>Open defects only</Button>
      <Button size="sm" className="tone-pill" style={pill(ACTION.success, vacantOnly)} onClick={() => setVacantOnly(!vacantOnly)}>Vacant rooms only</Button>
    </div>
    <div className="relative max-w-xs"><Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" /><Input className="pl-9" placeholder="Room number" aria-label="Search room number" value={search} onChange={e => setSearch(e.target.value)} /></div>
    {!rooms.data ? <p className="py-10 text-muted-foreground">{rooms.isError ? 'Rooms could not be loaded. Connect once to download them.' : 'Loading rooms…'}</p> :
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-10">{list.map(r => { const s = roomState(r.id, latest); const n = [...latest.values()].filter(c => c.room_id === r.id && isOpen(c.status)).length;
        return <button key={r.id} onClick={() => setSel(r)} aria-label={`Room ${r.number}, ${STATUS_LABEL[r.status]}`} className={`flex h-20 flex-col items-center justify-center rounded-lg border-2 px-1 font-mono text-lg font-semibold ${s === 'open' ? 'border-destructive bg-destructive/10 text-destructive' : s === 'ok' ? 'border-hours-ok-foreground bg-hours-ok text-hours-ok-foreground' : 'border-border'}`}><span>{r.number}</span><span className="font-sans text-[10px] font-medium leading-tight">{STATUS_LABEL[r.status]}</span>{s === 'open' && <span className="font-sans text-[11px]">{n} open</span>}{s === 'ok' && <CheckIcon className="size-3" />}</button>; })}</div>}
    <Dialog open={adding} onOpenChange={setAdding}>
      <DialogContent>
        <DialogTitle>Add rooms</DialogTitle>
        <DialogDescription>One or more numbers, ranges allowed: 101-157, 201, HSE01</DialogDescription>
        <Input autoFocus value={newRooms} onChange={e => setNewRooms(e.target.value)} placeholder="101-157, 201-272" />
        <p className="text-xs text-muted-foreground">{parseRoomList(newRooms).length} rooms recognised · existing ones are skipped</p>
        <Button className="tone-pill" style={pill(tone, true)} onClick={addRooms}><Plus />Add</Button>
      </DialogContent>
    </Dialog>
    <Dialog open={!!sel} onOpenChange={o => !o && setSel(null)}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogTitle>Room {sel?.number}</DialogTitle>
        <DialogDescription>Each tap is saved with your name and the time{!online ? ' — offline, will sync later' : ''}.</DialogDescription>
        <Button variant="success" onClick={allOk}><CheckIcon />All OK</Button>
        <div className="space-y-4">{CHECK_ITEMS.map(i => { const cur = sel ? latest.get(`${sel.id}|${i.key}`) : undefined;
          return <div key={i.key} className="space-y-2 border-b pb-3">
            <div className="flex items-baseline justify-between gap-2"><span className="font-semibold">{i.label}</span>{cur && <span className={`text-xs ${isOpen(cur.status) ? 'font-semibold text-destructive' : 'text-muted-foreground'}`}>{cur.status}{cur.size ? ` · ${cur.size}` : ''} · {fmt(cur.checked_at)} · {cur.checker_name}</span>}</div>
            {i.sizes && <div className="flex flex-wrap gap-1">{i.sizes.map(s => <Button key={s} size="sm" className="tone-pill h-8" style={pill(tone, size[i.key] === s)} onClick={() => setSize({ ...size, [i.key]: s })}>{s}</Button>)}</div>}
            {i.noteHint && <Input placeholder={`Note (${i.noteHint})`} value={note[i.key] ?? ''} onChange={e => setNote({ ...note, [i.key]: e.target.value })} />}
            <div className="flex flex-wrap gap-1.5">{i.options.map(o => <Button key={o} size="sm" className="tone-pill min-h-10" style={pill(o === 'OK' || !isOpen(o) ? ACTION.success : ACTION.danger, cur?.status === o)} onClick={() => tick(i.key, o)}>{cur?.status === o && <CheckIcon />}{o}</Button>)}</div>
          </div>; })}</div>
        <div className="space-y-2">
          <p className="font-semibold">Other repair / defect</p>
          {customOpen.map(c => <div key={c.item} className="flex flex-wrap items-center justify-between gap-2 text-sm"><span>{c.item} · <b className={isOpen(c.status) ? 'text-destructive' : ''}>{c.status}</b> · {c.checker_name}</span>{isOpen(c.status) && <Button size="sm" variant="success" onClick={() => tick(c.item, 'Fixed')}>Mark fixed</Button>}</div>)}
          <div className="flex gap-2"><Input placeholder="e.g. Lamp broken" value={customItem} onChange={e => setCustomItem(e.target.value)} /><Button className="tone-pill" style={pill(tone, true)} disabled={!customItem.trim()} onClick={async () => { await tick(customItem.trim(), 'Defect'); setCustomItem(''); }}><Plus />Report</Button></div>
        </div>
        <details><summary className="cursor-pointer text-sm font-semibold">History ({history.length})</summary>
          <ul className="mt-2 space-y-1 text-xs">{history.map((c, k) => <li key={k}>{fmt(c.checked_at)} · {CHECK_ITEMS.find(i => i.key === c.item)?.label ?? c.item}: <b>{c.status}</b>{c.size ? ` (${c.size})` : ''}{c.note ? ` — ${c.note}` : ''} · {c.checker_name}</li>)}</ul>
        </details>
      </DialogContent>
    </Dialog>
  </section>;
}
