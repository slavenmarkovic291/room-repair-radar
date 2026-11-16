import { describe,it,expect } from 'vitest';
import { supplySchema,SUPPLY_STATUS } from '@/lib/supply';
describe('Supply rules',()=>{
 it('uses the three requested order statuses',()=>{expect(Object.keys(SUPPLY_STATUS)).toEqual(['new','ordered','delivered']);});
 it('rejects unsafe vendor links',()=>{expect(supplySchema.safeParse({item:'Batteries',department_id:'00000000-0000-4000-8000-000000000001',quantity:1,vendor:'javascript:alert(1)',urgency:'normal',notes:''}).success).toBe(false);});
});