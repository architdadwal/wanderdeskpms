// Pulls OTA calendars into Wanderdesk bookings.
// POST {property_id}  with the user's JWT   → syncs that property (owner/manager)
// POST {}             with header x-cron-secret → syncs every feed (pg_cron)
// Deploy with --no-verify-jwt (it checks auth itself).
import { admin, asUser, cors, json } from '../_shared/common.ts';
import { parseIcal } from '../_shared/ical.ts';

const today = () => new Date().toISOString().slice(0, 10);

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const db = admin();
  const body = await req.json().catch(() => ({}));
  const secret = Deno.env.get('CRON_SECRET');
  const isCron = !!secret && req.headers.get('x-cron-secret') === secret;

  let feedsQuery = db.from('ical_feeds').select('*, property:properties(plan, is_active)');
  if (!isCron) {
    if (!body.property_id) return json({ error: 'property_id required' }, 400);
    const user = asUser(req);
    const { data: prop } = await user.from('properties').select('id').eq('id', body.property_id).maybeSingle();
    if (!prop) return json({ error: 'Not allowed' }, 403); // RLS hides properties you're not a member of
    feedsQuery = feedsQuery.eq('property_id', body.property_id);
  }
  const { data: feeds, error } = await feedsQuery;
  if (error) return json({ error: error.message }, 500);

  const results = [];
  for (const feed of feeds || []) {
    const p = (feed as any).property;
    if (!p?.is_active || !['starter', 'pro'].includes(p.plan)) continue;
    let added = 0, updated = 0, cancelled = 0, conflicts = 0, status = '';
    try {
      const res = await fetch(feed.url, { headers: { 'User-Agent': 'Wanderdesk/1.0' } });
      if (!res.ok) throw new Error(`Channel returned ${res.status}`);
      const events = parseIcal(await res.text()).filter((e) => e.end >= today() && e.end > e.start);

      const { data: existing } = await db.from('bookings')
        .select('id, external_uid, check_in, check_out, status').eq('feed_id', feed.id);
      const byUid = new Map((existing || []).map((b) => [b.external_uid, b]));
      const seen = new Set<string>();

      for (const ev of events) {
        seen.add(ev.uid);
        const old = byUid.get(ev.uid);
        if (old) {
          if (old.check_in !== ev.start || old.check_out !== ev.end || old.status === 'cancelled') {
            const { error: e } = await db.from('bookings')
              .update({ check_in: ev.start, check_out: ev.end, status: 'confirmed' }).eq('id', old.id);
            e ? conflicts++ : updated++;
          }
        } else {
          const { error: e } = await db.from('bookings').insert({
            property_id: feed.property_id, room_id: feed.room_id, check_in: ev.start, check_out: ev.end,
            source: feed.source, status: 'confirmed', external_uid: ev.uid, feed_id: feed.id,
            notes: ev.summary, total_amount: 0,
          });
          e ? conflicts++ : added++;
        }
      }
      // bookings that disappeared from the channel were cancelled there
      for (const b of existing || []) {
        if (!seen.has(b.external_uid) && b.status === 'confirmed' && b.check_out >= today()) {
          await db.from('bookings').update({ status: 'cancelled' }).eq('id', b.id);
          cancelled++;
        }
      }
      status = `${added} new, ${updated} changed, ${cancelled} cancelled` +
        (conflicts ? `, ${conflicts} clash with existing bookings (check the calendar)` : '');
    } catch (e) {
      status = `Failed: ${(e as Error).message}`;
    }
    await db.from('ical_feeds').update({ last_synced_at: new Date().toISOString(), last_status: status }).eq('id', feed.id);
    results.push({ feed_id: feed.id, status });
  }
  return json({ synced: results.length, results });
});
