import { z } from 'zod';
import type { Room } from './housekeeping';

/** PMS dates are month-first; conversion is deterministic, not delegated to OCR. */
export function parsePmsDate(value: string | null): string | null {
  if (value === null) return null;
  const text = value.trim();
  const compact = /^(\d{2})(\d{2})(\d{4})$/.exec(text);
  const separated = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/.exec(text);
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  const infor = /^(\d{1,2})-([A-Za-z]{3,9})-(\d{4})$/.exec(text);
  const match = compact ?? separated;
  const monthNames = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const year = Number(match?.[3] ?? iso?.[1] ?? infor?.[3]);
  const month = infor ? monthNames.indexOf(infor[2]?.slice(0, 3).toLowerCase() ?? '') + 1 : Number(match?.[1] ?? iso?.[2]);
  const day = Number(match?.[2] ?? iso?.[3] ?? infor?.[1]);
  if (!Number.isInteger(year) || year < 1 || month < 1 || month > 12 || day < 1 || day > 31) throw new Error(`Invalid PMS date: ${text}`);
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (day > (days[month - 1] ?? 0)) throw new Error(`Invalid PMS date: ${text}`);
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => {
  try { return parsePmsDate(value) === value; } catch { return false; }
}, 'Invalid calendar date').nullable();
export const guestRowSchema = z.object({ number: z.string(), code: z.string().nullable(), arrive: day, depart: day, checkedIn: z.boolean(), checkedOut: z.boolean() }).strict();
export const guestPhotoSchema = z.object({ report: z.enum(['inhouse', 'arrivals', 'departures', 'other']), date: day, rows: z.array(guestRowSchema) }).strict();
// OCR returns literal printed dates. Normalize only after structured extraction.
const printedDay = z.string().nullable();
export const guestPhotoOcrSchema = guestPhotoSchema.extend({
  date: printedDay,
  rows: z.array(guestRowSchema.extend({ arrive: printedDay, depart: printedDay }).strict()),
}).strict();

export function normalizeGuestPhoto(photo: z.infer<typeof guestPhotoOcrSchema>) {
  return guestPhotoSchema.parse({ ...photo, date: parsePmsDate(photo.date), rows: photo.rows.map(row => ({
    ...row, arrive: parsePmsDate(row.arrive), depart: parsePmsDate(row.depart),
  })) });
}
export type GuestRow = z.infer<typeof guestRowSchema>;
export type GuestReport = 'inhouse' | 'arrivals' | 'departures';
export type RoomPatch = { status?: 'occupied' | 'dirty'; arrival_date?: string | null; departure_date?: string | null };
export type GuestDecision = { patch: RoomPatch | null; label: string };

/** Pure rule: what one row of an in-house / arrivals / departures report does to a room. */
export function guestDecision(report: GuestReport, row: GuestRow, room: Room | undefined, today: string): GuestDecision {
  if (!room) return { patch: null, label: 'Room not in inventory' };
  const depart = row.depart && row.depart >= (row.arrive ?? '') ? row.depart : null;
  if (report === 'departures') {
    if (room.status !== 'occupied') return { patch: null, label: 'Not occupied — no change' };
    if (row.checkedOut) return { patch: { status: 'dirty' }, label: 'Checked out · Free dirty' };
    return { patch: { departure_date: depart ?? today }, label: `Departure ${depart ?? today}` };
  }
  if (report === 'arrivals' && !row.checkedIn) return { patch: null, label: 'Expected arrival — check in on tile when guest arrives' };
  const arrive = row.arrive && row.arrive <= today ? row.arrive : today;
  if (room.status === 'occupied') return { patch: { arrival_date: arrive, departure_date: depart ?? room.departure_date }, label: 'Occupied · update dates' };
  if (room.status === 'clean' || room.status === 'unverified') return { patch: { status: 'occupied', arrival_date: arrive, departure_date: depart }, label: 'Check in · Occupied' };
  return { patch: null, label: 'Not released clean — housekeeping must inspect first' };
}

/** A complete in-house list means occupied rooms that are missing have checked out. */
export function missingCheckouts(rows: GuestRow[], rooms: Room[]): Room[] {
  const listed = new Set(rows.map(r => r.number));
  return rooms.filter(r => r.status === 'occupied' && !listed.has(r.number));
}
