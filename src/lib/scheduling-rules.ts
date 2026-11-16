import type { Department,Employee,DeptShift } from './data';
export function seasonalStart(dep:Department,date:Date){return (dep.season_months??[11,12,1,2,3]).includes(date.getMonth()+1)?dep.winter_early_start:null;}
export function catalogStart(shift:DeptShift,list:DeptShift[],dep:Department,date:Date){
 const early=seasonalStart(dep,date);
 const first=[...list].filter(s=>s.department_id===shift.department_id).sort((a,b)=>a.start_time.localeCompare(b.start_time))[0];
 return early && first?.id===shift.id && early<shift.start_time ? early : shift.start_time;
}
export function fixedWeekend(e:Employee){return e.fixed_weekend??(!!e.availability&&Object.keys(e.availability).length>0&&Object.keys(e.availability).every(k=>k==='0'||k==='6'));}
export function shiftMinimum(shift:DeptShift,day:number){return shift.min_staff_by_day?.[day]??(shift.required?1:0);}
export function assignmentOrder(a:Employee,b:Employee,dep:Department){for(const rule of dep.assignment_priority??['leaders','fillers_last']){const diff=rule==='leaders'?Number(b.is_leader)-Number(a.is_leader):rule==='fillers_last'?Number(a.schedule_role==='filler')-Number(b.schedule_role==='filler'):rule==='full_time'?Number(b.position_type?.startsWith('RFT'))-Number(a.position_type?.startsWith('RFT')):0;if(diff)return diff;}return 0;}
export function compensatoryOffsets(e:Employee,dep:Department){const days=e.compensatory_days??dep.compensatory_days;if(days)return days.map(day=>day===6?0:day===0?1:day-6+7);const legacy=e.off_days??dep.off_days;return legacy==='thu_fri'?[-2,-1]:legacy==='none'?[]:[2,3];}
