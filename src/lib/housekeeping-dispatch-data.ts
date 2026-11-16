import { useEffect, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import type { DispatchTarget } from './housekeeping-dispatch';
import { notifyDevice } from './device-notify';
export type DispatchAccess = { create: boolean; supervisor: boolean; receive: Record<DispatchTarget,boolean> };
export function useDispatchAccess() {
  return useQuery({ queryKey: ['housekeeping_dispatch_access'], queryFn: async () => {
    const {data,error} = await supabase.rpc('housekeeping_dispatch_access');
    if(error) throw error;
    return data as unknown as DispatchAccess;
  }});
}
export function useDispatchCalls() {
  return useQuery({queryKey:['housekeeping_calls'], queryFn:async()=>{
    const {data,error}=await supabase.from('housekeeping_calls').select('*').order('created_at',{ascending:false});
    if(error)throw error;
    return data;
  },refetchInterval:15000});
}
export function useDispatchAlerts(sound: boolean) {
  const qc=useQueryClient(),access=useDispatchAccess(),calls=useDispatchCalls();
  const seen=useRef<Map<string,string>|null>(null);
  useEffect(()=>{
    const channel=supabase.channel('housekeeping-dispatch').on('postgres_changes',{event:'*',schema:'public',table:'housekeeping_calls'},()=>{void qc.invalidateQueries({queryKey:['housekeeping_calls']});}).subscribe();
    return ()=>{void supabase.removeChannel(channel);};
  },[qc]);
  useEffect(()=>{
    if(!calls.data||!access.data)return;
    if(!seen.current){seen.current=new Map(calls.data.map(c=>[c.id,c.status]));return;}
    let alert=false;
    for(const c of calls.data){
      const previous=seen.current.get(c.id);
      if(!previous&&c.status==='open'&&access.data.receive[c.target as DispatchTarget]){toast.info(`${c.location} · ${c.title}`,{description:`${c.reporter_name}${c.urgent?' · Urgent':''}`});void notifyDevice(`Runner · ${c.location}`,`${c.title} · ${c.reporter_name}${c.urgent?' · Urgent':''}`,`hk-${c.id}`);alert=true;}
      else if(previous==='open'&&c.status==='done'){toast.success(`${c.location} · Completed`,{description:c.completer_name??''});}
      seen.current.set(c.id,c.status);
    }
    if(alert&&sound){
      
    }
  },[calls.data,access.data,sound]);
  return (calls.data??[]).filter(c=>c.status==='open'&&access.data?.receive[c.target as DispatchTarget]).length;
}