import { describe,it,expect } from 'vitest';
import { dispatchSchema,DISPATCH_STATUS,DISPATCH_TEMPLATES } from '@/lib/housekeeping-dispatch';
describe('Housekeeping dispatch rules',()=>{
  it('defaults calls to the housekeeping supervisor',()=>expect(dispatchSchema.parse({location:'Floor 2 West',title:'Help'}).target).toBe('supervisor'));
  it('has exactly Open and Done',()=>expect(Object.keys(DISPATCH_STATUS)).toEqual(['open','done']));
  it('routes towels and linen templates to laundry',()=>{
    expect(DISPATCH_TEMPLATES.find(t=>t.title==='Towels & Bath mats')?.target).toBe('laundry');
    expect(DISPATCH_TEMPLATES.find(t=>t.title==='Bed sheets & Linens')?.target).toBe('laundry');
  });
  it('routes cleaning chemicals to supply',()=>expect(DISPATCH_TEMPLATES.find(t=>t.title==='Cleaning chemicals / Sprays')?.target).toBe('supply'));
  it('allows overriding a template recipient',()=>expect(dispatchSchema.parse({...DISPATCH_TEMPLATES[3],location:'201',target:'supervisor'}).target).toBe('supervisor'));
});