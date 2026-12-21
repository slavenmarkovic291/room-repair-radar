import { parsePmsDate, type GuestReport, type GuestRow } from './inhouse-import';
import type { VacantRow } from './vacant-import';

export type InforHmsResult =
  | { report: GuestReport; date: string | null; rows: GuestRow[] }
  | { report: 'vacant'; date: string | null; rows: VacantRow[] };

const ROOM = '(?:HSE01|[123]\\d{2})';
const DATE = /\b\d{1,2}-[A-Za-z]{3,9}-\d{4}\b/g;

/** Deterministic native-Infor text parsing. Only room fields are copied; all identity/rate text is ignored. */
export function parseInforHmsText(input: string): InforHmsResult | null {
  const lines = input.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const heading = lines.slice(0, 8).join(' ').toLowerCase();
  let report: GuestReport | 'vacant';
  if (/departure/.test(heading)) report = 'departures';
  else if (/arrival/.test(heading)) report = 'arrivals';
  else if (/in[- ]house/.test(heading)) report = 'inhouse';
  else if (/vacant/.test(heading)) report = 'vacant';
  else return null;

  const printedDate = /Between\s+(\d{1,2}-[A-Za-z]{3,9}-\d{4})\s+and/i.exec(input)?.[1]
    ?? /DATE PRINTED:\s*(\d{1,2}-[A-Za-z]{3,9}-\d{4})/i.exec(input)?.[1] ?? null;
  const date = parsePmsDate(printedDate);
  const roomStart = new RegExp(`^(${ROOM})\\b`, 'i');

  if (report === 'vacant') {
    const rows: VacantRow[] = [];
    for (const line of lines) {
      const match = roomStart.exec(line);
      const number = match?.[1]?.toUpperCase(), start = match?.[0];
      if (!number || !start) continue;
      const status = /\binspected\b/i.test(line) ? 'inspected' : /\bdirty\b/i.test(line) ? 'dirty' : /\bclean\b/i.test(line) ? 'clean' : 'unknown';
      const code = line.slice(start.length).trim().match(/^([A-Z][A-Z0-9]{1,15})\b/i)?.[1]?.toUpperCase() ?? null;
      rows.push({ number, code, status });
    }
    return rows.length ? { report, date, rows } : null;
  }

  const rows: GuestRow[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? '';
    const match = roomStart.exec(line);
    const number = match?.[1]?.toUpperCase();
    if (!number || /^(?:Room|Total)\b/i.test(line)) continue;
    const next = lines[i + 1] ?? '';
    // Infor detail rows put room type and departure on the line after room/status/arrival.
    if (!new RegExp(`^${ROOM}\\b`, 'i').test(next)) {
      const code = /^([A-Z][A-Z0-9]{1,15})\b/.exec(next)?.[1] ?? null;
      const currentDates = line.match(DATE) ?? [];
      const nextDates = next.match(DATE) ?? [];
      const arrive = parsePmsDate(currentDates[0] ?? null);
      const depart = parsePmsDate(nextDates[0] ?? currentDates[1] ?? null);
      const checkedOut = /\bChecked Out\b|\bDeparted\b/i.test(line);
      const checkedIn = !checkedOut && (report === 'inhouse' || /\bChecked In\b|\bIn House\b|\bArrived\b/i.test(line));
      if (code && (arrive || depart || report === 'departures')) rows.push({ number, code, arrive, depart, checkedIn, checkedOut });
    }
  }
  const unique = new Map<string, GuestRow>();
  for (const row of rows) unique.set(row.number, row);
  return unique.size ? { report, date, rows: [...unique.values()] } : null;
}
