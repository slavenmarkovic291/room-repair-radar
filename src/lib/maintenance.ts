import { z } from 'zod';
export const requestSchema = z.object({ title: z.string().trim().min(1).max(160), location: z.string().trim().min(1).max(100), description: z.string().max(4000), priority: z.enum(['low','normal','urgent']) });
export const MAINTENANCE_STATUS: Record<string,string> = { new: 'New', in_work: 'In work', finished: 'Finished' };
export function validatePhotos(files: File[]) {
  if (files.length > 6) throw new Error('Choose up to 6 photos');
  for (const file of files) {
    if (!['image/jpeg','image/jpg','image/png','image/webp','image/heic','image/heif','image/heic-sequence','image/heif-sequence',''].includes(file.type)) throw new Error('Use JPG, PNG, WebP or HEIC photos');
    if (file.size > 10 * 1024 * 1024) throw new Error('Each photo must be 10 MB or smaller');
  }
}