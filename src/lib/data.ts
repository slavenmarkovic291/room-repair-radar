import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type Employee = {
  id: string; name: string; position: string | null; color: string; active: boolean;
  department_id: string | null; weekly_hours: number | null; hours_rule: string;
  default_start: string | null; default_end: string | null;
  position_type: string | null; max_hours: number | null; holiday_region: string;
  availability: Availability | null;
  rotation_order: number | null; off_days: string | null;
  is_leader: boolean; schedule_role: string;
  username?: string | null; user_id?: string | null;
  fixed_weekend?: boolean | null; compensatory_days?: number[] | null;
  day_hours?: Record<string, number> | null;
  manual_only?: boolean; shift_times?: import("./shift-times").ShiftTimes | null;
};
/** Weekday (0=Sun) -> [from, to] window. Missing day = not available. */
export type Availability = Record<string, [string, string]>;
export type Approval = { id: string; employee_id: string; week_start: string; extra_hours: number; note: string | null };
export function useApprovals() {
  return useQuery({ queryKey: ["overtime_approvals"], queryFn: () => all<Approval>("overtime_approvals", "week_start") }).data ?? [];
}
export type Department = {
  id: string; name: string; week_start: number; day_start: string; day_end: string; shift_hours: number; work_days: number[];
  parent_id: string | null; rotation: boolean; rotation_start: string | null;
  early_start: string; early_end: string; late_start: string; late_end: string;
  winter_early_start: string | null; off_days: string;
  min_staff: number[]; shift_starts: string[]; shift_blocks: number[];
  forecast_basis: string; units_per_staff: number; max_staff: number | null; holiday_staff: number; holiday_region: string;
  rotation_strategy: string; color: string;
  season_months?: number[]; assignment_priority?: string[]; compensatory_days?: number[] | null;
  email_enabled?: boolean; email_recipients?: string[];
};
export type DeptShift = { id: string; department_id: string; name: string; start_time: string; end_time: string; sort_order: number; required?: boolean; min_staff_by_day?: number[] | null };
export function useDeptShifts() {
  return useQuery({ queryKey: ["department_shifts"], queryFn: () => all<DeptShift>("department_shifts", "sort_order") }).data ?? [];
}
export type Duty = { id: string; name: string; kind: string; color: string };
export const DUTY_KIND: Record<string, string> = {
  night: "Night shift", task: "Additional tasks", station: "Other duty station", help: "Helping other department",
};
export function useDuties() {
  return useQuery({ queryKey: ["duties"], queryFn: () => all<Duty>("duties", "name") }).data ?? [];
}
export type Preset = { id: string; start_time: string; end_time: string };

export function useDepartments() {
  return useQuery({ queryKey: ["departments"], queryFn: () => all<Department>("departments", "name") }).data ?? [];
}
export function usePresets() {
  return useQuery({ queryKey: ["shift_presets"], queryFn: () => all<Preset>("shift_presets", "start_time") }).data ?? [];
}
export type Shift = { id: string; employee_id: string; start_at: string; end_at: string; note: string | null; duty_id?: string | null; work_department_id?: string | null };
export type Absence = {
  id: string;
  employee_id: string;
  type: "urlaub" | "krank" | "sonstiges";
  start_date: string;
  end_date: string;
  note: string | null;
};
export type CustomHoliday = { id: string; date: string; name: string };

export const ABSENCE_LABEL: Record<Absence["type"], string> = {
  urlaub: "Vacation",
  krank: "Sick",
  sonstiges: "Absent",
};

async function all<T>(table: "employees" | "absences" | "custom_holidays" | "departments" | "shift_presets" | "overtime_approvals" | "duties" | "department_shifts" | "positions", order: string): Promise<T[]> {
  const { data, error } = await supabase.from(table).select("*").order(order);
  if (error) throw error;
  return data as T[];
}

export function usePlanData(rangeStart: Date, rangeEnd: Date) {
  const employees = useQuery({ queryKey: ["employees"], queryFn: () => all<Employee>("employees", "name") });
  const absences = useQuery({ queryKey: ["absences"], queryFn: () => all<Absence>("absences", "start_date") });
  const custom = useQuery({ queryKey: ["custom_holidays"], queryFn: () => all<CustomHoliday>("custom_holidays", "date") });
  const shifts = useQuery({
    queryKey: ["shifts", rangeStart.toISOString(), rangeEnd.toISOString()],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("shifts")
        .select("*")
        .gte("start_at", rangeStart.toISOString())
        .lt("start_at", rangeEnd.toISOString())
        .order("start_at")
        .limit(10000);
      if (error) throw error;
      return data as Shift[];
    },
  });
  return {
    employees: employees.data ?? [],
    absences: absences.data ?? [],
    custom: custom.data ?? [],
    shifts: shifts.data ?? [],
    loading: employees.isLoading || shifts.isLoading,
  };
}

export function useInvalidate() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries();
}

/** Employee belongs to department (or to a sub-department of it). */
export function inDept(e: Employee, depId: string, deps: Department[]) {
  if (depId === "all") return true;
  const d = deps.find((x) => x.id === e.department_id);
  return !!d && (d.id === depId || d.parent_id === depId);
}

export type Position = { id: string; code: string; normal_hours: number; max_hours: number; rule: string; region: string };
export function usePositions() {
  return useQuery({ queryKey: ["positions"], queryFn: () => all<Position>("positions", "code") }).data ?? [];
}

/** Color of the department's group (root); falls back to its own color. */
export function deptColor(depId: string | null | undefined, deps: Department[]) {
  const d = deps.find((x) => x.id === depId);
  if (!d) return "#64748b";
  const root = d.parent_id ? deps.find((x) => x.id === d.parent_id) : d;
  return (root ?? d).color;
}
/** Readable text color (dark/light) on a hex background. */
export function onColor(hex: string) {
  const n = parseInt(hex.replace("#", "").padEnd(6, "0").slice(0, 6), 16);
  const l = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return l > 0.6 ? "#1e293b" : "#ffffff";
}
