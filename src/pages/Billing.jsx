import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { PLANS } from '../lib/plans';
import { money } from '../lib/format';

const loadCheckout = () => new Promise((resolve, reject) => {
  if (window.Razorpay) return resolve();
  const s = document.createElement('script');
  s.src = 'https://checkout.razorpay.com/v1/checkout.js';
  s.onload = resolve; s.onerror = () => reject(new Error('Could not load Razorpay. Check your connection.'));
  document.body.appendChild(s);
});

const STATUS = { active: 'Active', pending: 'Waiting for payment', past_due: 'Payment failed, retrying', cancelling: 'Ends at period end', cancelled: 'Cancelled', halted: 'Stopped after failed payments', completed: 'Completed' };

export default function Billing() {
  const { current, isOwner, profile, refresh } = useAuth();
  const p = current.property;
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  if (!isOwner) return <Navigate to="/app" replace />;

  const upgrade = async (plan) => {
    setErr(''); setMsg(''); setBusy(plan);
    try {
      await loadCheckout();
      const { data, error } = await supabase.functions.invoke('billing', { body: { action: 'create', property_id: p.id, plan } });
      if (error || data?.error) throw new Error(data?.error || 'Billing is not set up yet. Deploy the billing function (see README).');
      new window.Razorpay({
        key: data.key_id, subscription_id: data.subscription_id,
        name: 'Wanderdesk', description: `${PLANS[plan].name} plan for ${p.name}`,
        prefill: { name: profile?.full_name, email: profile?.email, contact: profile?.phone },
        theme: { color: '#1F5C4E' },
        handler: () => { setMsg('Payment received. Your plan will update in a few seconds.'); setTimeout(refresh, 5000); setTimeout(refresh, 15000); },
        modal: { ondismiss: () => setBusy('') },
      }).open();
    } catch (e) { setErr(e.message); }
    setBusy('');
  };
  const cancel = async () => {
    if (!window.confirm('Cancel your subscription? You keep your plan until the current period ends, then move to Free.')) return;
    const { data, error } = await supabase.functions.invoke('billing', { body: { action: 'cancel', property_id: p.id } });
    if (error || data?.error) return setErr(data?.error || 'Could not cancel. Try again.');
    setMsg('Subscription will end at the close of this billing period.'); refresh();
  };

  return (
    <div className="page">
      <h1>Plan & billing</h1>
      <div className="summary">
        You're on <b>{PLANS[p.plan]?.name || p.plan}</b> ({STATUS[p.plan_status] || p.plan_status}) with up to {p.max_rooms} rooms.
        {p.plan_renews_at && <> Renews {new Date(p.plan_renews_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}.</>}
      </div>
      {err && <p className="err">{err}</p>}
      {msg && <p className="ok">{msg}</p>}
      <div className="plans">
        {Object.entries(PLANS).map(([k, pl]) => {
          const isCurrent = p.plan === k;
          return (
            <div key={k} className={`plan ${isCurrent ? 'plan-on' : ''}`}>
              <h3>{pl.name}</h3>
              <p className="plan-price">{pl.price ? money(pl.price, 'INR') : 'Free'}{pl.price > 0 && <small> / month</small>}</p>
              <ul>{pl.perks.map((x) => <li key={x}>{x}</li>)}</ul>
              {isCurrent ? <span className="pill st-checked_in">Current plan</span>
                : k !== 'free' && <button className="btn primary full" disabled={!!busy} onClick={() => upgrade(k)}>{busy === k ? 'Opening…' : `Choose ${pl.name}`}</button>}
            </div>
          );
        })}
      </div>
      {p.plan !== 'free' && p.plan_status === 'active' && <button className="link-btn" onClick={cancel}>Cancel subscription</button>}
      <p className="muted small">Payments are handled by Razorpay (UPI, cards, netbanking). Downgrading never deletes rooms; it only stops you adding more above the plan limit.</p>
    </div>
  );
}
