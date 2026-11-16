import { supabase } from '@/integrations/supabase/client';
/** Offline queue for room check ticks: saved locally first, sent when online. */
const KEY = 'room-check-queue';
export type QueuedCheck = { id: string; room_id: string; item: string; status: string; note: string; size: string | null; checked_at: string };
export const readQueue = (): QueuedCheck[] => { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]'); } catch { return []; } };
const write = (q: QueuedCheck[]) => { localStorage.setItem(KEY, JSON.stringify(q)); window.dispatchEvent(new Event('room-queue')); };
/** Pending ticks are only sent under the same login that made them. */
export function enqueue(c: Omit<QueuedCheck, 'id' | 'checked_at'>) { write([...readQueue(), { ...c, id: crypto.randomUUID(), checked_at: new Date().toISOString() }]); }
let flushing = false;
export async function flushQueue(): Promise<number> {
  if (flushing || !navigator.onLine) return readQueue().length;
  flushing = true;
  try {
    for (const c of readQueue()) {
      const { error } = await supabase.from('room_checks').insert({ id: c.id, room_id: c.room_id, item: c.item, status: c.status, note: c.note, size: c.size, checked_at: c.checked_at });
      if (error && error.code !== '23505') break; // keep for retry; duplicate = already sent
      write(readQueue().filter(x => x.id !== c.id));
    }
  } finally { flushing = false; }
  return readQueue().length;
}
export const clearQueue = () => localStorage.removeItem(KEY);
/** Last-known copies for offline startup. */
export const cacheSet = (k: string, v: unknown) => { try { localStorage.setItem('cache:' + k, JSON.stringify(v)); } catch { /* full */ } };
export const cacheGet = <T,>(k: string): T | undefined => { try { const v = localStorage.getItem('cache:' + k); return v ? JSON.parse(v) : undefined; } catch { return undefined; } };
