// @vitest-environment node
import { randomUUID } from 'node:crypto';
import { beforeAll, afterAll, describe, it, expect } from 'vitest';
const url = process.env['SUPABASE_URL'], key = process.env['SUPABASE_PUBLISHABLE_KEY'], admin = process.env['SUPABASE_SERVICE_ROLE_KEY'];
describe.skipIf(!url || !key || !admin)('Messenger permissions', () => {
  const users: { id: string; token: string; kind: string }[] = [], messages: string[] = [];
  async function fixture(path: string, method = 'GET', body?: unknown) {
    const r = await fetch(`${url}/rest/v1/${path}`, { method, headers: { apikey: admin ?? '', 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : null });
    if (!r.ok) throw new Error(`Fixture failure ${r.status}`); return r;
  }
  function user(kind: string) { const found = users.find((u) => u.kind === kind); if (!found) throw new Error('Missing fixture'); return found; }
  async function api(kind: string, path: string, method = 'GET', body?: unknown) {
    return fetch(`${url}/rest/v1/${path}`, { method, headers: { apikey: key ?? '', Authorization: `Bearer ${user(kind).token}`, 'Content-Type': 'application/json', Prefer: 'return=representation' }, body: body ? JSON.stringify(body) : null });
  }
  beforeAll(async () => {
    const deps: { id: string; name: string }[] = await (await fixture('departments?select=id,name')).json();
    for (const kind of ['alice', 'bob', 'carol', 'inactive']) {
      const department = deps.find((d) => d.name.toLowerCase().includes(kind === 'carol' ? 'maintenance' : 'housekeep'));
      if (!department) throw new Error('Department missing');
      const email = `qa-dm-${randomUUID()}@staff.shiftplan.local`, password = randomUUID();
      const created = await fetch(`${url}/auth/v1/admin/users`, { method: 'POST', headers: { apikey: admin ?? '', 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password, email_confirm: true }) });
      if (!created.ok) throw new Error('Account creation failed');
      const account = await created.json(); users.push({ id: account.id, token: '', kind });
      await fixture('employees', 'POST', { name: `QA dm ${kind}`, user_id: account.id, department_id: department.id, active: kind !== 'inactive' });
      const signed = await fetch(`${url}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { apikey: key ?? '', 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
      if (!signed.ok) throw new Error('Sign in failed'); user(kind).token = (await signed.json()).access_token;
    }
  }, 30000);
  afterAll(async () => {
    for (const id of messages) await fixture(`direct_messages?id=eq.${id}`, 'DELETE');
    for (const u of users) { await fixture(`employees?user_id=eq.${u.id}`, 'DELETE'); await fetch(`${url}/auth/v1/admin/users/${u.id}`, { method: 'DELETE', headers: { apikey: admin ?? '' } }); }
  });
  it('any signed-in user can message another with automatic identities', async () => {
    const r = await api('alice', 'direct_messages', 'POST', { recipient_id: user('bob').id, body: 'QA hello', sender_id: user('carol').id, sender_name: 'Forged', read_at: new Date().toISOString() });
    expect(r.status).toBe(201);
    const [row] = await r.json(); messages.push(row.id);
    expect(row.sender_id).toBe(user('alice').id); expect(row.sender_name).toBe('QA dm alice');
    expect(row.recipient_name).toBe('QA dm bob'); expect(row.read_at).toBe(null);
  });
  it('only the two partners can read the conversation', async () => {
    expect((await (await api('alice', 'direct_messages')).json()).length).toBe(1);
    expect((await (await api('bob', 'direct_messages')).json()).length).toBe(1);
    expect(await (await api('carol', 'direct_messages')).json()).toEqual([]);
  });
  it('users cannot message themselves or inactive accounts', async () => {
    expect((await api('alice', 'direct_messages', 'POST', { recipient_id: user('alice').id, body: 'self' })).ok).toBe(false);
    expect((await api('alice', 'direct_messages', 'POST', { recipient_id: user('inactive').id, body: 'hi' })).ok).toBe(false);
  });
  it('sender cannot edit; only the recipient marks as read', async () => {
    expect((await api('alice', `direct_messages?id=eq.${messages[0]}`, 'PATCH', { body: 'edited' })).ok).toBe(false);
    const r = await api('bob', `direct_messages?id=eq.${messages[0]}`, 'PATCH', { read_at: new Date().toISOString() });
    expect(r.status).toBe(200);
    const [row] = await r.json(); expect(row.read_at).toBeTruthy();
    expect((await api('bob', `direct_messages?id=eq.${messages[0]}`, 'PATCH', { read_at: null })).ok).toBe(false);
  });
  it('contact list contains active users but never the caller', async () => {
    const r = await fetch(`${url}/rest/v1/rpc/dm_contacts`, { method: 'POST', headers: { apikey: key ?? '', Authorization: `Bearer ${user('alice').token}`, 'Content-Type': 'application/json' }, body: '{}' });
    expect(r.ok).toBe(true);
    const contacts: { id: string; name: string }[] = await r.json();
    expect(contacts.some((c) => c.id === user('bob').id)).toBe(true);
    expect(contacts.some((c) => c.id === user('alice').id)).toBe(false);
    expect(contacts.some((c) => c.id === user('inactive').id)).toBe(false);
  });
  it('anonymous callers are denied', async () => {
    const r = await fetch(`${url}/rest/v1/direct_messages?select=id`, { headers: { apikey: key ?? '' } });
    expect([401, 403]).toContain(r.status);
  });
});
