import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { z } from 'zod';
import { guestPhotoSchema, guestRowSchema, guestDecision, missingCheckouts, type RoomPatch } from './inhouse-import';
import { hotelToday } from './housekeeping';

export const readGuestListPhoto = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ image: z.string().regex(/^data:(image\/(png|jpe?g|webp)|application\/pdf);base64,/).max(14000000) }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: edit, error } = await context.supabase.rpc('can_edit_rooms');
    if (error || !edit) throw new Error('Front desk access required');
    if (data.image.startsWith('data:application/pdf')) {
      const { readNativeInforPdf } = await import('./infor-hms.server');
      const native = await readNativeInforPdf(data.image).catch(() => null);
      if (native?.report === 'vacant') throw new Error('This is a Vacant Room List. Use the vacant-list import instead.');
      if (native) return native;
    }
    const key = process.env['LOVABLE_API_KEY'];
    if (!key) throw new Error('Photo recognition is not configured.');
    const { readGuestListImage } = await import('./ai/inhouse.server');
    const result = guestPhotoSchema.parse(await readGuestListImage(data.image, key));
    if (result.report === 'other' || !result.rows.length) throw new Error('No In-House, Arrivals or Departures list found on this photo.');
    // Only room data leaves this function; the photo itself is never stored.
    return { report: result.report, date: result.date, rows: result.rows.map(r => ({ ...r, number: r.number.trim().toUpperCase() })) };
  });

export const saveGuestList = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ report: z.enum(['inhouse', 'arrivals', 'departures']), complete: z.boolean(), rows: z.array(guestRowSchema).max(300), selected: z.array(z.string()).max(300) }).parse(input))
  .handler(async ({ data, context }) => {
    const db = context.supabase, today = hotelToday();
    const { data: edit, error: permError } = await db.rpc('can_edit_rooms');
    if (permError || !edit) throw new Error('Front desk access required');
    const { data: rooms, error } = await db.from('hotel_rooms').select('*'); if (error) throw error;
    const pick = new Set(data.selected), saved: string[] = [], skipped: { number: string; reason: string }[] = [];
    const jobs: { room: (typeof rooms)[number]; patch: RoomPatch }[] = [];
    const seen = new Set<string>();
    for (const row of data.rows) {
      if (!pick.has(row.number) || seen.has(row.number)) continue; seen.add(row.number);
      const room = rooms.find(r => r.number === row.number);
      const d = guestDecision(data.report, row, room, today);
      if (!room || !d.patch) { skipped.push({ number: row.number, reason: d.label }); continue; }
      jobs.push({ room, patch: d.patch });
    }
    if (data.report === 'inhouse' && data.complete) for (const room of missingCheckouts(data.rows, rooms)) if (pick.has(room.number)) jobs.push({ room, patch: { status: 'dirty' } });
    for (const { room, patch } of jobs) {
      const { data: updated, error: e } = await db.from('hotel_rooms').update(patch).eq('id', room.id).eq('updated_at', room.updated_at).select('id');
      if (e || !updated?.length) skipped.push({ number: room.number, reason: e?.message ?? 'Changed on another device' }); else saved.push(room.number);
    }
    return { saved, skipped };
  });
