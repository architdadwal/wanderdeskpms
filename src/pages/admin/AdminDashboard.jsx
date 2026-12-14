import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import Brand from '../../components/Brand';
import { friendlyError, niceDate } from '../../lib/format';

import { PLANS } from '../../lib/plans';

export default function AdminDashboard() {
  const { signOut, memberships, profile } = useAuth();
  const [rows, setRows] = useState([]);
  const [q, setQ] = useState('');
  const [err, setErr] = useState('');

  const load = async () => {
    const { data, error } = await supabase.rpc('admin_properties');
    if (error) setErr(friendlyError(error)); else setRows(data || []);
  };
  useEffect(() => { load(); }, []);

  const patch = async (id, values) => {
    const { error } = await supabase.from('properties').update(values).eq('id', id);
    if (error) setErr(friendlyError(error)); else load();
  };

  const list = rows.filter((r) => !q || `${r.name} ${r.city} ${r.owner_email}`.toLowerCase().includes(q.toLowerCase()));
  const sum = (k) => rows.reduce((s, r) => s + Number(r[k]), 0);

  return (
    <div className="admin">
      <header className="admin-head">
        <Brand light />
        <div className="row gap">
          <span className="muted-light">{profile?.email}</span>
          {memberships.length > 0 && <Link className="btn sm ghost-light" to="/app">My property</Link>}
          <button className="btn sm ghost-light" onClick={signOut}>Sign out</button>
        </div>
      </header>
      <div className="page">
        <h1>All properties</h1>
        <div className="stats">
          <div><b>{rows.length}</b><span>properties</span></div>
          <div><b>{rows.filter((r) => r.plan !== 'free' && r.plan_status === 'active').length}</b><span>paying</span></div>
          <div><b>{new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(rows.filter((r) => r.plan_status === 'active').reduce((s, r) => s + (PLANS[r.plan]?.price || 0), 0))}</b><span>monthly revenue</span></div>
          <div><b>{sum('room_count')}</b><span>rooms listed</span></div>
          <div><b>{sum('booking_count')}</b><span>bookings made</span></div>
        </div>
        <input className="search" placeholder="Search property, city or owner email" value={q} onChange={(e) => setQ(e.target.value)} />
        {err && <p className="err">{err}</p>}
        <div className="table-wrap">
          <table>
            <thead><tr><th>Property</th><th>Owner</th><th>Usage</th><th>Plan</th><th>Joined</th><th>Access</th></tr></thead>
            <tbody>
              {list.map((r) => (
                <tr key={r.id}>
                  <td><b>{r.name}</b><div className="muted small">{r.city}</div></td>
                  <td>{r.owner_name}<div className="muted small">{r.owner_email}</div></td>
                  <td>{r.room_count}/{r.max_rooms} rooms<div className="muted small">{r.booking_count} bookings · {r.member_count} users</div></td>
                  <td>
                    <select value={r.plan} onChange={(e) => window.confirm(`Change ${r.name} to ${e.target.value} without payment? Use this for trials or manual deals.`) && patch(r.id, { plan: e.target.value, max_rooms: PLANS[e.target.value].rooms })}>
                      {Object.keys(PLANS).map((p) => <option key={p} value={p}>{PLANS[p].name}</option>)}
                    </select>
                    <div className="muted small">{r.plan_status}{r.plan_renews_at ? ` · renews ${niceDate(r.plan_renews_at.slice(0, 10))}` : ''}</div>
                  </td>
                  <td>{niceDate(r.created_at?.slice(0, 10))}</td>
                  <td>
                    <button className={`btn sm ${r.is_active ? 'danger' : 'primary'}`}
                      onClick={() => window.confirm(r.is_active ? `Pause ${r.name}? Their team can view but not edit.` : `Reactivate ${r.name}?`) && patch(r.id, { is_active: !r.is_active })}>
                      {r.is_active ? 'Pause' : 'Reactivate'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {list.length === 0 && <p className="muted pad">No properties have signed up yet.</p>}
        </div>
      </div>
    </div>
  );
}
