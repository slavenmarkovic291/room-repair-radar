import { describe, it, expect } from 'vitest';
import { assetService } from './room-assets';
const a = (m: number | null, last: string | null, inst: string | null = null) => ({ service_interval_months: m, last_service_date: last, installed_on: inst });
describe('assetService', () => {
  it('no interval means no reminder', () => expect(assetService(a(null, '2026-01-01'), '2026-12-06').state).toBe('none'));
  it('next check is last check plus interval', () => expect(assetService(a(6, '2026-01-31'), '2026-03-01')).toEqual({ state: 'ok', next: '2026-07-31' }));
  it('due within 30 days', () => expect(assetService(a(12, '2025-12-20'), '2026-12-06').state).toBe('due'));
  it('overdue after the date', () => expect(assetService(a(12, '2025-12-01'), '2026-12-06').state).toBe('overdue'));
  it('falls back to installation date', () => expect(assetService(a(12, null, '2026-06-01'), '2026-12-06').next).toBe('2027-06-01'));
  it('interval without any date is overdue', () => expect(assetService(a(12, null), '2026-12-06').state).toBe('overdue'));
});
