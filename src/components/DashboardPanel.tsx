import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { money } from '@/lib/inventory';
import { costPerRoom, mttr, topDefects, traffic } from '@/lib/kpi';
import { useSafety } from './SafetyPanel';
import { Button } from '@/components/ui/button';
import { ManagementExports } from './ManagementExports';

const q = <T,>(key: string, fn: () => PromiseLike<{ data: T | null; error: unknown }>) => ({ queryKey: ['dashboard', key], queryFn: async () => { const { data, error } = await fn(); if (error) throw error; return data ?? ([] as T); } });

export function DashboardPanel() {
  const txns = useQuery(q('txns', () => supabase.from('inventory_transactions').select('transaction_type,quantity_change,location_or_purpose,room_id,inventory_items(unit_price)').eq('transaction_type', 'consume').limit(5000)));
  const checks = useQuery(q('checks', () => supabase.from('room_checks').select('item,status').limit(10000)));
  const reqs = useQuery(q('reqs', () => supabase.from('maintenance_requests').select('priority,created_at,finished_at,status').limit(5000)));
  const items = useQuery(q('items', () => supabase.from('inventory_items').select('category,name,next_service_date,is_discontinued').in('category', ['tools', 'machinery', 'vehicles'])));
  const safety = useSafety();
  const all = [txns, checks, reqs, items, safety];
  if (all.some(x => x.isLoading)) return <p className="py-8 text-muted-foreground">Loading dashboard…</p>;
  if (all.some(x => x.error)) return <p role="alert" className="py-8">Dashboard could not be loaded. <Button onClick={() => all.forEach(x => x.refetch())}>Retry</Button></p>;
  const rooms = costPerRoom(txns.data ?? []), defects = topDefects(checks.data ?? []), m = mttr(reqs.data ?? []);
  const eq = (items.data ?? []).filter(i => !i.is_discontinued);
  const lights = [
    { label: 'Tools', c: traffic(eq.filter(i => i.category === 'tools').map(i => i.next_service_date)) },
    { label: 'Machinery & vehicles', c: traffic(eq.filter(i => i.category !== 'tools').map(i => i.next_service_date)) },
    { label: 'Fire & life safety', c: traffic((safety.data ?? []).map(s => s.next_due_date)) },
  ];
  const max = rooms[0]?.cost ?? 0, top = defects[0]?.count ?? 0;
  const hrs = (h: number | null) => h == null ? '—' : h < 48 ? `${h} h` : `${Math.round(h / 24 * 10) / 10} days`;
  return <section className="space-y-4 py-4">
    <h1 className="font-display text-2xl font-bold">Management dashboard</h1>
    <ManagementExports />
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Compliance traffic light">{lights.map(l => <div key={l.label} className="flex flex-wrap items-center justify-between gap-2 py-1.5"><span className="font-medium">{l.label}</span><span className="flex gap-1.5 text-xs font-semibold"><Dot cls="bg-success text-success-foreground" n={l.c.green} t="valid" /><Dot cls="bg-warning text-warning-foreground" n={l.c.amber} t="≤30 d" /><Dot cls="bg-destructive text-destructive-foreground" n={l.c.red} t="overdue" />{l.c.none > 0 && <Dot cls="bg-neutral text-neutral-foreground" n={l.c.none} t="no date" />}</span></div>)}</Card>
      <Card title="Mean time to repair">{(['urgent', 'normal'] as const).map(k => <div key={k} className="flex items-baseline justify-between py-1.5"><span className={`rounded px-2 py-0.5 text-xs font-semibold ${k === 'urgent' ? 'bg-destructive text-destructive-foreground' : 'bg-action text-action-foreground'}`}>{k === 'urgent' ? 'Urgent' : 'Normal / low'}</span><span><b className="text-2xl">{hrs(m[k].hours)}</b> <span className="text-xs text-muted-foreground">from {m[k].count} finished</span></span></div>)}</Card>
      <Card title="Top 5 defects (room checks)">{defects.length ? defects.map(d => <Bar key={d.item} label={d.item} value={`${d.count} · ${Math.round(d.share * 100)} %`} pct={d.count / top} cls="bg-destructive" />) : <Empty />}</Card>
      <Card title="Material cost per room">{rooms.length ? <>{rooms.slice(0, 10).map(r => <Bar key={r.room} label={r.room} value={money(r.cost)} pct={max ? r.cost / max : 0} cls="bg-action" />)}<p className="pt-2 text-xs text-muted-foreground">Total {money(rooms.reduce((s, r) => s + r.cost, 0))} across {rooms.length} rooms</p></> : <Empty />}</Card>
    </div>
  </section>;
}
const Card = ({ title, children }: { title: string; children: React.ReactNode }) => <div className="rounded-lg border bg-card p-4"><h2 className="mb-2 font-semibold">{title}</h2>{children}</div>;
const Dot = ({ cls, n, t }: { cls: string; n: number; t: string }) => <span className={`rounded px-2 py-0.5 ${cls}`}>{n} {t}</span>;
const Bar = ({ label, value, pct, cls }: { label: string; value: string; pct: number; cls: string }) => <div className="py-1"><div className="flex justify-between text-sm"><span>{label}</span><b>{value}</b></div><div className="h-2 rounded bg-muted"><div className={`h-2 rounded ${cls}`} style={{ width: `${Math.max(4, pct * 100)}%` }} /></div></div>;
const Empty = () => <p className="py-4 text-sm text-muted-foreground">No data yet.</p>;
