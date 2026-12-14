// Razorpay subscriptions for property owners.
// POST {action:'create', property_id, plan}  → {subscription_id, key_id}
// POST {action:'cancel', property_id}        → cancels at end of current cycle
import { admin, asUser, cors, json } from '../_shared/common.ts';

const KEY_ID = Deno.env.get('RAZORPAY_KEY_ID')!;
const KEY_SECRET = Deno.env.get('RAZORPAY_KEY_SECRET')!;
const PLAN_IDS: Record<string, string | undefined> = {
  starter: Deno.env.get('RAZORPAY_PLAN_STARTER'),
  pro: Deno.env.get('RAZORPAY_PLAN_PRO'),
};

const rzp = async (path: string, body: unknown) => {
  const res = await fetch(`https://api.razorpay.com/v1/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Basic ' + btoa(`${KEY_ID}:${KEY_SECRET}`) },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error?.description || 'Razorpay request failed');
  return data;
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const { action, property_id, plan } = await req.json();
    const user = asUser(req);
    const { data: { user: me } } = await user.auth.getUser();
    if (!me) return json({ error: 'Sign in first' }, 401);
    const { data: m } = await user.from('property_members').select('role')
      .eq('property_id', property_id).eq('user_id', me.id).maybeSingle();
    if (m?.role !== 'owner') return json({ error: 'Only the owner can manage billing' }, 403);

    const db = admin();
    const { data: prop } = await db.from('properties').select('*').eq('id', property_id).single();

    if (action === 'create') {
      if (!PLAN_IDS[plan]) return json({ error: 'Unknown plan' }, 400);
      const sub = await rzp('subscriptions', {
        plan_id: PLAN_IDS[plan], total_count: 120, customer_notify: 1,
        notes: { property_id, plan, property_name: prop.name },
      });
      await db.from('properties').update({ razorpay_subscription_id: sub.id, plan_status: 'pending' }).eq('id', property_id);
      return json({ subscription_id: sub.id, key_id: KEY_ID });
    }
    if (action === 'cancel') {
      if (!prop.razorpay_subscription_id) return json({ error: 'No active subscription' }, 400);
      await rzp(`subscriptions/${prop.razorpay_subscription_id}/cancel`, { cancel_at_cycle_end: 1 });
      await db.from('properties').update({ plan_status: 'cancelling' }).eq('id', property_id);
      return json({ ok: true });
    }
    return json({ error: 'Unknown action' }, 400);
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
});
