import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import Modal from '../components/Modal';
import { friendlyError, money } from '../lib/format';

const EMPTY = { name: '', room_type: 'Standard', capacity: 2, base_rate: 2000, status: 'available', notes: '' };

export default function Rooms() {
  const { current, isOwner } = useAuth();
  const p = current.property;
  const [rows, setRows] = useState([]);
  const [edit, setEdit] = useState(null);
  const [err, setErr] = useState('');

  const load = async () => {
    const { data } = await supabase.from('rooms').select('*').eq('property_id', p.id).order('name');
    setRows(data || []);
  };
  useEffect(() => { load(); }, [p.id]);

  const save = async (e) => {
    e.preventDefault(); setErr('');
    const { id, created_at, ...data } = edit;
    data.capacity = Number(data.capacity); data.base_rate = Number(data.base_rate);
    const res = id ? await supabase.from('rooms').update(data).eq('id', id)
      : await supabase.from('rooms').insert({ ...data, property_id: p.id });
    if (res.error) return setErr(friendlyError(res.error));
    setEdit(null); load();
  };
  const remove = async (r) => {
    if (!window.confirm(`Delete ${r.name}? Rooms with bookings can't be deleted; set them to maintenance instead.`)) return;
    const { error } = await supabase.from('rooms').delete().eq('id', r.id);
    if (error) setErr(error.code === '23503' ? `${r.name} has bookings, so it can't be deleted. Set it to maintenance instead.` : friendlyError(error));
    else load();
  };
  const set = (k) => (e) => setEdit({ ...edit, [k]: e.target.value });
  const full = rows.length >= p.max_rooms;

  return (
    <div className="page">
      <div className="page-head">
        <div><h1>Rooms</h1><p className="muted">{rows.length} of {p.max_rooms} rooms on the {p.plan} plan</p></div>
        {isOwner && <button className="btn primary" disabled={full || !p.is_active} onClick={() => { setErr(''); setEdit(EMPTY); }}>Add room</button>}
      </div>
      {!isOwner && <p className="muted">Only the property owner can change rooms.</p>}
      {err && !edit && <p className="err">{err}</p>}
      <div className="room-grid">
        {rows.map((r) => (
          <div className={`room-card ${r.status === 'maintenance' ? 'off' : ''}`} key={r.id}>
            <h3>{r.name}</h3>
            <p className="muted">{r.room_type} · sleeps {r.capacity}</p>
            <p className="rate">{money(r.base_rate, p.currency)}<small> / night</small></p>
            {r.status === 'maintenance' && <span className="pill st-cancelled">Maintenance</span>}
            {isOwner && <div className="row gap"><button className="btn sm ghost" onClick={() => { setErr(''); setEdit(r); }}>Edit</button><button className="btn sm danger" onClick={() => remove(r)}>Delete</button></div>}
          </div>
        ))}
      </div>
      {rows.length === 0 && <div className="empty"><p>No rooms yet. Add each room guests can book, like "Pine Room" or "Room 101".</p></div>}
      {edit && (
        <Modal title={edit.id ? `Edit ${edit.name}` : 'Add room'} onClose={() => setEdit(null)}>
          <form className="form-grid" onSubmit={save}>
            <label className="span2">Room name<input required value={edit.name} onChange={set('name')} placeholder="e.g. Valley View" /></label>
            <label>Type
              <select value={edit.room_type} onChange={set('room_type')}>
                {['Standard', 'Deluxe', 'Suite', 'Family', 'Cottage', 'Dorm bed', 'Tent'].map((x) => <option key={x}>{x}</option>)}
              </select>
            </label>
            <label>Sleeps<input type="number" min="1" value={edit.capacity} onChange={set('capacity')} /></label>
            <label>Base rate per night<input type="number" min="0" value={edit.base_rate} onChange={set('base_rate')} /></label>
            <label>Status
              <select value={edit.status} onChange={set('status')}>
                <option value="available">Available</option><option value="maintenance">Maintenance</option>
              </select>
            </label>
            <label className="span2">Notes<textarea rows="2" value={edit.notes || ''} onChange={set('notes')} /></label>
            {err && <p className="err span2">{err}</p>}
            <button className="btn primary span2">Save room</button>
          </form>
        </Modal>
      )}
    </div>
  );
}
