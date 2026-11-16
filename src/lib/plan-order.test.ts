import { describe, expect, it } from "vitest";
import { groupLabel, planOrder, sameGroup } from "./plan-order";
import type { Employee } from "./data";

const emp = (name: string, position: string | null) => ({ id: name, name, position }) as Employee;
const names = (list: Employee[]) => list.map((e) => e.name);

const staff = [
  emp("Tom", "Technician"),
  emp("Zoe", "Breakfast"),
  emp("Ivy", null),
  emp("Amy", "Breakfast"),
];

describe("shift plan row order", () => {
  it("A–Z order is a plain name list", () => {
    expect(names(planOrder("name", staff))).toEqual(["Amy", "Ivy", "Tom", "Zoe"]);
  });
  it("job title order groups blocks alphabetically, without a title last", () => {
    expect(names(planOrder("position", staff))).toEqual(["Amy", "Zoe", "Tom", "Ivy"]);
  });
  it("people inside a job-title block stay alphabetical", () => {
    const block = planOrder("position", [emp("Zoe", "Breakfast"), emp("Amy", "Breakfast"), emp("Ben", "Breakfast")]);
    expect(names(block)).toEqual(["Amy", "Ben", "Zoe"]);
  });
  it("same job title in a different spelling or with spaces is one block", () => {
    const block = planOrder("position", [emp("Tom", "breakfast"), emp("Amy", " Breakfast ")]);
    expect(names(block)).toEqual(["Amy", "Tom"]);
    expect(sameGroup("position", block[0]!, block[1]!)).toBe(true);
  });
  it("the printed label is the job title as typed, trimmed", () => {
    expect(groupLabel(emp("Amy", "  Room Attendant "))).toBe("Room Attendant");
    expect(groupLabel(emp("Ivy", null))).toBe("");
  });
  it("the source list is never reordered", () => {
    planOrder("position", staff);
    expect(names(staff)).toEqual(["Tom", "Zoe", "Ivy", "Amy"]);
  });
  it("NAF first puts NAF before LN, LN first the reverse", () => {
    const list = [{ ...emp("Ann", null), hours_rule: "month" }, { ...emp("Bob", null), hours_rule: "payperiod" }] as Employee[];
    expect(names(planOrder("naf", list))).toEqual(["Bob", "Ann"]);
    expect(names(planOrder("ln", list))).toEqual(["Ann", "Bob"]);
  });
  it("today on duty / today off put the chosen block on top", () => {
    const on = new Set(["Zoe"]);
    expect(names(planOrder("on", staff, on))).toEqual(["Zoe", "Amy", "Ivy", "Tom"]);
    expect(names(planOrder("off", staff, on))).toEqual(["Amy", "Ivy", "Tom", "Zoe"]);
  });
});

import { filterStaff } from "./plan-order";
describe("filterStaff", () => {
  const mk = (id: string, rule: string) => ({ id, name: id, hours_rule: rule } as unknown as import("./data").Employee);
  const list = [mk("a", "month"), mk("b", "payperiod"), mk("c", "month")];
  it("LN only hides NAF", () => expect(filterStaff("ln", list, new Set()).map((e) => e.id)).toEqual(["a", "c"]));
  it("NAF only hides LN", () => expect(filterStaff("naf", list, new Set()).map((e) => e.id)).toEqual(["b"]));
  it("picked employees narrow the list", () => expect(filterStaff("all", list, new Set(["a", "b"])).map((e) => e.id)).toEqual(["a", "b"]));
  it("on duty today", () => expect(filterStaff("on", list, new Set(), new Set(["b"])).map((e) => e.id)).toEqual(["b"]));
});
