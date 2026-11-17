import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ArrowDownToLine, Mail, Minus, Pencil, Plus, Wrench, LogOut, LogIn } from 'lucide-react';
import { toast } from 'sonner';
import { useServerFn } from '@tanstack/react-start';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { supabase } from '@/integrations/supabase/client';
import { COMMON_AREAS, money, orderList, serviceLevel, stockLevel, type Category, type Level } from '@/lib/inventory';
import { runTxn, useInventory, useInventoryLog, useInventoryManager, useOpenTickets, useRoomOptions, type Item } from '@/lib/inventory-data';
import { sendInventoryAlerts } from '@/lib/inventory.functions';
import { ACTION, pill, solid } from '@/lib/dept-tone';
import { KeyRound } from 'lucide-react';

const LEVEL: Record<Level, string> = { red: 'bg-room-occupied text-room-occupied-foreground', amber: 'bg-room-dirty text-room-dirty-foreground', green: 'bg-room-clean text-room-clean-foreground' };
const Badge = ({ level, children }: { level: Level | null; children: React.ReactNode }) => <span className={`inline-block whitespace-nowrap rounded px-2 py-0.5 text-xs font-semibold ${level ? LEVEL[level] : 'bg-muted text-muted-foreground'}`}>{children}</span>;
const TYPE_LABEL: Record<string, string> = { consume: 'Used', restock: 'Restocked', adjustment: 'Adjusted', tool_checkout: 'Checked out', tool_checkin: 'Returned', service_logged: 'Service done', key_checkout: 'Key out', key_checkin: 'Key returned' };
const err = (e: unknown) => toast.error(e instanceof Error ? e.message : 'Something went wrong');

function useRefresh() { const qc = useQueryClient(); return () => Promise.all([qc.invalidateQueries({ queryKey: ['inventory_items'] }), qc.invalidateQueries({ queryKey: ['inventory_transactions'] })]); }

export function InventoryPanel() {
  const items = useInventory(), role = useInventoryManager(), tone = ACTION.primary;
  const manager = !!role.data?.manager;
  const [editing, setEditing] = useState<Partial<Item> | null>(null), [taking, setTaking] = useState<Item | null>(null), [restocking, setRestocking] = useState<Item | null>(null);
  if (items.isLoading) return <p className="py-8 text-muted-foreground">Loading inventory…</p>;
  if (items.error) return <p role="alert" className="py-8">Inventory could not be loaded. <Button onClick={() => items.refetch()}>Retry</Button></p>;
  const all = items.data ?? [];
  const tabs: [Category | 'log', string][] = [['consumables', 'Consumables'], ['tools', 'Tools & Equipment'], ['machinery', 'Machinery'], ['vehicles', 'Vehicles & Fleet'], ['keys', 'Key Control'], ['log', 'Audit log']];
  return <section className="space-y-4">
    <Tabs defaultValue="consumables">
      <TabsList className="flex h-auto flex-wrap justify-start gap-1.5 bg-transparent p-0">{tabs.map(([v, l]) => <TabsTrigger key={v} value={v} className="tone-pill border" style={pill(tone, false)}>{l}</TabsTrigger>)}</TabsList>
      <TabsContent value="consumables"><Consumables items={all.filter(i => i.category === 'consumables')} manager={manager} onAdd={() => setEditing({ category: 'consumables', department: 'Maintenance' })} onEdit={setEditing} onTake={setTaking} onRestock={setRestocking} /></TabsContent>
      {(['tools', 'machinery', 'vehicles'] as const).map(c => <TabsContent key={c} value={c}><Equipment category={c} items={all.filter(i => i.category === c)} manager={manager} me={role.data?.me ?? null} onAdd={() => setEditing({ category: c, department: c === 'machinery' ? 'General' : 'Maintenance' })} onEdit={setEditing} /></TabsContent>)}
      <TabsContent value="keys"><Keys items={all.filter(i => i.category === 'keys')} manager={manager} me={role.data?.me ?? null} onAdd={() => setEditing({ category: 'keys', department: 'Maintenance' })} onEdit={setEditing} /></TabsContent>
      <TabsContent value="log"><AuditLog /></TabsContent>
    </Tabs>
    {editing && <ItemDialog item={editing} close={() => setEditing(null)} />}
    {taking && <TakeDialog item={taking} close={() => setTaking(null)} />}
    {restocking && <RestockDialog item={restocking} close={() => setRestocking(null)} />}
  </section>;
}

