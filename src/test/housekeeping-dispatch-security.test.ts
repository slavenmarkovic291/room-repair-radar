// @vitest-environment node
import { randomUUID } from 'node:crypto';
import { beforeAll,afterAll,describe,it,expect } from 'vitest';
const url=process.env['SUPABASE_URL'],key=process.env['SUPABASE_PUBLISHABLE_KEY'],admin=process.env['SUPABASE_SERVICE_ROLE_KEY'];
describe.skipIf(!url||!key||!admin)('Dispatch caller permissions',()=>{
 const users:{id:string;token:string;kind:string}[]=[],calls:string[]=[];
 async function fixture(path:string,method='GET',body?:unknown){const r=await fetch(`${url}/rest/v1/${path}`,{method,headers:{apikey:admin??'','Content-Type':'application/json'},body:body?JSON.stringify(body):null});if(!r.ok)throw new Error(`Fixture failure ${r.status}`);return r;}
 function user(kind:string){const found=users.find(u=>u.kind===kind);if(!found)throw new Error('Missing fixture');return found;}
 async function api(kind:string,path:string,method='GET',body?:unknown){return fetch(`${url}/rest/v1/${path}`,{method,headers:{apikey:key??'',Authorization:`Bearer ${user(kind).token}`,'Content-Type':'application/json',Prefer:'return=representation'},body:body?JSON.stringify(body):null});}
 beforeAll(async()=>{
  const deps:{id:string;name:string}[]=await(await fixture('departments?select=id,name')).json();
  for(const kind of ['worker','lead','supply','laundry','other','inactive']){
   const department=deps.find(d=>d.name.toLowerCase().includes(kind==='supply'?'supply':kind==='laundry'?'laundry':kind==='other'?'maintenance':'housekeep'));if(!department)throw new Error('Department missing');
   const email=`qa-dispatch-${randomUUID()}@staff.shiftplan.local`,password=randomUUID();
   const created=await fetch(`${url}/auth/v1/admin/users`,{method:'POST',headers:{apikey:admin??'','Content-Type':'application/json'},body:JSON.stringify({email,password,email_confirm:true})});if(!created.ok)throw new Error('Account creation failed');
   const account=await created.json();users.push({id:account.id,token:'',kind});
   await fixture('employees','POST',{name:`QA dispatch ${kind}`,user_id:account.id,department_id:department.id,active:kind!=='inactive',is_leader:kind==='lead'});
   const signed=await fetch(`${url}/auth/v1/token?grant_type=password`,{method:'POST',headers:{apikey:key??'','Content-Type':'application/json'},body:JSON.stringify({email,password})});if(!signed.ok)throw new Error('Sign in failed');user(kind).token=(await signed.json()).access_token;
  }
 },30000);
 afterAll(async()=>{for(const id of calls)await fixture(`housekeeping_calls?id=eq.${id}`,'DELETE');for(const u of users){await fixture(`employees?user_id=eq.${u.id}`,'DELETE');await fetch(`${url}/auth/v1/admin/users/${u.id}`,{method:'DELETE',headers:{apikey:admin??''}});}});
 it('housekeeping workers submit with automatic identity and Open status',async()=>{
  for(const target of ['supervisor','supply','laundry']){const r=await api('worker','housekeeping_calls','POST',{location:'QA Floor 2',title:'QA towels',target,reported_by:user('other').id,reporter_name:'Forged',status:'done',completer_name:'Forged'});expect(r.status).toBe(201);const [row]=await r.json();calls.push(row.id);expect(row.reported_by).toBe(user('worker').id);expect(row.reporter_name).toBe('QA dispatch worker');expect(row.status).toBe('open');expect(row.completed_at).toBe(null);}
 });
 it('supply receives only supply calls',async()=>{const rows=await(await api('supply',`housekeeping_calls?id=in.(${calls.join(',')})`)).json();expect(rows.map((r:{target:string})=>r.target)).toEqual(['supply']);});
 it('laundry receives only laundry calls',async()=>{const rows=await(await api('laundry',`housekeeping_calls?id=in.(${calls.join(',')})`)).json();expect(rows.map((r:{target:string})=>r.target)).toEqual(['laundry']);});
 it('housekeeping lead oversees all three targets',async()=>{expect((await(await api('lead',`housekeeping_calls?id=in.(${calls.join(',')})`)).json()).length).toBe(3);});
 it('other and inactive employees cannot read calls or submit',async()=>{for(const kind of ['other','inactive']){expect(await(await api(kind,'housekeeping_calls')).json()).toEqual([]);expect((await api(kind,'housekeeping_calls','POST',{location:'QA',title:'Denied'})).ok).toBe(false);}});
 it('reporter cannot complete calls',async()=>{expect(await(await api('worker',`housekeeping_calls?id=eq.${calls[0]}`,'PATCH',{status:'done'})).json()).toEqual([]);});
 it('recipients cannot rewrite the request or recipient',async()=>{expect((await api('supply',`housekeeping_calls?id=eq.${calls[1]}`,'PATCH',{target:'laundry',status:'done'})).ok).toBe(false);});
 it('laundry completion records verified completer and timestamp',async()=>{const r=await api('laundry',`housekeeping_calls?id=eq.${calls[2]}`,'PATCH',{status:'done',completed_by:user('other').id,completer_name:'Forged'});expect(r.status).toBe(200);const [row]=await r.json();expect(row.status).toBe('done');expect(row.completed_by).toBe(user('laundry').id);expect(row.completer_name).toBe('QA dispatch laundry');expect(row.completed_at).toBeTruthy();expect((await api('laundry',`housekeeping_calls?id=eq.${calls[2]}`,'PATCH',{status:'open'})).ok).toBe(false);});
 it('anonymous callers are denied',async()=>{const r=await fetch(`${url}/rest/v1/housekeeping_calls?select=id`,{headers:{apikey:key??''}});expect([401,403]).toContain(r.status);});
});