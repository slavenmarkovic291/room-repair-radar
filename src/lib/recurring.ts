import type { Database } from '@/integrations/supabase/types';

export type RecurringTask = Database['public']['Tables']['recurring_tasks']['Row'];
export type RecurringCompletion = Database['public']['Tables']['recurring_completions']['Row'];
export type IntervalUnit = 'days' | 'weeks' | 'months' | 'years';
export type DueState = 'overdue' | 'due' | 'scheduled' | 'inactive';

const DAY = 86_400_000;

export function advanceDate(date: string, value: number, unit: IntervalUnit): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isInteger(value) || value < 1 || value > 365) throw new Error('Invalid recurring interval');
  const [year, month, day] = date.split('-').map(Number);
  if (!year || !month || !day) throw new Error('Invalid date');
  if (unit === 'days' || unit === 'weeks') {
    return new Date(Date.UTC(year, month - 1, day) + value * (unit === 'weeks' ? 7 : 1) * DAY).toISOString().slice(0, 10);
  }
  const totalMonths = year * 12 + month - 1 + (unit === 'months' ? value : value * 12);
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = totalMonths % 12;
  const lastDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  return new Date(Date.UTC(targetYear, targetMonth, Math.min(day, lastDay))).toISOString().slice(0, 10);
}

export function dueState(task: Pick<RecurringTask, 'active' | 'next_due_date'>, today: string): DueState {
  if (!task.active) return 'inactive';
  if (task.next_due_date < today) return 'overdue';
  const diff = Math.round((Date.parse(`${task.next_due_date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / DAY);
  return diff <= 7 ? 'due' : 'scheduled';
}

export function intervalLabel(value: number, unit: string): string {
  return `Every ${value} ${value === 1 ? unit.replace(/s$/, '') : unit}`;
}

export function dueLabel(state: DueState): string {
  return state === 'overdue' ? 'Overdue' : state === 'due' ? 'Due within 7 days' : state === 'scheduled' ? 'On schedule' : 'Paused';
}
