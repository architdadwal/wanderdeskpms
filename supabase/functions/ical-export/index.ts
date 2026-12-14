// Public calendar feed for one room. Paste this URL into Airbnb / Booking.com / MMT "import calendar".
// GET /functions/v1/ical-export?token=<room.ical_token>      (deploy with --no-verify-jwt)
import { admin, cors } from '../_shared/common.ts';
import { buildIcal } from '../_shared/ical.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const token = new URL(req.url).searchParams.get('token');
  if (!token || !/^[0-9a-f-]{36}$/i.test(token)) return new Response('Missing token', { status: 400 });

  const db = admin();
  const { data: room } = await db.from('rooms').select('id, name, property:properties(name)').eq('ical_token', token).single();
  if (!room) return new Response('Not found', { status: 404 });

  const since = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  const { data: bookings } = await db.from('bookings').select('id, check_in, check_out')
    .eq('room_id', room.id).neq('status', 'cancelled').gte('check_out', since);

  const ics = buildIcal(`${(room as any).property?.name} – ${room.name}`,
    (bookings || []).map((b) => ({ uid: `${b.id}@wanderdesk`, start: b.check_in, end: b.check_out, summary: 'Not available' })));

  return new Response(ics, {
    headers: { ...cors, 'Content-Type': 'text/calendar; charset=utf-8', 'Cache-Control': 'max-age=300' },
  });
});
