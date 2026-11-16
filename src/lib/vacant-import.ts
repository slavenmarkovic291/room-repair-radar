import { z } from 'zod';
import type { Room } from './housekeeping';

export const vacantRowSchema = z.object({number:z.string(),code:z.string().nullable(),status:z.enum(['dirty','clean','inspected','unknown'])}).strict();
export const vacantPhotoSchema = z.object({report:z.enum(['vacant','other']),containsGuestNames:z.boolean(),date:z.string().nullable(),rows:z.array(vacantRowSchema)}).strict();
export type VacantRow = z.infer<typeof vacantRowSchema>;
export function roomDetails(number:string,code:string|null) {
 const n=number.toUpperCase().trim(), c=code?.toUpperCase().trim()??'';
 if(!/^(?:1(?:0[1-9]|[1-4]\d|5[0-7])|[23](?:0[1-9]|[1-6]\d|7[0-2])|HSE01)$/.test(n)) return null;
 const category=n==='HSE01'?'house':/^(SX|SP|SA|STD)/.test(c)?'standard':/^(EX|EP|EA|EXT)/.test(c)?'extended':/^(FX|FA|FP|FS)/.test(c)?'suite':null;
 if(!category)return null;
 const floor=n==='HSE01'?0:Number(n[0]);
 return {number:n,category,pet:/^(SP|EP|FP)/.test(c),ada:/^(SA|EA|FA)/.test(c),floor,wing:floor===0?'house':floor===1?'all':Number(n.slice(1))<=35?'west':'east'};
}
export function importDecision(row:VacantRow,existing:Room|undefined,permissions:{admin:boolean;inspect:boolean}) {
 if(existing?.status==='occupied')return {allowed:false,status:null,reason:'Occupied — check out manually first'};
 if(!existing&&(!permissions.admin||!roomDetails(row.number,row.code)))return {allowed:false,status:null,reason:permissions.admin?'Room category needs verification':'New room — hotel management required'};
 const status=row.status==='dirty'?'dirty':row.status==='inspected'&&permissions.inspect?'clean':null;
 return {allowed:true,status,reason:row.status==='clean'?'Clean — inspection still required':row.status==='inspected'&&!permissions.inspect?'Inspected — housekeeping approval required':row.status==='unknown'?'No explicit status — keep current status':''};
}