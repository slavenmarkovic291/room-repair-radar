import { buildPushPayload } from '@block65/webcrypto-web-push';
import { vapidKeys,decrypt } from './crypto.server';
import { endpointSchema,notificationText,pushOutcome } from './rules';
import type { Database } from '@/integrations/supabase/types';
type Delivery=Database['public']['Tables']['notification_deliveries']['Row'];
export async function deliver(row:Delivery){
 const {supabaseAdmin:db}=await import('@/integrations/supabase/client.server');
 let state='failed',result_code='delivery_failed';
 try{
 if(row.kind==='supply'){
  const {data:request}=await db.from('supply_requests').select('item,department_id,quantity,urgency,requester_name').eq('id',row.record_id).maybeSingle();
  const {data:dep}=await db.from('departments').select('name,email_enabled,email_recipients').eq('id',request?.department_id??'').maybeSingle();
  const {data:settings}=await db.from('hotel_mail_settings').select('*').eq('id',1).maybeSingle();
  if(!request||!dep?.email_enabled||!row.recipient_email||!dep.email_recipients.map(x=>x.toLowerCase()).includes(row.recipient_email)||!settings){state='skipped';result_code='email_disabled';}
  else{const {sendSmtp}=await import('./smtp.server');await sendSmtp({...settings,port:settings.port as 465|587,security:settings.security as 'tls'|'starttls',password:decrypt(settings.password_ciphertext)},row.recipient_email,'New Supply request – Room Repair Radar',`Item: ${request.item}\nDepartment: ${dep.name}\nQuantity: ${request.quantity}\nUrgency: ${request.urgency}\nRequested by: ${request.requester_name}\nhttps://dynamic-schedule-plan.lovable.app/?module=supply`);state='sent';result_code='smtp_accepted';}
 }else{
  const {data:sub}=await db.from('push_subscriptions').select('*').eq('id',row.subscription_id??'').maybeSingle();
  let allowed=false;
  if(sub){
   if(row.kind==='recurring'){const {data:t}=await db.from('recurring_tasks').select('assigned_employee_id,active').eq('id',row.record_id).maybeSingle();const {data:e}=await db.from('employees').select('id').eq('id',t?.assigned_employee_id??'').eq('user_id',sub.user_id).eq('active',true).maybeSingle();allowed=t?.active===true&&!!e;}
   else if(row.kind==='messenger'){const {data:m}=await db.from('direct_messages').select('recipient_id,read_at').eq('id',row.record_id).maybeSingle();allowed=m?.recipient_id===sub.user_id&&!m?.read_at;}
   else if(row.kind==='dispatch'){const {data:c}=await db.from('housekeeping_calls').select('target,status').eq('id',row.record_id).maybeSingle();if(c?.status==='open'){const {data:a}=await db.rpc('notification_recipient_allowed',{_user:sub.user_id,_kind:'dispatch',_target:c.target});allowed=a===true;}}
   else {const {data:a}=await db.rpc('notification_recipient_allowed',{_user:sub.user_id,_kind:'maintenance'});allowed=a===true;if(allowed&&row.kind==='assignment'){const {data:r}=await db.from('maintenance_requests').select('assignee_ids').eq('id',row.record_id).maybeSingle();const {data:e}=await db.from('employees').select('id').eq('user_id',sub.user_id).eq('active',true);allowed=(e??[]).some(x=>r?.assignee_ids.includes(x.id));}}
  }
  if(!sub||!allowed){state='skipped';result_code='recipient_unavailable';}
  else{
   endpointSchema.parse(sub.endpoint);const text=notificationText(row.kind);
   const payload=await buildPushPayload({data:{...text,tag:row.event_key},options:{ttl:3600}},{endpoint:sub.endpoint,expirationTime:null,keys:{p256dh:sub.p256dh,auth:sub.auth}},vapidKeys());
   let response=await fetch(sub.endpoint,{...payload,signal:AbortSignal.timeout(5000)});
   // Bounded retries only for explicit transient push-service rejection, not SMTP acceptance ambiguity.
   for(let attempt=1;attempt<3&&pushOutcome(response.status)==='retry';attempt++) {
     if(response.status===429)break; // Respect provider backoff; management can retry later.
     response=await fetch(sub.endpoint,{...payload,signal:AbortSignal.timeout(5000)});
   }
   const outcome=pushOutcome(response.status);state=outcome==='retry'?'failed':outcome;result_code=`push_${response.status}`;
   if(outcome==='expired')await db.from('push_subscriptions').delete().eq('id',sub.id);
  }
 }
 }catch{result_code=row.kind==='supply'?'smtp_connection_failed':'push_connection_failed';}
 await db.from('notification_deliveries').update({state,result_code,updated_at:new Date().toISOString()}).eq('id',row.id);
 // Safe operational diagnostic only: never log payloads, endpoints, tokens or SMTP errors.
 if(state==='failed')console.warn('Suite notification delivery failed',{kind:row.kind,code:result_code});
}
