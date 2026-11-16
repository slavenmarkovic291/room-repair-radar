import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Department } from "./data";
import { holidayMap, type Holiday } from "./holidays";
import { ymd } from "./plan";

export type Forecast = { date: string; total_rooms: number; ooo: number; due_outs: number; arrivals: number; occ_rooms: number; occ_pct: number };

export const BASIS_LABEL: Record<string, string> = {
  none: "No forecast (minimum staff only)",
  occ_rooms: "Occupied rooms",
  due_outs: "Due outs (check-outs)",
  workload: "Workload: stay-overs + 2 × due outs",
};

export function useForecast() {
  return useQuery({
    queryKey: ["occupancy_forecast"],
    queryFn: async () => {
      const { data, error } = await supabase.from("occupancy_forecast").select("*").order("date");
      if (error) throw error;
      return data as Forecast[];
    },
  }).data ?? [];
}

/** Value that drives staffing for a department on a day. */
export function driverValue(dep: Department, f: Forecast | undefined) {
  if (!f) return null;
  if (dep.forecast_basis === "occ_rooms") return f.occ_rooms;
  if (dep.forecast_basis === "due_outs") return f.due_outs;
  if (dep.forecast_basis === "workload") return Math.max(0, f.occ_rooms - f.due_outs) + 2 * f.due_outs;
  return null;
}

export type DayNeed = { staff: number; reason: string; holiday?: string; value: number | null };

/** Required staff for one department root on one day. */
export function requiredStaff(dep: Department, d: Date, byDate: Map<string, Forecast>, hol: Map<string, Holiday[]>): DayNeed {
  const k = ymd(d);
  const h = (hol.get(k) ?? []).find((x) => x.region === dep.holiday_region || x.region === "Eigen");
  if (h) return { staff: Number(dep.holiday_staff ?? 1), reason: "Holiday – skeleton crew", holiday: h.name, value: null };
  const base = Number(dep.min_staff?.[d.getDay()] ?? 0);
  const v = driverValue(dep, byDate.get(k));
  if (v == null) return { staff: base, reason: dep.forecast_basis === "none" ? "Minimum staff" : "No forecast for this day – minimum", value: null };
  let n = Math.max(base, Math.ceil(v / Math.max(1, Number(dep.units_per_staff))));
  if (dep.max_staff != null) n = Math.min(n, Number(dep.max_staff));
  return { staff: n, reason: n === base ? "Minimum staff" : `${v} ÷ ${dep.units_per_staff} per person`, value: v };
}

export function makeRequired(forecast: Forecast[], years: number[], custom: { date: string; name: string }[] = []) {
  const byDate = new Map(forecast.map((f) => [f.date, f]));
  const hol = holidayMap(years, custom);
  return (dep: Department, d: Date) => requiredStaff(dep, d, byDate, hol);
}

/** Parse rows pasted from the PMS "Occupancy Forecast" report (or CSV). */
export function parseForecast(text: string): Forecast[] {
  const out: Forecast[] = [];
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (!m) continue;
    const nums = line.slice((m.index ?? 0) + m[0].length).replace(/\$[\d,.]+/g, " ").match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? [];
    // Report order: Rms OOO StayOver DueOuts AvailRms Gtd Non Grp CT ResTotal OccRms OccPct ...
    if (nums.length < 12) continue;
    const [rms, ooo, , due, , , , , , res, occ, pct] = nums as number[];
    out.push({ date: `${m[3]}-${m[1]!.padStart(2, "0")}-${m[2]!.padStart(2, "0")}`, total_rooms: rms!, ooo: ooo!, due_outs: due!, arrivals: res!, occ_rooms: occ!, occ_pct: pct! });
  }
  return out;
}
