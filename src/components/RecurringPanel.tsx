import { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CalendarClock, Check, Clock3, MapPin, Pencil, Plus, Repeat2, Trash2, UserRound } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useInventoryManager } from '@/lib/inventory-data';
import { useRecurringCompletions, useRecurringEmployees, useRecurringRealtime, useRecurringTasks } from '@/lib/recurring-data';
import { advanceDate, dueLabel, dueState, intervalLabel, type IntervalUnit, type RecurringTask } from '@/lib/recurring';
import { hotelToday } from '@/lib/housekeeping';
import { ACTION, pill } from '@/lib/dept-tone';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const UNITS: IntervalUnit[] = ['days', 'weeks', 'months', 'years'];
const STATE_CLASS = {
  overdue: 'border-destructive bg-destructive/5',
  due: 'border-warning bg-warning/10',
  scheduled: 'border-hours-ok-foreground/40 bg-hours-ok/30',
  inactive: 'border-border bg-muted/40 opacity-75',
} as const;
const BADGE_CLASS = {
  overdue: 'bg-destructive text-destructive-foreground',
  due: 'bg-warning text-warning-foreground',
  scheduled: 'bg-hours-ok text-hours-ok-foreground',
  inactive: 'bg-muted text-muted-foreground',
} as const;

type FormState = {
  title: string;
  category: string;
  location: string;
  intervalValue: string;
  intervalUnit: IntervalUnit;
  nextDueDate: string;
  assignedEmployeeId: string;
  active: boolean;
};

function blankForm(today: string): FormState {
  return { title: '', category: 'General', location: '', intervalValue: '1', intervalUnit: 'months', nextDueDate: advanceDate(today, 7, 'days'), assignedEmployeeId: 'none', active: true };
}

function formFrom(task: RecurringTask): FormState {
  const unit: IntervalUnit = UNITS.includes(task.interval_unit as IntervalUnit) ? task.interval_unit as IntervalUnit : 'days';
  return { title: task.title, category: task.category, location: task.location, intervalValue: String(task.interval_value), intervalUnit: unit, nextDueDate: task.next_due_date, assignedEmployeeId: task.assigned_employee_id ?? 'none', active: task.active };
}

