import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useMaintenance } from './maintenance-data';
import { notifyDevice } from './device-notify';

/** Live updates + alerts for newly reported maintenance requests. Returns the count of requests still "new". */
export function useMaintenanceAlerts() {
  const qc = useQueryClient(), requests = useMaintenance();
  const seen = useRef<Set<string> | null>(null);
  useEffect(() => {
    const channel = supabase.channel('maintenance-alerts')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'maintenance_requests' }, () => { void qc.invalidateQueries({ queryKey: ['maintenance_requests'] }); })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [qc]);
  useEffect(() => {
    if (!requests.data) return;
    if (!seen.current) { seen.current = new Set(requests.data.map((r) => r.id)); return; }
    for (const r of requests.data) {
      if (!seen.current.has(r.id)) {
        toast.info(`Maintenance · ${r.location}`, { description: `${r.title} · ${r.reporter_name}` });
        void notifyDevice(`Maintenance · ${r.location}`, `${r.title} · ${r.reporter_name}`, `mr-${r.id}`);
      }
      seen.current.add(r.id);
    }
  }, [requests.data]);
  return (requests.data ?? []).filter((r) => r.status === 'new').length;
}
