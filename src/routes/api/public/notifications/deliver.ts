import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
export const Route=createFileRoute('/api/public/notifications/deliver')({server:{handlers:{POST:async({request})=>{
 if(Number(request.headers.get('content-length')??0)>512)return new Response(null,{status:413});
 const input=z.object({id:z.string().uuid(),token:z.string().regex(/^[a-f0-9]{64}$/)}).safeParse(await request.json().catch(()=>null));
 if(!input.success)return new Response(null,{status:400});
 const {supabaseAdmin}=await import('@/integrations/supabase/client.server');
 // Per-event capability must match before any record or credential is accessed.
 const {data,error}=await supabaseAdmin.rpc('claim_suite_delivery',{_id:input.data.id,_token:input.data.token});
 const row=data?.[0];
 if(error||!row)return new Response(null,{status:403});
 const {deliver}=await import('@/lib/notifications/deliver.server');
 await deliver(row);return Response.json({ok:true});
}}}});
