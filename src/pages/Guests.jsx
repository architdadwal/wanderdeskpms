import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import Modal from '../components/Modal';
import { friendlyError } from '../lib/format';

const EMPTY = { full_name: '', phone: '', email: '', nationality: 'Indian', id_type: 'Aadhaar', id_number: '', address: '', notes: '' };

export default function Guests() {
  const { current } = useAuth();
  const pid = current.property.id;
  const [rows, setRows] = useState([]);
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState(null);
  const [err, setErr] = useState('');

  const load = async () => {
    const { data } = await supabase.from('guests').select('*, bookings(count)').eq('property_id', pid).order('created_at', { ascending: false }).limit(500);
    setRows(data || []);
  };
  useEffect(() => { load(); }, [pid]);

  const save = async (e) => {
    e.preventDefault(); setErr('');
    const { id, bookings, created_at, ...data } = edit;
    const res = id
      ? await supabase.from('guests').update(data).eq('id', id)
      : await supabase.from('guests').insert({ ...data, property_id: pid });
    if (res.error) return setErr(friendlyError(res.error));
    setEdit(null); load();
  };
  const set = (k) => (e) => setEdit({ ...edit, [k]: e.target.value });
  const list = rows.filter((g) => !q || `${g.full_name} ${g.phone} ${g.email}`.toLowerCase().includes(q.toLowerCase()));

  return (
    <div className="page">
      <div className="page-head"><h1>Guests</h1><button className="btn primary" onClick={() => setEdit(EMPTY)}>Add guest</button></div>
      <input className="search" placeholder="Search by name, phone or email" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="table-wrap">
        <table>
          <thead><tr><th>Name</th><th>Phone</th><th>ID</th><th>Stays</th><th /></tr></thead>
          <tbody>
            {list.map((g) => (
              <tr key={g.id}>
                <td><b>{g.full_name}</b><div className="muted small">{g.email}</div></td>
                <td>{g.phone}</td>
                <td>{g.id_number ? `${g.id_type} · ${g.id_number}` : <span className="due small">ID missing</span>}</td>
                <td>{g.bookings?.[0]?.count ?? 0}</td>
                <td className="actions"><button className="btn sm ghost" onClick={() => setEdit(g)}>Edit</button></td>
              </tr>
            ))}
          </tbody>
        </table>
        {list.length === 0 && <p className="muted pad">No guests yet. They're added automatically when you make a booking.</p>}
      </div>
      {edit && (
        <Modal title={edit.id ? 'Edit guest' : 'Add guest'} onClose={() => setEdit(null)}>
          <form className="form-grid" onSubmit={save}>
            <label className="span2">Full name<input required value={edit.full_name || ''} onChange={set('full_name')} /></label>
            <label>Phone<input value={edit.phone || ''} onChange={set('phone')} /></label>
            <label>Email<input type="email" value={edit.email || ''} onChange={set('email')} /></label>
            <label>Nationality<input value={edit.nationality || ''} onChange={set('nationality')} /></label>
            <label>ID type
              <select value={edit.id_type || ''} onChange={set('id_type')}>
                {['Aadhaar', 'Passport', 'Driving licence', 'Voter ID', 'PAN', 'Other'].map((x) => <option key={x}>{x}</option>)}
              </select>
            </label>
            <label className="span2">ID number<input value={edit.id_number || ''} onChange={set('id_number')} /></label>
            <label className="span2">Address<textarea rows="2" value={edit.address || ''} onChange={set('address')} /></label>
            <label className="span2">Notes<textarea rows="2" value={edit.notes || ''} onChange={set('notes')} placeholder="Preferences, allergies, repeat guest…" /></label>
            {err && <p className="err span2">{err}</p>}
            <button className="btn primary span2">Save guest</button>
          </form>
        </Modal>
      )}
    </div>
  );
}
