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

/** Parses "101-157, 201, HSE01" into room rows (floor = first digit; HSE = 0). */
export function parseRoomList(text: string): { number: string; floor: number; wing: string }[] {
  const out = new Map<string, { number: string; floor: number; wing: string }>();
  const add = (n: string) => { n = n.toUpperCase(); if (!/^(?:[1-3]\d{2}|HSE\d{2})$/.test(n)) return; const floor = n.startsWith('HSE') ? 0 : Number(n[0]); const wing = floor === 0 ? 'house' : floor === 1 ? 'all' : Number(n.slice(1)) <= 35 ? 'west' : 'east'; out.set(n, { number: n, floor, wing }); };
  for (const part of text.split(/[\s,;]+/).filter(Boolean)) {
    const m = part.match(/^(\d{3})-(\d{3})$/);
    if (m) { const a = Number(m[1]), b = Number(m[2]); if (b >= a && b - a < 100) for (let i = a; i <= b; i++) add(String(i)); } else add(part);
  }
  return [...out.values()];
}