function Consumables({ items, manager, onAdd, onEdit, onTake, onRestock }: { items: Item[]; manager: boolean; onAdd: () => void; onEdit: (i: Item) => void; onTake: (i: Item) => void; onRestock: (i: Item) => void }) {
  const tone = ACTION.primary, [lowOnly, setLowOnly] = useState(false), [search, setSearch] = useState('');
  const send = useServerFn(sendInventoryAlerts), [sending, setSending] = useState(false);
  const order = orderList(items), shown = (lowOnly ? order.rows : items.filter(i => !i.is_discontinued || manager)).filter(i => `${i.name} ${i.description}`.toLowerCase().includes(search.toLowerCase()));
  const total = items.reduce((s, i) => s + i.quantity_in_stock * Number(i.unit_price), 0);
  async function alert() { setSending(true); try { const r = await send(); toast.success(r.sent ? `Alert sent to ${r.to} (${r.items} items)` : 'Nothing new to report'); } catch (e) { err(e); } finally { setSending(false); } }
  return <div className="space-y-4 pt-3">
    {order.rows.length > 0 && <div className="flex flex-wrap items-center gap-3 rounded-md border border-destructive/40 p-3"><AlertTriangle className="size-5 text-destructive" /><p className="flex-1 text-sm"><b>{order.rows.length} items need reordering</b>{manager && <> · estimated order cost <b>{money(order.cost)}</b></>}</p><Button size="sm" className="tone-pill" style={pill(ACTION.danger, lowOnly)} onClick={() => setLowOnly(v => !v)}>{lowOnly ? 'Show all' : 'Low stock order list'}</Button>{manager && <Button size="sm" className="tone-pill" style={pill(tone, false)} disabled={sending} onClick={alert}><Mail />Email alert</Button>}</div>}
    <div className="flex flex-wrap items-center gap-2"><Input className="min-w-0 flex-1" placeholder="Search items" aria-label="Search consumables" value={search} onChange={e => setSearch(e.target.value)} />{manager && <Button className="tone-fill" style={solid(tone)} onClick={onAdd}><Plus />Add new item</Button>}</div>
    {manager && <p className="text-sm text-muted-foreground">Total inventory value: <b className="text-foreground">{money(total)}</b></p>}
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{shown.map(i => <article key={i.id} className="space-y-2 rounded-md border p-3">
      <div className="flex items-start justify-between gap-2"><div className="min-w-0"><h3 className="font-semibold">{i.name}{i.is_discontinued && <span className="ml-2 text-xs text-muted-foreground">(discontinued)</span>}</h3><p className="text-sm text-muted-foreground">{i.description}</p></div><Badge level={stockLevel(i.quantity_in_stock, i.reorder_threshold)}>{i.quantity_in_stock} in stock</Badge></div>
      <p className="text-xs text-muted-foreground">Reorder if ≤ {i.reorder_threshold} · order {i.reorder_quantity}{manager && <> · {money(Number(i.unit_price))} each · value {money(i.quantity_in_stock * Number(i.unit_price))}</>}</p>
      <div className="flex flex-wrap gap-2"><Button size="sm" className="tone-fill" style={solid(tone)} disabled={i.quantity_in_stock < 1} onClick={() => onTake(i)}><Minus />Take / use</Button>{manager && <><Button size="sm" variant="success" onClick={() => onRestock(i)}><ArrowDownToLine />Restock</Button><Button size="sm" className="tone-pill" style={pill(tone, false)} aria-label={`Edit ${i.name}`} onClick={() => onEdit(i)}><Pencil /></Button></>}</div>
    </article>)}</div>
    {!shown.length && <p className="py-10 text-center text-muted-foreground">No items.</p>}
  </div>;
}

