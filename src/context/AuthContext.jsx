import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

const AuthCtx = createContext(null);
const KEY = 'wanderdesk_property';

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [memberships, setMemberships] = useState([]);
  const [currentId, setCurrentId] = useState(() => localStorage.getItem(KEY));
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (s) => {
    if (!s) { setProfile(null); setMemberships([]); setLoading(false); return; }
    await supabase.rpc('claim_invites');
    const [{ data: p }, { data: m }] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', s.user.id).single(),
      supabase.from('property_members').select('role, property:properties(*)').eq('user_id', s.user.id),
    ]);
    setProfile(p);
    setMemberships((m || []).filter((x) => x.property));
    setLoading(false);
  }, []);

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      if (['INITIAL_SESSION', 'SIGNED_IN', 'SIGNED_OUT', 'USER_UPDATED'].includes(event)) {
        setLoading(true);
        setTimeout(() => load(s), 0); // avoid deadlock inside auth callback
      }
    });
    return () => sub.subscription.unsubscribe();
  }, [load]);

  const current = memberships.find((m) => m.property.id === currentId) || memberships[0] || null;

  const switchProperty = (id) => { localStorage.setItem(KEY, id); setCurrentId(id); };
  const refresh = () => load(session);
  const signOut = async () => { await supabase.auth.signOut(); };

  return (
    <AuthCtx.Provider value={{
      session, profile, memberships, current, loading,
      role: current?.role, isOwner: current?.role === 'owner',
      switchProperty, refresh, signOut,
    }}>
      {children}
    </AuthCtx.Provider>
  );
}

export const useAuth = () => useContext(AuthCtx);
