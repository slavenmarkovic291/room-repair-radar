import { describe, it, expect } from 'vitest';
import { validAsset, matchesAsset } from './room-assets';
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
});