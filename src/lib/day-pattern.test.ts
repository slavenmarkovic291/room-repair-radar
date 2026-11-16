import { describe, expect, it } from "vitest";
import { PATTERN_PRESETS, patternHoursFor, patternTotal, patternWorkDays } from "./day-pattern";

describe("weekly day pattern", () => {
  it("LN 39 short Friday totals 39 h", () => {
    expect(patternTotal(PATTERN_PRESETS[0]!.hours)).toBe(39);
  });
  it("LN 38.5 short Friday totals 38.5 h and Friday is 6.5 h", () => {
    const p = PATTERN_PRESETS[2]!.hours;
    expect(patternTotal(p)).toBe(38.5);
    expect(patternHoursFor(p, 5)).toBe(6.5);
  });
  it("days without hours are days off", () => {
    expect(patternHoursFor(PATTERN_PRESETS[0]!.hours, 0)).toBe(0);
    expect(patternWorkDays(PATTERN_PRESETS[7]!.hours)).toEqual([1, 2, 3, 4]);
  });
  it("no pattern means department defaults", () => {
    expect(patternHoursFor(null, 1)).toBeUndefined();
  });
});
