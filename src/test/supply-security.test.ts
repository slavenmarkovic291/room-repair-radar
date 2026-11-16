// @vitest-environment node
import { randomUUID } from 'node:crypto';
import { beforeAll,afterAll,describe,it,expect } from 'vitest';
const url=process.env['SUPABASE_URL'],key=process.env['SUPABASE_PUBLISHABLE_KEY'],admin=process.env['SUPABASE_SERVICE_ROLE_KEY'];
describe.skipIf(!url||!key||!admin)('Supply permissions',()=>{
 const users:{id:string;token:string;kind:string}[]=[];let department='';let request='';
 async function privileged(path:string,method='GET',body?:unknown){const r=await fetch(`${url}/rest/v1/${path}`,{method,headers:{apikey:admin??'','Content-Type':'application/json'},body:body?JSON.stringify(body):null});if(!r.ok)throw new Error(`Fixture failure ${r.status}`);return r;}
 function user(kind:string){const u=users.find(x=>x.kind===kind);if(!u)throw new Error('Fixture missing');return u;}
 async function api(kind:string,path:string,method='GET',body?:unknown){return fetch(`${url}/rest/v1/${path}`,{method,headers:{apikey:key??'',Authorization:`Bearer ${user(kind).token}`,'Content-Type':'application/json',Prefer:'return=representation'},body:body?JSON.stringify(body):null});}
 beforeAll(async()=>{
  department=(await(await privileged('departments?select=id&limit=1')).json())[0].id;
  for(const kind of ['staff','lead','supervisor','supply','admin']){const email=`qa-supply-${randomUUID()}@staff.shiftplan.local`,password=randomUUID();const created=await fetch(`${url}/auth/v1/admin/users`,{method:'POST',headers:{apikey:admin??'','Content-Type':'application/json'},body:JSON.stringify({email,password,email_confirm:true})});if(!created.ok)throw new Error('Account fixture failed');const account=await created.json();users.push({id:account.id,token:'',kind});
   await privileged('employees','POST',{user_id:account.id,name:`QA supply ${kind}`,active:true,is_leader:kind==='lead',department_id:department});
   if(kind==='admin')await privileged('user_roles','POST',{user_id:account.id,role:'admin'});
   if(kind==='supervisor')await privileged('department_supervisors','POST',{user_id:account.id,department_id:department});
   const signed=await fetch(`${url}/auth/v1/token?grant_type=password`,{method:'POST',headers:{apikey:key??'','Content-Type':'application/json'},body:JSON.stringify({email,password})});if(!signed.ok)throw new Error('Fixture sign in failed');user(kind).token=(await signed.json()).access_token;
  }
 },30000);
 afterAll(async()=>{if(request)await privileged(`supply_requests?id=eq.${request}`,'DELETE');for(const u of users){await privileged(`supply_permissions?user_id=eq.${u.id}`,'DELETE');await privileged(`department_supervisors?user_id=eq.${u.id}`,'DELETE');await privileged(`employees?user_id=eq.${u.id}`,'DELETE');await fetch(`${url}/auth/v1/admin/users/${u.id}`,{method:'DELETE',headers:{apikey:admin??''}});}});
 it('leads and supervisors submit with automatic verified requester and New status',async()=>{
  const r=await api('lead','supply_requests','POST',{item:'QA batteries',quantity:2,department_id:department,requested_by:user('staff').id,requester_name:'Forged',status:'delivered'});expect(r.status).toBe(201);const [row]=await r.json();request=row.id;expect(row.requested_by).toBe(user('lead').id);expect(row.requester_name).toBe('QA supply lead');expect(row.status).toBe('new');
  expect((await api('supervisor','rpc/can_request_supply','POST',{})).status).toBe(200);expect(await(await api('supervisor','rpc/can_request_supply','POST',{})).json()).toBe(true);
 });
 it('ordinary employees cannot read or create supply requests',async()=>{expect(await(await api('staff','supply_requests?select=id')).json()).toEqual([]);expect((await api('staff','supply_requests','POST',{item:'No access',quantity:1,department_id:department})).ok).toBe(false);});
 it('supervisors cannot change order status or grant themselves purchasing rights',async()=>{const r=await api('supervisor',`supply_requests?id=eq.${request}`,'PATCH',{status:'ordered'});expect(await r.json()).toEqual([]);expect((await api('supervisor','supply_permissions','POST',{user_id:user('supervisor').id})).ok).toBe(false);});
 it('management grants supply/finance access and personnel change New to Ordered to Delivered',async()=>{
  expect((await api('admin','supply_permissions','POST',{user_id:user('supply').id})).status).toBe(201);
  expect((await(await api('supply','supply_requests?select=id')).json()).length).toBe(1);
  for(const status of ['ordered','delivered']){const r=await api('supply',`supply_requests?id=eq.${request}`,'PATCH',{status,buyer:'QA buyer'});expect(r.status).toBe(200);expect((await r.json())[0].status).toBe(status);}
 });
 it('comments automatically record their author',async()=>{const r=await api('supervisor','supply_comments','POST',{request_id:request,body:'Please confirm delivery',author_id:user('staff').id,author_name:'Forged'});expect(r.status).toBe(201);const [row]=await r.json();expect(row.author_id).toBe(user('supervisor').id);expect(row.author_name).toBe('QA supply supervisor');});
 it('anonymous requests are denied',async()=>{const r=await fetch(`${url}/rest/v1/supply_requests?select=id`,{headers:{apikey:key??''}});expect([401,403]).toContain(r.status);});
});