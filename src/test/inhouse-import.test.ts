import { describe, it, expect } from 'vitest';
import { guestDecision, missingCheckouts, parsePmsDate, normalizeGuestPhoto } from '@/lib/inhouse-import';
import type { Room } from '@/lib/housekeeping';
const T = '2026-10-19';
const row = (o = {}) => ({ number: '201', code: 'SX1QM2', arrive: '2026-10-17', depart: '2026-10-22', checkedIn: true, checkedOut: false, ...o });
const room = (status: string) => ({ number: '201', status, departure_date: null } as unknown as Room);
describe('In-house / arrivals / departures import', () => {
  it('in-house list checks in a clean room with its arrival date', () => expect(guestDecision('inhouse', row(), room('clean'), T).patch).toEqual({ status: 'occupied', arrival_date: '2026-10-17', departure_date: '2026-10-22' }));
  it('never checks in a dirty room', () => expect(guestDecision('inhouse', row(), room('dirty'), T).patch).toBe(null));
  it('expected arrivals do not change status', () => expect(guestDecision('arrivals', row({ checkedIn: false }), room('clean'), T).patch).toBe(null));
  it('checked-out departure sets free dirty', () => expect(guestDecision('departures', row({ checkedOut: true }), room('occupied'), T).patch).toEqual({ status: 'dirty' }));
  it('pending departure only records the date', () => expect(guestDecision('departures', row(), room('occupied'), T).patch).toEqual({ departure_date: '2026-10-22' }));
  it('complete in-house list marks missing occupied rooms as check-outs', () => expect(missingCheckouts([row()], [room('occupied'), { ...room('occupied'), number: '202' }, { ...room('clean'), number: '203' }]).map(r => r.number)).toEqual(['202']));
});
describe('first sync', () => {
  it('in-house list checks in rooms not yet verified', () => expect(guestDecision('inhouse', row(), room('unverified'), T).patch?.status).toBe('occupied'));
});

describe('PMS MMDDYYYY dates', () => {
  it('interprets ambiguous dates month first, not day first', () => {
    expect(parsePmsDate('10082026')).toBe('2026-10-08');
    expect(parsePmsDate('08102026')).toBe('2026-08-10');
  });
  it('reads native Infor HMS month-name dates without changing numeric month-first dates', () => {
    expect(parsePmsDate('18-DEC-2026')).toBe('2026-12-18');
    expect(parsePmsDate('1-Dec-2026')).toBe('2026-12-01');
    expect(parsePmsDate('12082026')).toBe('2026-12-08');
    expect(() => parsePmsDate('32-DEC-2026')).toThrow();
  });
  it('accepts month-first separators and retains normalized dates', () => {
    expect(parsePmsDate('10/08/2026')).toBe('2026-10-08');
    expect(parsePmsDate('10-19-2026')).toBe('2026-10-19');
    expect(parsePmsDate('2026-10-19')).toBe('2026-10-19');
    expect(parsePmsDate(null)).toBeNull();
  });
  it('rejects invalid dates instead of swapping or rolling them over', () => {
    for (const date of ['19102026', '02302026', '02292026', '100826', 'nonsense']) expect(() => parsePmsDate(date)).toThrow();
    expect(parsePmsDate('02292028')).toBe('2028-02-29');
  });
  it.each(['inhouse', 'arrivals', 'departures'] as const)('normalizes all date columns for %s before deciding room changes', report => {
    const photo = normalizeGuestPhoto({ report, date: '10192026', rows: [row({ arrive: '10082026', depart: '10222026' })] });
    expect(photo.date).toBe('2026-10-19');
    expect(photo.rows[0]?.arrive).toBe('2026-10-08');
    expect(photo.rows[0]?.depart).toBe('2026-10-22');
    const first = photo.rows[0];
    if (!first) throw new Error('Missing test row');
    expect(guestDecision(report, first, room('occupied'), T).patch).toEqual(report === 'departures'
      ? { departure_date: '2026-10-22' }
      : { arrival_date: '2026-10-08', departure_date: '2026-10-22' });
  });
});
