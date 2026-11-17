import type { ReactNode } from 'react';
import type { Level } from '@/lib/inventory';
const CLS: Record<Level, string> = { red: 'bg-destructive text-destructive-foreground', amber: 'bg-warning text-warning-foreground', green: 'bg-success text-success-foreground' };
/** Traffic-light badge: green valid, amber due soon, red overdue. */
export const LevelBadge = ({ level, children }: { level: Level; children: ReactNode }) => <span className={`inline-block whitespace-nowrap rounded px-2 py-0.5 text-xs font-semibold ${CLS[level]}`}>{children}</span>;
