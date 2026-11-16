// @vitest-environment node
import { randomUUID } from 'node:crypto';
import { beforeAll,afterAll,describe,it,expect } from 'vitest';
const url=process.env['SUPABASE_URL'],key=process.env['SUPABASE_PUBLISHABLE_KEY'],admin=process.env['SUPABASE_SERVICE_ROLE_KEY'];
describe.skipIf(!url||!key||!admin)('Maintenance request permissions',()=>{
 const users:{id:string;token:string;kind:string}[]=[];let requestId='';let photoPath='';
 async function privileged(path:string,method='GET',body?:unknown){const r=await fetch(`${url}/rest/v1/${path}`,{method,headers:{apikey:admin??'','Content-Type':'application/json'},body:body?JSON.stringify(body):null});if(!r.ok)throw new Error(`Fixture failure ${r.status}`);return r;}
 function user(kind:string){const u=users.find(x=>x.kind===kind);if(!u)throw new Error('Missing fixture');return u;}
 async function api(kind:string,path:string,method='GET',body?:unknown){return fetch(`${url}/rest/v1/${path}`,{method,headers:{apikey:key??'',Authorization:`Bearer ${user(kind).token}`,'Content-Type':'application/json',Prefer:'return=representation'},body:body?JSON.stringify(body):null});}
 beforeAll(async()=>{
  const deps=await(await privileged('departments?select=id,name')).json();
  for(const kind of ['staff','worker','admin']){
   const email=`qa-maint-${randomUUID()}@staff.shiftplan.local`,password=randomUUID();
   const r=await fetch(`${url}/auth/v1/admin/users`,{method:'POST',headers:{apikey:admin??'','Content-Type':'application/json'},body:JSON.stringify({email,password,email_confirm:true})});if(!r.ok)throw new Error('Account fixture failed');const account=await r.json();users.push({id:account.id,token:'',kind});
   if(kind==='admin')await privileged('user_roles','POST',{user_id:account.id,role:'admin'});
   else await privileged('employees','POST',{name:`QA maintenance ${kind}`,user_id:account.id,department_id:deps.find((d:{name:string})=>d.name===(kind==='worker'?'Maintenance':'Front desk')).id,active:true});
   const signed=await fetch(`${url}/auth/v1/token?grant_type=password`,{method:'POST',headers:{apikey:key??'','Content-Type':'application/json'},body:JSON.stringify({email,password})});if(!signed.ok)throw new Error('Sign in failed');user(kind).token=(await signed.json()).access_token;
  }
 },30000);
 afterAll(async()=>{
  if(photoPath)await fetch(`${url}/storage/v1/object/maintenance-photos`,{method:'DELETE',headers:{apikey:admin??'','Content-Type':'application/json'},body:JSON.stringify({prefixes:[photoPath]})});
  if(requestId)await privileged(`maintenance_requests?id=eq.${requestId}`,'DELETE');
  for(const u of users){await privileged(`employees?user_id=eq.${u.id}`,'DELETE');await fetch(`${url}/auth/v1/admin/users/${u.id}`,{method:'DELETE',headers:{apikey:admin??''}});}
 });
 it('all staff may report and caller identity overrides forged reporter',async()=>{
  const r=await api('staff','maintenance_requests','POST',{title:'QA repair',location:'Lobby',description:'Broken lamp',reported_by:user('worker').id,status:'finished'});
  expect(r.status).toBe(201);const [row]=await r.json();requestId=row.id;
  expect(row.reported_by).toBe(user('staff').id);expect(row.reporter_name).toBe('QA maintenance staff');expect(row.status).toBe('new');
 });
 it('reporting employees cannot update progress or close repairs',async()=>{
  const r=await api('staff',`maintenance_requests?id=eq.${requestId}`,'PATCH',{status:'finished',progress:'Forged completion'});expect(r.status).toBe(400);
  const [row]=await(await api('staff',`maintenance_requests?id=eq.${requestId}`)).json();expect(row.status).toBe('new');
 });
 it('maintenance workers update progress but cannot assign',async()=>{
  const r=await api('worker',`maintenance_requests?id=eq.${requestId}`,'PATCH',{status:'in_work',progress:'Testing outlet'});expect(r.status).toBe(200);expect((await r.json())[0].progress).toBe('Testing outlet');
  const assigned=await api('worker',`maintenance_requests?id=eq.${requestId}`,'PATCH',{assignee_ids:[randomUUID()]});expect(assigned.status).toBe(400);
 });
 it('management assigns active Maintenance employees and workers finish with verified identity',async()=>{
  const workers=await(await api('admin','rpc/maintenance_workers','POST',{})).json();const worker=workers.find((w:{name:string})=>w.name==='QA maintenance worker');
  expect((await api('admin',`maintenance_requests?id=eq.${requestId}`,'PATCH',{assignee_ids:[worker.id]})).status).toBe(200);
  const r=await api('worker',`maintenance_requests?id=eq.${requestId}`,'PATCH',{status:'finished',finished_by:user('staff').id});expect(r.status).toBe(200);const [row]=await r.json();expect(row.finished_by).toBe(user('worker').id);expect(row.finished_at).toBeTruthy();
 });
 it('reporter uploads photos privately; signed-out users cannot read them',async()=>{
  photoPath=`${requestId}/${user('staff').id}/test.png`;
  const upload=await fetch(`${url}/storage/v1/object/maintenance-photos/${photoPath}`,{method:'POST',headers:{apikey:key??'',Authorization:`Bearer ${user('staff').token}`,'Content-Type':'image/png'},body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a5XcAAAAASUVORK5CYII=','base64')});expect(upload.ok).toBe(true);
  expect((await api('staff',`maintenance_requests?id=eq.${requestId}`,'PATCH',{photo_paths:[photoPath]})).status).toBe(200);
  const read=await fetch(`${url}/storage/v1/object/authenticated/maintenance-photos/${photoPath}`,{headers:{apikey:key??'',Authorization:`Bearer ${user('worker').token}`}});expect(read.status).toBe(200);
  const denied=await fetch(`${url}/storage/v1/object/authenticated/maintenance-photos/${photoPath}`,{headers:{apikey:key??''}});expect(denied.ok).toBe(false);
  const anon=await fetch(`${url}/rest/v1/maintenance_requests?select=id`,{headers:{apikey:key??''}});expect([401,403]).toContain(anon.status);
 });
});