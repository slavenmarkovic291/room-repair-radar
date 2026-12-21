import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export function useRecurringTasks() {
  return useQuery({
    queryKey: ['recurring_tasks'],
    queryFn: async () => {
      const { data, error } = await supabase.from('recurring_tasks').select('*').order('next_due_date').order('title');
      if (error) throw error;
      return data;
    },
  });
}

export function useRecurringCompletions() {
  return useQuery({
    queryKey: ['recurring_completions'],
    queryFn: async () => {
      const { data, error } = await supabase.from('recurring_completions').select('*').order('completed_at', { ascending: false }).limit(500);
      if (error) throw error;
      return data;
    },
  });
}

export function useRecurringEmployees() {
  return useQuery({
    queryKey: ['recurring_employees'],
    staleTime: 300000,
    queryFn: async () => {
      const { data, error } = await supabase.from('employees').select('id,name,position,user_id,active').eq('active', true).order('name');
      if (error) throw error;
      return data;
    },
  });
}

export function useRecurringRealtime() {
  const qc = useQueryClient();
  useEffect(() => {
    const channel = supabase.channel(`recurring-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'recurring_tasks' }, () => {
        void qc.invalidateQueries({ queryKey: ['recurring_tasks'] });
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'recurring_completions' }, () => {
        void qc.invalidateQueries({ queryKey: ['recurring_completions'] });
      })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [qc]);
}
