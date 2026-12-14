import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import Modal from '../components/Modal';
import { addDays, friendlyError, METHODS, money, nightsBetween, niceDate, SOURCES, statusLabel, today } from '../lib/format';
import { priceStay } from '../lib/pricing';
import { fillTemplate, TEMPLATE_NAMES, TEMPLATES, waLink } from '../lib/whatsapp';

const TABS = [['upcoming', 'Upcoming'], ['inhouse', 'In house'], ['past', 'Past & cancelled'], ['all', 'All']];

export default function Bookings() {
  const { current } = useAuth();
  const p = current.property;
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = useState('upcoming');
  const [q, setQ] = useState('');
  const [rows, setRows] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [seasons, setSeasons] = useState([]);
  const [payFor, setPayFor] = useState(null);
  const [waFor, setWaFor] = useState(null);
  const [err, setErr] = useState('');
  const isNew = params.get('new') === '1';

  const load = useCallback(async () => {
    let query = supabase.from('bookings').select('*, room:rooms(name), guest:guests(full_name,phone)').eq('property_id', p.id);
    if (tab === 'upcoming') query = query.eq('status', 'confirmed').gte('check_out', today()).order('check_in');
    else if (tab === 'inhouse') query = query.eq('status', 'checked_in').order('check_out');
    else if (tab === 'past') query = query.in('status', ['checked_out', 'cancelled']).order('check_in', { ascending: false });
    else query = query.order('check_in', { ascending: false });
    const { data } = await query.limit(300);
    setRows(data || []);
  }, [p.id, tab]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    supabase.from('rooms').select('*').eq('property_id', p.id).order('name').then(({ data }) => setRooms(data || []));
    supabase.from('rate_seasons').select('*').eq('property_id', p.id).then(({ data }) => setSeasons(data || []));
  }, [p.id]);

  const update = async (b, patch) => {
    setErr('');
    const { error } = await supabase.from('bookings').update(patch).eq('id', b.id);
    if (error) setErr(friendlyError(error)); else load();
  };

  const filtered = rows.filter((b) => !q || `${b.guest?.full_name} ${b.guest?.phone} ${b.room?.name} ${b.invoice_no}`.toLowerCase().includes(q.toLowerCase()));

  return (
    <div className="page">
      <div className="page-head">
        <h1>Bookings</h1>
        <button className="btn primary" onClick={() => setParams({ new: '1' })} disabled={!p.is_active}>New booking</button>
      </div>
      <div className="row gap wrap">
        <div className="seg">
          {TABS.map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}
        </div>
        <input className="search" placeholder="Search guest, phone, room or invoice" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {err && <p className="err">{err}</p>}
      <div className="table-wrap">
        <table>
          <thead><tr><th>Guest</th><th>Room</th><th>Stay</th><th>Amount</th><th>Status</th><th /></tr></thead>
          <tbody>
            {filtered.map((b) => {
              const due = Number(b.total_amount) - Number(b.paid_amount);
              const fromChannel = !!b.external_uid;
              return (
                <tr key={b.id}>
                  <td><b>{b.guest?.full_name || (fromChannel ? `${SOURCES[b.source]} guest` : '—')}</b><div className="muted small">{b.guest?.phone}</div></td>
                  <td>{b.room?.name}</td>
                  <td>{niceDate(b.check_in)} → {niceDate(b.check_out)}<div className="muted small">{nightsBetween(b.check_in, b.check_out)} nights · {SOURCES[b.source] || b.source}{fromChannel && ' (synced)'}</div></td>
                  <td>{money(b.total_amount, p.currency)}
                    {b.status !== 'cancelled' && (due > 0 ? <div className="due small">Due {money(due, p.currency)}</div> : Number(b.total_amount) > 0 && <div className="paid small">Paid</div>)}
                  </td>
                  <td><span className={`pill st-${b.status}`}>{statusLabel[b.status]}</span></td>
                  <td className="actions">
                    {b.status === 'confirmed' && <button className="btn sm" onClick={() => update(b, { status: 'checked_in' })}>Check in</button>}
                    {b.status === 'checked_in' && <button className="btn sm" onClick={() => update(b, { status: 'checked_out' })}>Check out</button>}
                    {b.status !== 'cancelled' && <button className="btn sm ghost" onClick={() => setPayFor(b)}>Payments</button>}
                    {b.guest?.phone && <button className="btn sm ghost wa" onClick={() => setWaFor(b)}>WhatsApp</button>}
                    {b.status !== 'cancelled' && <Link className="btn sm ghost" to={`/invoice/${b.id}`} target="_blank">Invoice</Link>}
                    {b.status === 'confirmed' && <button className="btn sm danger" onClick={() => window.confirm('Cancel this booking? The room will be freed for these dates.') && update(b, { status: 'cancelled' })}>Cancel</button>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {filtered.length === 0 && <p className="muted pad">No bookings here yet.</p>}
      </div>

      {isNew && (
        <Modal title="New booking" wide onClose={() => setParams({})}>
          <BookingForm property={p} rooms={rooms} seasons={seasons} initRoom={params.get('room')} initDate={params.get('date')}
            onDone={(b) => { setParams({}); setTab('upcoming'); load(); if (b?.guest?.phone) setWaFor(b); }} />
        </Modal>
      )}
      {payFor && <PaymentsModal booking={payFor} property={p} onClose={() => { setPayFor(null); load(); }} />}
      {waFor && <WhatsAppModal booking={waFor} property={p} onClose={() => setWaFor(null)} />}
    </div>
  );
}

function BookingForm({ property, rooms, seasons, initRoom, initDate, onDone }) {
  const start = initDate && initDate >= today() ? initDate : today();
  const [f, setF] = useState({
    room_id: initRoom || '', check_in: start, check_out: addDays(start, 1),
    full_name: '', phone: '', email: '', adults: 2, children: 0,
    total_override: '', paid: 0, method: 'upi', source: 'walk_in', notes: '',
  });
  const [busyRooms, setBusyRooms] = useState(new Set());
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  const room = rooms.find((r) => r.id === f.room_id);
  const quote = priceStay(room, seasons, f.check_in, f.check_out);
  const nights = quote.nights.length;
  const total = f.total_override !== '' ? Number(f.total_override) : quote.total;
  const seasonNames = [...new Set(quote.nights.map((n) => n.season).filter(Boolean))];

  useEffect(() => {
    if (f.check_out <= f.check_in) return;
    supabase.from('bookings').select('room_id').eq('property_id', property.id).neq('status', 'cancelled')
      .lt('check_in', f.check_out).gt('check_out', f.check_in)
      .then(({ data }) => setBusyRooms(new Set((data || []).map((x) => x.room_id))));
  }, [f.check_in, f.check_out, property.id]);

  const submit = async (e) => {
    e.preventDefault(); setErr('');
    if (nights < 1) return setErr('Check-out must be after check-in.');
    if (!f.room_id) return setErr('Choose a room.');
    setSaving(true);
    let guestId = null;
    if (f.phone) {
      const { data } = await supabase.from('guests').select('id').eq('property_id', property.id).eq('phone', f.phone).limit(1);
      guestId = data?.[0]?.id || null;
    }
    if (!guestId) {
      const { data, error } = await supabase.from('guests')
        .insert({ property_id: property.id, full_name: f.full_name, phone: f.phone || null, email: f.email || null })
        .select('id').single();
      if (error) { setSaving(false); return setErr(friendlyError(error)); }
      guestId = data.id;
    }
    const { data: b, error } = await supabase.from('bookings').insert({
      property_id: property.id, room_id: f.room_id, guest_id: guestId,
      check_in: f.check_in, check_out: f.check_out, adults: Number(f.adults), children: Number(f.children),
      rate: nights ? Math.round(total / nights) : 0, total_amount: total, paid_amount: 0,
      source: f.source, notes: f.notes || null,
    }).select('*, room:rooms(name), guest:guests(full_name,phone)').single();
    if (error) { setSaving(false); return setErr(friendlyError(error)); }
    if (Number(f.paid) > 0) {
      await supabase.from('payments').insert({ property_id: property.id, booking_id: b.id, amount: Number(f.paid), method: f.method, reference: 'Advance' });
      b.paid_amount = Number(f.paid);
    }
    setSaving(false);
    onDone(b);
  };

  return (
    <form onSubmit={submit} className="form-grid">
      <label>Check-in<input type="date" required value={f.check_in} onChange={set('check_in')} /></label>
      <label>Check-out<input type="date" required min={addDays(f.check_in, 1)} value={f.check_out} onChange={set('check_out')} /></label>
      <label className="span2">Room
        <select required value={f.room_id} onChange={set('room_id')}>
          <option value="">Choose a room</option>
          {rooms.map((r) => {
            const taken = busyRooms.has(r.id); const off = r.status === 'maintenance';
            return <option key={r.id} value={r.id} disabled={taken || off}>{r.name} · {r.room_type} · sleeps {r.capacity}{taken ? ' (booked)' : off ? ' (maintenance)' : ''}</option>;
          })}
        </select>
      </label>
      <label>Guest name<input required value={f.full_name} onChange={set('full_name')} /></label>
      <label>Phone<input value={f.phone} onChange={set('phone')} placeholder="Returning guests are matched by phone" /></label>
      <label>Email<input type="email" value={f.email} onChange={set('email')} /></label>
      <label>Booked via
        <select value={f.source} onChange={set('source')}>
          {Object.entries(SOURCES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </label>
      <label>Adults<input type="number" min="1" value={f.adults} onChange={set('adults')} /></label>
      <label>Children<input type="number" min="0" value={f.children} onChange={set('children')} /></label>
      <label>Total for stay<input type="number" min="0" value={f.total_override} onChange={set('total_override')} placeholder={`Auto: ${quote.total}`} /></label>
      <div className="row gap">
        <label className="grow">Advance received<input type="number" min="0" value={f.paid} onChange={set('paid')} /></label>
        <label>Via<select value={f.method} onChange={set('method')}>{Object.entries(METHODS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      </div>
      <label className="span2">Notes<textarea rows="2" value={f.notes} onChange={set('notes')} /></label>
      <div className="span2 summary">
        {nights} night{nights === 1 ? '' : 's'} · Total <b>{money(total, property.currency)}</b> · Balance {money(total - Number(f.paid || 0), property.currency)}
        {seasonNames.length > 0 && <div className="small muted">Season pricing applied: {seasonNames.join(', ')}</div>}
        {room && nights > 0 && nights <= 14 && (
          <div className="nights">{quote.nights.map((n) => <span key={n.date} title={n.season || 'Base rate'}>{new Date(n.date + 'T00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}<b>{money(n.rate, property.currency)}</b></span>)}</div>
        )}
      </div>
      {err && <p className="err span2">{err}</p>}
      <button className="btn primary span2" disabled={saving}>{saving ? 'Saving…' : 'Save booking'}</button>
    </form>
  );
}

function PaymentsModal({ booking, property, onClose }) {
  const [list, setList] = useState([]);
  const [b, setB] = useState(booking);
  const [f, setF] = useState({ amount: '', method: 'upi', reference: '' });
  const [err, setErr] = useState('');
  const due = Number(b.total_amount) - Number(b.paid_amount);
  const cur = property.currency;

  const load = async () => {
    const [{ data: pay }, { data: fresh }] = await Promise.all([
      supabase.from('payments').select('*').eq('booking_id', booking.id).order('paid_at'),
      supabase.from('bookings').select('total_amount, paid_amount').eq('id', booking.id).single(),
    ]);
    setList(pay || []); if (fresh) setB({ ...booking, ...fresh });
  };
  useEffect(() => { load(); setF((x) => ({ ...x, amount: String(Math.max(0, due)) })); }, []);

  const add = async (e) => {
    e.preventDefault(); setErr('');
    const amount = Number(f.amount);
    if (!amount) return setErr('Enter an amount. Use a negative amount for a refund.');
    const { error } = await supabase.from('payments').insert({ property_id: property.id, booking_id: booking.id, amount, method: f.method, reference: f.reference || null });
    if (error) return setErr(friendlyError(error));
    setF({ amount: '', method: f.method, reference: '' }); load();
  };
  const fixTotal = async () => {
    const v = window.prompt('Correct total for this stay', String(b.total_amount));
    if (v === null || isNaN(Number(v))) return;
    await supabase.from('bookings').update({ total_amount: Number(v) }).eq('id', booking.id); load();
  };

  return (
    <Modal title={`Payments · ${booking.guest?.full_name || booking.room?.name}`} onClose={onClose}>
      <div className="summary">Total {money(b.total_amount, cur)} · Paid {money(b.paid_amount, cur)} · <b className={due > 0 ? 'due' : 'paid'}>{due > 0 ? `Due ${money(due, cur)}` : 'Fully paid'}</b>
        {' '}<button className="link-btn small" onClick={fixTotal}>Edit total</button></div>
      <ul className="plain">
        {list.map((x) => (
          <li key={x.id} className="row between">
            <span>{new Date(x.paid_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} · {METHODS[x.method]}{x.reference ? ` · ${x.reference}` : ''}</span>
            <b className={x.amount < 0 ? 'due' : ''}>{money(x.amount, cur)}</b>
          </li>
        ))}
        {list.length === 0 && <li className="muted">No payments recorded yet.</li>}
      </ul>
      <form className="form-grid" onSubmit={add}>
        <label>Amount<input type="number" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></label>
        <label>Method<select value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })}>{Object.entries(METHODS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label className="span2">Reference<input value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} placeholder="UPI ref, card last 4…" /></label>
        {err && <p className="err span2">{err}</p>}
        <button className="btn primary span2">Record payment</button>
      </form>
    </Modal>
  );
}

function WhatsAppModal({ booking, property, onClose }) {
  const [kind, setKind] = useState('confirm');
  const tpl = kind === 'confirm' && property.whatsapp_template ? property.whatsapp_template : TEMPLATES[kind];
  const [text, setText] = useState(fillTemplate(tpl, booking, property));
  useEffect(() => { setText(fillTemplate(tpl, booking, property)); }, [kind]);

  return (
    <Modal title={`WhatsApp ${booking.guest?.full_name}`} onClose={onClose}>
      <div className="seg wrap">{Object.entries(TEMPLATE_NAMES).map(([k, v]) => <button key={k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>{v}</button>)}</div>
      <textarea rows="11" value={text} onChange={(e) => setText(e.target.value)} style={{ marginTop: '.8rem' }} />
      <p className="muted small">Opens WhatsApp on this device with the message ready. You press send.</p>
      <a className="btn primary full wa-btn" href={waLink(booking.guest?.phone, text)} target="_blank" rel="noreferrer" onClick={onClose}>Open WhatsApp</a>
    </Modal>
  );
}
