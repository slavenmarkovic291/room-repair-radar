import { afterEach, describe, expect, it, vi } from 'vitest';
import { readGuestListImage } from '@/lib/ai/inhouse.server';
import { readVacantImage } from '@/lib/ai/vacant.server';
import { SCANNER_MODEL, scannerError } from '@/lib/ai/scanner.server';

const photo = 'data:image/png;base64,aGVsbG8=';
const pdf = 'data:application/pdf;base64,JVBERi0xLjc=';

function mockGateway(output: unknown) {
  const calls: Record<string, unknown>[] = [];
  vi.stubGlobal('fetch', vi.fn(async (_url, init) => {
    calls.push(JSON.parse(init.body));
    return new Response(`data: ${JSON.stringify({ id: 'test', object: 'chat.completion.chunk', created: 1, model: SCANNER_MODEL, choices: [{ index: 0, delta: { content: JSON.stringify(output) }, finish_reason: null }] })}\n\ndata: ${JSON.stringify({ id: 'test', object: 'chat.completion.chunk', created: 1, model: SCANNER_MODEL, choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] })}\n\ndata: [DONE]\n\n`, { headers: { 'Content-Type': 'text/event-stream' } });
  }));
  return calls;
}

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });
describe('Report scanner migration', () => {
  it.each([photo, pdf])('extracts all rooms and normalizes literal PMS dates with image/PDF requests', async media => {
    const calls = mockGateway({ report: 'inhouse', date: '10292026', rows: ['201','202'].map(number => ({ number, code: 'SX1QM2', arrive: '10082026', depart: '10302026', checkedIn: true, checkedOut: false })) });
    const result = await readGuestListImage(media, 'test-key');
    expect(result.rows.map(r => r.number)).toEqual(['201', '202']);
    expect(result.rows[0]?.arrive).toBe('2026-10-08');
    expect(calls[0]?.['model']).toBe('google/gemini-3.8-flash');
    expect(calls[0]?.['stream']).toBe(true);
    const messages = calls[0]?.['messages'] as { content: unknown }[];
    expect(messages[1]?.content).toEqual(expect.arrayContaining([media === pdf
      ? { type: 'file', file: { filename: 'guest-list.pdf', file_data: pdf } }
      : { type: 'image_url', image_url: { url: photo } }]));
  });
  it('preserves explicit vacant statuses', async () => {
    mockGateway({ report: 'vacant', date: '2026-10-29', containsGuestNames: false, rows: [{ number: '201', code: 'SX', status: 'dirty' }, { number: '202', code: null, status: 'unknown' }] });
    expect((await readVacantImage(pdf, 'test-key')).rows.map(r => r.status)).toEqual(['dirty', 'unknown']);
  });
  it.each([402, 403, 404, 429])('surfaces safe gateway errors without retrying HTTP %s', async status => {
    const message = `Gateway safe error ${status}`;
    const fetch = vi.fn(async () => new Response(JSON.stringify({ error: { message, type: 'test' } }), { status, headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', fetch);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(readGuestListImage(photo, 'test-key')).rejects.toThrow(message);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it('does not leak SDK request data in diagnostics', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    scannerError({ statusCode: 402, message: 'private report text', requestBodyValues: photo }, 'run-test');
    expect(JSON.stringify(log.mock.calls)).not.toContain('private report text');
    expect(JSON.stringify(log.mock.calls)).not.toContain(photo);
  });
  it('rejects invalid structured output without retry', async () => {
    const calls = mockGateway({ unexpected: true });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(readVacantImage(photo, 'test-key')).rejects.toThrow('could not be read reliably');
    expect(calls).toHaveLength(1);
  });
});