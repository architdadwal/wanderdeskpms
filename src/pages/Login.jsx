import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import Brand from '../components/Brand';

export default function Login() {
  const { session, loading } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);

  if (!loading && session) return <Navigate to="/app" replace />;

  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr('');
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) return setErr(error.message === 'Invalid login credentials' ? 'Email or password is incorrect.' : error.message);
    nav('/app');
  };
  const reset = async () => {
    if (!email) return setErr('Enter your email first, then choose "Forgot password".');
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin + '/login' });
    if (error) setErr(error.message); else setInfo('Password reset link sent. Check your inbox.');
  };

  return (
    <div className="auth">
      <form className="auth-card" onSubmit={submit}>
        <Brand />
        <h2>Sign in to your property</h2>
        <p className="muted">For property owners and managers.</p>
        <label>Email<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></label>
        <label>Password<input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" /></label>
        {err && <p className="err">{err}</p>}
        {info && <p className="ok">{info}</p>}
        <button className="btn primary full" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        <div className="auth-links">
          <button type="button" className="link-btn" onClick={reset}>Forgot password</button>
          <Link to="/signup">Create an account</Link>
        </div>
      </form>
    </div>
  );
}
