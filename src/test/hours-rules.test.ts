import { describe, expect, it } from "vitest";
import { periodRange, ruleOf, targetHours, weekStartFor } from "@/lib/hours";
import type { Employee } from "@/lib/data";

const emp = (hours_rule: string) => ({ hours_rule } as Employee);

describe("contract hour rules", () => {
  it("LN staff use a Mon–Sun week with weekly hours (38.5)", () => {
    expect(ruleOf(emp("month"))).toBe("week");
    expect(weekStartFor(emp("month"), undefined)).toBe(1);
    const r = periodRange("week", new Date(2026, 9, 14), 1);
    expect(r.start.getDay()).toBe(1);
    expect(targetHours("week", 38.5, r)).toBe(38.5);
  });
  it("other staff: pay period Thu 00:00 to next-next Thu, 2 × weekly hours", () => {
    expect(ruleOf(emp("payperiod"))).toBe("payperiod");
    const r = periodRange("payperiod", new Date(2026, 9, 14));
    expect(r.start).toEqual(new Date(2026, 9, 8));
    expect(r.end).toEqual(new Date(2026, 9, 22));
    expect(targetHours("payperiod", 40, r)).toBe(80);
  });
});

import { hoursStatus } from "@/lib/hours-check";
describe("weekly checks inside pay period", () => {
  it("flags a pay period with 80 h split 48+32 as week off", () => {
    const e = { id: "x", name: "X", active: true, weekly_hours: 40, hours_rule: "payperiod", department_id: null } as any;
    const sh = (d: number, h: number) => ({ id: `${d}`, employee_id: "x", start_at: new Date(2026, 9, d, 8).toISOString(), end_at: new Date(2026, 9, d, 8 + h).toISOString(), note: null }) as any;
    // Pay period Thu Oct 22 – Wed Nov 4; week 1 Oct 22–28 gets 6×8, week 2 gets 4×8
    const shifts = [22, 23, 24, 25, 26, 27].map((d) => sh(d, 8)).concat([29, 30, 31].map((d) => sh(d, 8)), [sh(28, 8)]);
    const s = hoursStatus([e], [], shifts, new Date(2026, 9, 23))[0]!;
    expect(s.weeks.map((w) => w.actual)).toEqual([52.5, 22.5]);
    expect(s.diff).not.toBe(0);
  });
  it("month fill target is weekly hours prorated over the month", () => {
    expect(targetHours("month", 38.5, periodRange("month", new Date(2026, 10, 2)))).toBe(165);
  });
});

import { moveShortDay } from "@/lib/hours";
describe("short day for odd weekly hours", () => {
  const row = (d: string, s: string, e: string) => ({ employee_id: "x", start_at: new Date(`${d}T${s}`).toISOString(), end_at: new Date(`${d}T${e}`).toISOString(), note: "auto" });
  const emp = (st: unknown = null) => ({ id: "x", day_hours: null, shift_times: st }) as never;
  const hrs = (r: { start_at: string; end_at: string }) => (new Date(r.end_at).getTime() - new Date(r.start_at).getTime()) / 36e5;
  it("moves the short shift to Friday when the weekend is off", () => {
    const rows = [row("2026-11-02","07:30","14:30"), ...["03","04","05","06"].map((d) => row(`2026-11-${d}`,"07:30","16:00"))];
    moveShortDay(rows, rows, [emp()], () => 1);
    expect(hrs(rows[0]!)).toBe(8.5); expect(hrs(rows[4]!)).toBe(7);
  });
  it("moves it to Wednesday when Thu/Fri are off for weekend work", () => {
    const rows = [row("2026-11-02","07:30","14:30"), ...["03","04","07","08"].map((d) => row(`2026-11-${d}`,"07:30","16:00"))];
    moveShortDay(rows, rows, [emp()], () => 1);
    expect(hrs(rows[2]!)).toBe(7);
  });
  it("uses the chosen short day", () => {
    const rows = [row("2026-11-02","07:30","14:30"), ...["03","04","05","06"].map((d) => row(`2026-11-${d}`,"07:30","16:00"))];
    moveShortDay(rows, rows, [emp({ short: 2 })], () => 1);
    expect(hrs(rows[1]!)).toBe(7);
  });
});
