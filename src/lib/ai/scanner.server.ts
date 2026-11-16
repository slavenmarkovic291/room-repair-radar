import { NoObjectGeneratedError } from 'ai';

export const SCANNER_MODEL = 'google/gemini-3.8-flash';

function record(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? value as Record<string, unknown> : {};
}

// Only gateway-authored error messages may reach users; never log requests,
// model output, uploaded reports, credentials or SDK error objects.
export function scannerError(error: unknown, runId?: string): Error {
  const e = record(error);
  const status = Number(e['statusCode'] ?? e['status'] ?? 0);
  let body = record(e['data']);
  if (typeof e['responseBody'] === 'string') {
    try { body = record(JSON.parse(e['responseBody'])); } catch { /* not a safe gateway message */ }
  }
  const upstream = record(body['error']);
  const message = typeof upstream['message'] === 'string' ? upstream['message']
    : typeof body['message'] === 'string' ? body['message'] : undefined;
  console.error('Report recognition failed', { status, runId, type: upstream['type'] ?? body['type'] });
  if (message && status >= 400) return new Error(message);
  if (status === 402) return new Error('Report recognition is paused: insufficient AI credits. Ask the workspace owner to add credits.');
  if (status === 403) return new Error('Report recognition is blocked. A workspace administrator must restore access.');
  if (status === 401) return new Error('Report recognition is not configured correctly. Please contact management.');
  if (status === 429) return new Error('Report recognition is busy. Please try again later.');
  if (NoObjectGeneratedError.isInstance(error)) return new Error('The report could not be read reliably. Try a clearer photo or PDF.');
  return new Error('Report recognition is unavailable. Please try again after access is restored.');
}