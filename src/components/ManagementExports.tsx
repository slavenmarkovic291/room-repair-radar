import { useState } from 'react';
import { Download, FileSpreadsheet, FileText, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { REPORT_OPTIONS, loadReports } from '@/lib/management-reports';
import { generateReportFile, deliverReport } from '@/lib/report-files';
import { Button } from './ui/button';
import { Checkbox } from './ui/checkbox';
export function ManagementExports() {
  const [selected, setSelected] = useState<string[]>(['consumables']), [format, setFormat] = useState<'pdf' | 'xlsx'>('pdf'), [busy, setBusy] = useState(false), [ready, setReady] = useState<{ blob: Blob; filename: string; count: number } | null>(null);
  const reset = () => setReady(null);
  async function prepare() {
    setBusy(true); setReady(null);
    try { const reports = await loadReports(selected); const blob = await generateReportFile(reports, format); setReady({ blob, filename: `Room_Repair_Radar_${new Date().toISOString().slice(0, 10)}.${format}`, count: reports.reduce((n, r) => n + r.rows.length, 0) }); }
    catch (e) { toast.error(e instanceof Error ? e.message : 'Export could not be prepared. Check your connection and retry.'); }
    finally { setBusy(false); }
  }
  return <section className="space-y-3 border-y py-4">
    <h2 className="text-lg font-semibold">Export reports</h2>
    <div className="flex flex-wrap items-center gap-2"><Button size="sm" variant="neutral" disabled={busy} onClick={() => { setSelected(REPORT_OPTIONS.map(r => r.id)); reset(); }}>Select all</Button><Button size="sm" variant="neutral" disabled={busy} onClick={() => { setSelected([]); reset(); }}>Clear</Button><span className="text-sm text-muted-foreground">{selected.length} selected</span></div>
    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{REPORT_OPTIONS.map(r => <label key={r.id} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md border px-3 py-2 text-sm"><Checkbox disabled={busy} checked={selected.includes(r.id)} onCheckedChange={v => { setSelected(prev => v === true ? [...prev, r.id] : prev.filter(id => id !== r.id)); reset(); }} /><span>{r.title}</span></label>)}</div>
    <div className="flex flex-wrap items-center gap-2"><Button disabled={busy} aria-pressed={format === 'pdf'} variant={format === 'pdf' ? 'default' : 'neutral'} onClick={() => { setFormat('pdf'); reset(); }}><FileText />PDF</Button><Button disabled={busy} aria-pressed={format === 'xlsx'} variant={format === 'xlsx' ? 'success' : 'neutral'} onClick={() => { setFormat('xlsx'); reset(); }}><FileSpreadsheet />Excel</Button><Button disabled={busy || !selected.length} onClick={prepare}>{busy ? <Loader2 className="animate-spin" /> : <Download />}{busy ? 'Preparing…' : 'Prepare export'}</Button>{ready && <Button variant="success" onClick={() => { void deliverReport(ready.blob, ready.filename).catch(() => toast.error('Download failed')); }}><Download />Download {format === 'pdf' ? 'PDF' : 'Excel'} ({ready.count} records)</Button>}</div>
  </section>;
}