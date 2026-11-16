import { useSyncExternalStore } from "react";

/** One department choice shared by every tab, kept until the user picks another. */
const KEY = "hotel-suite.active-department";
const listeners = new Set<() => void>();
let mem = "";

function read() {
  try { return window.localStorage.getItem(KEY) ?? mem; } catch { return mem; }
}

export function setActiveDept(id: string) {
  mem = id;
  try { window.localStorage.setItem(KEY, id); } catch { /* storage unavailable */ }
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

/** Returns [chosen id if it is one of the choices, otherwise the first choice; setter]. */
export function useActiveDept(choices: string[], fallback?: string): [string, (id: string) => void] {
  const sel = useSyncExternalStore(subscribe, read, () => "");
  const id = choices.includes(sel) ? sel : fallback && choices.includes(fallback) ? fallback : choices[0] ?? "";
  return [id, setActiveDept];
}
