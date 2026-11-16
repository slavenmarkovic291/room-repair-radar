import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Send } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { supabase } from '@/integrations/supabase/client';
import { cacheGet, cacheSet } from '@/lib/offline-store';
import { pill, useDeptTone } from '@/lib/dept-tone';

type Post = { id: string; body: string; author_id: string; author_name: string; created_at: string };
export function TeamFeed() {
  const qc = useQueryClient(), tone = useDeptTone('Maintenance');
  const [me, setMe] = useState<string>(), [draft, setDraft] = useState(''), [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const feed = useQuery({ queryKey: ['team_feed'], queryFn: async () => { const { data, error } = await supabase.from('team_feed').select('*').order('created_at', { ascending: false }).limit(300); if (error) throw error; cacheSet('feed', data); return data as Post[]; }, initialData: () => cacheGet<Post[]>('feed'), networkMode: 'always', retry: false });
  useEffect(() => {
    void supabase.auth.getUser().then(({ data }) => setMe(data.user?.id));
    const ch = supabase.channel('team-feed').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'team_feed' }, () => qc.invalidateQueries({ queryKey: ['team_feed'] })).subscribe();
    return () => { void supabase.removeChannel(ch); };
  }, [qc]);
  const posts = [...(feed.data ?? [])].reverse();
  useEffect(() => { end.current?.scrollIntoView(); }, [posts.length]);
  async function send() {
    if (!draft.trim()) return; setBusy(true);
    try { const { error } = await supabase.from('team_feed').insert({ body: draft }); if (error) throw error; setDraft(''); await qc.invalidateQueries({ queryKey: ['team_feed'] }); }
    catch { toast.error(navigator.onLine ? 'Message could not be sent' : 'You are offline — message not sent'); } finally { setBusy(false); }
  }
  return <section className="flex h-[calc(100vh-11rem)] flex-col py-4">
    <h1 className="font-display text-2xl font-bold">Team feed</h1>
    <div className="mt-3 flex-1 space-y-3 overflow-y-auto border-y py-3">
      {!posts.length && <p className="py-10 text-center text-muted-foreground">No messages yet. Say hello to the team.</p>}
      {posts.map(p => { const mine = p.author_id === me; return <div key={p.id} className={`max-w-[85%] rounded-lg px-3 py-2 ${mine ? 'ml-auto bg-primary text-primary-foreground' : 'bg-muted'}`}>
        {!mine && <div className="text-xs font-semibold">{p.author_name}</div>}
        <div className="whitespace-pre-wrap break-words">{p.body}</div>
        <div className="mt-1 text-[11px] opacity-70">{new Date(p.created_at).toLocaleString('en-GB', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</div>
      </div>; })}
      <div ref={end} />
    </div>
    <form className="mt-3 flex gap-2" onSubmit={e => { e.preventDefault(); void send(); }}>
      <Input aria-label="Message" placeholder="Message to the team" value={draft} maxLength={2000} onChange={e => setDraft(e.target.value)} />
      <Button type="submit" disabled={busy || !draft.trim()} className="tone-pill" style={pill(tone, true)} aria-label="Send"><Send /></Button>
    </form>
  </section>;
}
