import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import Brand from '../../components/Brand';

export default function AdminLogin() {
  const nav = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr('');
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) { setBusy(false); return setErr('Email or password is incorrect.'); }
    const { data: prof } = await supabase.from('profiles').select('is_super_admin').eq('id', data.user.id).single();
    setBusy(false);
    if (!prof?.is_super_admin) {
      await supabase.auth.signOut();
      return setErr('This account does not have master access. Property owners and managers sign in at /login.');
    }
    nav('/admin');
  };

  return (
    <div className="auth auth-dark">
      <form className="auth-card" onSubmit={submit}>
        <Brand />
        <h2>Master console</h2>
        <p className="muted">Wanderdesk platform administrators only.</p>
        <label>Email<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label>Password<input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        {err && <p className="err">{err}</p>}
        <button className="btn primary full" disabled={busy}>{busy ? 'Checking…' : 'Enter console'}</button>
      </form>
    </div>
  );
}
