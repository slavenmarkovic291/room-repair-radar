/** Employees sign in with username + PIN. Both map to a hidden internal login. */
export const staffEmail = (username: string) => `${username.trim().toLowerCase()}@staff.shiftplan.local`;
export const staffPassword = (pin: string) => `pin-${pin.trim()}-shiftplan`;
export const validUsername = (u: string) => /^[a-z0-9._-]{3,30}$/i.test(u.trim());
export const validPin = (p: string) => /^\d{4,8}$/.test(p.trim());

/** URL slug of a department, e.g. "Front Desk" -> "frontdesk". */
export const deptSlug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, "");
