import { describe, it, expect } from 'vitest';
import { validAsset, matchesAsset, filterAssets, groupAssets, assetReport, EMPTY_ASSET_FILTERS } from './room-assets';
describe('room asset register', () => {
  it('requires a room, device and serial number', () => {
    expect(validAsset({ room_id: '101', name: 'TV', serial_number: 'SN001' })).toBe(true);
    for (const field of ['room_id', 'name', 'serial_number']) expect(validAsset({ room_id: '101', name: 'TV', serial_number: 'SN001', [field]: '' })).toBe(false);
  });
  it('finds appliances by serial and room', () => {
    const asset = { name: 'TV', category: 'TV', brand: 'LG', model: 'A1', serial_number: 'SN001', hotel_rooms: { number: '204' } };
    expect(matchesAsset(asset, 'sn001')).toBe(true);
    expect(matchesAsset(asset, '204')).toBe(true);
    expect(matchesAsset(asset, '205')).toBe(false);
  });
  const base = { name: 'Microwave', category: 'Microwave', brand: 'LG', model: 'A1', serial_number: 'SN001', status: 'working', installed_on: null, warranty_until: null, service_interval_months: null, last_service_date: null, note: '', created_by_name: 'Employee', created_at: '2026-11-23', updated_by_name: 'Employee', updated_at: '2026-11-23' };
  const items = [
    { ...base, room_id: '101', hotel_rooms: { number: '101', floor: 1, category: 'King' } },
    { ...base, name: 'TV', category: 'TV', serial_number: 'TV001', room_id: '101', hotel_rooms: { number: '101', floor: 1, category: 'King' } },
    { ...base, serial_number: 'SN002', room_id: '204', hotel_rooms: { number: '204', floor: 2, category: 'Double' } },
  ];
  it('filters only microwaves hotel-wide and exports the exact matching devices', () => {
    const rows = filterAssets(items, { ...EMPTY_ASSET_FILTERS, category: 'Microwave' });
    expect(rows.map(a => a.serial_number)).toEqual(['SN001', 'SN002']);
    expect(assetReport(rows).rows.map(r => r[7])).toEqual(['SN001', 'SN002']);
  });
  it('filters equipment by floor', () => { expect(filterAssets(items, { ...EMPTY_ASSET_FILTERS, floor: '2' }).map(a => a.room_id)).toEqual(['204']); });
  it('filters equipment by room type', () => { expect(filterAssets(items, { ...EMPTY_ASSET_FILTERS, roomType: 'King' })).toHaveLength(2); });
  it('combines room, device, floor, room type and search filters', () => { expect(filterAssets(items, { search: 'SN001', room: '101', category: 'Microwave', floor: '1', roomType: 'King' }).map(a => a.serial_number)).toEqual(['SN001']); });
  it('groups multiple appliances in the same room', () => { expect(groupAssets(items).map(g => [g.roomId, g.assets.length])).toEqual([['101', 2], ['204', 1]]); });
});