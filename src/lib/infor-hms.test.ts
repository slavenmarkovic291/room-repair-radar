import { describe, expect, it } from 'vitest';
import { parseInforHmsText } from './infor-hms';

const departure = `Departure with Details
Between 18-DEC-2026 and 18-DEC-2026
Room Guest Name Status Arrival/Hotel Guests Rate Plan
Room Type Confirmation Organization Departure Share Rate
109 Checked Out 11-Dec-2026 1/0 TDYCIV TDY AX
FST1P 4445031696-1 18-Dec-2026 MGR $0,00
Group Name: PRIVATE GROUP NAME
115 Due Out 15-Dec-2026 2/3 PCSOM PCS VI
STDA 8776683094-1 18-Dec-2026 NG $0,00
18-DEC-2026 11:16 Army lodge Page: 1 of 1`;

describe('native Infor HMS text import', () => {
  it('extracts only room data and both date columns from departure details', () => {
    const result = parseInforHmsText(departure);
    expect(result).toEqual({ report: 'departures', date: '2026-12-18', rows: [
      { number: '109', code: 'FST1P', arrive: '2026-12-11', depart: '2026-12-18', checkedIn: false, checkedOut: true },
      { number: '115', code: 'STDA', arrive: '2026-12-15', depart: '2026-12-18', checkedIn: false, checkedOut: false },
    ] });
    expect(JSON.stringify(result)).not.toContain('PRIVATE GROUP NAME');
    expect(JSON.stringify(result)).not.toContain('4445031696');
  });

  it('returns null for unknown report layouts so the existing reader can handle them', () => {
    expect(parseInforHmsText('Daily restaurant report\n109 Checked Out 11-Dec-2026')).toBeNull();
  });
});