function Equipment({ category, items, manager, me, onAdd, onEdit }: { category: Category; items: Item[]; manager: boolean; me: string | null; onAdd: () => void; onEdit: (i: Item) => void }) {
  const tone = ACTION.primary, log = useInventoryLog(), refresh = useRefresh(), [busy, setBusy] = useState<string | null>(null);
  const holder = (i: Item) => log.data?.find(t => t.item_id === i.id && t.transaction_type === 'tool_checkout')?.user_name ?? 'someone';
  async function act(i: Item, type: string) { setBusy(i.id); try { await runTxn({ item: i.id, type }); await refresh(); toast.success(TYPE_LABEL[type]); } catch (e) { err(e); } finally { setBusy(null); } }
  const visible = items.filter(i => !i.is_discontinued || manager);
  return <div className="space-y-4 pt-3">
    {manager && <Button className="tone-fill" style={solid(tone)} onClick={onAdd}><Plus />Add {category === 'vehicles' ? 'vehicle' : category === 'tools' ? 'tool' : 'machine'}</Button>}
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{visible.map(i => { const s = serviceLevel(i.next_service_date); return <article key={i.id} className="space-y-2 rounded-md border p-3">
      <div className="flex items-start justify-between gap-2"><div className="min-w-0"><h3 className="font-semibold">{i.name}</h3><p className="text-sm text-muted-foreground">{i.department}{i.description && ` · ${i.description}`}</p></div>{i.next_service_date && <Badge level={s.level}>{s.days! < 0 ? `Overdue ${-s.days!} d` : `Service in ${s.days} d`}</Badge>}</div>
      <p className="text-xs text-muted-foreground">{i.last_service_date ? `Last service ${new Date(i.last_service_date).toLocaleDateString('en-US')}` : 'No service logged'}{i.next_service_date && ` · next ${new Date(i.next_service_date).toLocaleDateString('en-US')}`}{i.service_interval_days && ` · every ${i.service_interval_days} d`}{i.current_mileage_or_hours != null && ` · now ${i.current_mileage_or_hours}`}{i.next_service_mileage_or_hours != null && ` / service at ${i.next_service_mileage_or_hours}`}</p>
      {category === 'tools' && <p className="text-sm">{i.assigned_to_user_id ? <><Badge level="amber">Checked out</Badge> by <b>{i.assigned_to_user_id === me ? 'you' : i.current_holder_name ?? holder(i)}</b></> : <Badge level="green">Available</Badge>}</p>}
      <div className="flex flex-wrap gap-2">
        {category === 'tools' && (i.assigned_to_user_id ? (i.assigned_to_user_id === me || manager) && <Button size="sm" variant="success" disabled={busy === i.id} onClick={() => act(i, 'tool_checkin')}><LogIn />Return</Button> : <Button size="sm" variant="warning" disabled={busy === i.id} onClick={() => act(i, 'tool_checkout')}><LogOut />Check out</Button>)}
        {manager && <><Button size="sm" variant="success" disabled={busy === i.id} onClick={() => act(i, 'service_logged')}><Wrench />Log service done</Button><Button size="sm" className="tone-pill" style={pill(tone, false)} aria-label={`Edit ${i.name}`} onClick={() => onEdit(i)}><Pencil /></Button></>}
      </div>
    </article>; })}</div>
    {!visible.length && <p className="py-10 text-center text-muted-foreground">Nothing added yet.</p>}
  </div>;
}

/** Keys & transponders: anyone checks out; holder or a supervisor returns. */
function Keys({ items, manager, me, onAdd, onEdit }: { items: Item[]; manager: boolean; me: string | null; onAdd: () => void; onEdit: (i: Item) => void }) {
  const refresh = useRefresh(), [busy, setBusy] = useState<string | null>(null), [search, setSearch] = useState('');
  async function act(i: Item, type: string) { setBusy(i.id); try { await runTxn({ item: i.id, type }); await refresh(); toast.success(`${i.name}: ${TYPE_LABEL[type]}`); } catch (e) { err(e); } finally { setBusy(null); } }
  const shown = items.filter(i => (!i.is_discontinued || manager) && `${i.name} ${i.description}`.toLowerCase().includes(search.toLowerCase()));
  const out = items.filter(i => i.assigned_to_user_id).length;
  return <div className="space-y-4 pt-3">
    <div className="flex flex-wrap items-center gap-2"><Input className="min-w-0 flex-1" placeholder="Search keys" aria-label="Search keys" value={search} onChange={e => setSearch(e.target.value)} />{manager && <Button onClick={onAdd}><Plus />Add key</Button>}</div>
    <p className="text-sm text-muted-foreground"><b className="text-foreground">{items.length - out}</b> available · <b className="text-foreground">{out}</b> checked out</p>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{shown.map(i => { const mine = i.assigned_to_user_id === me; return <article key={i.id} className={`space-y-2 rounded-md border-2 p-3 ${i.assigned_to_user_id ? 'border-warning' : 'border-success'}`}>
      <div className="flex items-start justify-between gap-2"><div className="flex min-w-0 gap-2"><KeyRound className="mt-0.5 size-5 shrink-0" /><div><h3 className="font-semibold">{i.name}</h3>{i.description && <p className="text-sm text-muted-foreground">{i.description}</p>}</div></div>{i.assigned_to_user_id ? <Badge level="amber">Checked out</Badge> : <Badge level="green">Available</Badge>}</div>
      {i.assigned_to_user_id && <p className="text-sm">Holder: <b>{mine ? 'you' : i.current_holder_name ?? 'someone'}</b></p>}
      <div className="flex flex-wrap gap-2">
        {i.assigned_to_user_id ? (mine || manager) && <Button size="sm" variant="success" className="min-h-10" disabled={busy === i.id} onClick={() => act(i, 'key_checkin')}><LogIn />Return</Button> : <Button size="sm" variant="warning" className="min-h-10" disabled={busy === i.id} onClick={() => act(i, 'key_checkout')}><LogOut />Check out</Button>}
        {manager && <Button size="sm" variant="neutral" aria-label={`Edit ${i.name}`} onClick={() => onEdit(i)}><Pencil /></Button>}
      </div>
    </article>; })}</div>
    {!shown.length && <p className="py-10 text-center text-muted-foreground">No keys added yet.</p>}
  </div>;
}

