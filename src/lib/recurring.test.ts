import { describe, expect, it } from 'vitest';
import { advanceDate, dueState } from './recurring';

describe('recurring task rules', () => {
  it('advances days, weeks and months from completion day', () => {
    expect(advanceDate('2026-12-21', 7, 'days')).toBe('2026-12-28');
    expect(advanceDate('2026-12-21', 2, 'weeks')).toBe('2027-01-04');
    expect(advanceDate('2026-12-21', 3, 'months')).toBe('2027-03-21');
    expect(advanceDate('2026-12-21', 1, 'years')).toBe('2027-12-21');
  });

  it('clamps month-end dates instead of skipping into the next month', () => {
    expect(advanceDate('2027-01-31', 1, 'months')).toBe('2027-02-28');
    expect(advanceDate('2028-02-29', 1, 'years')).toBe('2029-02-28');
  });

  it('uses red for overdue, amber for seven days and green afterwards', () => {
    expect(dueState({ active: true, next_due_date: '2026-12-20' }, '2026-12-21')).toBe('overdue');
    expect(dueState({ active: true, next_due_date: '2026-12-28' }, '2026-12-21')).toBe('due');
    expect(dueState({ active: true, next_due_date: '2026-12-29' }, '2026-12-21')).toBe('scheduled');
    expect(dueState({ active: false, next_due_date: '2026-12-20' }, '2026-12-21')).toBe('inactive');
  });
});
