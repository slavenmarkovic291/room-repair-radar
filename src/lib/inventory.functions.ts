import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';

/** Emails a low-stock / service-due summary through the hotel's own mail account, once per low-stock episode. */
export const sendInventoryAlerts = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { data: ok } = await context.supabase.rpc('can_manage_inventory');
  if (!ok) throw new Error('Supervisor access required');
  const soon = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
  const { data: items, error } = await context.supabase.from('inventory_items').select('id,name,category,quantity_in_stock,reorder_threshold,reorder_quantity,reorder_notified_at,next_service_date,is_discontinued').eq('is_discontinued', false);
  if (error) throw new Error('Inventory unavailable');
  const low = items.filter(i => i.category === 'consumables' && i.quantity_in_stock <= i.reorder_threshold && !i.reorder_notified_at);
  const due = items.filter(i => i.category !== 'consumables' && i.next_service_date && i.next_service_date <= soon);
  if (!low.length && !due.length) return { sent: false, to: '', items: 0 };
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { data: settings } = await supabaseAdmin.from('hotel_mail_settings').select('*').eq('id', 1).maybeSingle();
  if (!settings) throw new Error('Save the hotel email settings first');
  const { data: dep } = await supabaseAdmin.from('departments').select('email_recipients').ilike('name', 'maintenance').maybeSingle();
  const to = dep?.email_recipients?.[0] || (context.claims as { email?: string }).email;
  if (!to) throw new Error('No recipient email found');
  const body = [low.length ? 'LOW STOCK – please reorder:\n' + low.map(i => `- ${i.name}: ${i.quantity_in_stock} left (order ${i.reorder_quantity})`).join('\n') : '', due.length ? 'SERVICE DUE within 14 days:\n' + due.map(i => `- ${i.name}: ${i.next_service_date}`).join('\n') : ''].filter(Boolean).join('\n\n');
  try {
    const { decrypt } = await import('./notifications/crypto.server');
    const { sendSmtp } = await import('./notifications/smtp.server');
    await sendSmtp({ ...settings, port: settings.port as 465 | 587, security: settings.security as 'tls' | 'starttls', password: decrypt(settings.password_ciphertext) }, to, 'Inventory alert – Room Repair Radar', body);
  } catch { throw new Error('Email could not be sent. Check the hotel email settings.'); }
  if (low.length) await supabaseAdmin.from('inventory_items').update({ reorder_notified_at: new Date().toISOString() }).in('id', low.map(i => i.id));
  return { sent: true, to, items: low.length + due.length };
});
