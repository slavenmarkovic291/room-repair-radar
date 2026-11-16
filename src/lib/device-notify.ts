import { pushKey, registerPush, removePush } from './notifications.functions';
import { registerSuiteWorker } from './pwa';
let registered = false;
export async function pushRegistered() {
  if (!('serviceWorker' in navigator)) return false;
  const reg = await navigator.serviceWorker.getRegistration('/');
  registered = !!(await reg?.pushManager.getSubscription());
  return registered;
}
export async function disableNotifications() {
  const reg = await navigator.serviceWorker.getRegistration('/');
  const sub = await reg?.pushManager.getSubscription();
  if (sub) { await removePush({data:{endpoint:sub.endpoint}}); await sub.unsubscribe(); }
  registered = false;
}
export function notificationsSupported() {
  return typeof window !== 'undefined' && 'Notification' in window;
}
export async function enableNotifications() {
  if (!notificationsSupported() || !('serviceWorker' in navigator) || !('PushManager' in window)) return 'unsupported' as const;
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission;
  const {publicKey} = await pushKey();
  const reg = await registerSuiteWorker(true);
  if (!reg) return 'unsupported' as const;
  await navigator.serviceWorker.ready;
  const raw = atob(publicKey.replace(/-/g,'+').replace(/_/g,'/'));
  const key = Uint8Array.from(raw,c=>c.charCodeAt(0));
  const sub = await reg.pushManager.getSubscription() ?? await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
  const json = sub.toJSON();
  await registerPush({data:{endpoint:sub.endpoint,keys:{p256dh:json.keys?.['p256dh']??'',auth:json.keys?.['auth']??''}}});
  registered = true;
  return 'granted' as const;
}
let audioCtx: AudioContext | undefined;
/** Short two-tone alert; unlocked on the first tap anywhere in the app. */
export function playAlertSound() {
  try {
    audioCtx ??= new AudioContext();
    if (audioCtx.state === 'suspended') void audioCtx.resume();
    const t = audioCtx.currentTime;
    ([[880, 0], [660, 0.18]] as [number, number][]).forEach(([f, d]) => {
      const o = audioCtx!.createOscillator(), g = audioCtx!.createGain();
      o.frequency.value = f; g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(0.25, t + d + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.16);
      o.connect(g); g.connect(audioCtx!.destination); o.start(t + d); o.stop(t + d + 0.17);
    });
    navigator.vibrate?.([200, 100, 200]);
  } catch { /* Audio unavailable until user interaction. */ }
}
if (typeof window !== 'undefined') {
  const unlock = () => { try { audioCtx ??= new AudioContext(); void audioCtx.resume(); } catch { /* ignore */ } };
  window.addEventListener('pointerdown', unlock, { once: true });
  // Re-register silently on every app start so devices stay subscribed after the app is closed.
  if ('serviceWorker' in navigator && 'Notification' in window && Notification.permission === 'granted') {
    setTimeout(() => { void enableNotifications().catch(() => undefined); }, 3000);
  }
}
export async function notifyDevice(title: string, body: string, tag?: string) {
  playAlertSound();
  if (registered) return; // The server owns system alerts for subscribed devices.
  if (!notificationsSupported() || Notification.permission !== 'granted') return;
  const options: NotificationOptions & { vibrate?: number[] } = { body, ...(tag ? { tag } : {}), icon: '/pwa-192x192.png', badge: '/pwa-192x192.png', vibrate: [200, 100, 200], silent: false } as NotificationOptions & { vibrate?: number[] };
  try {
    const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : undefined;
    if (reg) { await reg.showNotification(title, options); return; }
    new Notification(title, options);
  } catch { /* Some mobile browsers only allow notifications from a service worker. */ }
}
