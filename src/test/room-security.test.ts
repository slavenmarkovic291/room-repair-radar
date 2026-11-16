// @vitest-environment node
import postgres from 'postgres';
import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { describe,it,expect } from 'vitest';
const dbUrl=process.env['SUPABASE_DB_URL'];
const api=process.env['SUPABASE_URL'];
const key=process.env['SUPABASE_PUBLISHABLE_KEY'];
describe.skipIf(!dbUrl||!api||!key)('Room permissions',()=>{
 async function authenticated(path:string,body?:unknown){const session=JSON.parse(await readFile(`${homedir()}/.cache/lovable-auth/session.json`,'utf8'));return fetch(`${api}/rest/v1/${path}`,{method:body?'POST':'GET',headers:{apikey:key??'',Authorization:`Bearer ${session.session.access_token}`,'Content-Type':'application/json'},body:body?JSON.stringify(body):null});}
 async function policy(table:string,name:string){const sql=postgres(dbUrl??'',{max:1});try{const [r]=await sql`select qual,with_check,roles from pg_policies where schemaname='public' and tablename=${table} and policyname=${name}`;return r;}finally{await sql.end();}}
 it('room updates require room-edit or DND permission in the actual database policy',async()=>{const p=await policy('hotel_rooms','room_update');expect(p?.['qual']).toBe('can_mark_room_dnd()');expect(p?.['with_check']).toBe('can_mark_room_dnd()');expect(p?.['roles']).toEqual(['authenticated']);});
 it('housekeeping writes require housekeeping management in the actual policy',async()=>{const p=await policy('housekeeping_tasks','task_manage');expect(p?.['qual']).toBe('can_manage_housekeeping()');expect(p?.['with_check']).toBe('can_manage_housekeeping()');});
 it('superuser can read inventory and use inspection permissions',async()=>{const read=await authenticated('hotel_rooms?select=id&limit=1');expect(read.status).toBe(200);expect(await read.json()).toHaveLength(1);for(const name of ['can_edit_rooms','can_manage_housekeeping']){const permission=await authenticated(`rpc/${name}`,{});expect(permission.status).toBe(200);expect(await permission.json()).toBe(true);}});
 it('anonymous users cannot read rooms or tasks through the API',async()=>{for(const table of ['hotel_rooms','housekeeping_tasks','room_status_events']){const response=await fetch(`${api}/rest/v1/${table}?select=*&limit=1`,{headers:{apikey:key??''}});expect([401,403]).toContain(response.status);}});
 it('anonymous users have no room or task grants',async()=>{const sql=postgres(dbUrl??'',{max:1});try{const [r]=await sql`select has_table_privilege('anon','public.hotel_rooms','SELECT') as rooms,has_table_privilege('anon','public.housekeeping_tasks','SELECT') as tasks`;expect(r?.['rooms']).toBe(false);expect(r?.['tasks']).toBe(false);}finally{await sql.end();}});
});
