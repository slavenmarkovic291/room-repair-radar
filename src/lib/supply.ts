import { z } from 'zod';
export const SUPPLY_STATUS = { new: 'New', ordered: 'Ordered', delivered: 'Delivered' };
export const supplySchema = z.object({ item:z.string().trim().min(1).max(160),department_id:z.string().uuid(),quantity:z.number().int().min(1).max(100000),vendor:z.string().max(2000).refine(v=>!v||/^https?:\/\//i.test(v),'Use an http or https vendor link'),urgency:z.enum(['low','normal','urgent']),notes:z.string().max(4000) });
export function validateSupplyAttachments(files:File[]) {
 if(files.length>6)throw new Error('Choose up to 6 attachments');
 for(const file of files){if(!['image/jpeg','image/png','image/webp','application/pdf'].includes(file.type))throw new Error('Use JPG, PNG, WebP or PDF');if(file.size>10*1024*1024)throw new Error('Each attachment must be 10 MB or smaller');}
}