const dateText = (date: string) => new Date(`${date}T00:00:00`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
const timeText = (date: string) => new Date(date).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export function RecurringPanel() {
  const today = hotelToday();
  const qc = useQueryClient();
  const tasks = useRecurringTasks(), completions = useRecurringCompletions(), employees = useRecurringEmployees(), access = useInventoryManager();
  useRecurringRealtime();
  const manager = !!access.data?.manager;
  const [filter, setFilter] = useState<'all' | 'attention' | 'mine'>('all');
  const [editorOpen, setEditorOpen] = useState(false), [editing, setEditing] = useState<RecurringTask | null>(null);
  const [form, setForm] = useState<FormState>(() => blankForm(today));
  const [completing, setCompleting] = useState<RecurringTask | null>(null), [note, setNote] = useState('');

  const myEmployeeIds = useMemo(() => new Set((employees.data ?? []).filter(e => e.user_id === access.data?.me).map(e => e.id)), [employees.data, access.data?.me]);
  const employeeName = (id: string | null) => employees.data?.find(e => e.id === id)?.name ?? 'Unassigned';
  const counts = useMemo(() => {
    const rows = tasks.data ?? [];
    return {
      overdue: rows.filter(t => dueState(t, today) === 'overdue').length,
      due: rows.filter(t => dueState(t, today) === 'due').length,
      mine: rows.filter(t => t.active && t.assigned_employee_id && myEmployeeIds.has(t.assigned_employee_id)).length,
    };
  }, [tasks.data, today, myEmployeeIds]);
  const list = (tasks.data ?? []).filter(task => {
    const state = dueState(task, today);
    if (filter === 'attention' && state !== 'overdue' && state !== 'due') return false;
    if (filter === 'mine' && (!task.assigned_employee_id || !myEmployeeIds.has(task.assigned_employee_id))) return false;
    return true;
  });

  const refresh = async () => {
    await Promise.all([qc.invalidateQueries({ queryKey: ['recurring_tasks'] }), qc.invalidateQueries({ queryKey: ['recurring_completions'] })]);
  };
  const save = useMutation({
    mutationFn: async () => {
      const intervalValue = Number(form.intervalValue);
      if (!form.title.trim() || !form.category.trim() || !Number.isInteger(intervalValue) || intervalValue < 1 || intervalValue > 365 || !form.nextDueDate) throw new Error('Enter a title, category, valid interval and next due date.');
      const values = { title: form.title.trim(), category: form.category.trim(), location: form.location.trim(), interval_value: intervalValue, interval_unit: form.intervalUnit, next_due_date: form.nextDueDate, assigned_employee_id: form.assignedEmployeeId === 'none' ? null : form.assignedEmployeeId, active: form.active };
      const query = editing ? supabase.from('recurring_tasks').update(values).eq('id', editing.id) : supabase.from('recurring_tasks').insert(values);
      const { error } = await query;
      if (error) throw error;
    },
    onSuccess: async () => {
      await refresh(); setEditorOpen(false); setEditing(null); toast.success('Recurring task saved');
    },
    onError: error => toast.error(error instanceof Error ? error.message : 'Could not save task'),
  });
  const complete = useMutation({
    mutationFn: async () => {
      if (!completing) throw new Error('Choose a task first.');
      const { error } = await supabase.rpc('complete_recurring_task', { _id: completing.id, _note: note });
      if (error) throw error;
    },
    onSuccess: async () => {
      await refresh(); toast.success(`Done · next due ${completing ? dateText(advanceDate(today, completing.interval_value, formFrom(completing).intervalUnit)) : ''}`);
      setCompleting(null); setNote('');
    },
    onError: error => toast.error(error instanceof Error ? error.message : 'Could not complete task'),
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('recurring_tasks').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: async () => { await refresh(); toast.success('Recurring task deleted'); },
    onError: error => toast.error(error instanceof Error ? error.message : 'Could not delete task'),
  });

  function openEditor(task?: RecurringTask) {
    setEditing(task ?? null); setForm(task ? formFrom(task) : blankForm(today)); setEditorOpen(true);
  }
  function canComplete(task: RecurringTask) {
    return manager || (!!task.assigned_employee_id && myEmployeeIds.has(task.assigned_employee_id));
  }

  return <section className="space-y-4 py-4">
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
      <div className="min-w-0"><h1 className="font-display text-2xl font-bold">Recurring</h1><p className="text-sm text-muted-foreground">Preventive work, inspections and repeating inventories in one place.</p></div>
      {manager && <Button onClick={() => openEditor()}><Plus />Add task</Button>}
    </div>
    <div className="grid grid-cols-3 gap-2">
      <button className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-left" onClick={() => setFilter('attention')}><span className="block font-display text-2xl font-bold text-destructive">{counts.overdue}</span><span className="text-xs">Overdue</span></button>
      <button className="rounded-lg border border-warning/50 bg-warning/10 p-3 text-left" onClick={() => setFilter('attention')}><span className="block font-display text-2xl font-bold">{counts.due}</span><span className="text-xs">Due in 7 days</span></button>
      <button className="rounded-lg border bg-card p-3 text-left" onClick={() => setFilter('mine')}><span className="block font-display text-2xl font-bold">{counts.mine}</span><span className="text-xs">Assigned to me</span></button>
    </div>
    <div className="flex flex-wrap gap-2">
      <Button size="sm" className="tone-pill" style={pill(ACTION.primary, filter === 'all')} onClick={() => setFilter('all')}>All tasks</Button>
      <Button size="sm" className="tone-pill" style={pill(ACTION.danger, filter === 'attention')} onClick={() => setFilter('attention')}>Needs attention</Button>
      <Button size="sm" className="tone-pill" style={pill(ACTION.success, filter === 'mine')} onClick={() => setFilter('mine')}>My tasks</Button>
    </div>
    {tasks.isLoading ? <p className="py-10 text-muted-foreground">Loading recurring tasks…</p> : tasks.error ? <p role="alert" className="text-destructive">Could not load recurring tasks. <Button variant="outline" onClick={() => tasks.refetch()}>Retry</Button></p> : <>
      <div className="grid gap-3 lg:grid-cols-2">{list.map(task => {
        const state = dueState(task, today), history = (completions.data ?? []).filter(c => c.task_id === task.id).slice(0, 5);
        return <article key={task.id} className={`space-y-3 rounded-xl border-2 p-4 ${STATE_CLASS[state]}`}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h2 className="font-display text-lg font-bold">{task.title}</h2><span className={`rounded-full px-2 py-1 text-[11px] font-semibold ${BADGE_CLASS[state]}`}>{dueLabel(state)}</span></div><p className="mt-1 text-xs text-muted-foreground">{task.category} · {intervalLabel(task.interval_value, task.interval_unit)}</p></div>
            <Repeat2 className="size-5 shrink-0 text-muted-foreground" />
          </div>
          <div className="grid gap-2 text-sm sm:grid-cols-2">
            <p className="flex items-center gap-2"><CalendarClock className="size-4 shrink-0" />Next: <strong>{dateText(task.next_due_date)}</strong></p>
            <p className="flex items-center gap-2"><UserRound className="size-4 shrink-0" />{employeeName(task.assigned_employee_id)}</p>
            {task.location && <p className="flex items-center gap-2 sm:col-span-2"><MapPin className="size-4 shrink-0" />{task.location}</p>}
          </div>
          {task.last_completed_at && <p className="flex items-center gap-2 text-xs text-muted-foreground"><Clock3 className="size-3.5" />Last done {timeText(task.last_completed_at)}</p>}
          <div className="flex flex-wrap gap-2">
            {task.active && canComplete(task) && <Button variant="success" size="sm" onClick={() => { setCompleting(task); setNote(''); }}><Check />Mark done</Button>}
            {manager && <Button variant="neutral" size="sm" onClick={() => openEditor(task)}><Pencil />Edit</Button>}
            {manager && <Button variant="destructive" size="sm" disabled={remove.isPending} onClick={() => { if (confirm(`Delete “${task.title}” and its completion history?`)) remove.mutate(task.id); }}><Trash2 />Delete</Button>}
          </div>
          {!!history.length && <details><summary className="cursor-pointer text-sm font-semibold">Completion history</summary><ul className="mt-2 space-y-2 border-t pt-2 text-xs">{history.map(c => <li key={c.id}><strong>{c.completed_by_name}</strong> · {timeText(c.completed_at)}{c.note && <span className="block text-muted-foreground">{c.note}</span>}</li>)}</ul></details>}
        </article>;
      })}</div>
      {!list.length && <div className="rounded-lg border border-dashed py-12 text-center"><AlertCircle className="mx-auto mb-2 size-7 text-muted-foreground" /><p className="font-semibold">No matching recurring tasks</p></div>}
    </>}

    <Dialog open={editorOpen} onOpenChange={open => { if (!save.isPending) setEditorOpen(open); }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogTitle>{editing ? 'Edit recurring task' : 'Add recurring task'}</DialogTitle>
        <DialogDescription>Set the work, schedule and person responsible. Assignment changes notify employees with push enabled.</DialogDescription>
        <div className="space-y-2"><Label htmlFor="recurring-title">Task</Label><Input id="recurring-title" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} placeholder="e.g. Laundry filter cleaning" /></div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-2"><Label htmlFor="recurring-category">Category</Label><Input id="recurring-category" value={form.category} onChange={e => setForm({ ...form, category: e.target.value })} /></div>
          <div className="space-y-2"><Label htmlFor="recurring-location">Location</Label><Input id="recurring-location" value={form.location} onChange={e => setForm({ ...form, location: e.target.value })} placeholder="Optional" /></div>
          <div className="space-y-2"><Label htmlFor="recurring-value">Repeat every</Label><Input id="recurring-value" type="number" min={1} max={365} value={form.intervalValue} onChange={e => setForm({ ...form, intervalValue: e.target.value })} /></div>
          <div className="space-y-2"><Label>Unit</Label><Select value={form.intervalUnit} onValueChange={value => setForm({ ...form, intervalUnit: value as IntervalUnit })}><SelectTrigger aria-label="Interval unit"><SelectValue /></SelectTrigger><SelectContent>{UNITS.map(unit => <SelectItem key={unit} value={unit}>{unit}</SelectItem>)}</SelectContent></Select></div>
          <div className="space-y-2"><Label htmlFor="recurring-due">Next due date</Label><Input id="recurring-due" type="date" value={form.nextDueDate} onChange={e => setForm({ ...form, nextDueDate: e.target.value })} /></div>
          <div className="space-y-2"><Label>Assigned employee</Label><Select value={form.assignedEmployeeId} onValueChange={value => setForm({ ...form, assignedEmployeeId: value })}><SelectTrigger aria-label="Assigned employee"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="none">Unassigned</SelectItem>{(employees.data ?? []).map(e => <SelectItem key={e.id} value={e.id}>{e.name}{e.position ? ` · ${e.position}` : ''}</SelectItem>)}</SelectContent></Select></div>
        </div>
        <label className="flex min-h-11 items-center justify-between gap-3"><span className="text-sm font-medium">Active reminders</span><Switch checked={form.active} onCheckedChange={active => setForm({ ...form, active })} /></label>
        <Button disabled={save.isPending} onClick={() => save.mutate()}>{save.isPending ? 'Saving…' : 'Save recurring task'}</Button>
      </DialogContent>
    </Dialog>

    <Dialog open={!!completing} onOpenChange={open => { if (!open && !complete.isPending) setCompleting(null); }}>
      <DialogContent>
        <DialogTitle>Mark done</DialogTitle>
        <DialogDescription>{completing?.title} · Your name and the current time are saved automatically.</DialogDescription>
        <div className="space-y-2"><Label htmlFor="completion-note">Note (optional)</Label><Textarea id="completion-note" value={note} maxLength={500} onChange={e => setNote(e.target.value)} placeholder="What was checked or replaced?" /></div>
        <Button variant="success" disabled={complete.isPending} onClick={() => complete.mutate()}><Check />{complete.isPending ? 'Saving…' : 'Confirm done'}</Button>
      </DialogContent>
    </Dialog>
  </section>;
}
