import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { z } from 'zod';
import { vacantPhotoSchema,vacantRowSchema,importDecision,roomDetails } from './vacant-import';
import { hotelToday } from './housekeeping';

export const readVacantPhoto=createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator((input:unknown)=>z.object({image:z.string().regex(/^data:(image\/(png|jpe?g|webp)|application\/pdf);base64,/).max(14000000)}).parse(input)).handler(async({data,context})=>{
 const {data:edit,error}=await context.supabase.rpc('can_edit_rooms');
 if(error||!edit)throw new Error('Supervisor access required');
 if(data.image.startsWith('data:application/pdf')){
  const {readNativeInforPdf}=await import('./infor-hms.server');
  const native=await readNativeInforPdf(data.image).catch(()=>null);
  if(native&&native.report!=='vacant')throw new Error('This is not a Vacant Room List. Use the guest-list import instead.');
  if(native?.report==='vacant'){
   const seen=new Set<string>();
   const rows=native.rows.map(r=>({...r,number:r.number.trim().toUpperCase()})).filter(r=>{if(seen.has(r.number))throw new Error(`Duplicate room ${r.number}.`);seen.add(r.number);return true;});
   return {date:native.date,rows};
  }
 }
 const key=process.env['LOVABLE_API_KEY'];
 if(!key)throw new Error('Photo recognition is not configured.');
 const {readVacantImage}=await import('./ai/vacant.server');
 const result=vacantPhotoSchema.parse(await readVacantImage(data.image,key));
 if(result.containsGuestNames)throw new Error('Guest names detected. Use a guest-free Vacant Room List only.');
 if(result.report!=='vacant'||!result.rows.length)throw new Error('No Vacant Room List found. Upload a clear photo of the vacant list.');
 const seen=new Set<string>();
 const rows=result.rows.map(r=>({...r,number:r.number.trim().toUpperCase()})).filter(r=>{if(seen.has(r.number))throw new Error(`Duplicate room ${r.number}. Use one clear page at a time.`);seen.add(r.number);return true;});
 return {date:result.date,rows};
});

export const saveVacantRows=createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator((input:unknown)=>z.object({date:z.string(),rows:z.array(vacantRowSchema.extend({expectedUpdatedAt:z.string().nullable()})).min(1).max(200)}).parse(input)).handler(async({data,context})=>{
 if(data.date!==hotelToday())throw new Error('Status import requires today’s report.');
 const db=context.supabase;
 const [edit,admin,inspect]=await Promise.all([db.rpc('can_edit_rooms'),db.rpc('has_role',{_user_id:context.userId,_role:'admin'}),db.rpc('can_manage_housekeeping')]);
 if(edit.error||admin.error||inspect.error||!edit.data)throw new Error('Supervisor access required');
 const {data:rooms,error}=await db.from('hotel_rooms').select('*');if(error)throw error;
 const saved:string[]=[],skipped:{number:string;reason:string}[]=[];
 const seen=new Set<string>();
 for(const row of data.rows){
  if(seen.has(row.number)){skipped.push({number:row.number,reason:'Duplicate room'});continue;}seen.add(row.number);
  let existing=rooms?.find(r=>r.number===row.number);
  const decision=importDecision(row,existing,{admin:!!admin.data,inspect:!!inspect.data});
  if(!decision.allowed){skipped.push({number:row.number,reason:decision.reason});continue;}
  if(existing&&existing.updated_at!==row.expectedUpdatedAt){skipped.push({number:row.number,reason:'Changed since preview — read the photo again'});continue;}
  if(!existing){
   if(row.expectedUpdatedAt!==null){skipped.push({number:row.number,reason:'Inventory changed'});continue;}
   const details=roomDetails(row.number,row.code);if(!details)continue;
   const {data:created,error:insertError}=await db.from('hotel_rooms').insert(details).select('*').single();
   if(insertError||!created){skipped.push({number:row.number,reason:'Could not add room'});continue;}existing=created;
  }
  // Inventory classification changes are separately reviewed by hotel management.
  const details=roomDetails(row.number,row.code);
  const patch={...(admin.data&&details?details:{}),...(decision.status?{status:decision.status}:{})};
  if(Object.keys(patch).length){const {data:updated,error:updateError}=await db.from('hotel_rooms').update(patch).eq('id',existing.id).eq('updated_at',existing.updated_at).select('id');
   if(updateError||!updated?.length){skipped.push({number:row.number,reason:'Could not update; refresh and review room'});continue;}}
  saved.push(row.number);
 }
 return {saved,skipped};
});