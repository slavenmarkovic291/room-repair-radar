/** Optional per-employee weekly pattern: weekday (0=Sun..6=Sat) -> paid hours. */
export type DayHours = Record<string, number>;

export type PatternPreset = { label: string; hours: DayHours };
const mf = (mo: number, tu: number, we: number, th: number, fr: number): DayHours => ({ "1": mo, "2": tu, "3": we, "4": th, "5": fr });

export const PATTERN_PRESETS: PatternPreset[] = [
  { label: "LN 39 (Mon–Thu 8 h, Fri 7 h)", hours: mf(8, 8, 8, 8, 7) },
  { label: "LN 39 (5 × 7.8 h)", hours: mf(7.8, 7.8, 7.8, 7.8, 7.8) },
  { label: "LN 38.5 (Mon–Thu 8 h, Fri 6.5 h)", hours: mf(8, 8, 8, 8, 6.5) },
  { label: "LN 38.5 (5 × 7.7 h)", hours: mf(7.7, 7.7, 7.7, 7.7, 7.7) },
  { label: "5 × 8 h", hours: mf(8, 8, 8, 8, 8) },
  { label: "5 × 6 h", hours: mf(6, 6, 6, 6, 6) },
  { label: "5 × 4 h", hours: mf(4, 4, 4, 4, 4) },
  { label: "4 × 5 h", hours: { "1": 5, "2": 5, "3": 5, "4": 5 } },
];

export function patternTotal(p: DayHours | null | undefined) {
  return Math.round(Object.values(p ?? {}).reduce((s, h) => s + (Number(h) || 0), 0) * 100) / 100;
}

/** Paid hours planned for this weekday; undefined = no pattern set. 0 = day off. */
export function patternHoursFor(p: DayHours | null | undefined, weekday: number): number | undefined {
  if (!p || !Object.keys(p).length) return undefined;
  return Number(p[String(weekday)] ?? 0) || 0;
}

export function patternWorkDays(p: DayHours | null | undefined): number[] | undefined {
  if (!p || !Object.keys(p).length) return undefined;
  return Object.entries(p).filter(([, h]) => Number(h) > 0).map(([d]) => Number(d)).sort();
}
