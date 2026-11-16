import { createHash, createECDH, createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
export function vapidKeys() {
 const seed=process.env['PUSH_KEY_SEED']; if(!seed)throw new Error('Push configuration unavailable');
 const ecdh=createECDH('prime256v1');ecdh.setPrivateKey(createHash('sha256').update(seed).digest());
 return {privateKey:ecdh.getPrivateKey().toString('base64url'),publicKey:ecdh.getPublicKey().toString('base64url'),subject:'https://dynamic-schedule-plan.lovable.app'};
}
function key(){const s=process.env['MAIL_SETTINGS_SECRET'];if(!s)throw new Error('Mail configuration unavailable');return createHash('sha256').update(s).digest();}
export function encrypt(value:string){const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',key(),iv);const out=Buffer.concat([c.update(value,'utf8'),c.final()]);return Buffer.concat([iv,c.getAuthTag(),out]).toString('base64');}
export function decrypt(value:string){const b=Buffer.from(value,'base64'),c=createDecipheriv('aes-256-gcm',key(),b.subarray(0,12));c.setAuthTag(b.subarray(12,28));return Buffer.concat([c.update(b.subarray(28)),c.final()]).toString('utf8');}
