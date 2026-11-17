import { TakeDialog } from './InventoryPanel';
import { Package } from 'lucide-react';
import { useEffect,useState,type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Plus,Search,ImagePlus,Wrench,CheckCheck,Clock } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog,DialogContent,DialogTitle,DialogDescription } from '@/components/ui/dialog';
import { Select,SelectContent,SelectItem,SelectTrigger,SelectValue } from '@/components/ui/select';
import { supabase } from '@/integrations/supabase/client';
import { useMaintenance,useMaintenanceAccess,attachMaintenancePhotos } from '@/lib/maintenance-data';
import { requestSchema,validatePhotos,MAINTENANCE_STATUS } from '@/lib/maintenance';
import { PhotoPicker } from '@/components/PhotoPicker';
import { pill, solid, ACTION } from '@/lib/dept-tone';
import type { Database } from '@/integrations/supabase/types';
type Request=Database['public']['Tables']['maintenance_requests']['Row'];

export function MaintenancePanel() {
 const requests=useMaintenance(),access=useMaintenanceAccess(),qc=useQueryClient(),tone=ACTION.primary;
 function addPhotos(files:File[]) {
  if(!files.length)return;
  try {const next=[...photos,...files];validatePhotos(next);setPhotos(next);setError('');toast.success(files.length===1?'Photo added':`${files.length} photos added`);}
  catch(err){const message=err instanceof Error?err.message:'Invalid photos';setError(message);toast.error(message);}
 }
 const [filter,setFilter]=useState('open'),[search,setSearch]=useState(''),[creating,setCreating]=useState(false),[selected,setSelected]=useState<Request|null>(null);
 const [title,setTitle]=useState(''),[location,setLocation]=useState(''),[description,setDescription]=useState(''),[priority,setPriority]=useState('normal'),[photos,setPhotos]=useState<File[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [status,setStatus]=useState('new'),[progress,setProgress]=useState(''),[assignees,setAssignees]=useState<string[]>([]);
 const [using,setUsing]=useState(false);
 const [me,setMe]=useState<string|null>(null);useEffect(()=>{supabase.auth.getUser().then(({data})=>setMe(data.user?.id??null));},[]);
 const all=requests.data??[],workers=access.data?.workers??[];
 const rows=all.filter(r=>(filter==='all'||filter==='open'&&r.status!=='finished'||r.status===filter)&&`${r.title} ${r.location} ${r.reporter_name}`.toLowerCase().includes(search.toLowerCase()));
 const refresh=()=>qc.invalidateQueries({queryKey:['maintenance_requests']});
 function open(r:Request) {setSelected(r);setPhotos([]);setStatus(r.status);setProgress(r.progress);setPriority(r.priority);setAssignees(r.assignee_ids);setError('');}
 async function create(event:FormEvent) {
  event.preventDefault(); if(busy) return;setBusy(true);setError('');
  try {
   const input=requestSchema.parse({title,location,description,priority});validatePhotos(photos);
   const {data,error:failure}=await supabase.from('maintenance_requests').insert(input).select('*').single();
   if(failure) throw failure;
   try {await attachMaintenancePhotos(data.id,photos);}catch(e){toast.error(`Request saved, but photos failed: ${e instanceof Error?e.message:'Please try again'}`);}
   await refresh();setCreating(false);setTitle('');setLocation('');setDescription('');setPhotos([]);toast.success('Maintenance request reported');
  }catch(e){setError(e instanceof Error?e.message:'Could not report issue');}finally{setBusy(false);}
 }
 async function save() {
  if(!selected||busy)return;setBusy(true);setError('');
  try {
   if(access.data?.work){
    const patch=access.data.assign?{status,progress,assignee_ids:assignees,priority}:{status,progress};
    const {data,error:failure}=await supabase.from('maintenance_requests').update(patch).eq('id',selected.id).eq('updated_at',selected.updated_at).select('id');
    if(failure)throw failure;if(!data?.length)throw new Error('Request changed. Close and reopen it before saving.');
   }
   if(photos.length)await attachMaintenancePhotos(selected.id,photos,selected.photo_paths);setPhotos([]);
   await refresh();setSelected(null);toast.success('Maintenance request saved');
  }catch(e){setError(e instanceof Error?e.message:'Could not save request');}finally{setBusy(false);}
 }
 return <section className="space-y-5 py-4">
  <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="font-display text-2xl font-bold">Maintenance requests</h1><Button className="tone-fill" style={solid(tone)} onClick={()=>{setCreating(true);setPriority('normal');setError('');}}><Plus/>Report issue</Button></div>
  <div className="grid grid-cols-3 gap-3 border-y py-4">{[{status:'new',icon:Clock},{status:'in_work',icon:Wrench},{status:'finished',icon:CheckCheck}].map(({status:state,icon:Icon})=><div key={state} className="flex items-center gap-3"><Icon className="size-5 shrink-0"/><div><p className="font-display text-2xl font-bold">{all.filter(r=>r.status===state).length}</p><p className="text-xs text-muted-foreground">{MAINTENANCE_STATUS[state]}</p></div></div>)}</div>
  <div className="flex flex-wrap items-center gap-2">{[['open','Open'],['all','All requests'],...Object.entries(MAINTENANCE_STATUS)].map(([value,label])=><Button key={value} size="sm" className="tone-pill" style={pill(value==='in_work'?ACTION.warning:value==='finished'?ACTION.success:tone,filter===value)} onClick={()=>setFilter(value??'all')}>{label}</Button>)}<div className="relative ml-auto w-full sm:w-64"><Search className="absolute left-3 top-3 size-4 text-muted-foreground"/><Input className="pl-9" aria-label="Search maintenance requests" placeholder="Search room or issue" value={search} onChange={e=>setSearch(e.target.value)}/></div></div>
  {requests.isLoading?<p className="py-8 text-muted-foreground">Loading requests…</p>:requests.error?<p role="alert">Requests could not be loaded. <Button variant="outline" onClick={()=>requests.refetch()}>Retry</Button></p>:<div className="overflow-x-auto border-y"><table className="w-full text-left text-sm"><thead className="border-b bg-muted"><tr>{['Issue / location','Status','Priority','Reported','Assigned to','Progress'].map(x=><th key={x} className="px-3 py-3 font-medium whitespace-nowrap">{x}</th>)}</tr></thead><tbody>{rows.map(r=><tr key={r.id} className="border-b"><td className="min-w-48 p-3"><Button variant="link" className="h-auto max-w-72 justify-start whitespace-normal p-0 text-left" onClick={()=>open(r)}>{r.title}</Button><p className="mt-1 text-xs text-muted-foreground">{r.location}{r.photo_paths.length?` · ${r.photo_paths.length} photos`:''}</p></td><td className="p-3 whitespace-nowrap"><span className={`rounded px-2 py-1 text-xs font-semibold ${r.status==='finished'?'bg-room-clean text-room-clean-foreground':r.status==='in_work'?'bg-secondary text-secondary-foreground':'bg-muted text-muted-foreground'}`}>{MAINTENANCE_STATUS[r.status]}</span></td><td className={`p-3 capitalize ${r.priority==='urgent'?'text-destructive font-semibold':''}`}>{r.priority}</td><td className="p-3 min-w-36"><p>{r.reporter_name}</p><p className="text-xs text-muted-foreground">{new Date(r.created_at).toLocaleDateString('en-GB')}</p></td><td className="p-3 min-w-36">{r.assignee_ids.map(id=>workers.find(w=>w.id===id)?.name??'Staff').join(', ')||'Unassigned'}</td><td className="p-3 max-w-64"><p className="line-clamp-2">{r.progress||'—'}</p></td></tr>)}</tbody></table>{!rows.length&&<p className="py-12 text-center text-muted-foreground">No requests.</p>}</div>}
  {using&&selected&&<TakeDialog close={()=>setUsing(false)} presetLocation={selected.location} presetTicket={selected.id}/>}
  <Dialog open={creating} onOpenChange={v=>{if(!busy)setCreating(v);}}><DialogContent className="max-h-[90dvh] max-w-[calc(100%-2rem)] overflow-y-auto sm:max-w-lg"><DialogTitle>Report maintenance issue</DialogTitle><DialogDescription>Room or property repair</DialogDescription><form onSubmit={create} className="space-y-4"><div className="space-y-1.5"><Label htmlFor="request-title">Issue description</Label><Input id="request-title" required maxLength={160} value={title} onChange={e=>setTitle(e.target.value)}/></div><div className="space-y-1.5"><Label htmlFor="request-location">Room number / location</Label><Input id="request-location" required maxLength={100} value={location} onChange={e=>setLocation(e.target.value)} placeholder="203, All rooms, Lobby…"/></div><div className="space-y-1.5"><Label htmlFor="request-description">What happened</Label><Textarea id="request-description" maxLength={4000} value={description} onChange={e=>setDescription(e.target.value)}/></div><Priority value={priority} change={setPriority}/><div className="space-y-2"><Label htmlFor="request-photos" className="flex items-center gap-2"><ImagePlus className="size-4"/>Photos</Label><PhotoPicker id="request" tone={tone} photos={photos} max={6} disabled={busy} onAdd={addPhotos} onRemove={i=>setPhotos(c=>c.filter((_,x)=>x!==i))}/><p className="text-xs text-muted-foreground">Up to 6 photos · 10 MB each · No guests or guest details</p></div>{error&&<p role="alert" className="text-sm text-destructive">{error}</p>}<Button type="submit" disabled={busy} className="tone-fill w-full" style={solid(tone)}>{busy?'Saving…':'Submit request'}</Button></form></DialogContent></Dialog>
  <Dialog open={!!selected} onOpenChange={v=>{if(!v&&!busy)setSelected(null);}}><DialogContent className="max-h-[90dvh] max-w-[calc(100%-2rem)] overflow-y-auto sm:max-w-xl"><DialogTitle>{selected?.title}</DialogTitle><DialogDescription>{selected?.location} · {selected&&MAINTENANCE_STATUS[selected.status]}</DialogDescription>{selected&&<><p className="text-xs text-muted-foreground">Reported by {selected.reporter_name} · {new Date(selected.created_at).toLocaleString('en-GB')}</p><p className="whitespace-pre-wrap break-words text-sm">{selected.description}</p><Button type="button" size="sm" className="tone-pill w-fit" style={pill(tone,false)} onClick={()=>setUsing(true)}><Package/>Log used material</Button><RequestPhotos paths={selected.photo_paths}/>{(access.data?.work||selected.reported_by===me)&&<div className="space-y-2"><Label className="flex items-center gap-2"><ImagePlus className="size-4"/>Add progress / finished photos</Label><PhotoPicker id="update" tone={tone} photos={photos} max={Math.max(0,20-selected.photo_paths.length)} disabled={busy} onAdd={addPhotos} onRemove={i=>setPhotos(c=>c.filter((_,x)=>x!==i))}/>{!access.data?.work&&<Button disabled={busy||!photos.length} onClick={save} className="tone-fill" style={solid(tone)}>{busy?'Saving…':'Save photos'}</Button>}</div>}{access.data?.work?<div className="space-y-4"><div className="space-y-1.5"><Label>Status</Label><Select value={status} onValueChange={setStatus}><SelectTrigger aria-label="Request status"><SelectValue/></SelectTrigger><SelectContent>{Object.entries(MAINTENANCE_STATUS).map(([v,l])=><SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent></Select></div><Label htmlFor="request-progress">Work progress</Label><Textarea id="request-progress" value={progress} maxLength={8000} onChange={e=>setProgress(e.target.value)}/>{access.data.assign&&<><Priority value={priority} change={setPriority}/><div className="space-y-2"><Label>Assigned to</Label>{workers.map(w=><label key={w.id} className="flex items-center gap-2 text-sm"><Checkbox checked={assignees.includes(w.id)} onCheckedChange={v=>setAssignees(v?[...assignees,w.id]:assignees.filter(id=>id!==w.id))}/>{w.name}</label>)}</div></>}{error&&<p role="alert" className="text-sm text-destructive">{error}</p>}<Button disabled={busy} onClick={save} className="tone-fill" style={solid(tone)}>{busy?'Saving…':'Save changes'}</Button></div>:<><p className="text-sm">{selected.progress||'No work update yet.'}</p><p className="text-xs text-muted-foreground">Assigned to: {selected.assignee_ids.map(id=>workers.find(w=>w.id===id)?.name??'Staff').join(', ')||'Unassigned'}</p></>}{selected.finished_at&&<p className="text-sm text-muted-foreground">Finished by {selected.finisher_name} · {new Date(selected.finished_at).toLocaleString('en-GB')}</p>}</>}</DialogContent></Dialog>
 </section>;
}
function Priority({value,change}:{value:string;change:(value:string)=>void}) {return <div className="space-y-1.5"><Label>Priority</Label><Select value={value} onValueChange={change}><SelectTrigger aria-label="Priority"><SelectValue/></SelectTrigger><SelectContent>{['low','normal','urgent'].map(v=><SelectItem key={v} value={v}>{v[0]?.toUpperCase()}{v.slice(1)}</SelectItem>)}</SelectContent></Select></div>;}
function RequestPhotos({paths}:{paths:string[]}) {
 const [urls,setUrls]=useState<string[]>([]),[failed,setFailed]=useState(false);
 useEffect(()=>{let active=true;setUrls([]);setFailed(false);if(paths.length)supabase.storage.from('maintenance-photos').createSignedUrls(paths,300).then(({data,error})=>{if(active){setFailed(!!error);setUrls(data?.flatMap(x=>x.signedUrl?[x.signedUrl]:[])??[]);}});return()=>{active=false;};},[paths]);
 if(failed)return <p className="text-sm text-destructive">Photos could not be loaded.</p>;
 return urls.length?<div className="grid grid-cols-2 gap-2">{urls.map((url,i)=><a key={url} href={url} target="_blank" rel="noreferrer"><img src={url} alt={`Issue photo ${i+1}`} className="aspect-[4/3] w-full rounded-md object-cover"/></a>)}</div>:null;
}