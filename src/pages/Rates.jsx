import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import Modal from '../components/Modal';
import { friendlyError, money, niceDate, today, addDays } from '../lib/format';

export default function Rates() {
  const { current, isOwner } = useAuth();
  const p = current.property;
  const [rows, setRows] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [edit, setEdit] = useState(null);
  const [err, setErr] = useState('');

  const load = async () => {
    const [s, r] = await Promise.all([
      supabase.from('rate_seasons').select('*, room:rooms(name)').eq('property_id', p.id).order('start_date'),
      supabase.from('rooms').select('id,name,base_rate').eq('property_id', p.id).order('name'),
    ]);
    setRows(s.data || []); setRooms(r.data || []);
  };
  useEffect(() => { load(); }, [p.id]);

  const save = async (e) => {
    e.preventDefault(); setErr('');
    const { id, room, created_at, ...d } = edit;
    const data = { ...d, room_id: d.room_id || null, rate: Number(d.rate), weekend_rate: d.weekend_rate === '' || d.weekend_rate == null ? null : Number(d.weekend_rate) };
    if (data.end_date < data.start_date) return setErr('End date must be on or after the start date.');
    const res = id ? await supabase.from('rate_seasons').update(data).eq('id', id)
      : await supabase.from('rate_seasons').insert({ ...data, property_id: p.id });
    if (res.error) return setErr(friendlyError(res.error));
    setEdit(null); load();
  };
  const remove = async (s) => {
    if (!window.confirm(`Delete "${s.name}"? Existing bookings keep their price.`)) return;
    await supabase.from('rate_seasons').delete().eq('id', s.id); load();
  };
  const set = (k) => (e) => setEdit({ ...edit, [k]: e.target.value });
  const t = today();

  return (
    <div className="page">
      <div className="page-head">
        <div><h1>Seasonal rates</h1><p className="muted">Set higher or lower prices for peak season, festivals and long weekends. New bookings price each night automatically.</p></div>
        {isOwner && <button className="btn primary" onClick={() => { setErr(''); setEdit({ name: '', room_id: '', start_date: t, end_date: addDays(t, 30), rate: '', weekend_rate: '' }); }}>Add season</button>}
      </div>
      <section className="panel">
        <h3>Base rates</h3>
        <p className="muted small">Used for any night not covered by a season. Change them on the Rooms page.</p>
        <div className="row gap wrap">{rooms.map((r) => <span key={r.id} className="chip">{r.name} · {money(r.base_rate, p.currency)}</span>)}</div>
      </section>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Season</th><th>Dates</th><th>Applies to</th><th>Weekday</th><th>Fri & Sat</th><th /></tr></thead>
          <tbody>
            {rows.map((s) => (
              <tr key={s.id} className={s.end_date < t ? 'faded' : ''}>
                <td><b>{s.name}</b>{s.end_date < t && <div className="muted small">Ended</div>}</td>
                <td>{niceDate(s.start_date)} → {niceDate(s.end_date)}</td>
                <td>{s.room?.name || 'All rooms'}</td>
                <td>{money(s.rate, p.currency)}</td>
                <td>{s.weekend_rate ? money(s.weekend_rate, p.currency) : <span className="muted">Same</span>}</td>
                <td className="actions">{isOwner && <><button className="btn sm ghost" onClick={() => { setErr(''); setEdit({ ...s, room_id: s.room_id || '', weekend_rate: s.weekend_rate ?? '' }); }}>Edit</button><button className="btn sm danger" onClick={() => remove(s)}>Delete</button></>}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && <p className="muted pad">No seasons yet. Try "Summer peak" (May–June) or "New Year week".</p>}
      </div>
      {edit && (
        <Modal title={edit.id ? 'Edit season' : 'Add season'} onClose={() => setEdit(null)}>
          <form className="form-grid" onSubmit={save}>
            <label className="span2">Season name<input required value={edit.name} onChange={set('name')} placeholder="e.g. Summer peak" /></label>
            <label>From<input type="date" required value={edit.start_date} onChange={set('start_date')} /></label>
            <label>To (last night)<input type="date" required value={edit.end_date} onChange={set('end_date')} /></label>
            <label className="span2">Applies to
              <select value={edit.room_id} onChange={set('room_id')}>
                <option value="">All rooms</option>
                {rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select>
            </label>
            <label>Rate per night<input type="number" min="0" required value={edit.rate} onChange={set('rate')} /></label>
            <label>Fri & Sat rate<input type="number" min="0" value={edit.weekend_rate} onChange={set('weekend_rate')} placeholder="Optional" /></label>
            <p className="muted small span2">If a room-specific season and an all-rooms season overlap, the room-specific one wins.</p>
            {err && <p className="err span2">{err}</p>}
            <button className="btn primary span2">Save season</button>
          </form>
        </Modal>
      )}
    </div>
  );
}
