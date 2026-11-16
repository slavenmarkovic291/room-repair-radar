// @vitest-environment node
import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { describe, expect, it } from "vitest";

const url = process.env["SUPABASE_URL"];
const key = process.env["SUPABASE_PUBLISHABLE_KEY"];

describe.skipIf(!url || !key)("Scheduling data API security", () => {
  for (const table of ["employees", "absences", "shifts", "department_shifts", "occupancy_forecast"]) {
    it(`denies anonymous access to ${table}`, async () => {
      const response = await fetch(`${url}/rest/v1/${table}?select=*&limit=1`, { headers: { apikey: key ?? "" } });
      expect([401, 403]).toContain(response.status);
      const body = await response.json();
      expect(Array.isArray(body)).toBe(false);
    });
  }

  it("denies anonymous email-to-login lookup", async () => {
    const response = await fetch(`${url}/rest/v1/rpc/user_id_by_email`, {
      method: "POST", headers: { apikey: key ?? "", "Content-Type": "application/json" },
      body: JSON.stringify({ _email: "nonexistent-security-fixture@example.invalid" }),
    });
    expect([401, 403, 404]).toContain(response.status);
  });

  it("preserves real signed-in superuser access to employees and plans", async () => {
    const session = JSON.parse(await readFile(`${homedir()}/.cache/lovable-auth/session.json`, "utf8"));
    const token = session.session.access_token;
    expect(typeof token).toBe("string");
    for (const table of ["employees", "shifts", "department_shifts", "occupancy_forecast"]) {
      const response = await fetch(`${url}/rest/v1/${table}?select=*&limit=1`, { headers: { apikey: key ?? "", Authorization: `Bearer ${token}` } });
      expect(response.status, table).toBe(200);
      expect(await response.json(), table).toHaveLength(1);
    }
    const lookup = await fetch(`${url}/rest/v1/rpc/user_id_by_email`, {
      method: "POST", headers: { apikey: key ?? "", Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ _email: "nonexistent-security-fixture@example.invalid" }),
    });
    expect([401, 403, 404]).toContain(lookup.status);
  });
});
