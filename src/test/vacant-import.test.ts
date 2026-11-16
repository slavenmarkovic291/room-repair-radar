import {describe,it,expect} from 'vitest';
import {roomDetails,importDecision} from '@/lib/vacant-import';
import type {Room} from '@/lib/housekeeping';
const permissions={admin:true,inspect:true};
describe('Vacant list import rules',()=>{
 it('imports explicit dirty status',()=>expect(importDecision({number:'201',code:'SX1QM2',status:'dirty'},undefined,permissions).status).toBe('dirty'));
 it('does not release merely clean rooms without inspection',()=>expect(importDecision({number:'201',code:'SX1QM2',status:'clean'},undefined,permissions).status).toBe(null));
 it('requires housekeeping permission to import inspected status',()=>{const r={number:'201',code:'SX1QM2',status:'inspected' as const};expect(importDecision(r,undefined,{admin:true,inspect:false}).status).toBe(null);expect(importDecision(r,undefined,permissions).status).toBe('clean');});
 it('never overwrites occupied rooms',()=>expect(importDecision({number:'201',code:'SX1QM2',status:'dirty'},{status:'occupied'} as Room,permissions).allowed).toBe(false));
 it('unknown vacant status stays unchanged',()=>expect(importDecision({number:'201',code:'SX1QM2',status:'unknown'},undefined,permissions).status).toBe(null));
 it('only management adds inventory',()=>expect(importDecision({number:'201',code:'SX1QM2',status:'dirty'},undefined,{admin:false,inspect:true}).allowed).toBe(false));
 it('maps PMS pet and ADA categories and correct corridor',()=>{expect(roomDetails('235','EP1QL2')).toMatchObject({category:'extended',pet:true,wing:'west'});expect(roomDetails('336','FA2ML5')).toMatchObject({category:'suite',ada:true,wing:'east'});expect(roomDetails('101','unreadable')).toBe(null);});
});