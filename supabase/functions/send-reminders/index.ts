// Supabase Edge Function: send-reminders
// Deploy with: supabase functions deploy send-reminders
// Schedule daily via Supabase Cron (pg_cron) passing header: Authorization: Bearer <CRON_SECRET>
// Required secrets: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, CRON_SECRET

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

interface ReminderRow {
  id: string;
  user_id: string;
  title: string;
  due_date: string;
  amount_minor: number;
  offset_days: number[];
}

function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405 });
  }

  // Enforce shared bearer secret for scheduled invocation — reject unauthenticated callers
  const cronSecret = Deno.env.get('CRON_SECRET');
  if (!cronSecret) {
    return new Response(JSON.stringify({ error: 'CRON_SECRET not configured' }), { status: 500 });
  }
  const authHeader = req.headers.get('Authorization') ?? '';
  const expected = `Bearer ${cronSecret}`;
  if (!timingSafeEqualStr(authHeader, expected)) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceKey) {
    return new Response(JSON.stringify({ error: 'Missing Supabase env secrets' }), { status: 500 });
  }

  const supabase = createClient(supabaseUrl, serviceKey);
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Colombo' }).format(new Date());

  const { data: reminders, error } = await supabase
    .from('reminders')
    .select('id, user_id, title, due_date, amount_minor, offset_days')
    .is('deleted_at', null)
    .eq('is_completed', false);

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  }

  let queued = 0;
  for (const r of (reminders ?? []) as ReminderRow[]) {
    const dueMs = Date.parse(`${r.due_date}T00:00:00Z`);
    const todayMs = Date.parse(`${today}T00:00:00Z`);
    const diff = Math.round((dueMs - todayMs) / 86_400_000);
    if (!r.offset_days.includes(diff)) continue;

    const dedupeKey = `rem-push:${r.id}:${r.due_date}:${diff}`;
    const amountLkr = (r.amount_minor / 100).toLocaleString('en-LK', { minimumFractionDigits: 2 });

    const { error: insertErr } = await supabase.from('notifications').insert({
      user_id: r.user_id,
      title: diff === 0 ? `Due Today: ${r.title}` : `Due in ${diff} day(s): ${r.title}`,
      body: `Rs. ${amountLkr} due on ${r.due_date}`,
      category: 'reminder',
      dedupe_key: dedupeKey,
      related_path: '/reminders',
    });

    if (!insertErr) queued++;
  }

  return new Response(
    JSON.stringify({ ok: true, date: today, notifications_created: queued }),
    { headers: { 'Content-Type': 'application/json' } },
  );
});
