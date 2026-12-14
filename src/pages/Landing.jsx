import { Link } from 'react-router-dom';
import Brand from '../components/Brand';

export default function Landing() {
  return (
    <div className="landing">
      <header className="land-head">
        <Brand />
        <Link className="btn ghost" to="/login">Sign in</Link>
      </header>
      <section className="land-hero">
        <h1>The front desk for homestays with fewer than 15 rooms.</h1>
        <p>Bookings, a room calendar, guest records and payments in one place. Built for hill cottages, beach shacks and family-run stays. Free to start.</p>
        <div className="row gap">
          <Link className="btn primary" to="/signup">List your property free</Link>
          <Link className="btn ghost" to="/login">I already have an account</Link>
        </div>
      </section>
      <section className="land-tape" aria-hidden="true">
        {['Pine Room', 'Valley View', 'Attic Loft', 'Garden Cottage'].map((r, i) => (
          <div className="tape-row" key={r}>
            <span>{r}</span>
            <div className="tape-track"><i style={{ left: `${(i * 17) % 50}%`, width: `${22 + (i * 9) % 25}%` }} /></div>
          </div>
        ))}
      </section>
    </div>
  );
}
