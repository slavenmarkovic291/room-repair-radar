import {useRef,useState} from 'react';
import {useServerFn} from '@tanstack/react-start';
import {useQueryClient} from '@tanstack/react-query';
import {Upload,LoaderCircle,ScanLine} from 'lucide-react';
import {toast} from 'sonner';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {Checkbox} from '@/components/ui/checkbox';
import {Dialog,DialogContent,DialogTitle,DialogDescription} from '@/components/ui/dialog';
import {readVacantPhoto,saveVacantRows} from '@/lib/vacant-import.functions';
import {importDecision,roomDetails,type VacantRow} from '@/lib/vacant-import';
import {hotelToday,type Room} from '@/lib/housekeeping';

export function VacantImport({rooms,admin,inspect}:{rooms:Room[];admin:boolean;inspect:boolean}){
 const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[confirmed,setConfirmed]=useState(false),[date,setDate]=useState(hotelToday()),[rows,setRows]=useState<(VacantRow&{expectedUpdatedAt:string|null})[]>([]),[selected,setSelected]=useState<Set<string>>(new Set()),[error,setError]=useState('');
 const file=useRef<HTMLInputElement>(null),read=useServerFn(readVacantPhoto),save=useServerFn(saveVacantRows),qc=useQueryClient();
 async function scan(photo:File){
  setBusy(true);setError('');setRows([]);setSelected(new Set());
  try{
   if(!['image/jpeg','image/png','image/webp','application/pdf'].includes(photo.type)||photo.size>10000000)throw new Error('Choose a JPG, PNG, WEBP photo or PDF under 10 MB.');
   const image=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>typeof reader.result==='string'?resolve(reader.result):reject(new Error('Could not read photo'));reader.onerror=()=>reject(new Error('Could not read photo'));reader.readAsDataURL(photo);});
   const result=await read({data:{image}});
   const prepared=result.rows.map(r=>({...r,expectedUpdatedAt:rooms.find(room=>room.number===r.number)?.updated_at??null}));
   setRows(prepared);setDate(result.date??hotelToday());setSelected(new Set(prepared.filter(r=>importDecision(r,rooms.find(room=>room.number===r.number),{admin,inspect}).allowed).map(r=>r.number)));
  }catch(e){setError(e instanceof Error?e.message:'Could not read photo');}finally{setBusy(false);}
 }
 async function apply(){setBusy(true);setError('');try{
  const result=await save({data:{date,rows:rows.filter(r=>selected.has(r.number))}});
  await Promise.all([qc.invalidateQueries({queryKey:['hotel_rooms']}),qc.invalidateQueries({queryKey:['housekeeping_tasks']})]);
  toast.success(`${result.saved.length} rooms imported`);
  if(result.skipped.length){setError(result.skipped.map(r=>`${r.number}: ${r.reason}`).join('; '));setRows(rows.filter(r=>result.skipped.some(s=>s.number===r.number)));setSelected(new Set());}else{setRows([]);setOpen(false);}
 }catch(e){setError(e instanceof Error?e.message:'Import failed');}finally{setBusy(false);}}
 return <><Button variant="outline" onClick={()=>{setOpen(true);setConfirmed(false);setRows([]);setError('');}}><Upload/>Import vacant list</Button>
 <Dialog open={open} onOpenChange={v=>{if(!busy)setOpen(v);}}><DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-3xl"><DialogTitle>Import vacant rooms</DialogTitle><DialogDescription>Guest-free Vacant Room List · {rows.length?`${rows.length} rooms found`:'Photo import'}</DialogDescription>
 {!rows.length&&<><div className="flex items-center gap-3"><Checkbox id="guest-free" checked={confirmed} disabled={busy} onCheckedChange={v=>setConfirmed(v===true)}/><Label htmlFor="guest-free">This photo contains no guest names or guest details.</Label></div><input ref={file} type="file" accept="image/jpeg,image/png,image/webp,application/pdf,.pdf" className="hidden" onChange={e=>{const photo=e.target.files?.[0];if(photo)void scan(photo);e.target.value='';}}/><Button disabled={!confirmed||busy} onClick={()=>file.current?.click()}>{busy?<LoaderCircle className="animate-spin"/>:<ScanLine/>}{busy?'Reading photo…':'Choose photo or PDF'}</Button></>}
 {!!rows.length&&<><div className="space-y-2"><Label htmlFor="vacant-date">Report date</Label><Input id="vacant-date" type="date" value={date} disabled={busy} onChange={e=>setDate(e.target.value)}/>{date!==hotelToday()&&<p className="text-sm text-destructive">Only today’s report may update room statuses.</p>}</div><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b"><th className="p-2">Select</th><th className="p-2">Room</th><th className="p-2">Type</th><th className="p-2">Report status</th><th className="p-2">Result</th></tr></thead><tbody>{rows.map(r=>{const existing=rooms.find(room=>room.number===r.number),decision=importDecision(r,existing,{admin,inspect}),details=roomDetails(r.number,r.code);return <tr className="border-b" key={r.number}><td className="p-2"><Checkbox aria-label={`Import room ${r.number}`} disabled={!decision.allowed||busy} checked={selected.has(r.number)} onCheckedChange={v=>setSelected(prev=>{const next=new Set(prev);if(v===true)next.add(r.number);else next.delete(r.number);return next;})}/></td><td className="p-2 font-mono">{r.number}</td><td className="p-2">{r.code??'Unknown'}<span className="block text-xs text-muted-foreground">{details?.category??existing?.category??'Verify category'}</span></td><td className="p-2">{r.status}</td><td className="min-w-40 p-2 text-xs">{decision.reason||`${existing?'Update':'Add room'} · ${decision.status==='clean'?'Clean · Inspected':decision.status==='dirty'?'Free dirty':'Keep status'}`}</td></tr>})}</tbody></table></div><Button disabled={busy||!selected.size||date!==hotelToday()} onClick={()=>void apply()}>{busy?<LoaderCircle className="animate-spin"/>:<Upload/>}Import {selected.size} rooms</Button></>}
 {error&&<p role="alert" className="break-words text-sm text-destructive">{error}</p>}
 </DialogContent></Dialog></>;
}