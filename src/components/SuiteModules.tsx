import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { BarChart3, BedDouble, Flame, Gauge, Bell, BellOff, BellRing, CalendarDays, MessageCircle, Package, Repeat2, Wrench, Tv } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useNavigate, useSearch, useParams } from '@tanstack/react-router';
import { TileMenu, MenuBack } from './TileMenu';
// Module content loads only after a tile is opened.
const RoomChecks = lazy(() => import('./RoomChecks').then(m => ({ default: m.RoomChecks })));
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
  const { module, supply } = useSearch({ strict: false });
  const { dept } = useParams({ strict: false });
  const navigate = useNavigate();
  const [perm, setPerm] = useState<string>('default');
  const [notifyBusy, setNotifyBusy] = useState(false);
  useEffect(() => {
    if (!notificationsSupported()) { setPerm('unsupported'); return; }
    void pushRegistered().then(on=>setPerm(on && Notification.permission === 'granted' ? 'granted' : Notification.permission === 'denied' ? 'denied' : 'default'));
  }, []);
  useEffect(() => {
    const open = (requested: string) => {
      if (TABS.some(t => t.value === requested)) {
        if (dept) void navigate({ to: '/$dept', params: { dept }, search: { module: requested } });
        else void navigate({ to: '/admin', search: { module: requested } });
        sessionStorage.removeItem('suite-open-module');
      }
    };
    const requested = sessionStorage.getItem('suite-open-module');
    if (requested) open(requested);
    const receive = (event: MessageEvent) => { if (event.data?.type === 'suite-notification') open(event.data.module); };
    navigator.serviceWorker?.addEventListener('message', receive);
    return () => navigator.serviceWorker?.removeEventListener('message', receive);
  }, [navigate, dept]);
  useMaintenanceAlerts();
  const manager = !!useInventoryManager().data?.manager;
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
  const visible = TABS.filter(t => t.value !== 'dashboard' || manager);
  const selected = visible.find(t => t.value === module);
  return <div>
    <div className="flex min-h-14 items-center justify-between gap-3 border-b py-2">
      {selected ? (selected.value === 'supply' && supply ? <span className="text-sm font-medium text-muted-foreground">Supply</span> : <MenuBack />) : <span className="text-sm font-medium text-muted-foreground">Main menu</span>}
      {perm !== 'unsupported' && <Button disabled={notifyBusy} className="size-12" size="icon" variant="ghost" aria-label="Device notifications" title={perm === 'granted' ? 'Disable device notifications' : perm === 'denied' ? 'Notifications blocked' : 'Turn on notifications'} onClick={askPermission}>{perm === 'granted' ? <BellRing /> : perm === 'denied' ? <BellOff /> : <Bell />}</Button>}
    </div>
    {!selected ? <TileMenu title="Main menu" tiles={visible} /> : <Suspense fallback={<Wait />}>
      {selected.value === 'rooms' && <RoomChecks />}
      {selected.value === 'assets' && <RoomAssetsPanel />}
      {selected.value === 'recurring' && <RecurringPanel />}
      {selected.value === 'schedule' && children}
      {selected.value === 'maintenance' && <MaintenancePanel />}
      {selected.value === 'supply' && <SupplyPanel />}
      {selected.value === 'safety' && <SafetyPanel />}
      {selected.value === 'meters' && <MetersPanel />}
      {selected.value === 'dashboard' && <DashboardPanel />}
      {selected.value === 'feed' && <TeamFeed />}
    </Suspense>}
  </div>;
}
