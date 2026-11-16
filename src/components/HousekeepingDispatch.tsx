import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck, ClipboardCheck, Droplets, Plus, Send, Shirt, Volume2, VolumeX } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { supabase } from '@/integrations/supabase/client';
import { dispatchSchema, DISPATCH_TARGETS, DISPATCH_TEMPLATES, type DispatchTarget } from '@/lib/housekeeping-dispatch';
import { useDispatchAccess, useDispatchCalls } from '@/lib/housekeeping-dispatch-data';
import { CARTS } from '@/lib/housekeeping';
import { pill, solid, useDeptTone, type Tone } from '@/lib/dept-tone';
const icons = { supervisor: ClipboardCheck, supply: Droplets, laundry: Shirt };
export function HousekeepingDispatch({sound,setSound}:{sound:boolean;setSound:(value:boolean)=>void}) {
  const access=useDispatchAccess(),calls=useDispatchCalls(),qc=useQueryClient(),tone=useDeptTone('Housekeeping'),supplyTone=useDeptTone('Supply'),laundryTone=useDeptTone('Laundry');
  const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[status,setStatus]=useState('open'),[filter,setFilter]=useState('all');
  const [location,setLocation]=useState(''),[title,setTitle]=useState(''),[note,setNote]=useState(''),[target,setTarget]=useState<DispatchTarget>('supervisor'),[urgent,setUrgent]=useState(false);
  const tones: Record<DispatchTarget, Tone> = { supervisor: tone, supply: supplyTone, laundry: laundryTone };
  async function submit(e:React.FormEvent) {
    e.preventDefault();setBusy(true);
    try {
      const data=dispatchSchema.parse({location,title,note,target,urgent});
      const {error}=await supabase.from('housekeeping_calls').insert(data);if(error)throw error;
      await qc.invalidateQueries({queryKey:['housekeeping_calls']});setOpen(false);setTitle('');setNote('');setTarget('supervisor');setUrgent(false);toast.success('Call sent');
    }catch(e){toast.error(e instanceof Error?e.message:'Call could not be sent');}finally{setBusy(false);}
  }
  async function complete(id:string) {
    setBusy(true);
    try{const {data,error}=await supabase.from('housekeeping_calls').update({status:'done'}).eq('id',id).eq('status','open').select('id');if(error)throw error;if(!data?.length)throw new Error('This call is already completed or access has changed');await qc.invalidateQueries({queryKey:['housekeeping_calls']});}
    catch(e){toast.error(e instanceof Error?e.message:'Could not complete call');}finally{setBusy(false);}
  }
  const list=(calls.data??[]).filter(c=>c.status===status&&(filter==='all'||c.target===filter)).sort((a,b)=>Number(b.urgent)-Number(a.urgent)||a.created_at.localeCompare(b.created_at));
  return <section className="space-y-5 py-4">
    <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="font-display text-2xl font-bold">Runner & Dispatch</h1><div className="flex gap-2"><Button size="icon" variant="outline" aria-label={sound?'Mute call alerts':'Enable call sound'} title={sound?'Mute call alerts':'Enable call sound'} onClick={()=>setSound(!sound)}>{sound?<Volume2/>:<VolumeX/>}</Button>{access.data?.create&&<Button onClick={()=>setOpen(true)} className="tone-fill" style={solid(tone)}><Plus/>New call</Button>}</div></div>
    <div className="flex flex-wrap items-center gap-3"><Tabs value={status} onValueChange={setStatus}><TabsList><TabsTrigger value="open">Open · {(calls.data??[]).filter(c=>c.status==='open').length}</TabsTrigger><TabsTrigger value="done">Done</TabsTrigger></TabsList></Tabs><Select value={filter} onValueChange={setFilter}><SelectTrigger className="w-48" aria-label="Filter recipient"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="all">All recipients</SelectItem>{Object.entries(DISPATCH_TARGETS).map(([key,label])=><SelectItem key={key} value={key}>{label}</SelectItem>)}</SelectContent></Select></div>
    {(calls.error||access.error)&&<p role="alert" className="text-destructive">Calls could not be loaded.</p>}
    {calls.isPending?<p className="py-8 text-muted-foreground">Loading calls…</p>:<div className="divide-y border-y">{list.map(c=>{
      const recipient=c.target as DispatchTarget,Icon=icons[recipient]??Bell;
      return <article key={c.id} className="flex flex-wrap items-start gap-3 py-4"><div className="rounded-md bg-muted p-2"><Icon className="size-5"/></div><div className="min-w-0 flex-1 basis-48 space-y-1"><div className="flex flex-wrap items-center gap-2"><span className="font-mono text-sm font-semibold">{c.location}</span>{c.urgent&&<span className="text-xs font-semibold text-hours-warn-foreground">Urgent</span>}<span className={c.status==='done'?'text-xs text-hours-ok-foreground':'text-xs text-muted-foreground'}>{c.status==='done'?'Done':'Open'}</span></div><h2 className="break-words font-semibold">{c.title}</h2>{c.note&&<p className="whitespace-pre-wrap break-words text-sm">{c.note}</p>}<p className="text-xs text-muted-foreground">To {DISPATCH_TARGETS[recipient]} · {c.reporter_name} · {new Date(c.created_at).toLocaleString()}</p>{c.completed_at&&<p className="text-xs text-hours-ok-foreground">Completed by {c.completer_name} · {new Date(c.completed_at).toLocaleString()}</p>}</div>{c.status==='open'&&(access.data?.supervisor||access.data?.receive[recipient])&&<Button variant="outline" size="sm" disabled={busy} onClick={()=>complete(c.id)}><CheckCheck/>Mark completed</Button>}</article>;
    })}{!list.length&&<div className="flex items-center gap-2 py-10 text-muted-foreground"><Bell className="size-5"/>No {status} calls</div>}</div>}
    <Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl"><DialogHeader><DialogTitle>New housekeeping call</DialogTitle></DialogHeader><form onSubmit={submit} className="space-y-4">
      <div className="space-y-2"><Label htmlFor="call-location">Room / Floor / Cart</Label><Input id="call-location" required maxLength={160} value={location} onChange={e=>setLocation(e.target.value)} list="dispatch-locations"/><datalist id="dispatch-locations">{CARTS.map(c=><option key={c.id} value={`${c.label} · ${c.id}`}/>)}</datalist></div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">{DISPATCH_TEMPLATES.map(t=>{const Icon=icons[t.target];return <Button key={t.title} type="button" className="tone-pill h-auto min-h-10 justify-start whitespace-normal text-left" style={pill(tones[t.target],title===t.title)} onClick={()=>{setTitle(t.title);setTarget(t.target);}}><Icon className="shrink-0"/>{t.title}</Button>;})}</div>
      <div className="space-y-2"><Label htmlFor="call-title">Request</Label><Input id="call-title" required maxLength={160} value={title} onChange={e=>setTitle(e.target.value)}/></div>
      <div className="space-y-2"><Label>Send to</Label><Select value={target} onValueChange={v=>setTarget(v as DispatchTarget)}><SelectTrigger aria-label="Call recipient"><SelectValue/></SelectTrigger><SelectContent>{Object.entries(DISPATCH_TARGETS).map(([key,label])=><SelectItem key={key} value={key}>{label}</SelectItem>)}</SelectContent></Select></div>
      <div className="space-y-2"><Label htmlFor="call-note">Note (optional)</Label><Textarea id="call-note" maxLength={2000} value={note} onChange={e=>setNote(e.target.value)}/></div>
      <Label className="flex items-center gap-2"><Switch checked={urgent} onCheckedChange={setUrgent}/>Urgent</Label>
      <Button className="tone-fill w-full" disabled={busy} type="submit" style={solid(tone)}><Send/>Send call</Button>
    </form></DialogContent></Dialog>
  </section>;
}