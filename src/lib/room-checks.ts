export type CheckItem = { key: string; label: string; options: string[]; sizes?: string[]; noteHint?: string };
export const CHECK_ITEMS: CheckItem[] = [
  { key: 'door_frame', label: 'Door frame', options: ['OK', 'Needs paint', 'Painted'] },
  { key: 'silicone', label: 'Silicone (bath)', options: ['OK', 'Needs replacement', 'Mold', 'Replaced'] },
  { key: 'hairdryer', label: 'Hairdryer', options: ['OK', 'Cracked', 'Replaced'] },
  { key: 'radiator', label: 'Radiator', options: ['OK', 'Rusted', 'Bad', 'Replaced'], sizes: ['45 cm', '50 cm', '55 cm', '45 long'] },
  { key: 'ceiling_fan', label: 'Ceiling fan', options: ['OK', 'Slow', 'Very slow', 'Replaced'], noteHint: 'e.g. Bedroom' },
  { key: 'floor', label: 'Floor', options: ['OK', 'Dirt', 'Cleaned'] },
];
/** Statuses that count as fixed/fine. Everything else is an open defect. */
const GOOD = new Set(['OK', 'Painted', 'Replaced', 'Cleaned', 'Fixed']);
export const isOpen = (status: string) => !GOOD.has(status);
export type Check = { room_id: string; item: string; status: string; note: string; size: string | null; checker_name: string; checked_at: string };
/** Latest entry per room+item. */
export function latestByItem(checks: Check[]): Map<string, Check> {
  const map = new Map<string, Check>();
  for (const c of checks) {
    const k = `${c.room_id}|${c.item}`, prev = map.get(k);
    if (!prev || prev.checked_at < c.checked_at) map.set(k, c);
  }
  return map;
}
export function roomState(roomId: string, latest: Map<string, Check>): 'open' | 'ok' | 'unchecked' {
  let any = false;
  for (const [k, c] of latest) if (k.startsWith(roomId + '|')) { any = true; if (isOpen(c.status)) return 'open'; }
  return any ? 'ok' : 'unchecked';
}
