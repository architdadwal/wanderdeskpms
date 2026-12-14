// Razorpay → Wanderdesk. Set this URL in Razorpay Dashboard → Webhooks. Deploy with --no-verify-jwt.
import { admin, PLANS } from '../_shared/common.ts';

const SECRET = Deno.env.get('RAZORPAY_WEBHOOK_SECRET')!;

async function validSignature(raw: string, sig: string | null) {
  if (!sig) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(SECRET),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(raw));
  const hex = [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, '0')).join('');
  if (hex.length !== sig.length) return false;
  let diff = 0;
  for (let i = 0; i < hex.length; i++) diff |= hex.charCodeAt(i) ^ sig.charCodeAt(i);
  return diff === 0;
}

Deno.serve(async (req) => {
  const raw = await req.text();
  if (!(await validSignature(raw, req.headers.get('x-razorpay-signature')))) {
    return new Response('Bad signature', { status: 401 });
  }
  const evt = JSON.parse(raw);
  const sub = evt.payload?.subscription?.entity;
  if (!sub) return new Response('ignored');

  const db = admin();
  let propertyId = sub.notes?.property_id;
  if (!propertyId) {
    const { data } = await db.from('properties').select('id').eq('razorpay_subscription_id', sub.id).maybeSingle();
    propertyId = data?.id;
  }
  if (!propertyId) return new Response('no property');

  const plan = sub.notes?.plan in PLANS ? sub.notes.plan : 'starter';
  const renews = sub.current_end ? new Date(sub.current_end * 1000).toISOString() : null;

  switch (evt.event) {
    case 'subscription.activated':
    case 'subscription.charged':
    case 'subscription.resumed':
      await db.from('properties').update({
        plan, max_rooms: PLANS[plan].rooms, plan_status: 'active', plan_renews_at: renews,
        razorpay_subscription_id: sub.id,
      }).eq('id', propertyId);
      break;
    case 'subscription.pending':
      await db.from('properties').update({ plan_status: 'past_due' }).eq('id', propertyId);
      break;
    case 'subscription.halted':
    case 'subscription.cancelled':
    case 'subscription.completed':
      // Back to free. Existing rooms stay; only new rooms are blocked above the free limit.
      await db.from('properties').update({
        plan: 'free', max_rooms: PLANS.free.rooms, plan_status: evt.event.split('.')[1], plan_renews_at: null,
      }).eq('id', propertyId);
      break;
  }
  return new Response('ok');
});
