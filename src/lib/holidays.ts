import { addDays, format } from "date-fns";

export type Holiday = { date: string; name: string; region: "DE" | "US" | "Eigen" };

function easter(y: number) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(y, month - 1, day);
}

const ymd = (d: Date) => format(d, "yyyy-MM-dd");

// n-th weekday (0=Sun) of month; n = -1 means last
function nthWeekday(y: number, m: number, wd: number, n: number) {
  if (n > 0) {
    const first = new Date(y, m, 1);
    const offset = (wd - first.getDay() + 7) % 7;
    return new Date(y, m, 1 + offset + (n - 1) * 7);
  }
  const last = new Date(y, m + 1, 0);
  const offset = (last.getDay() - wd + 7) % 7;
  return new Date(y, m, last.getDate() - offset);
}

export function bavarianHolidays(y: number): Holiday[] {
  const e = easter(y);
  const list: [Date, string][] = [
    [new Date(y, 0, 1), "New Year's Day"],
    [new Date(y, 0, 6), "Epiphany"],
    [addDays(e, -2), "Good Friday"],
    [e, "Easter Sunday"],
    [addDays(e, 1), "Easter Monday"],
    [new Date(y, 4, 1), "Labour Day"],
    [addDays(e, 39), "Ascension Day"],
    [addDays(e, 49), "Whit Sunday"],
    [addDays(e, 50), "Whit Monday"],
    [addDays(e, 60), "Corpus Christi"],
    [new Date(y, 7, 15), "Assumption Day"],
    [new Date(y, 9, 3), "German Unity Day"],
    [new Date(y, 10, 1), "All Saints' Day"],
    [new Date(y, 11, 24), "Christmas Eve"],
    [new Date(y, 11, 25), "Christmas Day"],
    [new Date(y, 11, 26), "St. Stephen's Day"],
    [new Date(y, 11, 31), "New Year's Eve"],
  ];
  return list.map(([d, name]) => ({ date: ymd(d), name, region: "DE" as const }));
}

export function usFederalHolidays(y: number): Holiday[] {
  const fixed: [Date, string][] = [
    [new Date(y, 0, 1), "New Year's Day"],
    [new Date(y, 5, 19), "Juneteenth"],
    [new Date(y, 6, 4), "Independence Day"],
    [new Date(y, 10, 11), "Veterans Day"],
    [new Date(y, 11, 25), "Christmas Day"],
  ];
  const floating: [Date, string][] = [
    [nthWeekday(y, 0, 1, 3), "Martin Luther King Jr. Day"],
    [nthWeekday(y, 1, 1, 3), "Washington's Birthday"],
    [nthWeekday(y, 4, 1, -1), "Memorial Day"],
    [nthWeekday(y, 8, 1, 1), "Labor Day"],
    [nthWeekday(y, 9, 1, 2), "Columbus Day"],
    [nthWeekday(y, 10, 4, 4), "Thanksgiving Day"],
  ];
  const out: Holiday[] = [];
  for (const [d, name] of fixed) {
    out.push({ date: ymd(d), name, region: "US" });
    if (d.getDay() === 6) out.push({ date: ymd(addDays(d, -1)), name: `${name} (observed)`, region: "US" });
    if (d.getDay() === 0) out.push({ date: ymd(addDays(d, 1)), name: `${name} (observed)`, region: "US" });
  }
  for (const [d, name] of floating) out.push({ date: ymd(d), name, region: "US" });
  return out;
}

export function holidayMap(years: number[], custom: { date: string; name: string }[]) {
  const map = new Map<string, Holiday[]>();
  const add = (h: Holiday) => map.set(h.date, [...(map.get(h.date) ?? []), h]);
  for (const y of years) {
    bavarianHolidays(y).forEach(add);
    usFederalHolidays(y).forEach(add);
  }
  custom.forEach((c) => add({ date: c.date, name: c.name, region: "Eigen" }));
  return map;
}
