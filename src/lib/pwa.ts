import { offlineWorkerAllowed } from './pwa-policy';

let pending: Promise<ServiceWorkerRegistration | undefined> | undefined;

/** The sole registrar for both the offline worker and preview's messaging-only worker. */
export async function registerSuiteWorker(messaging = false): Promise<ServiceWorkerRegistration | undefined> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  const allowed = offlineWorkerAllowed(import.meta.env.PROD, window.location.hostname, window.self !== window.top, window.location.search);
  if (!allowed) {
    const registrations = await navigator.serviceWorker.getRegistrations();
    await Promise.all(registrations.filter(registration =>
      [registration.active, registration.waiting, registration.installing].some(worker => worker && new URL(worker.scriptURL).pathname === '/sw.js')
    ).map(registration => registration.unregister()));
    // Messaging workers have no fetch interception and remain available in previews.
    return messaging ? navigator.serviceWorker.register('/messaging-sw.js', { scope: '/', updateViaCache: 'none' }) : undefined;
  }
  if (!pending) {
    pending = navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }).catch(error => {
      pending = undefined;
      throw error;
    });
  }
  return pending;
}