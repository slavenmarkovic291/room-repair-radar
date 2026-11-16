import { differenceInCalendarDays, parseISO } from 'date-fns';
import type { Database } from '@/integrations/supabase/types';
export type Room = Database['public']['Tables']['hotel_rooms']['Row'];
export type Task = Database['public']['Tables']['housekeeping_tasks']['Row'];
export type Service = 'CO' | 'LS' | 'MS' | 'FS';
export const CARTS = [
  { id: 'HSKP01', label: 'Floor 1', floor: 1, wing: 'all' },
  { id: 'HSKP02', label: 'Floor 2 · West', floor: 2, wing: 'west' },
  { id: 'HSKP03', label: 'Floor 2 · East', floor: 2, wing: 'east' },
  { id: 'HSKP04', label: 'Floor 3 · West', floor: 3, wing: 'west' },
  { id: 'HSKP05', label: 'Floor 3 · East', floor: 3, wing: 'east' },
  { id: 'HOUSE', label: 'House', floor: 0, wing: 'house' },
];
export const STATUS_LABEL: Record<string, string> = { occupied: 'Occupied', dirty: 'Free dirty', clean: 'Clean · Inspected', unverified: 'Not verified' };
export const STATUS_CLASS: Record<string, string> = { occupied: 'room-occupied', dirty: 'room-dirty', clean: 'room-clean', unverified: 'room-unverified' };
export function hotelToday() { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }
/** Weekly cycle after check-in (arrival = day 0): LS on days 1, 3, 5; MS (no linen) on day 4; FS (with linen) on day 7. */
const CYCLE: Record<number, Service> = { 0: 'FS', 1: 'LS', 3: 'LS', 4: 'MS', 5: 'LS' };
export const SERVICE_LABEL: Record<Service, string> = { CO: 'Check-out', LS: 'Light service', MS: 'Middle service · no linen', FS: 'Full service · linen change' };
export function serviceDue(room: Room, date: string, tasks: Task[] = []): Service | null {
  if (room.status === 'dirty') return 'CO';
  if (room.status !== 'occupied' || !room.arrival_date) return null;
  const age = differenceInCalendarDays(parseISO(date), parseISO(room.arrival_date));
  if (age < 1) return null;
  const arrival = parseISO(room.arrival_date);
  const completedDay = tasks.filter(t => t.room_id === room.id && t.completed_at && t.service !== 'CO' && t.date <= date)
    .reduce((latest, t) => Math.max(latest, differenceInCalendarDays(parseISO(t.date), arrival)), -1);
  const deferred = room.service_deferred_since ?? room.dnd_since;
  const start = deferred ? Math.max(1, completedDay + 1, differenceInCalendarDays(parseISO(deferred), arrival)) : age;
  let due: Service | null = null;
  const priority = { LS: 1, MS: 2, FS: 3, CO: 4 };
  // Only DND-deferred work carries forward; a higher service replaces lighter work.
  for (let day = start; day <= age; day++) {
    const service = CYCLE[day % 7];
    if (service && day > completedDay && (!due || priority[service] > priority[due])) due = service;
  }
  return due;
}
/** Never enter a DND room automatically, including the day-7 escalation. */
export function serviceBlocked(room: Room, date: string): boolean {
  return room.dnd && room.status === 'occupied' && !!room.arrival_date && date >= room.arrival_date;
}
/** After 7 days of DND the front desk must call the guest and arrange a service appointment. */
export function dndCallNeeded(room: Room, date: string): boolean {
  return room.dnd && room.status === 'occupied' && !!room.arrival_date && differenceInCalendarDays(parseISO(date), parseISO(room.arrival_date)) >= 7;
}
export function cleaningMinutes(room: Pick<Room,'category'|'pet'>, service: Service): number {
  if (service === 'LS') return 15;
  if (service === 'MS') return 20;
  if (service === 'FS') return 25;
  return room.pet ? 120 : room.category === 'suite' ? 90 : room.category === 'extended' ? 60 : 45;
}
export function cartFor(room: Pick<Room,'floor'|'wing'>) { return CARTS.find(c => c.floor === room.floor && (c.wing === room.wing || c.wing === 'all'))?.id ?? 'HOUSE'; }
export type Worker = { id: string; name: string; minutes: number; beforeCheckin: number };
export type Allocation = { room_id: string; date: string; service: Service; cart: string; employee_ids: string[]; minutes: number };
export function allocateRooms(rooms: Room[], tasks: Task[], workers: Worker[], date: string) {
  const rows: Allocation[] = [];
  const crews = new Map<string, Worker[]>();
  const loads = CARTS.map(cart => ({ cart, rooms: rooms.filter(r => cartFor(r) === cart.id).map(r => ({ room: r, service: serviceDue(r,date,tasks) })).filter((v): v is {room: Room; service: Service} => v.service !== null && !serviceBlocked(v.room, date)), load: 0 }));
  for (const c of loads) c.load = c.rooms.reduce((sum,r) => sum + cleaningMinutes(r.room,r.service),0);
  const active = loads.filter(c => c.load > 0).sort((a,b) => b.load - a.load);
  const available = [...workers].sort((a,b) => b.minutes-a.minutes);
  for (const c of active) { const w = available.shift(); crews.set(c.cart.id,w ? [w] : []); }
  while (available.length) {
    const c = active.filter(c => (crews.get(c.cart.id)?.length ?? 0)<2).sort((a,b) => b.load / Math.max(1,crews.get(b.cart.id)?.length ?? 0) - a.load / Math.max(1,crews.get(a.cart.id)?.length ?? 0))[0];
    if (!c) break;
    const w = available.shift(); if (w) crews.get(c.cart.id)?.push(w);
  }
  const warnings: string[] = [];
  for (const c of active) {
    const crew = crews.get(c.cart.id) ?? [];
    const total = crew.reduce((n,w) => n+w.minutes,0);
    const before = crew.reduce((n,w) => n+w.beforeCheckin,0);
    const checkout = c.rooms.filter(r => r.service==='CO').reduce((n,r) => n+cleaningMinutes(r.room,r.service),0);
    if (!crew.length) warnings.push(`${c.cart.label}: no scheduled crew`);
    else { if (c.load>total) warnings.push(`${c.cart.label}: ${Math.ceil(c.load-total)} staff-minutes beyond shift capacity`); if (checkout>before) warnings.push(`${c.cart.label}: check-outs exceed capacity before 14:00 by ${Math.ceil(checkout-before)} staff-minutes`); }
    for (const r of c.rooms.sort((a,b) => ({CO:0,FS:1,MS:2,LS:3}[a.service]-{CO:0,FS:1,MS:2,LS:3}[b.service]) || a.room.number.localeCompare(b.room.number,undefined,{numeric:true}))) rows.push({room_id:r.room.id,date,service:r.service,cart:c.cart.id,employee_ids:crew.map(w=>w.id),minutes:cleaningMinutes(r.room,r.service)});
  }
  for (const r of rooms.filter(r => dndCallNeeded(r, date))) warnings.push(`Room ${r.number}: DND at day 7+ after check-in — front desk must call the guest and arrange a service appointment`);
  return {rows,warnings};
}
