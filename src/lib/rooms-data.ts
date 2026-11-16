import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
export function useRooms() {
  const qc = useQueryClient();
  useEffect(() => {
    const channel = supabase.channel('hotel-room-status').on('postgres_changes',{event:'*',schema:'public',table:'hotel_rooms'},()=>qc.invalidateQueries({queryKey:['hotel_rooms']})).on('postgres_changes',{event:'*',schema:'public',table:'housekeeping_tasks'},()=>qc.invalidateQueries({queryKey:['housekeeping_tasks']})).subscribe();
    return () => { void supabase.removeChannel(channel); };
  },[qc]);
  return useQuery({queryKey:['hotel_rooms'],queryFn:async()=>{const {data,error}=await supabase.from('hotel_rooms').select('*').order('number'); if(error)throw error; return data;},refetchInterval:30000});
}
export function useRoomTasks() { return useQuery({queryKey:['housekeeping_tasks'],queryFn:async()=>{const {data,error}=await supabase.from('housekeeping_tasks').select('*').order('date',{ascending:false}).limit(10000);if(error)throw error;return data;},refetchInterval:30000}); }
export function useRoomPermissions() { return useQuery({queryKey:['room_permissions'],queryFn:async()=>{const [edit,inspect,dnd]=await Promise.all([supabase.rpc('can_edit_rooms'),supabase.rpc('can_manage_housekeeping'),supabase.rpc('can_mark_room_dnd')]);if(edit.error)throw edit.error;if(inspect.error)throw inspect.error;if(dnd.error)throw dnd.error;return {edit:!!edit.data,inspect:!!inspect.data,dnd:!!dnd.data};}}); }
