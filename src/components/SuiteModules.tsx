import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { BarChart3, BedDouble, Flame, Gauge, Bell, BellOff, BellRing, CalendarDays, MessageCircle, Package, PanelBottom, PanelTop, Repeat2, Wrench, Tv } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { RoomChecks } from './RoomChecks';
// Rooms is the start tab; other modules load only when opened.
const TeamFeed = lazy(() => import('./TeamFeed').then(m => ({ default: m.TeamFeed })));
const MaintenancePanel = lazy(() => import('./MaintenancePanel').then(m => ({ default: m.MaintenancePanel })));
const SupplyPanel = lazy(() => import('./SupplyPanel').then(m => ({ default: m.SupplyPanel })));
const SafetyPanel = lazy(() => import('./SafetyPanel').then(m => ({ default: m.SafetyPanel })));
const MetersPanel = lazy(() => import('./MetersPanel').then(m => ({ default: m.MetersPanel })));
const DashboardPanel = lazy(() => import('./DashboardPanel').then(m => ({ default: m.DashboardPanel })));
const RoomAssetsPanel = lazy(() => import('./RoomAssetsPanel').then(m => ({ default: m.RoomAssetsPanel })));
const RecurringPanel = lazy(() => import('./RecurringPanel').then(m => ({ default: m.RecurringPanel })));
import { useInventoryManager } from '@/lib/inventory-data';
const Wait = () => <p className="py-8 text-muted-foreground">Loading…</p>;
import { useMaintenanceAlerts } from '@/lib/maintenance-alerts';
import { enableNotifications, disableNotifications, pushRegistered, notificationsSupported } from '@/lib/device-notify';
import { ACTION, HOUSE, pill, type Tone } from '@/lib/dept-tone';

const TABS = [
  { value: 'rooms', label: 'Rooms', icon: BedDouble },
  { value: 'assets', label: 'Room equipment', icon: Tv },
  { value: 'recurring', label: 'Recurring', icon: Repeat2 },
  { value: 'maintenance', label: 'Repairs', icon: Wrench },
  { value: 'supply', label: 'Supply', icon: Package },
  { value: 'safety', label: 'Safety', icon: Flame },
  { value: 'meters', label: 'Meters', icon: Gauge },
  { value: 'dashboard', label: 'Dashboard', icon: BarChart3 },
  { value: 'feed', label: 'Team feed', icon: MessageCircle },
  { value: 'schedule', label: 'Staff', icon: CalendarDays },
] as const;

