import { describe, it, expect } from 'vitest';
import { latestByItem, roomState, isOpen } from './room-checks';
const c = (item: string, status: string, at: string) => ({ room_id: 'r1', item, status, note: '', size: null, checker_name: 'A', checked_at: at });
describe('room checks', () => {
  it('newest entry wins: silicone replaced after mold closes the defect', () => {
    const l = latestByItem([c('silicone', 'Mold', '2026-11-01'), c('silicone', 'Replaced', '2026-11-16')]);
    expect(roomState('r1', l)).toBe('ok');
  });
  it('a slow ceiling fan keeps the room open', () => {
    expect(roomState('r1', latestByItem([c('floor', 'OK', '2026-11-01'), c('ceiling_fan', 'Slow', '2026-11-02')]))).toBe('open');
  });
  it('rooms without entries are unchecked', () => { expect(roomState('r2', latestByItem([]))).toBe('unchecked'); });
  it('needs replacement is open, replaced is not', () => { expect(isOpen('Needs replacement')).toBe(true); expect(isOpen('Replaced')).toBe(false); });
});
import { parseRoomList } from './room-checks';
describe('parseRoomList', () => {
  it('expands ranges and single numbers', () => { expect(parseRoomList('101-103, 236 HSE01').map(r => r.number)).toEqual(['101','102','103','236','HSE01']); });
  it('sets floor and wing', () => { expect(parseRoomList('236')[0]).toEqual({ number: '236', floor: 2, wing: 'east' }); });
  it('ignores invalid numbers', () => { expect(parseRoomList('999 abc 45')).toEqual([]); });
});
