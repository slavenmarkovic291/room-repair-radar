import { useState } from 'react';
import { useQuery,useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Brush,CheckCheck,Users,RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { supabase } from '@/integrations/supabase/client';
import { useRooms,useRoomTasks,useRoomPermissions } from '@/lib/rooms-data';
import { CARTS,hotelToday,serviceDue,serviceBlocked,dndCallNeeded,SERVICE_LABEL,cleaningMinutes } from '@/lib/housekeeping';
import { dailyHousekeeping } from '@/lib/housekeeping.functions';
import { Tabs,TabsList,TabsTrigger,TabsContent } from '@/components/ui/tabs';
import { HousekeepingDispatch } from './HousekeepingDispatch';
import { useDispatchCalls } from '@/lib/housekeeping-dispatch-data';
import { pill, solid, useDeptTone } from '@/lib/dept-tone';
export function HousekeepingPanel({sound,setSound}:{sound:boolean;setSound:(value:boolean)=>void}){
 const calls=useDispatchCalls(),tone=useDeptTone('Housekeeping'),[tab,setTab]=useState('workloads');
 return <Tabs value={tab} onValueChange={setTab}><TabsList className="mt-4 flex h-auto w-full flex-wrap justify-start gap-1.5 rounded-none bg-transparent p-0 sm:w-fit"><TabsTrigger value="workloads" className="tone-pill min-h-10 rounded-lg px-3" style={pill(tone,tab==='workloads')}>Room workloads / Carts</TabsTrigger><TabsTrigger value="dispatch" className="tone-pill min-h-10 rounded-lg px-3" style={pill(tone,tab==='dispatch')}>Runner & Dispatch · {(calls.data??[]).filter(c=>c.status==='open').length} open</TabsTrigger></TabsList><TabsContent value="workloads"><HousekeepingWorkloads/></TabsContent><TabsContent value="dispatch"><HousekeepingDispatch sound={sound} setSound={setSound}/></TabsContent></Tabs>;
}
function HousekeepingWorkloads(){
 const [date,setDate]=useState(hotelToday()),[busy,setBusy]=useState(false),[warnings,setWarnings]=useState<string[]>([]),tone=useDeptTone('Housekeeping');
 const rooms=useRooms(),tasks=useRoomTasks(),permissions=useRoomPermissions(),qc=useQueryClient();const generate=useServerFn(dailyHousekeeping);
 const staff=useQuery({queryKey:['housekeeping_staff'],queryFn:async()=>{const {data,error}=await supabase.from('employees').select('id,name');if(error)throw error;return data;}});
 const dayTasks=(tasks.data??[]).filter(t=>t.date===date);
 const due=(rooms.data??[]).filter(r=>serviceDue(r,date,tasks.data??[])&&!serviceBlocked(r,date));
 const deferred=(rooms.data??[]).filter(r=>serviceBlocked(r,date)&&serviceDue(r,date,tasks.data??[]));
 async function allocate(){setBusy(true);try{const result=await generate({data:{date,save:true}});setWarnings(result.warnings);await qc.invalidateQueries({queryKey:['housekeeping_tasks']});toast.success(`Assigned ${result.rows.length} tasks · ${result.workers.length} scheduled workers`);}catch(e){toast.error(e instanceof Error?e.message:'Could not allocate tasks');}finally{setBusy(false);}}
 async function complete(id:string){const {error}=await supabase.from('housekeeping_tasks').update({completed_at:new Date().toISOString()}).eq('id',id);if(error)toast.error(error.message);else{await qc.invalidateQueries({queryKey:['housekeeping_tasks']});toast.success('Service completed');}}
 return <section className="space-y-5 py-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="font-display text-2xl font-bold">Housekeeping</h1><p className="mt-1 text-sm text-muted-foreground">{due.length} rooms due · {due.reduce((sum,r)=>{const s=serviceDue(r,date,tasks.data??[]);return sum+(s?cleaningMinutes(r,s):0);},0)} staff-minutes</p></div><div className="flex flex-wrap gap-2"><Input aria-label="Housekeeping date" type="date" className="w-40" value={date} onChange={e=>setDate(e.target.value)}/>{permissions.data?.inspect&&<Button disabled={busy||!date} onClick={allocate} className="tone-fill" style={solid(tone)}><RefreshCw className={busy?'animate-spin':''}/>Allocate scheduled staff</Button>}</div></div>
 {!!warnings.length&&<div role="alert" className="border-l-4 border-hours-warn-foreground bg-hours-warn p-3 text-sm text-hours-warn-foreground">{warnings.map(w=><p key={w}>{w}</p>)}</div>}
 {tasks.error&&<p role="alert">Tasks could not be loaded.</p>}
 <div className="grid gap-6 lg:grid-cols-2 xl:grid-cols-3">{CARTS.filter(c=>c.id!=='HOUSE'||dayTasks.some(t=>t.cart==='HOUSE')).map(c=>{const list=dayTasks.filter(t=>t.cart===c.id);const ids=[...new Set(list.flatMap(t=>t.employee_ids))];return <div key={c.id} className="border-t-2 pt-4"><div className="flex items-start justify-between gap-2"><div><h2 className="font-display text-lg font-bold">{c.label}</h2><p className="font-mono text-xs text-muted-foreground">{c.id}</p></div><span className="text-sm">{list.length} rooms · {Math.ceil(list.reduce((n,t)=>n+t.minutes,0)/Math.max(1,ids.length))} min</span></div><p className="my-3 flex items-center gap-2 text-sm text-muted-foreground"><Users className="size-4"/>{ids.length?ids.map(id=>staff.data?.find(e=>e.id===id)?.name??'Assigned worker').join(' + '):'No crew assigned'}</p><div className="divide-y">{list.map(t=>{const room=rooms.data?.find(r=>r.id===t.room_id);return <div key={t.id} className="flex min-h-14 items-center gap-3 py-2"><span className="w-14 font-mono text-lg font-semibold">{room?.number??'—'}</span><span className="flex-1 text-sm">{SERVICE_LABEL[t.service as keyof typeof SERVICE_LABEL]??t.service} · {t.minutes} staff-min{t.completed_at&&<span className="block text-xs text-hours-ok-foreground">Completed</span>}</span>{t.service==='CO'?<span className="text-xs text-muted-foreground">{room?.status==='clean'?'Inspected':'Inspection pending'}</span>:room&&serviceBlocked(room,date)?<span className="text-xs text-hours-warn-foreground">DND · Deferred</span>:permissions.data?.inspect&&!t.completed_at?<Button size="icon" variant="outline" aria-label={`Complete service room ${room?.number}`} onClick={()=>complete(t.id)}><CheckCheck/></Button>:null}</div>})}{!list.length&&<div className="flex items-center gap-2 py-7 text-sm text-muted-foreground"><Brush className="size-4"/>No assigned tasks</div>}</div></div>})}</div></section>;
}
