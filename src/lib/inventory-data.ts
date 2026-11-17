import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';
export type Item = Database['public']['Tables']['inventory_items']['Row'];
export type Txn = Database['public']['Tables']['inventory_transactions']['Row'];
export const useInventory = () => useQuery({ queryKey: ['inventory_items'], queryFn: async () => { const { data, error } = await supabase.from('inventory_items').select('*').order('name'); if (error) throw error; return data; } });
export const useInventoryLog = () => useQuery({ queryKey: ['inventory_transactions'], queryFn: async () => { const { data, error } = await supabase.from('inventory_transactions').select('*, inventory_items(name,category)').order('created_at', { ascending: false }).limit(300); if (error) throw error; return data; } });
export const useInventoryManager = () => useQuery({ queryKey: ['inventory_manager'], staleTime: 300000, queryFn: async () => { const [{ data }, { data: s }] = await Promise.all([supabase.rpc('can_manage_inventory'), supabase.auth.getSession()]); return { manager: !!data, me: s.session?.user.id ?? null }; } });
export const useRoomOptions = () => useQuery({ queryKey: ['inventory_rooms'], staleTime: 600000, queryFn: async () => { const { data, error } = await supabase.from('hotel_rooms').select('id,number').order('number'); if (error) throw error; return data; } });
export const useOpenTickets = () => useQuery({ queryKey: ['inventory_tickets'], queryFn: async () => { const { data, error } = await supabase.from('maintenance_requests').select('id,title,location').neq('status', 'finished').order('created_at', { ascending: false }).limit(100); if (error) throw error; return data; } });
export async function runTxn(args: { item: string; type: string; quantity?: number; room?: string | null; location?: string; request?: string | null }) {
  const { error } = await supabase.rpc('process_inventory_transaction', { _item_id: args.item, _type: args.type, _quantity: args.quantity ?? 0, _location: args.location ?? '', ...(args.room ? { _room_id: args.room } : {}), ...(args.request ? { _request_id: args.request } : {}) });
  if (error) throw new Error(error.message);
}
