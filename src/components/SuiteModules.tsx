import { useEffect, useState, type ReactNode } from 'react';
import { BedDouble, Bell, BellOff, BellRing, Brush, CalendarDays, MessageCircle, Package, PanelBottom, PanelTop, Wrench } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { RoomStatus } from './RoomStatus';
import { HousekeepingPanel } from './HousekeepingPanel';
import { MaintenancePanel } from './MaintenancePanel';
import { SupplyPanel } from './SupplyPanel';
import { MessengerPanel } from './MessengerPanel';
import { useDispatchAlerts } from '@/lib/housekeeping-dispatch-data';
import { useMessageAlerts } from '@/lib/messenger-data';
import { useMaintenanceAlerts } from '@/lib/maintenance-alerts';
import { enableNotifications, disableNotifications, pushRegistered, notificationsSupported } from '@/lib/device-notify';
import { HOUSE, pill, useDeptTone, type Tone } from '@/lib/dept-tone';

const TABS = [
  { value: 'rooms', label: 'Rooms', icon: BedDouble },
  { value: 'schedule', label: 'Schedule', icon: CalendarDays },
  { value: 'housekeeping', label: 'Housekeeping', icon: Brush },
  { value: 'maintenance', label: 'Maintenance', icon: Wrench },
  { value: 'supply', label: 'Supply', icon: Package },
  { value: 'messenger', label: 'Messenger', icon: MessageCircle },
] as const;

export function SuiteModules({ admin = false, children }: { admin?: boolean; children: ReactNode }) {
  const [tab, setTab] = useState('rooms'), [bottom, setBottom] = useState(false), [sound, setSound] = useState(false);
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
  const dispatchOpen = useDispatchAlerts(sound);
  const unread = useMessageAlerts(tab !== 'messenger');
  const maintenanceNew = useMaintenanceAlerts();
  const badges: Record<string, number> = { housekeeping: dispatchOpen, maintenance: maintenanceNew, messenger: unread };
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
    rooms: useDeptTone('Front desk'),
    schedule: HOUSE,
    housekeeping: useDeptTone('Housekeeping'),
    maintenance: useDeptTone('Maintenance'),
    supply: useDeptTone('Supply'),
    messenger: HOUSE,
  };
  return <Tabs value={tab} onValueChange={setTab} className={bottom ? 'pb-40' : ''}>
    <div className={`flex items-center gap-2 ${bottom ? 'fixed inset-x-0 bottom-0 z-40 border-t bg-background p-3' : 'border-b pb-3'}`}>
      <TabsList className="flex h-auto min-w-0 flex-1 flex-nowrap gap-1.5 overflow-x-auto rounded-none bg-transparent p-0 pt-2 sm:max-w-5xl">
        {TABS.map(({ value, label, icon: Icon }) => {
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
    <TabsContent value="rooms"><RoomStatus admin={admin} /></TabsContent>
    <TabsContent value="schedule">{children}</TabsContent>
    <TabsContent value="housekeeping"><HousekeepingPanel sound={sound} setSound={setSound} /></TabsContent>
    <TabsContent value="maintenance"><MaintenancePanel /></TabsContent>
    <TabsContent value="supply"><SupplyPanel /></TabsContent>
    <TabsContent value="messenger"><MessengerPanel /></TabsContent>
  </Tabs>;
}
