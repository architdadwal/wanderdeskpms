import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { METHODS, money, nightsBetween, niceDate } from '../lib/format';

export default function Invoice() {
  const { id } = useParams();
  const { memberships } = useAuth();
  const [b, setB] = useState(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    (async () => {
      const { data: no, error: e1 } = await supabase.rpc('assign_invoice', { b: id });
      if (e1) return setErr('This invoice could not be opened.');
      const { data, error } = await supabase.from('bookings')
        .select('*, room:rooms(name, room_type), guest:guests(*), payments(*)').eq('id', id).single();
      if (error) return setErr('This invoice could not be opened.');
      setB({ ...data, invoice_no: no });
    })();
  }, [id]);

  if (err) return <p className="pad err">{err}</p>;
  if (!b) return <p className="pad muted">Preparing invoice…</p>;
  const p = memberships.find((m) => m.property.id === b.property_id)?.property;
  if (!p) return <p className="pad err">Open this invoice from the property's Bookings page.</p>;
  const cur = p.currency;
  const nights = nightsBetween(b.check_in, b.check_out);
  const total = Number(b.total_amount);
  const t = Number(p.tax_percent || 0);
  const taxable = t ? total / (1 + t / 100) : total;
  const tax = total - taxable;
  const due = total - Number(b.paid_amount);
  const isGst = /gst/i.test(p.tax_label) && cur === 'INR';

  return (
    <div className="invoice-page">
      <div className="no-print row gap invoice-tools">
        <button className="btn primary" onClick={() => window.print()}>Print or save as PDF</button>
        <button className="btn ghost" onClick={() => window.close()}>Close</button>
      </div>
      <article className="invoice">
        <header className="inv-head">
          <div>
            <h1>{p.name}</h1>
            <p>{p.address}{p.city ? `, ${p.city}` : ''}</p>
            <p>{[p.phone, p.email].filter(Boolean).join(' · ')}</p>
            {p.gst_number && <p>{p.tax_label} no. {p.gst_number}</p>}
          </div>
          <div className="inv-meta">
            <h2>{due > 0 ? 'Invoice' : 'Receipt'}</h2>
            <p><b>{b.invoice_no}</b></p>
            <p>{new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
          </div>
        </header>
        <section className="inv-bill">
          <div><small>Billed to</small><p><b>{b.guest?.full_name || 'Guest'}</b></p><p>{b.guest?.phone}</p><p>{b.guest?.email}</p><p>{b.guest?.address}</p></div>
          <div><small>Stay</small><p>{niceDate(b.check_in)} to {niceDate(b.check_out)}</p><p>{nights} night{nights === 1 ? '' : 's'} · {b.adults} adult{b.adults === 1 ? '' : 's'}{b.children ? `, ${b.children} child` : ''}</p><p>{b.room?.name} ({b.room?.room_type})</p></div>
        </section>
        <table className="inv-table">
          <thead><tr><th>Description</th><th>Amount</th></tr></thead>
          <tbody>
            <tr><td>Room charges: {b.room?.name}, {nights} night{nights === 1 ? '' : 's'}{nights ? ` (avg ${money(total / nights, cur)}/night)` : ''}</td><td>{money(t ? taxable : total, cur)}</td></tr>
            {t > 0 && (isGst ? <>
              <tr><td>CGST @ {t / 2}%</td><td>{money(tax / 2, cur)}</td></tr>
              <tr><td>SGST @ {t / 2}%</td><td>{money(tax / 2, cur)}</td></tr>
            </> : <tr><td>{p.tax_label} @ {t}%</td><td>{money(tax, cur)}</td></tr>)}
            <tr className="inv-total"><td>Total</td><td>{money(total, cur)}</td></tr>
            {(b.payments || []).sort((x, y) => x.paid_at.localeCompare(y.paid_at)).map((x) => (
              <tr key={x.id} className="inv-pay"><td>{x.amount < 0 ? 'Refund' : 'Paid'} on {new Date(x.paid_at).toLocaleDateString('en-IN')} · {METHODS[x.method]}{x.reference ? ` · ${x.reference}` : ''}</td><td>−{money(x.amount, cur)}</td></tr>
            ))}
            <tr className="inv-total"><td>{due > 0 ? 'Balance due' : 'Balance'}</td><td>{money(Math.max(due, 0), cur)}</td></tr>
          </tbody>
        </table>
        <footer className="inv-foot">Thank you for staying with us. Check-out time is {p.checkout_time?.slice(0, 5)}.</footer>
      </article>
    </div>
  );
}
