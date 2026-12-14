import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { addDays, nightsBetween, SOURCES, today } from '../lib/format';

const DAYS = 14;

export default function Calendar() {
  const { current } = useAuth();
  const pid = current.property.id;
  const nav = useNavigate();
  const [start, setStart] = useState(addDays(today(), -1));
  const [rooms, setRooms] = useState([]);
  const [bookings, setBookings] = useState([]);
  const end = addDays(start, DAYS);
  const days = Array.from({ length: DAYS }, (_, i) => addDays(start, i));

  useEffect(() => {
    (async () => {
      const [r, b] = await Promise.all([
        supabase.from('rooms').select('*').eq('property_id', pid).order('name'),
        supabase.from('bookings').select('*, guest:guests(full_name)').eq('property_id', pid)
          .neq('status', 'cancelled').lt('check_in', end).gt('check_out', start),
      ]);
      setRooms(r.data || []); setBookings(b.data || []);
    })();
  }, [pid, start, end]);

  const cols = `minmax(120px,160px) repeat(${DAYS}, minmax(52px, 1fr))`;

  return (
    <div className="page">
      <div className="page-head">
        <h1>Room calendar</h1>
        <div className="row gap">
          <button className="btn ghost" onClick={() => setStart(addDays(start, -7))}>Previous week</button>
          <button className="btn ghost" onClick={() => setStart(addDays(today(), -1))}>Today</button>
          <button className="btn ghost" onClick={() => setStart(addDays(start, 7))}>Next week</button>
        </div>
      </div>
      <p className="muted">Tap an empty night to book that room.</p>
      <div className="cal-wrap">
        <div className="cal" style={{ gridTemplateColumns: cols }}>
          <div className="cal-corner" />
          {days.map((d) => {
            const dt = new Date(d + 'T00:00');
            return (
              <div key={d} className={`cal-day ${d === today() ? 'is-today' : ''} ${[0, 6].includes(dt.getDay()) ? 'wknd' : ''}`}>
                <small>{dt.toLocaleDateString('en-IN', { weekday: 'short' })}</small>{dt.getDate()}
              </div>
            );
          })}
        </div>
        {rooms.map((room) => (
          <div className="cal cal-row" key={room.id} style={{ gridTemplateColumns: cols }}>
            <div className="cal-room">{room.name}<small>{room.status === 'maintenance' ? 'Maintenance' : room.room_type}</small></div>
            {days.map((d, i) => (
              <button key={d} className="cal-cell" style={{ gridColumn: i + 2, gridRow: 1 }}
                aria-label={`Book ${room.name} on ${d}`}
                onClick={() => nav(`/app/bookings?new=1&room=${room.id}&date=${d}`)} />
            ))}
            {bookings.filter((b) => b.room_id === room.id).map((b) => {
              const s = Math.max(0, nightsBetween(start, b.check_in));
              const e = Math.min(DAYS, nightsBetween(start, b.check_out));
              return (
                <div key={b.id} className={`cal-bar st-${b.status}`} style={{ gridColumn: `${s + 2} / ${e + 2}`, gridRow: 1 }}
                  title={`${b.guest?.full_name || SOURCES[b.source] || 'Guest'} · ${b.check_in} → ${b.check_out}`}>
                  {b.guest?.full_name || (b.external_uid ? SOURCES[b.source] : 'Guest')}
                </div>
              );
            })}
          </div>
        ))}
        {rooms.length === 0 && <p className="muted pad">No rooms yet. Add rooms first.</p>}
      </div>
      <div className="legend">
        <span><i className="st-confirmed" />Confirmed</span>
        <span><i className="st-checked_in" />In house</span>
        <span><i className="st-checked_out" />Checked out</span>
      </div>
    </div>
  );
}
