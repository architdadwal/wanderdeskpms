import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import Brand from '../components/Brand';

export default function Signup() {
  const nav = useNavigate();
  const [kind, setKind] = useState('owner');
  const [f, setF] = useState({ full_name: '', phone: '', property_name: '', city: '', email: '', password: '' });
  const [err, setErr] = useState('');
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr('');
    const meta = { full_name: f.full_name, phone: f.phone };
    if (kind === 'owner') Object.assign(meta, { property_name: f.property_name, city: f.city });
    const { data, error } = await supabase.auth.signUp({
      email: f.email, password: f.password,
      options: { data: meta, emailRedirectTo: window.location.origin + '/login' },
    });
    setBusy(false);
    if (error) return setErr(error.message);
    if (data.session) nav('/app'); else setDone(true);
  };

  if (done) return (
    <div className="auth"><div className="auth-card"><Brand />
      <h2>Confirm your email</h2>
      <p className="muted">We sent a link to <b>{f.email}</b>. Open it, then sign in.</p>
      <Link className="btn primary full" to="/login">Go to sign in</Link>
    </div></div>
  );

  return (
    <div className="auth">
      <form className="auth-card" onSubmit={submit}>
        <Brand />
        <h2>Create your account</h2>
        <div className="seg">
          <button type="button" className={kind === 'owner' ? 'on' : ''} onClick={() => setKind('owner')}>I own a property</button>
          <button type="button" className={kind === 'manager' ? 'on' : ''} onClick={() => setKind('manager')}>I was invited as manager</button>
        </div>
        <label>Your name<input required value={f.full_name} onChange={set('full_name')} /></label>
        <label>Phone<input value={f.phone} onChange={set('phone')} /></label>
        {kind === 'owner' && <>
          <label>Property name<input required value={f.property_name} onChange={set('property_name')} placeholder="e.g. Deodar Homestay" /></label>
          <label>City or town<input value={f.city} onChange={set('city')} /></label>
        </>}
        {kind === 'manager' && <p className="muted small">Use the same email the owner invited. You'll be linked to their property automatically.</p>}
        <label>Email<input type="email" required value={f.email} onChange={set('email')} /></label>
        <label>Password<input type="password" minLength={6} required value={f.password} onChange={set('password')} /></label>
        {err && <p className="err">{err}</p>}
        <button className="btn primary full" disabled={busy}>{busy ? 'Creating…' : 'Create account'}</button>
        <div className="auth-links"><span className="muted">Have an account?</span><Link to="/login">Sign in</Link></div>
      </form>
    </div>
  );
}
