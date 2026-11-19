import { describe, it, expect } from 'vitest';
import { fetchAllPages, REPORT_OPTIONS } from './management-reports';
describe('management exports', () => {
  it('exports every Supply category and key custody history', () => {
    for (const id of ['consumables', 'tools', 'machinery', 'vehicles', 'keys', 'key-history', 'audit', 'meters', 'assets', 'safety', 'rooms', 'repairs', 'feed', 'staff', 'dashboard']) expect(REPORT_OPTIONS.some(r => r.id === id)).toBe(true);
  });
  it('reads beyond the API page limit without losing rows', async () => {
    const records = Array.from({ length: 1251 }, (_, id) => ({ id }));
    expect(await fetchAllPages(async (from, to) => ({ data: records.slice(from, to + 1), error: null }))).toEqual(records);
  });
  it('fails rather than returning a partial export', async () => {
    await expect(fetchAllPages(async from => ({ data: from ? null : Array(500).fill(1), error: from ? new Error('Denied') : null }))).rejects.toThrow('Denied');
  });
});