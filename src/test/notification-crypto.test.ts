// @vitest-environment node
import { afterEach,describe,expect,it,vi } from 'vitest';
import { webcrypto } from 'node:crypto';
import { vapidKeys,encrypt,decrypt } from '@/lib/notifications/crypto.server';
import { buildPushPayload } from '@block65/webcrypto-web-push';
afterEach(()=>vi.unstubAllEnvs());
describe('Notification encryption',()=>{
 it('generates valid stable VAPID keys and an encrypted push payload',async()=>{
  vi.stubEnv('PUSH_KEY_SEED','local-test-seed-only');
  const vapid=vapidKeys();expect(vapidKeys().publicKey).toBe(vapid.publicKey);
  const pair=await webcrypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits']);
  const publicKey=await webcrypto.subtle.exportKey('raw',pair.publicKey);
  const payload=await buildPushPayload({data:{title:'Test'},options:{ttl:3600}},{endpoint:'https://fcm.googleapis.com/fcm/send/test',expirationTime:null,keys:{p256dh:Buffer.from(publicKey).toString('base64url'),auth:Buffer.alloc(16,1).toString('base64url')}},vapid);
  expect(payload.body).toBeTruthy();expect(JSON.stringify(payload.headers)).toContain('vapid');
 });
 it('encrypts credentials and rejects tampered ciphertext',()=>{
  vi.stubEnv('MAIL_SETTINGS_SECRET','local-test-mail-key-only');
  const value=encrypt('test-password');expect(value).not.toContain('test-password');expect(decrypt(value)).toBe('test-password');
  const corrupted=Buffer.from(value,'base64');corrupted[14]=(corrupted[14]??0)^1;expect(()=>decrypt(corrupted.toString('base64'))).toThrow();
 });
});