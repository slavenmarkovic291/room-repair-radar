// @vitest-environment node
import postgres from 'postgres';
import { randomUUID } from 'node:crypto';
import { beforeAll, afterAll, describe, it, expect } from 'vitest';

const url = process.env['SUPABASE_URL'];
const key = process.env['SUPABASE_PUBLISHABLE_KEY'];
const adminKey = process.env['SUPABASE_SERVICE_ROLE_KEY'];
const dbUrl = process.env['SUPABASE_DB_URL'];
describe.skipIf(!url || !key || !adminKey || !dbUrl)('Front Desk room access through signed-in requests', () => {
  const sql = postgres(dbUrl ?? '', { max: 1 });
  const users: { id: string; token: string; kind: string }[] = [];
  const roomId = randomUUID();
  async function fixture(path: string, method: string, body?: unknown) {
    const response = await fetch(`${url}/rest/v1/${path}`, { method, headers: { apikey: adminKey ?? '', 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : null });
    if (!response.ok) throw new Error(`Fixture request failed: ${response.status}`);
    return response;
  }
  async function api(path: string, token: string, body: unknown, method = 'POST') {
    return fetch(`${url}/rest/v1/${path}`, { method, headers: { apikey: key ?? '', Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Prefer: 'return=representation' }, body: JSON.stringify(body) });
  }
  function user(kind: string) { const found = users.find(u => u.kind === kind); if (!found) throw new Error('Missing fixture'); return found; }
  beforeAll(async () => {
    const deps: {id: string; name: string; parent_id: string | null}[] = await (await fixture('departments?select=id,name,parent_id', 'GET')).json();
    const front = deps.find(d => d['name'] === 'Front desk');
    const child = deps.find(d => d['parent_id'] === front?.['id']);
    const other = deps.find(d => d['name'] === 'Maintenance');
    if (!front || !child || !other) throw new Error('Required department fixtures missing');
    for (const kind of ['admin', 'front', 'child', 'other', 'inactive']) {
      const email = `qa-${randomUUID()}@staff.shiftplan.local`, password = randomUUID();
      const created = await fetch(`${url}/auth/v1/admin/users`, { method: 'POST', headers: { apikey: adminKey ?? '', 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password, email_confirm: true }) });
      if (!created.ok) throw new Error('Test account creation failed');
      const account = await created.json();
      users.push({ id: account.id, token: '', kind });
      if (kind === 'admin') await fixture('user_roles', 'POST', { user_id: account.id, role: 'admin' });
      else await fixture('employees', 'POST', { name: 'Temporary permission test', user_id: account.id, department_id: kind === 'child' ? child.id : kind === 'other' ? other.id : front.id, active: kind !== 'inactive' });
      const signed = await fetch(`${url}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { apikey: key ?? '', 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
      if (!signed.ok) throw new Error('Test sign-in failed');
      user(kind).token = (await signed.json()).access_token;
    }
    await api('hotel_rooms', user('admin').token, { id: roomId, number: `QA-${roomId}` });
  }, 30000);
  afterAll(async () => {
    for (const path of [`room_status_events?room_id=eq.${roomId}`, `hotel_rooms?id=eq.${roomId}`]) {
      const result = await fetch(`${url}/rest/v1/${path}`, { method: 'DELETE', headers: { apikey: adminKey ?? '' } });
      if (!result.ok) throw new Error('Room fixture cleanup failed');
    }
    for (const u of users) {
      await fixture(`employees?user_id=eq.${u.id}`, 'DELETE');
      await fetch(`${url}/auth/v1/admin/users/${u.id}`, { method: 'DELETE', headers: { apikey: adminKey ?? '' } });
    }
    await sql.end();
  });
  for (const kind of ['front', 'child']) {
    it(`active ${kind} Front Desk employee can check in and check out`, async () => {
      expect(await (await api('rpc/can_edit_rooms', user(kind).token, {})).json()).toBe(true);
      expect((await api(`hotel_rooms?id=eq.${roomId}`, user('admin').token, { status: 'clean' }, 'PATCH')).status).toBe(200);
      const checkedIn = await api(`hotel_rooms?id=eq.${roomId}`, user(kind).token, { status: 'occupied', arrival_date: '2026-10-19' }, 'PATCH');
      expect(checkedIn.status).toBe(200); expect((await checkedIn.json())[0]?.status).toBe('occupied');
      const checkedOut = await api(`hotel_rooms?id=eq.${roomId}`, user(kind).token, { status: 'dirty' }, 'PATCH');
      expect(checkedOut.status).toBe(200); expect((await checkedOut.json())[0]?.status).toBe('dirty');
    });
  }
  it('Front Desk employees cannot release clean rooms after inspection', async () => {
    expect(await (await api('rpc/can_manage_housekeeping', user('front').token, {})).json()).toBe(false);
    expect((await api(`hotel_rooms?id=eq.${roomId}`, user('front').token, { status: 'clean' }, 'PATCH')).status).toBe(400);
    const [room] = await sql`select status from public.hotel_rooms where id=${roomId}`;
    expect(room?.['status']).toBe('dirty');
  });
  for (const kind of ['other', 'inactive']) {
    it(`${kind} regular employee cannot change room status`, async () => {
      expect(await (await api('rpc/can_edit_rooms', user(kind).token, {})).json()).toBe(false);
      const denied = await api(`hotel_rooms?id=eq.${roomId}`, user(kind).token, { status: 'unverified' }, 'PATCH');
      expect(await denied.json()).toEqual([]);
      const [room] = await sql`select status from public.hotel_rooms where id=${roomId}`;
      expect(room?.['status']).toBe('dirty');
    });
  }
});