function AuditLog() {
  const log = useInventoryLog(), [filter, setFilter] = useState('all');
  if (log.isLoading) return <p className="py-8 text-muted-foreground">Loading…</p>;
  const rows = (log.data ?? []).filter(t => filter === 'all' || t.transaction_type === filter);
  return <div className="space-y-3 pt-3"><Select value={filter} onValueChange={setFilter}><SelectTrigger className="w-48" aria-label="Filter log"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All entries</SelectItem>{Object.entries(TYPE_LABEL).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent></Select>
    <ul className="divide-y border-y">{rows.map(t => <li key={t.id} className="flex flex-wrap items-baseline justify-between gap-2 py-2 text-sm"><span><b>{t.inventory_items?.name}</b> · {TYPE_LABEL[t.transaction_type]}{t.quantity_change !== 0 && ` ${t.quantity_change > 0 ? '+' : ''}${t.quantity_change}`}{t.location_or_purpose && ` · ${t.location_or_purpose}`}{t.maintenance_request_id && ' · ticket'}</span><span className="text-xs text-muted-foreground">{t.user_name} · {new Date(t.created_at).toLocaleString('en-US')}</span></li>)}</ul>
    {!rows.length && <p className="py-10 text-center text-muted-foreground">No entries yet.</p>}</div>;
}

/** Take consumables; preset room/ticket when opened from a repair ticket. */
export function TakeDialog({ item, close, presetLocation = '', presetTicket = null }: { item?: Item | null; close: () => void; presetLocation?: string; presetTicket?: string | null }) {
  const rooms = useRoomOptions(), tickets = useOpenTickets(), items = useInventory(), refresh = useRefresh(), tone = ACTION.primary;
  const [itemId, setItemId] = useState(item?.id ?? ''), [qty, setQty] = useState('1'), [dest, setDest] = useState(presetLocation), [ticket, setTicket] = useState(presetTicket ?? 'none'), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const chosen = item ?? items.data?.find(i => i.id === itemId);
  const options = [...(rooms.data ?? []).map(r => r.number), ...COMMON_AREAS];
  async function submit(e: FormEvent) {
    e.preventDefault(); setError('');
    const d = dest.trim(), room = rooms.data?.find(r => r.number.toLowerCase() === d.toLowerCase().replace(/^room\s*/, ''));
    const area = COMMON_AREAS.find(a => a.toLowerCase() === d.toLowerCase());
    if (!chosen) return setError('Choose an item');
    if (!room && !area) return setError('Pick a room or common area from the list');
    const n = Number(qty); if (!Number.isInteger(n) || n < 1) return setError('Quantity must be at least 1');
    setBusy(true);
    try { await runTxn({ item: chosen.id, type: 'consume', quantity: -n, room: room?.id ?? null, location: room ? `Room ${room.number}` : area ?? '', request: ticket === 'none' ? null : ticket }); await refresh(); toast.success(`${n} × ${chosen.name} taken`); close(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not save'); } finally { setBusy(false); }
  }
  return <Dialog open onOpenChange={v => { if (!v && !busy) close(); }}><DialogContent className="max-h-[90dvh] max-w-[calc(100%-2rem)] overflow-y-auto sm:max-w-md"><DialogTitle>{item ? `Take ${item.name}` : 'Log used material'}</DialogTitle><DialogDescription>{chosen ? `${chosen.quantity_in_stock} in stock` : 'Stock is deducted immediately'}</DialogDescription>
    <form className="space-y-4" onSubmit={submit}>
      {!item && <div className="space-y-1.5"><Label>Material</Label><Select value={itemId} onValueChange={setItemId}><SelectTrigger aria-label="Material"><SelectValue placeholder="Choose item" /></SelectTrigger><SelectContent>{items.data?.filter(i => i.category === 'consumables' && i.quantity_in_stock > 0).map(i => <SelectItem key={i.id} value={i.id}>{i.name} ({i.quantity_in_stock})</SelectItem>)}</SelectContent></Select></div>}
      <div className="space-y-1.5"><Label htmlFor="take-qty">Quantity</Label><Input id="take-qty" type="number" inputMode="numeric" min={1} max={chosen?.quantity_in_stock} required value={qty} onChange={e => setQty(e.target.value)} /></div>
      <div className="space-y-1.5"><Label htmlFor="take-dest">Used in (room or area)</Label><Input id="take-dest" list="take-dest-list" required autoComplete="off" placeholder="Type room number, e.g. 204" value={dest} onChange={e => setDest(e.target.value)} /><datalist id="take-dest-list">{options.map(o => <option key={o} value={o} />)}</datalist></div>
      <div className="space-y-1.5"><Label>Repair ticket (optional)</Label><Select value={ticket} onValueChange={setTicket}><SelectTrigger aria-label="Repair ticket"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="none">No ticket</SelectItem>{tickets.data?.map(t => <SelectItem key={t.id} value={t.id}>{t.location} · {t.title}</SelectItem>)}</SelectContent></Select></div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button type="submit" className="tone-fill w-full" style={solid(tone)} disabled={busy}>Take from stock</Button>
    </form></DialogContent></Dialog>;
}

function RestockDialog({ item, close }: { item: Item; close: () => void }) {
  const refresh = useRefresh(), tone = ACTION.primary, [qty, setQty] = useState(String(item.reorder_quantity || 1)), [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) { e.preventDefault(); setBusy(true); try { await runTxn({ item: item.id, type: 'restock', quantity: Number(qty), location: 'Restock' }); await refresh(); toast.success('Stock updated'); close(); } catch (e) { err(e); } finally { setBusy(false); } }
  return <Dialog open onOpenChange={v => { if (!v && !busy) close(); }}><DialogContent className="max-w-[calc(100%-2rem)] sm:max-w-sm"><DialogTitle>Restock {item.name}</DialogTitle><DialogDescription>{item.quantity_in_stock} in stock now</DialogDescription><form className="space-y-4" onSubmit={submit}><div className="space-y-1.5"><Label htmlFor="restock-qty">Quantity received</Label><Input id="restock-qty" type="number" min={1} required value={qty} onChange={e => setQty(e.target.value)} /></div><Button type="submit" className="tone-fill w-full" style={solid(tone)} disabled={busy}>Add to stock</Button></form></DialogContent></Dialog>;
}

function ItemDialog({ item, close }: { item: Partial<Item>; close: () => void }) {
  const refresh = useRefresh(), tone = ACTION.primary, [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [f, setF] = useState({ name: item.name ?? '', description: item.description ?? '', department: item.department ?? 'Maintenance', unit_price: String(item.unit_price ?? 0), quantity_in_stock: String(item.quantity_in_stock ?? 0), reorder_threshold: String(item.reorder_threshold ?? 0), reorder_quantity: String(item.reorder_quantity ?? 0), is_discontinued: item.is_discontinued ?? false, service_interval_days: item.service_interval_days?.toString() ?? '', last_service_date: item.last_service_date ?? '', next_service_date: item.next_service_date ?? '', current_mileage_or_hours: item.current_mileage_or_hours?.toString() ?? '', next_service_mileage_or_hours: item.next_service_mileage_or_hours?.toString() ?? '' });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF(p => ({ ...p, [k]: e.target.value }));
  const cat = item.category as Category, consumable = cat === 'consumables', heavy = cat === 'vehicles' || cat === 'machinery';
  const num = (v: string) => v === '' ? null : Number(v);
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError('');
    let next = f.next_service_date || null;
    if (!next && f.last_service_date && f.service_interval_days) { const d = new Date(f.last_service_date); d.setDate(d.getDate() + Number(f.service_interval_days)); next = d.toISOString().slice(0, 10); }
    const row = { category: cat, name: f.name.trim(), description: f.description.trim(), department: f.department, unit_price: Number(f.unit_price) || 0, quantity_in_stock: Math.max(0, Math.round(Number(f.quantity_in_stock) || 0)), reorder_threshold: Math.round(Number(f.reorder_threshold) || 0), reorder_quantity: Math.round(Number(f.reorder_quantity) || 0), is_discontinued: f.is_discontinued, service_interval_days: num(f.service_interval_days), last_service_date: f.last_service_date || null, next_service_date: next, current_mileage_or_hours: num(f.current_mileage_or_hours), next_service_mileage_or_hours: num(f.next_service_mileage_or_hours) };
    try { const { error } = item.id ? await supabase.from('inventory_items').update(row).eq('id', item.id) : await supabase.from('inventory_items').insert(row); if (error) throw error; await refresh(); toast.success('Item saved'); close(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not save'); } finally { setBusy(false); }
  }
  async function remove() { if (!item.id || !confirm(`Delete ${item.name}? Its log entries are deleted too.`)) return; setBusy(true); const { error } = await supabase.from('inventory_items').delete().eq('id', item.id); setBusy(false); if (error) { err(error); return; } await refresh(); close(); }
  const field = (k: keyof typeof f, label: string, type = 'number') => <div className="space-y-1.5"><Label htmlFor={`inv-${k}`}>{label}</Label><Input id={`inv-${k}`} type={type} step={k === 'unit_price' ? '0.01' : undefined} min={type === 'number' ? 0 : undefined} value={f[k] as string} onChange={set(k)} /></div>;
  return <Dialog open onOpenChange={v => { if (!v && !busy) close(); }}><DialogContent className="max-h-[90dvh] max-w-[calc(100%-2rem)] overflow-y-auto sm:max-w-lg"><DialogTitle>{item.id ? 'Edit item' : 'Add new item'}</DialogTitle><DialogDescription className="capitalize">{cat}</DialogDescription>
    <form className="space-y-4" onSubmit={submit}>
      <div className="space-y-1.5"><Label htmlFor="inv-name">Name</Label><Input id="inv-name" required maxLength={160} value={f.name} onChange={set('name')} /></div>
      <div className="space-y-1.5"><Label htmlFor="inv-desc">Description</Label><Textarea id="inv-desc" maxLength={500} value={f.description} onChange={set('description')} /></div>
      <div className="space-y-1.5"><Label>Department</Label><Select value={f.department} onValueChange={v => setF(p => ({ ...p, department: v }))}><SelectTrigger aria-label="Department"><SelectValue /></SelectTrigger><SelectContent>{['Maintenance', 'Housekeeping', 'Laundry', 'General'].map(d => <SelectItem key={d} value={d}>{d}</SelectItem>)}</SelectContent></Select></div>
      <div className="grid grid-cols-2 gap-3">{field('unit_price', 'Unit price')}{field('quantity_in_stock', 'In stock')}{consumable && <>{field('reorder_threshold', 'Reorder if ≤')}{field('reorder_quantity', 'Quantity to reorder')}</>}</div>
      {!consumable && <div className="grid grid-cols-2 gap-3">{field('service_interval_days', 'Service / inspection every (days)')}{field('last_service_date', 'Last service', 'date')}{field('next_service_date', 'Next service', 'date')}{heavy && <>{field('current_mileage_or_hours', 'Current miles / hours')}{field('next_service_mileage_or_hours', 'Service at miles / hours')}</>}</div>}
      <label className="flex items-center gap-2 text-sm"><Checkbox checked={f.is_discontinued} onCheckedChange={v => setF(p => ({ ...p, is_discontinued: v === true }))} />Discontinued</label>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="flex gap-2">{item.id && <Button type="button" variant="destructive" disabled={busy} onClick={remove}>Delete</Button>}<Button type="submit" className="tone-fill flex-1" style={solid(tone)} disabled={busy}>Save</Button></div>
    </form></DialogContent></Dialog>;
}
