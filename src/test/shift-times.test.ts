import { describe, it, expect } from "vitest";
import { format } from "date-fns";
import { autoFill } from "@/lib/hours";
import { personalWindow, isWeekB } from "@/lib/shift-times";
import type { Department, Employee } from "@/lib/data";

const dep = { id: "m", name: "Maintenance", parent_id: null, work_days: [1, 2, 3, 4, 5], min_staff: [], shift_starts: [], shift_blocks: [], day_start: "07:30", day_end: "23:59", shift_hours: 8, season_months: [11, 12, 1, 2, 3], assignment_priority: [] } as unknown as Department;
const emp = (id: string, p: Partial<Employee> = {}): Employee => ({ id, name: id, position: null, color: "#000", active: true, department_id: "m", weekly_hours: 40, hours_rule: "payperiod", default_start: null, default_end: null, position_type: "RFT", max_hours: 40, holiday_region: "US", availability: null, rotation_order: null, off_days: null, is_leader: false, schedule_role: "regular", ...p });
const gerald = emp("gerald", { shift_times: { anchor: "2026-11-02", a: ["08:00", "14:30"], b: ["12:30", "18:30"] } });
const tim = emp("tim", { shift_times: { anchor: "2026-11-02", a: ["10:00", "18:30"], b: ["08:00", "16:30"] } });

describe("personal shift times", () => {
  it("swaps Gerald and Tim every week", () => {
    const wk1 = new Date(2026, 10, 3), wk2 = new Date(2026, 10, 10);
    expect(personalWindow(gerald, dep, wk1)).toEqual(["08:00", "14:30"]);
    expect(personalWindow(tim, dep, wk1)).toEqual(["10:00", "18:30"]);
    expect(personalWindow(gerald, dep, wk2)).toEqual(["12:30", "18:30"]);
    expect(personalWindow(tim, dep, wk2)).toEqual(["08:00", "16:30"]);
    expect(isWeekB("2026-11-02", new Date(2026, 10, 17))).toBe(false);
  });
  it("uses winter time for Tom in November and summer time in June", () => {
    const tom = emp("tom", { shift_times: { a: ["08:00", "16:30"], a_winter: ["06:00", "14:30"] } });
    expect(personalWindow(tom, dep, new Date(2026, 10, 4))).toEqual(["06:00", "14:30"]);
    expect(personalWindow(tom, dep, new Date(2027, 5, 2))).toEqual(["08:00", "16:30"]);
  });
  it("gives a leader the shift they chose", () => {
    const lead = emp("slaven", { is_leader: true, default_start: "07:30", default_end: "16:00" });
    const rows = autoFill("week", new Date(2026, 10, 2), [lead], [dep], [], []);
    expect(rows.length).toBe(5);
    expect(rows.every((r) => new Date(r.start_at).getHours() === 7 && new Date(r.start_at).getMinutes() === 30)).toBe(true);
  });
  it("never auto-plans a manual-only employee", () => {
    const rows = autoFill("week", new Date(2026, 10, 2), [emp("james", { manual_only: true })], [dep], [], []);
    expect(rows).toEqual([]);
  });
  it("does not carry Tim's 06:00 weekend start into the weekdays", () => {
    const t = emp("tim", { shift_times: { anchor: "2026-11-02", a: ["10:00", "18:30"], b: ["08:00", "16:30"], we_winter: ["06:00", "14:30"] } });
    const lead = emp("slaven", { is_leader: true, default_start: "07:30", default_end: "16:00" });
    const winterPost = { id: "w", department_id: "m", name: "Winter", start_time: "06:00", end_time: "14:30", required: false, min_staff_by_day: [1, 1, 1, 1, 1, 1, 1] } as never;
    const sunday = { id: "s1", employee_id: "tim", start_at: new Date(2026, 10, 1, 6).toISOString(), end_at: new Date(2026, 10, 1, 14, 30).toISOString(), note: "weekend" } as never;
    const rows = autoFill("week", new Date(2026, 10, 2), [t, lead], [dep], [sunday], [], new Set(), [], [winterPost]);
    const starts = (id: string) => rows.filter((r) => r.employee_id === id && new Date(r.start_at) >= new Date(2026, 10, 2)).map((r) => format(new Date(r.start_at), "HH:mm"));
    expect(starts("tim").length).toBeGreaterThan(0);
    expect(starts("tim").every((s) => s === "10:00")).toBe(true);
    expect(starts("slaven").every((s) => s === "07:30")).toBe(true);
  });
});
