import { useState, type FormEvent } from 'react';
import { KeyRound } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { changeOwnPassword } from '@/lib/change-own-password';

export function ChangeOwnPassword({ header = false }: { header?: boolean }) {
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  function toggle(value: boolean) {
    if (busy) return;
    setOpen(value);
    setCurrent(''); setPassword(''); setConfirmation(''); setError('');
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError('');
    try {
      await changeOwnPassword(current, password, confirmation);
      setOpen(false); setCurrent(''); setPassword(''); setConfirmation('');
      toast.success('Password changed');
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not change password'); }
    finally { setBusy(false); }
  }
  return <>
    <Button size="icon" variant={header ? 'secondary' : 'ghost'} onClick={() => toggle(true)} aria-label="Change my password" title="Change my password"><KeyRound /></Button>
    <Dialog open={open} onOpenChange={toggle}>
      <DialogContent className="max-w-[calc(100%-2rem)] sm:max-w-md" onEscapeKeyDown={e => { if (busy) e.preventDefault(); }} onPointerDownOutside={e => { if (busy) e.preventDefault(); }}>
        <DialogTitle>Change my password</DialogTitle>
        <DialogDescription>Your account password</DialogDescription>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5"><Label htmlFor="own-current-password">Current password</Label><Input id="own-current-password" type="password" autoComplete="current-password" required disabled={busy} value={current} onChange={e => setCurrent(e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="own-new-password">New password</Label><Input id="own-new-password" type="password" autoComplete="new-password" minLength={8} required disabled={busy} value={password} onChange={e => setPassword(e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="own-confirm-password">Confirm new password</Label><Input id="own-confirm-password" type="password" autoComplete="new-password" minLength={8} required disabled={busy} value={confirmation} onChange={e => setConfirmation(e.target.value)} /></div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={busy} onClick={() => toggle(false)}>Cancel</Button><Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save password'}</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  </>;
}