import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { friendlyError } from '../lib/format';

export default function Team() {
  const { current, isOwner, session } = useAuth();
  const pid = current.property.id;
  const [members, setMembers] = useState([]);
  const [invites, setInvites] = useState([]);
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const load = async () => {
    const [m, i] = await Promise.all([
      supabase.from('property_members').select('role, user_id, profile:profiles(full_name,email,phone)').eq('property_id', pid),
      supabase.from('invites').select('*').eq('property_id', pid).eq('accepted', false).order('created_at'),
    ]);
    setMembers(m.data || []); setInvites(i.data || []);
  };
  useEffect(() => { load(); }, [pid]);
  if (!isOwner) return <Navigate to="/app" replace />;

  const invite = async (e) => {
    e.preventDefault(); setErr(''); setMsg('');
    const { error } = await supabase.from('invites').insert({ property_id: pid, email: email.trim().toLowerCase(), role: 'manager' });
    if (error) return setErr(error.code === '23505' ? 'That email is already invited.' : friendlyError(error));
    setMsg(`Invited ${email}. Ask them to sign up at ${window.location.origin}/signup choosing "I was invited as manager". If they already have an account, they just sign in.`);
    setEmail(''); load();
  };
  const removeMember = async (m) => {
    if (!window.confirm(`Remove ${m.profile?.email} from this property?`)) return;
    const { error } = await supabase.from('property_members').delete().eq('property_id', pid).eq('user_id', m.user_id);
    if (error) setErr(friendlyError(error)); else load();
  };
  const cancelInvite = async (i) => { await supabase.from('invites').delete().eq('id', i.id); load(); };

  return (
    <div className="page">
      <h1>Team</h1>
      <p className="muted">Managers can handle bookings, guests and payments. Only owners can change rooms, settings and team.</p>
      <form className="row gap wrap panel" onSubmit={invite}>
        <input type="email" required className="grow" placeholder="Manager's email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <button className="btn primary">Invite manager</button>
      </form>
      {msg && <p className="ok">{msg}</p>}
      {err && <p className="err">{err}</p>}
      <section className="panel">
        <h3>People with access</h3>
        <ul className="plain">
          {members.map((m) => (
            <li key={m.user_id} className="row between">
              <div><b>{m.profile?.full_name || m.profile?.email}</b><div className="muted small">{m.profile?.email} · {m.role === 'owner' ? 'Owner' : 'Manager'}</div></div>
              {m.role === 'manager' && m.user_id !== session.user.id && <button className="btn sm danger" onClick={() => removeMember(m)}>Remove</button>}
            </li>
          ))}
        </ul>
      </section>
      {invites.length > 0 && (
        <section className="panel">
          <h3>Waiting to join</h3>
          <ul className="plain">
            {invites.map((i) => (
              <li key={i.id} className="row between"><span>{i.email}</span><button className="btn sm ghost" onClick={() => cancelInvite(i)}>Cancel invite</button></li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
