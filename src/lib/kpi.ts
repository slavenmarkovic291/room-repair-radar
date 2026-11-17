import { isOpen, CHECK_ITEMS } from './room-checks';
import { serviceLevel, type Level } from './inventory';

/** Material cost per room: sum of used quantity × unit price, highest first. */
export function costPerRoom(txns: { transaction_type: string; quantity_change: number; location_or_purpose: string; room_id: string | null; inventory_items: { unit_price: number | string } | null }[]) {
  const map = new Map<string, number>();
  for (const t of txns) {
    if (t.transaction_type !== 'consume' || !t.room_id) continue;
    const cost = -t.quantity_change * Number(t.inventory_items?.unit_price ?? 0);
    map.set(t.location_or_purpose, (map.get(t.location_or_purpose) ?? 0) + cost);
  }
  return [...map].map(([room, cost]) => ({ room, cost: Math.round(cost * 100) / 100 })).sort((a, b) => b.cost - a.cost);
}

/** Top defects by number of defect entries (statuses that are not OK/fixed). */
export function topDefects(checks: { item: string; status: string }[], n = 5) {
  const label = (k: string) => CHECK_ITEMS.find(i => i.key === k)?.label ?? k;
  const map = new Map<string, number>();
  for (const c of checks) if (isOpen(c.status)) map.set(label(c.item), (map.get(label(c.item)) ?? 0) + 1);
  const total = [...map.values()].reduce((s, v) => s + v, 0);
  return [...map].map(([item, count]) => ({ item, count, share: total ? count / total : 0 })).sort((a, b) => b.count - a.count).slice(0, n);
}

/** Mean hours from report to finish, urgent vs. normal (low counts as normal). */
export function mttr(reqs: { priority: string; created_at: string; finished_at: string | null; status: string }[]) {
  const out: Record<'urgent' | 'normal', { hours: number | null; count: number }> = { urgent: { hours: null, count: 0 }, normal: { hours: null, count: 0 } };
  for (const key of ['urgent', 'normal'] as const) {
    const done = reqs.filter(r => r.status === 'finished' && r.finished_at && (key === 'urgent' ? r.priority === 'urgent' : r.priority !== 'urgent'));
    const sum = done.reduce((s, r) => s + (Date.parse(r.finished_at!) - Date.parse(r.created_at)) / 3600000, 0);
    out[key] = { hours: done.length ? Math.round((sum / done.length) * 10) / 10 : null, count: done.length };
  }
  return out;
}

/** Counts of green/amber/red/unknown due dates. */
export function traffic(dates: (string | null)[], today = new Date()) {
  const c: Record<Level | 'none', number> = { green: 0, amber: 0, red: 0, none: 0 };
  for (const d of dates) c[serviceLevel(d, today).level ?? 'none']++;
  return c;
}

/** Consumption between consecutive readings (oldest first in, newest first out); flags a spike above 1.5× the average of earlier usage. */
export function meterUsage<T extends { reading_value: number | string; recorded_at: string }>(readings: T[]) {
  const sorted = [...readings].sort((a, b) => a.recorded_at.localeCompare(b.recorded_at));
  const out: (T & { usage: number | null; spike: boolean })[] = [];
  const usages: number[] = [];
  sorted.forEach((r, i) => {
    const usage = i ? Math.round((Number(r.reading_value) - Number(sorted[i - 1]!.reading_value)) * 100) / 100 : null;
    const avg = usages.length ? usages.reduce((s, v) => s + v, 0) / usages.length : null;
    out.push({ ...r, usage, spike: usage != null && avg != null && avg > 0 && usage > avg * 1.5 });
    if (usage != null) usages.push(usage);
  });
  return out.reverse();
}
