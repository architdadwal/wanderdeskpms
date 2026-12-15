import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { addDays, money, today } from '../lib/format';

export default function Dashboard() {
  const { current } = useAuth();
  const p = current.property;
  const [d, setD] = useState(null);
  const [revenueError, setRevenueError] = useState('');

  useEffect(() => {
    (async () => {
      const t = today();
      const monthStart = t.slice(0, 8) + '01';
      const currentDate = new Date(`${t}T00:00:00`);
      const chartStartDate = new Date(currentDate.getFullYear(), currentDate.getMonth() - 5, 1);
      const chartStart = `${chartStartDate.getFullYear()}-${String(chartStartDate.getMonth() + 1).padStart(2, '0')}-01`;
      const [rooms, active, revenue] = await Promise.all([
        supabase.from('rooms').select('id,status').eq('property_id', p.id),
        supabase.from('bookings').select('*, room:rooms(name), guest:guests(full_name,phone)')
          .eq('property_id', p.id).neq('status', 'cancelled')
          .lte('check_in', addDays(t, 1)).gte('check_out', t),
        supabase.from('bookings').select('total_amount,paid_amount,check_in')
          .eq('property_id', p.id).neq('status', 'cancelled')
          .gte('check_in', chartStart).lte('check_in', t),
      ]);
      const a = active.data || [];
      setRevenueError(revenue.error ? `Could not load revenue chart: ${revenue.error.message}` : '');
      const revenueByMonth = new Map();
      for (const booking of revenue.data || []) {
        const key = booking.check_in.slice(0, 7);
        revenueByMonth.set(key, (revenueByMonth.get(key) || 0) + Number(booking.total_amount || 0));
      }
      const revenueMonths = Array.from({ length: 6 }, (_, index) => {
        const date = new Date(currentDate.getFullYear(), currentDate.getMonth() - 5 + index, 1);
        const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
        return {
          key,
          label: date.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' }),
          amount: revenueByMonth.get(key) || 0,
        };
      });
      const monthBookings = (revenue.data || []).filter((b) => b.check_in >= monthStart);
      const totalRooms = (rooms.data || []).length;
      const tonight = a.filter((b) => b.check_in <= t && b.check_out > t).length;
      setD({
        totalRooms,
        maintenance: (rooms.data || []).filter((r) => r.status === 'maintenance').length,
        tonight,
        occ: totalRooms ? Math.round((tonight / totalRooms) * 100) : 0,
        arrivals: a.filter((b) => b.check_in === t && b.status === 'confirmed'),
        departures: a.filter((b) => b.check_out === t && b.status === 'checked_in'),
        inHouse: a.filter((b) => b.status === 'checked_in'),
        revenue: monthBookings.reduce((s, b) => s + Number(b.total_amount || 0), 0),
        due: monthBookings.reduce((s, b) => s + Number(b.total_amount || 0) - Number(b.paid_amount || 0), 0),
        revenueMonths,
      });
    })();
  }, [p.id]);

  if (!d) return <p className="muted pad">Loading today…</p>;
  const greet = new Date().getHours() < 12 ? 'Good morning' : new Date().getHours() < 17 ? 'Good afternoon' : 'Good evening';
  const maxRevenue = Math.max(...d.revenueMonths.map((month) => month.amount));

  return (
    <div className="page">
      <h1>{greet}</h1>
      <p className="muted">{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })} at {p.name}</p>

      <div className="occ">
        <div className="occ-num">{d.tonight}<span>/{d.totalRooms}</span></div>
        <div>
          <div className="occ-label">rooms occupied tonight</div>
          <div className="occ-bar"><i style={{ width: `${d.occ}%` }} /></div>
          <div className="muted small">{d.occ}% occupancy{d.maintenance ? ` · ${d.maintenance} under maintenance` : ''}</div>
        </div>
      </div>

      <div className="stats">
        <div><b>{d.arrivals.length}</b><span>arriving today</span></div>
        <div><b>{d.departures.length}</b><span>leaving today</span></div>
        <div><b>{money(d.revenue, p.currency)}</b><span>booked this month</span></div>
        <div><b>{money(d.due, p.currency)}</b><span>still to collect this month</span></div>
      </div>

      <section className="panel revenue-panel">
        <div className="page-head">
          <div>
            <h3>Revenue over time</h3>
            <p className="muted small">Booked revenue by check-in month · last 6 months</p>
          </div>
        </div>
        {revenueError ? <p className="err" role="alert">{revenueError}</p> : (
          <div className="revenue-scroll">
            <div className="revenue-chart" role="group" aria-label="Monthly booked revenue">
              {d.revenueMonths.map((month) => {
                const height = maxRevenue ? (month.amount / maxRevenue) * 100 : 0;
                return (
                  <div className="revenue-month" key={month.key} role="img" aria-label={`${month.label}: ${money(month.amount, p.currency)}`}>
                    <span className="revenue-amount">{money(month.amount, p.currency)}</span>
                    <div className="revenue-track"><i style={{ height: `${height}%` }} /></div>
                    <span className="revenue-label">{month.label}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {d.totalRooms === 0 && (
        <div className="empty"><p>Add your rooms to start taking bookings.</p><Link className="btn primary" to="/app/rooms">Add rooms</Link></div>
      )}

      <div className="two">
        <List title="Arriving today" rows={d.arrivals} empty="No arrivals today." cur={p.currency} />
        <List title="Leaving today" rows={d.departures} empty="No departures today." cur={p.currency} />
      </div>
      <List title="In house now" rows={d.inHouse} empty="No guests checked in." cur={p.currency} />
    </div>
  );
}

function List({ title, rows, empty, cur }) {
  return (
    <section className="panel">
      <h3>{title}</h3>
      {rows.length === 0 ? <p className="muted">{empty}</p> : (
        <ul className="plain">
          {rows.map((b) => (
            <li key={b.id}>
              <div><b>{b.guest?.full_name || 'Guest'}</b> <span className="muted">· {b.room?.name}</span></div>
              <div className="muted small">{b.guest?.phone} {Number(b.total_amount) - Number(b.paid_amount) > 0 && <span className="due">Due {money(Number(b.total_amount) - Number(b.paid_amount), cur)}</span>}</div>
            </li>
          ))}
        </ul>
      )}
      <Link className="link small" to="/app/bookings">Open bookings</Link>
    </section>
  );
}
