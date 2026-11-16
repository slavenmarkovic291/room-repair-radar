// @vitest-environment node
import {beforeEach,describe,expect,it,vi} from 'vitest';
import type {Database} from '@/integrations/supabase/types';
const mocks=vi.hoisted(()=>({responses:new Map<string,unknown>(),updates:[] as unknown[],send:vi.fn()}));
vi.mock('@/integrations/supabase/client.server',()=>({supabaseAdmin:{
 from:(name:string)=>{const q:any={select:()=>q,eq:()=>q,maybeSingle:async()=>({data:mocks.responses.get(name)}),update:(value:unknown)=>{mocks.updates.push(value);return q;}};return q;}
}}));
vi.mock('@/lib/notifications/smtp.server',()=>({sendSmtp:mocks.send}));
vi.mock('@/lib/notifications/crypto.server',()=>({decrypt:()=> 'test-only',vapidKeys:()=>({})}));
import {deliver} from '@/lib/notifications/deliver.server';
const row={id:'test',kind:'supply',record_id:'test',recipient_email:'recipient@example.com'} as Database['public']['Tables']['notification_deliveries']['Row'];
beforeEach(()=>{mocks.responses.clear();mocks.updates.length=0;mocks.send.mockReset();});
describe('Optional notification delivery',()=>{
 it('skips without mail settings without interrupting requests',async()=>{await expect(deliver(row)).resolves.toBeUndefined();expect(mocks.updates[0]).toMatchObject({state:'skipped',result_code:'email_disabled'});expect(mocks.send).not.toHaveBeenCalled();});
 it('records SMTP failure without throwing or leaking provider diagnostics',async()=>{mocks.responses.set('supply_requests',{item:'Test',department_id:'d',quantity:1,urgency:'normal',requester_name:'Tester'});mocks.responses.set('departments',{name:'Test',email_enabled:true,email_recipients:['recipient@example.com']});mocks.responses.set('hotel_mail_settings',{password_ciphertext:'test-only'});mocks.send.mockRejectedValue(new Error('private provider diagnostic'));await expect(deliver(row)).resolves.toBeUndefined();expect(mocks.updates[0]).toMatchObject({state:'failed',result_code:'smtp_connection_failed'});expect(JSON.stringify(mocks.updates)).not.toContain('private provider diagnostic');});
 it('does not deliver a private message to a different recipient',async()=>{mocks.responses.set('push_subscriptions',{user_id:'other'});mocks.responses.set('direct_messages',{recipient_id:'intended',read_at:null});await deliver({...row,kind:'messenger'});expect(mocks.updates[0]).toMatchObject({state:'skipped',result_code:'recipient_unavailable'});});
});