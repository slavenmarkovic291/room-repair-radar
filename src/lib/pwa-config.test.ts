import { describe, expect, it, vi } from 'vitest';
import type { VitePWAOptions } from 'vite-plugin-pwa';

const captured = vi.hoisted(() => ({ options: {} as Partial<VitePWAOptions> }));
vi.mock('@lovable.dev/vite-tanstack-config', () => ({ defineConfig: (config: unknown) => config }));
vi.mock('vite-plugin-pwa', () => ({ VitePWA: (options: Partial<VitePWAOptions>) => { captured.options = options; return []; } }));
import '../../vite.config';

describe('offline caching boundaries', () => {
  it('uses generated SW with preserved messaging and no automatic preview registration', () => {
    expect(captured.options.strategies).toBe('generateSW');
    expect(captured.options.injectRegister).toBe(null);
    expect(captured.options.devOptions?.enabled).toBe(false);
    expect(captured.options.workbox?.importScripts).toEqual(['/messaging-sw.js']);
    expect(captured.options.workbox?.clientsClaim).toBe(true);
    expect(captured.options.workbox?.skipWaiting).toBe(true);
  });
  it('uses network-first HTML while excluding APIs and OAuth', () => {
    const navigation = captured.options.workbox?.runtimeCaching?.[0];
    expect(navigation?.handler).toBe('NetworkFirst');
    const match = navigation?.urlPattern;
    if (typeof match !== 'function') throw new Error('Expected navigation predicate');
    const event = {} as Parameters<typeof match>[0]['event'];
    for (const path of ['/api/public/notifications', '/~oauth', '/~oauth/callback', '/_server/rpc', '/__server', '/auth?_serverFn=private']) {
      expect(match({ request: { mode: 'navigate' } as Request, url: new URL(path, 'https://hotel.example.com'), sameOrigin: true, event })).toBe(false);
    }
    expect(match({ request: { mode: 'navigate' } as Request, url: new URL('https://hotel.example.com/maintenance'), sameOrigin: true, event })).toBe(true);
    expect(captured.options.workbox?.navigateFallback).toBe(null);
    expect(navigation?.options?.precacheFallback?.fallbackURL).toBe('/auth?offline-shell=1');
  });
});