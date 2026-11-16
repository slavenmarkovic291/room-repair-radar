import { useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, MessageCircle, Send } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { supabase } from '@/integrations/supabase/client';
import { useContacts, useMessages, useMyId, type Contact } from '@/lib/messenger-data';
import { useDepartments } from '@/lib/data';
import { alpha, readable, solid, tone, HOUSE, type Tone } from '@/lib/dept-tone';

export function MessengerPanel() {
  const contacts = useContacts(), messages = useMessages(), me = useMyId(), qc = useQueryClient();
  const [activeId, setActiveId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const departments = useDepartments();
  /** Tone of a root department name (falls back to the house colour). */
  const contactTone = (department: string | null): Tone => {
    if (!department) return HOUSE;
    const key = department.toLowerCase();
    const root = departments.find((d) => !d.parent_id && d.name.toLowerCase() === key);
    return tone(root?.color || '#64748b');
  };

  const list = contacts.data ?? [];
  const active: Contact | null = list.find((c) => c.id === activeId) ?? null;
  const activeTone = active ? contactTone(active.department) : HOUSE;

  const thread = useMemo(() => {
    if (!activeId || !me.data) return [];
    return (messages.data ?? []).filter(
      (m) => (m.sender_id === me.data && m.recipient_id === activeId) || (m.sender_id === activeId && m.recipient_id === me.data),
    );
  }, [messages.data, activeId, me.data]);

  const unreadBy = useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of messages.data ?? []) {
      if (m.recipient_id === me.data && !m.read_at) counts.set(m.sender_id, (counts.get(m.sender_id) ?? 0) + 1);
    }
    return counts;
  }, [messages.data, me.data]);

  // Order contacts: conversations with unread first, then by latest activity, then name.
  const ordered = useMemo(() => {
    const latest = new Map<string, string>();
    for (const m of messages.data ?? []) {
      const other = m.sender_id === me.data ? m.recipient_id : m.sender_id;
      if ((latest.get(other) ?? '') < m.created_at) latest.set(other, m.created_at);
    }
    return [...list].sort((a, b) =>
      (unreadBy.get(b.id) ?? 0) - (unreadBy.get(a.id) ?? 0) ||
      (latest.get(b.id) ?? '').localeCompare(latest.get(a.id) ?? '') ||
      a.name.localeCompare(b.name),
    );
  }, [list, messages.data, me.data, unreadBy]);

  // Mark incoming messages of the open thread as read.
  useEffect(() => {
    if (!activeId || !me.data) return;
    const unread = (messages.data ?? []).filter((m) => m.sender_id === activeId && m.recipient_id === me.data && !m.read_at);
    if (!unread.length) return;
    void (async () => {
      await supabase.from('direct_messages').update({ read_at: new Date().toISOString() })
        .eq('sender_id', activeId).eq('recipient_id', me.data!).is('read_at', null);
      await qc.invalidateQueries({ queryKey: ['direct_messages'] });
    })();
  }, [activeId, messages.data, me.data, qc]);

  useEffect(() => { bottomRef.current?.scrollIntoView({ block: 'end' }); }, [thread.length, activeId]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!activeId || !draft.trim()) return;
    setBusy(true);
    try {
      const { error } = await supabase.from('direct_messages').insert({ recipient_id: activeId, body: draft.trim() });
      if (error) throw error;
      setDraft('');
      await qc.invalidateQueries({ queryKey: ['direct_messages'] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Message could not be sent');
    } finally { setBusy(false); }
  }

  if (contacts.error || messages.error) {
    return <p role="alert" className="py-8 text-destructive">Messages could not be loaded.</p>;
  }

  if (active) {
    return (
      <section className="flex h-[70dvh] flex-col py-4">
        <div className="flex items-center gap-3 border-b pb-3">
          <Button size="icon" variant="ghost" aria-label="Back to contacts" onClick={() => setActiveId(null)}><ArrowLeft /></Button>
          <div className="min-w-0">
            <h1 className="truncate font-display text-xl font-bold">{active.name}</h1>
            {active.department && <p className="text-xs" style={{ color: readable(activeTone.color) }}>{active.department}</p>}
          </div>
        </div>
        <div className="flex-1 space-y-2 overflow-y-auto py-3">
          {thread.map((m) => {
            const mine = m.sender_id === me.data;
            return (
              <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                <div className="max-w-[80%] rounded-2xl px-3 py-2 text-sm" style={mine
                  ? { background: activeTone.color, color: activeTone.fg }
                  : { background: alpha(activeTone.color, 0.14), color: 'inherit' }}>
                  <p className="whitespace-pre-wrap break-words">{m.body}</p>
                  <p className="mt-0.5 text-[10px] opacity-70">
                    {new Date(m.created_at).toLocaleString()}{mine && m.read_at ? ' · Read' : ''}
                  </p>
                </div>
              </div>
            );
          })}
          {!thread.length && <p className="py-10 text-center text-muted-foreground">No messages yet — say hello.</p>}
          <div ref={bottomRef} />
        </div>
        <form onSubmit={send} className="flex gap-2 border-t pt-3">
          <Input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={2000} placeholder={`Message ${active.name}…`} aria-label="Message text" className="min-h-11" />
          <Button type="submit" disabled={busy || !draft.trim()} className="tone-fill min-h-11" style={solid(activeTone)} aria-label="Send message"><Send /></Button>
        </form>
      </section>
    );
  }

  return (
    <section className="space-y-4 py-4">
      <h1 className="font-display text-2xl font-bold">Messenger</h1>
      {contacts.isPending ? <p className="py-8 text-muted-foreground">Loading contacts…</p> : (
        <div className="divide-y border-y">
          {ordered.map((c) => {
            const t = contactTone(c.department);
            const unread = unreadBy.get(c.id) ?? 0;
            return (
              <button key={c.id} type="button" onClick={() => setActiveId(c.id)}
                className="flex w-full items-center gap-3 py-3 text-left">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full font-semibold"
                  style={{ background: alpha(t.color, 0.16), color: readable(t.color) }}>
                  {c.name.slice(0, 1).toUpperCase()}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{c.name}</span>
                  {c.department && <span className="block truncate text-xs" style={{ color: readable(t.color) }}>{c.department}</span>}
                </span>
                {unread > 0 && (
                  <span className="flex size-6 items-center justify-center rounded-full text-xs font-bold"
                    style={{ background: t.color, color: t.fg }} aria-label={`${unread} unread messages`}>{unread}</span>
                )}
                <MessageCircle className="size-4 shrink-0 text-muted-foreground" />
              </button>
            );
          })}
          {!ordered.length && <p className="py-10 text-muted-foreground">No contacts available yet.</p>}
        </div>
      )}
    </section>
  );
}
