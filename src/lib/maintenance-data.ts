import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
export function useMaintenance() {
  return useQuery({queryKey:['maintenance_requests'],refetchInterval:15000,queryFn:async()=> {
    const {data,error}=await supabase.from('maintenance_requests').select('*').order('created_at',{ascending:false});
    if(error) throw error;
    return data;
  }});
}
export function useMaintenanceAccess() {
  return useQuery({queryKey:['maintenance_access'],queryFn:async()=> {
    const [work,assign,workers]=await Promise.all([supabase.rpc('can_work_maintenance',{_assign:false}),supabase.rpc('can_work_maintenance',{_assign:true}),supabase.rpc('maintenance_workers')]);
    if(work.error) throw work.error; if(assign.error) throw assign.error; if(workers.error) throw workers.error;
    return {work:!!work.data,assign:!!assign.data,workers:workers.data??[]};
  }});
}
export async function attachMaintenancePhotos(id:string, files:File[], existing:string[]=[]) {
  const {data:auth,error:authError}=await supabase.auth.getUser();
  if(authError||!auth.user) throw new Error('Sign in to attach photos');
  if(existing.length+files.length>20) throw new Error('A request can hold up to 20 photos');
  const paths:string[]=[];
  try {
    for(const file of files) {
      const ext=file.type==='image/png'?'png':file.type==='image/webp'?'webp':file.type.includes('hei')?'heic':'jpg';
      const path=`${id}/${auth.user.id}/${crypto.randomUUID()}.${ext}`;
      const {error}=await supabase.storage.from('maintenance-photos').upload(path,file,{contentType:file.type||'image/jpeg'});
      if(error) throw error; paths.push(path);
    }
    if(paths.length) {
      const {data,error}=await supabase.from('maintenance_requests').update({photo_paths:[...existing,...paths]}).eq('id',id).select('id');
      if(error) throw error; if(!data?.length) throw new Error('Could not attach photos');
    }
  } catch(e) { if(paths.length) await supabase.storage.from('maintenance-photos').remove(paths); throw e; }
}