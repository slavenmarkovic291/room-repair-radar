import { describe, expect, it } from 'vitest';
import { costPerRoom, meterUsage, mttr, topDefects, traffic } from './kpi';

describe('kpi', () => {
  it('cost per room = used quantity × unit price, only room usage', () => {
    const r = costPerRoom([
      { transaction_type: 'consume', quantity_change: -2, location_or_purpose: 'Room 101', room_id: 'a', inventory_items: { unit_price: 4.5 } },
      { transaction_type: 'consume', quantity_change: -1, location_or_purpose: 'Room 101', room_id: 'a', inventory_items: { unit_price: '10' } },
      { transaction_type: 'consume', quantity_change: -5, location_or_purpose: 'Hallway EG', room_id: null, inventory_items: { unit_price: 1 } },
      { transaction_type: 'restock', quantity_change: 9, location_or_purpose: 'Room 101', room_id: 'a', inventory_items: { unit_price: 1 } },
    ]);
    expect(r).toEqual([{ room: 'Room 101', cost: 19 }]);
  });
  it('top defects ignore OK/fixed statuses and keep 5', () => {
    const checks = [...Array(3).fill({ item: 'silicone', status: 'Mold' }), { item: 'silicone', status: 'Replaced' }, { item: 'radiator', status: 'Rusted' }, { item: 'floor', status: 'OK' }];
    expect(topDefects(checks)).toEqual([{ item: 'Silicone (bath)', count: 3, share: 0.75 }, { item: 'Radiator', count: 1, share: 0.25 }]);
  });
  it('MTTR averages finished tickets by urgent vs normal', () => {
    const r = mttr([
      { priority: 'urgent', status: 'finished', created_at: '2026-01-01T00:00:00Z', finished_at: '2026-01-01T02:00:00Z' },
      { priority: 'urgent', status: 'finished', created_at: '2026-01-01T00:00:00Z', finished_at: '2026-01-01T04:00:00Z' },
      { priority: 'low', status: 'finished', created_at: '2026-01-01T00:00:00Z', finished_at: '2026-01-02T00:00:00Z' },
      { priority: 'normal', status: 'in_work', created_at: '2026-01-01T00:00:00Z', finished_at: null },
    ]);
    expect(r).toEqual({ urgent: { hours: 3, count: 2 }, normal: { hours: 24, count: 1 } });
  });
  it('traffic light: overdue red, ≤30 days amber, later green', () => {
    expect(traffic(['2026-01-09', '2026-02-01', '2026-03-15', null], new Date(2026, 0, 10))).toEqual({ red: 1, amber: 1, green: 1, none: 1 });
  });
});

describe('meter usage', () => {
  it('flags a reading whose usage is over 1.5× the earlier average', () => {
    const r = meterUsage([
      { reading_value: 100, recorded_at: '2026-01-01' }, { reading_value: 110, recorded_at: '2026-02-01' },
      { reading_value: 120, recorded_at: '2026-03-01' }, { reading_value: 140, recorded_at: '2026-04-01' },
    ]);
    expect(r.map(x => [x.usage, x.spike])).toEqual([[20, true], [10, false], [10, false], [null, false]]);
  });
});