export function SuiteModules({ children }: { admin?: boolean; children: ReactNode }) {
  const [tab, setTab] = useState('rooms'), [bottom, setBottom] = useState(false);
  const [perm, setPerm] = useState<string>('default');
  const [notifyBusy, setNotifyBusy] = useState(false);
  useEffect(() => {
    if (!notificationsSupported()) { setPerm('unsupported'); return; }
    void pushRegistered().then(on=>setPerm(on && Notification.permission === 'granted' ? 'granted' : Notification.permission === 'denied' ? 'denied' : 'default'));
    const open = (module: string) => { if (TABS.some(t=>t.value===module)) { setTab(module); sessionStorage.removeItem('suite-open-module'); } };
    const requested = new URLSearchParams(location.search).get('module') ?? sessionStorage.getItem('suite-open-module');
    if (requested) open(requested);
    const receive = (event: MessageEvent) => { if (event.data?.type === 'suite-notification') open(event.data.module); };
    navigator.serviceWorker?.addEventListener('message',receive);
    return ()=>navigator.serviceWorker?.removeEventListener('message',receive);
  }, []);
  const maintenanceNew = useMaintenanceAlerts();
  const manager = !!useInventoryManager().data?.manager;
  const badges: Record<string, number> = { maintenance: maintenanceNew };
  async function askPermission() {
    setNotifyBusy(true);
    try {
    if (perm === 'granted') { await disableNotifications(); setPerm('default'); toast.success('Notifications disabled for this device'); return; }
    const result = await enableNotifications();
    setPerm(result);
    if (result === 'granted') { toast.success('Push notifications enabled for this device'); }
    else if (result === 'denied') toast.error('Notifications are blocked. Allow them in your browser or app settings.');
    else if (result === 'unsupported') toast.error('This browser does not support notifications.');
    } catch { toast.error('Device registration failed. Open the published app and try again.'); }
    finally { setNotifyBusy(false); }
  }
  const tones: Record<string, Tone> = {
    rooms: ACTION.primary,
    assets: ACTION.primary,
    recurring: ACTION.primary,
    schedule: HOUSE,
    maintenance: ACTION.primary,
    supply: ACTION.primary,
    safety: ACTION.primary,
    meters: ACTION.primary,
    dashboard: ACTION.primary,
    feed: HOUSE,
  };
  return <Tabs value={tab} onValueChange={setTab} className={bottom ? 'pb-40' : ''}>
    <div className={`flex items-start gap-2 ${bottom ? 'fixed inset-x-0 bottom-0 z-40 border-t bg-background p-3' : 'border-b pb-3'}`}>
      <TabsList className="flex h-auto min-w-0 flex-1 flex-wrap justify-start gap-1.5 rounded-none bg-transparent p-0 pt-2 sm:max-w-5xl">
        {TABS.filter(t => t.value !== 'dashboard' || manager).map(({ value, label, icon: Icon }) => {
          const count = badges[value] ?? 0;
          return <TabsTrigger key={value} value={value} style={pill(tones[value] ?? HOUSE, tab === value)} className={`tone-pill relative min-h-11 shrink-0 rounded-lg px-3 py-2 text-sm ${count ? 'alert-ring' : ''}`}>
            <Icon className="size-4" /><span>{label}</span>
            {count > 0 && <span aria-label={`${count} new`} className="alert-badge absolute -right-1.5 -top-2 min-w-5 rounded-full px-1.5 text-center text-xs font-bold leading-5">{count > 99 ? '99+' : count}</span>}
          </TabsTrigger>;
        })}
      </TabsList>
      {perm !== 'unsupported' && <Button disabled={notifyBusy} size="icon" variant="ghost" aria-label="Device notifications" title={perm === 'granted' ? 'Disable device notifications' : perm === 'denied' ? 'Notifications blocked' : 'Turn on notifications'} onClick={askPermission}>{perm === 'granted' ? <BellRing /> : perm === 'denied' ? <BellOff /> : <Bell className="animate-pulse" />}</Button>}
      <Button size="icon" variant="ghost" aria-label={bottom ? 'Move navigation to top' : 'Move navigation to bottom'} title={bottom ? 'Move navigation to top' : 'Move navigation to bottom'} onClick={() => setBottom(!bottom)}>{bottom ? <PanelTop /> : <PanelBottom />}</Button>
    </div>
    <TabsContent value="rooms"><RoomChecks /></TabsContent>
    <TabsContent value="assets"><Suspense fallback={<Wait />}><RoomAssetsPanel /></Suspense></TabsContent>
    <TabsContent value="recurring"><Suspense fallback={<Wait />}><RecurringPanel /></Suspense></TabsContent>
    <TabsContent value="schedule">{children}</TabsContent>
    <TabsContent value="maintenance"><Suspense fallback={<Wait />}><MaintenancePanel /></Suspense></TabsContent>
    <TabsContent value="supply"><Suspense fallback={<Wait />}><SupplyPanel /></Suspense></TabsContent>
    <TabsContent value="safety"><Suspense fallback={<Wait />}><SafetyPanel /></Suspense></TabsContent>
    <TabsContent value="meters"><Suspense fallback={<Wait />}><MetersPanel /></Suspense></TabsContent>
    {manager && <TabsContent value="dashboard"><Suspense fallback={<Wait />}><DashboardPanel /></Suspense></TabsContent>}
    <TabsContent value="feed"><Suspense fallback={<Wait />}><TeamFeed /></Suspense></TabsContent>
  </Tabs>;
}
