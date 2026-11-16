import { describe, expect, it } from 'vitest';
import { offlineWorkerAllowed } from './pwa-policy';

describe('offline worker safety', () => {
  it('allows published app and custom domains', () => {
    expect(offlineWorkerAllowed(true, 'dynamic-schedule-plan.lovable.app', false, '')).toBe(true);
    expect(offlineWorkerAllowed(true, 'preview-v2--shop.example.com', false, '')).toBe(true);
  });
  it('never caches development or framed previews', () => {
    expect(offlineWorkerAllowed(false, 'localhost', false, '')).toBe(false);
    expect(offlineWorkerAllowed(true, 'hotel.example.com', true, '')).toBe(false);
  });
  it('rejects main, draft and workspace previews', () => {
    for (const host of ['id-preview--hotel.lovable.app', 'preview-v2--hotel.gpt-eng.com', 'project--hotel-dev.gptengineer.run', 'HOTEL.LOVABLEPROJECT.COM', 'beta.lovable.dev', 'hotel.lovableproject-dev.com']) {
      expect(offlineWorkerAllowed(true, host, false, '')).toBe(false);
    }
  });
  it('supports the explicit offline-cache kill switch', () => {
    expect(offlineWorkerAllowed(true, 'hotel.example.com', false, '?sw=off')).toBe(false);
  });
});