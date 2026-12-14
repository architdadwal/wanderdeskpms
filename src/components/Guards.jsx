import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Brand from './Brand';

export const Splash = () => (
  <div className="splash"><Brand /><p className="muted">Opening your front desk…</p></div>
);

export function RequireMember({ children }) {
  const { session, loading, current, profile, signOut } = useAuth();
  if (loading) return <Splash />;
  if (!session) return <Navigate to="/login" replace />;
  if (!current) {
    if (profile?.is_super_admin) return <Navigate to="/admin" replace />;
    return (
      <div className="splash">
        <Brand />
        <h2>No property linked yet</h2>
        <p className="muted narrow">If you're a manager, ask the property owner to invite <b>{session.user.email}</b> from their Team page, then sign in again.</p>
        <button className="btn" onClick={signOut}>Sign out</button>
      </div>
    );
  }
  return children;
}

export function RequireAdmin({ children }) {
  const { session, loading, profile } = useAuth();
  if (loading) return <Splash />;
  if (!session || !profile?.is_super_admin) return <Navigate to="/admin/login" replace />;
  return children;
}
