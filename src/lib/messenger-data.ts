import { useEffect, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { notifyDevice } from './device-notify';

export type Contact = { id: string; name: string; department: string | null };
export type DirectMessage = {
  id: string; sender_id: string; sender_name: string; recipient_id: string; recipient_name: string;
  body: string; created_at: string; read_at: string | null;
};

export function useContacts() {
  return useQuery({
    queryKey: ['dm_contacts'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('dm_contacts');
      if (error) throw error;
      return data as unknown as Contact[];
    },
  });
}

export function useMyId() {
  return useQuery({
    queryKey: ['dm_me'],
    queryFn: async () => (await supabase.auth.getUser()).data.user?.id ?? null,
    staleTime: Infinity,
  });
}

export function useMessages() {
  return useQuery({
    queryKey: ['direct_messages'],
    queryFn: async () => {
      const { data, error } = await supabase.from('direct_messages').select('*').order('created_at', { ascending: true });
      if (error) throw error;
      return data as DirectMessage[];
    },
    refetchInterval: 15000,
  });
}

/** Live updates + toast alerts for new incoming messages. */
export function useMessageAlerts(enabled: boolean) {
  const qc = useQueryClient();
  const me = useMyId();
  const messages = useMessages();
  const seen = useRef<Set<string> | null>(null);
  useEffect(() => {
    const channel = supabase
      .channel('direct-messages')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'direct_messages' }, () => {
        void qc.invalidateQueries({ queryKey: ['direct_messages'] });
      })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [qc]);
  useEffect(() => {
    if (!messages.data || !me.data) return;
    if (!seen.current) { seen.current = new Set(messages.data.map((m) => m.id)); return; }
    const hidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';
    for (const m of messages.data) {
      if (!seen.current.has(m.id) && m.recipient_id === me.data) {
        if (enabled) toast.info(`Message from ${m.sender_name}`, { description: m.body.slice(0, 120) });
        if (enabled || hidden) void notifyDevice(`Message from ${m.sender_name}`, m.body.slice(0, 120), `dm-${m.id}`);
      }
      seen.current.add(m.id);
    }
  }, [messages.data, me.data, enabled]);
  return (messages.data ?? []).filter((m) => m.recipient_id === me.data && !m.read_at).length;
}
