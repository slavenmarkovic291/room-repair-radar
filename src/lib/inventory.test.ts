import { describe, expect, it } from 'vitest';
import { orderList, serviceLevel, stockLevel } from './inventory';
describe('inventory rules', () => {
  it('stock at or below threshold is red', () => { expect(stockLevel(20, 20)).toBe('red'); expect(stockLevel(0, 10)).toBe('red'); });
  it('stock just above threshold is amber, plenty is green', () => { expect(stockLevel(21, 20)).toBe('amber'); expect(stockLevel(35, 20)).toBe('green'); });
  it('service overdue red, within 30 days amber, later green', () => {
    const today = new Date(2026, 10, 17);
    expect(serviceLevel('2026-11-16', today).level).toBe('red');
    expect(serviceLevel('2026-12-17', today).level).toBe('amber');
    expect(serviceLevel('2026-12-18', today).level).toBe('green');
  });
  it('order list costs reorder qty x price for low items only', () => {
    const base = { is_discontinued: false, category: 'consumables' };
    const r = orderList([
      { ...base, name: '13W', quantity_in_stock: 18, reorder_threshold: 20, reorder_quantity: 50, unit_price: 3.5 },
      { ...base, name: '26W', quantity_in_stock: 0, reorder_threshold: 10, reorder_quantity: 50, unit_price: 5.9 },
      { ...base, name: '18W', quantity_in_stock: 35, reorder_threshold: 20, reorder_quantity: 100, unit_price: 5.9 },
    ]);
    expect(r.rows.map(x => x.name)).toEqual(['13W', '26W']);
    expect(r.cost).toBe(470);
  });
});
