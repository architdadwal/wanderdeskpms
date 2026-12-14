import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { friendlyError, SOURCES } from '../lib/format';
import { hasChannels } from '../lib/plans';

const CHANNELS = ['airbnb', 'booking_com', 'mmt', 'agoda', 'vrbo', 'other'];
const exportUrl = (token) => `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/ical-export?token=${token}`;

export default function Channels() {
  const { current, isOwner } = useAuth();
  const p = current.property;
  const allowed = hasChannels(p.plan);
  const [rooms, setRooms] = useState([]);
  const [feeds, setFeeds] = useState([]);
  const [f, setF] = useState({ room_id: '', source: 'airbnb', url: '' });
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [copied, setCopied] = useState('');

  const load = async () => {
    const [r, fd] = await Promise.all([
      supabase.from('rooms').select('id,name,ical_token').eq('property_id', p.id).order('name'),
      supabase.from('ical_feeds').select('*').eq('property_id', p.id).order('created_at'),
    ]);
    setRooms(r.data || []); setFeeds(fd.data || []);
  };
  useEffect(() => { load(); }, [p.id]);
  if (!isOwner) return <Navigate to="/app" replace />;

  const copy = async (t) => { await navigator.clipboard.writeText(exportUrl(t)); setCopied(t); setTimeout(() => setCopied(''), 2000); };
  const regenerate = async (room) => {
    if (!window.confirm(`Make a new link for ${room.name}? The old link stops working, so update it on every channel.`)) return;
    await supabase.from('rooms').update({ ical_token: crypto.randomUUID() }).eq('id', room.id); load();
  };
  const addFeed = async (e) => {
    e.preventDefault(); setErr(''); setMsg('');
    if (!/^https?:\/\//.test(f.url)) return setErr('Paste the full calendar link starting with https://');
    const { error } = await supabase.from('ical_feeds').insert({ ...f, property_id: p.id });
    if (error) return setErr(error.code === '23505' ? 'This link is already added for that room.' : friendlyError(error));
    setF({ ...f, url: '' }); load();
  };
  const removeFeed = async (x) => {
    if (!window.confirm('Remove this channel link? Bookings already imported stay in Wanderdesk.')) return;
    await supabase.from('ical_feeds').delete().eq('id', x.id); load();
  };
  const sync = async () => {
    setSyncing(true); setErr(''); setMsg('');
    const { data, error } = await supabase.functions.invoke('ical-sync', { body: { property_id: p.id } });
    setSyncing(false);
    if (error) return setErr('Sync failed. Check that the ical-sync function is deployed (see README).');
    setMsg(`Synced ${data.synced} calendar${data.synced === 1 ? '' : 's'}.`); load();
  };
  const roomName = (id) => rooms.find((r) => r.id === id)?.name;

  return (
    <div className="page">
      <h1>Channels</h1>
      <p className="muted">Keep Airbnb, Booking.com, MakeMyTrip and others in step with Wanderdesk using calendar links, so the same night is never sold twice.</p>
      {!allowed && (
        <div className="empty"><p>Channel sync is part of the Starter and Pro plans.</p><Link className="btn primary" to="/app/billing">See plans</Link></div>
      )}

      <section className="panel">
        <h3>1. Send Wanderdesk bookings to your channels</h3>
        <p className="muted small">On each channel, find "Import calendar" or "Sync calendars" for the matching listing and paste that room's link.</p>
        <ul className="plain">
          {rooms.map((r) => (
            <li key={r.id} className="feed-row">
              <b>{r.name}</b>
              <code className="url">{allowed ? exportUrl(r.ical_token) : 'Available on Starter and Pro'}</code>
              {allowed && <div className="row gap"><button className="btn sm" onClick={() => copy(r.ical_token)}>{copied === r.ical_token ? 'Copied' : 'Copy link'}</button><button className="btn sm ghost" onClick={() => regenerate(r)}>New link</button></div>}
            </li>
          ))}
        </ul>
      </section>

      <section className="panel">
        <div className="row between wrap gap">
          <h3>2. Bring channel bookings into Wanderdesk</h3>
          <button className="btn" onClick={sync} disabled={!allowed || syncing || !feeds.length}>{syncing ? 'Syncing…' : 'Sync now'}</button>
        </div>
        <p className="muted small">On each channel, find "Export calendar" and copy the .ics link. Calendars also sync automatically every 30 minutes once scheduled (see README).</p>
        {allowed && (
          <form className="feed-form" onSubmit={addFeed}>
            <select required value={f.room_id} onChange={(e) => setF({ ...f, room_id: e.target.value })}>
              <option value="">Room</option>{rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
            <select value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })}>
              {CHANNELS.map((c) => <option key={c} value={c}>{SOURCES[c]}</option>)}
            </select>
            <input required placeholder="https://www.airbnb.co.in/calendar/ical/….ics" value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} />
            <button className="btn primary">Add link</button>
          </form>
        )}
        {err && <p className="err">{err}</p>}
        {msg && <p className="ok">{msg}</p>}
        <ul className="plain">
          {feeds.map((x) => (
            <li key={x.id} className="row between gap">
              <div><b>{roomName(x.room_id)}</b> · {SOURCES[x.source]}
                <div className="muted small">{x.last_synced_at ? `Last sync ${new Date(x.last_synced_at).toLocaleString('en-IN')}: ${x.last_status}` : 'Not synced yet'}</div>
              </div>
              <button className="btn sm danger" onClick={() => removeFeed(x)}>Remove</button>
            </li>
          ))}
          {feeds.length === 0 && <li className="muted">No channel links added yet.</li>}
        </ul>
        <p className="muted small">Channel bookings arrive without guest names or prices, because channels don't share those in calendar links. Add them from the Payments button on the booking if you need them.</p>
      </section>
    </div>
  );
}
