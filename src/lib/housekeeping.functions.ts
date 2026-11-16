import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { allocateRooms, type Worker } from './housekeeping';
export const dailyHousekeeping = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator((input:unknown)=>z.object({date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),save:z.boolean().default(false)}).parse(input)).handler(async({data,context})=>{
  const db=context.supabase;
  const {data:mayManage,error:permissionError}=await db.rpc('can_manage_housekeeping');
  if(permissionError) throw permissionError;
  if(!mayManage)throw new Error('Housekeeping supervisor access required');
  const [{data:rooms,error:roomError},{data:tasks,error:taskError},{data:deps,error:depError},{data:employees,error:empError}]=await Promise.all([db.from('hotel_rooms').select('*'),db.from('housekeeping_tasks').select('*').order('date',{ascending:false}).limit(10000),db.from('departments').select('id,name,parent_id'),db.from('employees').select('id,name,department_id,active')]);
  if(roomError||taskError||depError||empError)throw roomError||taskError||depError||empError;
  const ids=new Set((deps??[]).filter(d=>d.name.toLowerCase().includes('housekeep')).map(d=>d.id));
  for(const d of deps??[])if(d.parent_id&&ids.has(d.parent_id))ids.add(d.id);
  const staff=(employees??[]).filter(e=>e.active&&e.department_id&&ids.has(e.department_id));
  // Hotel-local workday including DST; convert local midnight to UTC without browser timezone assumptions.
  const dateParts=data.date.split('-').map(Number);
  const utc=Date.UTC(dateParts[0]??2026,(dateParts[1]??1)-1,dateParts[2]??1);
  function berlinMidnight(value:number){const rendered=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Berlin',hour:'2-digit',hourCycle:'h23'}).format(new Date(value));return value-Number(rendered)*3600000;}
  const start=berlinMidnight(utc),end=berlinMidnight(utc+86400000);
  const {data:shifts,error:shiftError}=await db.from('shifts').select('employee_id,start_at,end_at,work_department_id').lt('start_at',new Date(end).toISOString()).gt('end_at',new Date(start).toISOString()).limit(10000);
  if(shiftError)throw shiftError;
  const workers:Worker[]=staff.map(e=>{
    const work=(shifts??[]).filter(s=>s.employee_id===e.id&&(!s.work_department_id||ids.has(s.work_department_id)));
    let minutes=0,beforeCheckin=0;
    for(const s of work){const from=Math.max(start,Date.parse(s.start_at)),to=Math.min(end,Date.parse(s.end_at));const duration=Math.max(0,(to-from)/60000);const unpaid=duration>360?30:0;minutes+=duration-unpaid;beforeCheckin+=Math.max(0,(Math.min(to,start+14*3600000)-from)/60000-unpaid);}
    return {id:e.id,name:e.name,minutes,beforeCheckin};
  }).filter(w=>w.minutes>0);
  const plan=allocateRooms(rooms??[],tasks??[],workers,data.date);
  if(data.save&&plan.rows.length){const completed=new Set((tasks??[]).filter(t=>t.date===data.date&&t.completed_at).map(t=>t.room_id));const pending=plan.rows.filter(r=>!completed.has(r.room_id));if(pending.length){const {error}=await db.from('housekeeping_tasks').upsert(pending,{onConflict:'room_id,date'});if(error){console.error('[housekeeping allocation] save failed',{code:error.code,message:error.message,details:error.details,hint:error.hint,rows:pending.length,date:data.date});throw new Error(error.code==='42501'?'You do not have permission to save housekeeping tasks.':`Tasks could not be saved (error ${error.code??'unknown'}). Please tell your manager.`);}}}
  return {workers,...plan};
});
