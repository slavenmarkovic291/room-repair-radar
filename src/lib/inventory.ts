export type Level = 'red' | 'amber' | 'green';
export const CATEGORIES = ['consumables', 'tools', 'machinery', 'vehicles', 'keys'] as const;
export type Category = (typeof CATEGORIES)[number];
export const COMMON_AREAS = ['Hallway EG', 'Guest Laundry', 'Admin Office', 'Exterior'] as const;

/** Red when stock is at or below the reorder limit, amber within 25 % (at least 2) above it. */
export function stockLevel(stock: number, threshold: number): Level {
  if (stock <= threshold) return 'red';
  return stock <= threshold + Math.max(2, Math.ceil(threshold * 0.25)) ? 'amber' : 'green';
}

/** Days until the next service; Green > 30 days, Amber 0–30, Red overdue. */
export function serviceLevel(next: string | null, today = new Date()): { level: Level | null; days: number | null } {
  if (!next) return { level: null, days: null };
  const t = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const [y, m, d] = next.split('-').map(Number);
  const days = Math.round((Date.UTC(y!, m! - 1, d!) - t) / 86400000);
  return { level: days < 0 ? 'red' : days <= 30 ? 'amber' : 'green', days };
}

export type StockItem = { name: string; quantity_in_stock: number; reorder_threshold: number; reorder_quantity: number; unit_price: number; is_discontinued: boolean; category: string };
export function orderList<T extends StockItem>(items: T[]) {
  const rows = items.filter(i => i.category === 'consumables' && !i.is_discontinued && i.quantity_in_stock <= i.reorder_threshold);
  const cost = rows.reduce((s, i) => s + i.reorder_quantity * Number(i.unit_price), 0);
  return { rows, cost: Math.round(cost * 100) / 100 };
}
export const money = (n: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(n);
