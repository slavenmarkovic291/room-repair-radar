import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { authenticateCronRequest } from '@/integrations/supabase/cron-auth';

export const Route = createFileRoute('/api/public/recurring/remind')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const denied = await authenticateCronRequest(request);
        if (denied) return denied;
        if (Number(request.headers.get('content-length') ?? 0) > 128) return new Response(null, { status: 413 });
        const input = z.object({}).strict().safeParse(await request.json().catch(() => null));
        if (!input.success) return new Response(null, { status: 400 });
        const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
        const { data, error } = await supabaseAdmin.rpc('enqueue_due_recurring_notifications');
        if (error) return new Response(null, { status: 500 });
        return Response.json({ ok: true, queued: data ?? 0 });
      },
    },
  },
});
