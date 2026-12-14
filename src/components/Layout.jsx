import { NavLink, Outlet } from 'react-router-dom';
import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import Brand from './Brand';

const links = [
  { to: '/app', label: 'Today', end: true },
  { to: '/app/calendar', label: 'Room calendar' },
  { to: '/app/bookings', label: 'Bookings' },
  { to: '/app/guests', label: 'Guests' },
  { to: '/app/rooms', label: 'Rooms' },
  { to: '/app/rates', label: 'Seasonal rates' },
  { to: '/app/channels', label: 'Channels', owner: true },
  { to: '/app/team', label: 'Team', owner: true },
  { to: '/app/settings', label: 'Property settings', owner: true },
  { to: '/app/billing', label: 'Plan & billing', owner: true },
];

export default function Layout() {
  const { current, memberships, switchProperty, isOwner, profile, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  return (
    <div className="shell">
      <aside className={`side ${open ? 'side-open' : ''}`}>
        <Brand light />
        {memberships.length > 1 ? (
          <select className="prop-switch" value={current.property.id} onChange={(e) => switchProperty(e.target.value)}>
            {memberships.map((m) => <option key={m.property.id} value={m.property.id}>{m.property.name}</option>)}
          </select>
        ) : <div className="prop-name">{current.property.name}</div>}
        <nav onClick={() => setOpen(false)}>
          {links.filter((l) => !l.owner || isOwner).map((l) => (
            <NavLink key={l.to} to={l.to} end={l.end}>{l.label}</NavLink>
          ))}
          {profile?.is_super_admin && <NavLink to="/admin">Master console</NavLink>}
        </nav>
        <div className="side-foot">
          <div className="who">{profile?.full_name || profile?.email}<small>{isOwner ? 'Owner' : 'Manager'}</small></div>
          <button className="link-btn" onClick={signOut}>Sign out</button>
        </div>
      </aside>
      <main className="main">
        <div className="topbar">
          <button className="icon-btn menu-btn" onClick={() => setOpen(!open)} aria-label="Menu">☰</button>
          <span className="top-prop">{current.property.name}</span>
        </div>
        {!current.property.is_active && (
          <div className="banner">This property is paused by the Wanderdesk team. You can view data but not make changes.</div>
        )}
        <Outlet />
      </main>
    </div>
  );
}
