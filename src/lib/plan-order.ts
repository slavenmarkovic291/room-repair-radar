import { useSyncExternalStore } from "react";
import type { Employee } from "./data";

/**
 * Row order of the shift plan. Purely cosmetic: auto-fill, hour checks and
 * every database write ignore this choice.
 */
export type PlanOrder = "name" | "position" | "color" | "naf" | "ln" | "on" | "off";
export const ORDER_LABELS: Record<PlanOrder, string> = {
  name: "Name (A–Z)", position: "Job title", color: "Color", naf: "NAF first", ln: "LN first",
  on: "Today on duty", off: "Today off",
};
const ORDERS = Object.keys(ORDER_LABELS) as PlanOrder[];

/** Shown instead of an empty job title. */
export const NO_TITLE = "No job title";

const isLN = (e: Employee) => e.hours_rule === "month";

/** Trimmed job title ("" when there is none). */
export const groupLabel = (e: Employee) => (e.position ?? "").trim();

/** Ordered group of an employee: [sort key, printed label]. Blank sort key sorts last. */
function group(order: PlanOrder, e: Employee, onToday: Set<string>): [string, string] {
  switch (order) {
    case "position": { const l = groupLabel(e); return [l.toLowerCase(), l || NO_TITLE]; }
    case "color": return [e.color.toLowerCase(), ""];
    case "naf": return isLN(e) ? ["1", "LN"] : ["0", "NAF"];
    case "ln": return isLN(e) ? ["0", "LN"] : ["1", "NAF"];
    case "on": return onToday.has(e.id) ? ["0", "On duty today"] : ["1", "Off today"];
    case "off": return onToday.has(e.id) ? ["1", "On duty today"] : ["0", "Off today"];
    default: return ["", ""];
  }
}
export const groupOf = (order: PlanOrder, e: Employee, onToday: Set<string> = new Set()) => group(order, e, onToday)[1];
export const sameGroup = (order: PlanOrder, a: Employee, b: Employee, onToday: Set<string> = new Set()) =>
  group(order, a, onToday)[0] === group(order, b, onToday)[0];

const byName = (a: Employee, b: Employee) => a.name.localeCompare(b.name, "en", { sensitivity: "base" });

/** Employees in screen order; the passed array is never changed. */
export function planOrder(order: PlanOrder, employees: Employee[], onToday: Set<string> = new Set()): Employee[] {
  if (order === "name") return [...employees].sort(byName);
  const groups = new Map<string, Employee[]>();
  for (const e of employees) {
    const k = group(order, e, onToday)[0];
    groups.set(k, [...(groups.get(k) ?? []), e]);
  }
  const keys = [...groups.keys()].sort((a, b) =>
    !a ? 1 : !b ? -1 : a.localeCompare(b, "en", { sensitivity: "base" }),
  );
  return keys.flatMap((k) => groups.get(k)!.sort(byName));
}

/** Row-order choice shared by every tab and kept between visits. */
const KEY = "hotel-suite.plan-order";
const listeners = new Set<() => void>();
let mem: PlanOrder = "name";

function read(): PlanOrder {
  try {
    const v = window.localStorage.getItem(KEY);
    return ORDERS.includes(v as PlanOrder) ? (v as PlanOrder) : mem;
  } catch {
    return mem;
  }
}

export function setPlanOrder(order: PlanOrder) {
  mem = order;
  try {
    window.localStorage.setItem(KEY, order);
  } catch {
    /* storage unavailable */
  }
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

/** Returns [current row order, setter]. */
export function usePlanOrder(): [PlanOrder, (o: PlanOrder) => void] {
  const order = useSyncExternalStore(subscribe, read, () => "name" as PlanOrder);
  return [order, setPlanOrder];
}

/** Which employees appear in the plan and its exports. Display-only, like row order. */
export type PlanFilter = "all" | "ln" | "naf" | "on" | "off";
export const FILTER_LABELS: Record<PlanFilter, string> = {
  all: "All staff", ln: "LN only", naf: "NAF only", on: "On duty today", off: "Off today",
};
/** Keeps employees matching the filter and, when any are picked, only those picked. */
export function filterStaff(filter: PlanFilter, employees: Employee[], picked: Set<string>, onToday: Set<string> = new Set()): Employee[] {
  return employees.filter((e) =>
    (filter === "all" || (filter === "ln" && isLN(e)) || (filter === "naf" && !isLN(e)) ||
      (filter === "on" && onToday.has(e.id)) || (filter === "off" && !onToday.has(e.id))) &&
    (picked.size === 0 || picked.has(e.id)),
  );
}
