import { z } from 'zod';
export const DISPATCH_TARGETS = { supervisor: 'Housekeeping lead', supply: 'Supply', laundry: 'Laundry' };
export type DispatchTarget = keyof typeof DISPATCH_TARGETS;
export const DISPATCH_STATUS = { open: 'Open', done: 'Done' };
export const dispatchSchema = z.object({ location: z.string().trim().min(1).max(160), title: z.string().trim().min(1).max(160), note: z.string().max(2000).default(''), target: z.enum(['supervisor','supply','laundry']).default('supervisor'), urgent: z.boolean().default(false) });
export const DISPATCH_TEMPLATES: { title: string; target: DispatchTarget }[] = [
  { title: 'Inspection ready', target: 'supervisor' }, { title: 'Extra hands / Assistance', target: 'supervisor' }, { title: 'Question / Delay', target: 'supervisor' },
  { title: 'Towels & Bath mats', target: 'laundry' }, { title: 'Bed sheets & Linens', target: 'laundry' }, { title: 'Pillowcases & Duvets', target: 'laundry' },
  { title: 'Cleaning chemicals / Sprays', target: 'supply' }, { title: 'Trash bags & Liners', target: 'supply' }, { title: 'Toilet paper / Kleenex', target: 'supply' }, { title: 'Guest amenities', target: 'supply' },
];