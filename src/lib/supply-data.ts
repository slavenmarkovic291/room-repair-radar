import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
export type SupplyAccess={read:boolean;manage:boolean;admin:boolean;departments:{id:string;name:string}[];people:{userId:string;name:string;granted:boolean}[]};
export function useSupplyAccess(){return useQuery({queryKey:['supply_access'],queryFn:async()=>{const {data,error}=await supabase.rpc('supply_access');if(error)throw error;return data as unknown as SupplyAccess;}});}
export function useSupplyRequests(enabled:boolean){return useQuery({queryKey:['supply_requests'],enabled,refetchInterval:15000,queryFn:async()=>{const {data,error}=await supabase.from('supply_requests').select('*, departments(name)').order('created_at',{ascending:false});if(error)throw error;return data;}});}
export async function attachSupplyFiles(id:string,files:File[]){
 const {data,error}=await supabase.auth.getUser();if(error||!data.user)throw new Error('Sign in required');const paths:string[]=[];
 try{for(const file of files){const ext=file.type==='application/pdf'?'pdf':file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg';const path=`${id}/${data.user.id}/${crypto.randomUUID()}.${ext}`;const {error}=await supabase.storage.from('supply-attachments').upload(path,file,{contentType:file.type});if(error)throw error;paths.push(path);}
 if(paths.length){const {data,error}=await supabase.from('supply_requests').update({attachment_paths:paths}).eq('id',id).select('id');if(error)throw error;if(!data?.length)throw new Error('Attachments could not be saved');}}
 catch(e){if(paths.length)await supabase.storage.from('supply-attachments').remove(paths);throw e;}
}