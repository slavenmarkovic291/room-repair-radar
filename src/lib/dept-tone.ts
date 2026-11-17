import type { CSSProperties } from "react";
import { onColor, useDepartments } from "./data";

export type Tone = { color: string; fg: string };

const rgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.replace("#", "").padEnd(6, "0").slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

/** Same colour, semi-transparent — for soft tinted button backgrounds. */
export const alpha = (hex: string, a: number) => `rgba(${rgb(hex).join(", ")}, ${a})`;

/** Same colour, darker — for the hover state of a solid button. */
export const shade = (hex: string, amount: number) =>
  `rgb(${rgb(hex).map((v) => Math.round(v * (1 - amount))).join(", ")})`;

/** Same hue, dark enough to read on a light background. */
export function readable(hex: string) {
  const [r, g, b] = rgb(hex);
  const l = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  if (l <= 0.45) return hex;
  const k = 0.42 / l;
  return `#${[r, g, b].map((v) => Math.round(v * k).toString(16).padStart(2, "0")).join("")}`;
}

export const tone = (color: string): Tone => ({ color, fg: onColor(color) });

/** House colour for controls that belong to no single department (the schedule). */
export const HOUSE: Tone = tone("#1e3a5f");

/** Colour of the root department with this name, e.g. "Housekeeping". */
export function useDeptTone(name: string): Tone {
  const deps = useDepartments();
  const key = name.toLowerCase();
  const root =
    deps.find((d) => !d.parent_id && d.name.toLowerCase() === key) ??
    deps.find((d) => !d.parent_id && d.name.toLowerCase().includes(key));
  return tone(root?.color || "#64748b");
}

const vars = (bg: string, bgHover: string, ink: string, line: string, shadow: string): CSSProperties => ({
  ["--tone-bg" as string]: bg,
  ["--tone-bg-hover" as string]: bgHover,
  ["--tone-ink" as string]: ink,
  ["--tone-line" as string]: line,
  ["--tone-shadow" as string]: shadow,
});

/** Solid department colour — for the main action of a screen. */
export const solid = (t: Tone): CSSProperties => vars(t.color, shade(t.color, 0.16), t.fg, t.color, "0 1px 2px 0 rgb(0 0 0 / 0.05)");

/** Tab or filter pill: lightly tinted when idle, solid department colour when selected. */
export function pill(t: Tone, active: boolean): CSSProperties {
  if (active) return vars(t.color, shade(t.color, 0.16), t.fg, t.color, `0 2px 10px -2px ${alpha(t.color, 0.65)}`);
  return vars(alpha(t.color, 0.14), alpha(t.color, 0.28), readable(t.color), alpha(t.color, 0.55), "none");
}

/** Action colours for tinted pills/badges: primary blue, success green, warning amber, danger red, neutral slate. */
export const ACTION = { primary: tone("#4338ca"), success: tone("#059669"), warning: tone("#d97706"), danger: tone("#dc2626"), neutral: tone("#475569") } as const;
export type ActionKind = keyof typeof ACTION;
