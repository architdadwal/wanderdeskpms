export const toISO = (d) => {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
};
export const today = () => toISO(new Date());
export const addDays = (iso, n) => {
  const [y, m, d] = iso.split('-').map(Number);
  return toISO(new Date(y, m - 1, d + n));
};
export const nightsBetween = (a, b) =>
  Math.max(0, Math.round((new Date(b + 'T00:00') - new Date(a + 'T00:00')) / 86400000));
export const money = (v, cur = 'INR') =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: cur, maximumFractionDigits: 0 }).format(Number(v || 0));
export const niceDate = (iso) =>
  iso ? new Date(iso + 'T00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
export const statusLabel = {
  confirmed: 'Confirmed', checked_in: 'In house', checked_out: 'Checked out', cancelled: 'Cancelled',
};
export const friendlyError = (e) => {
  if (!e) return '';
  if (e.code === '23P01') return 'That room is already booked for some of those nights. Pick another room or change the dates.';
  if (e.code === '23505') return 'That name is already in use here. Choose a different one.';
  return e.message || String(e);
};
export const SOURCES = {
  walk_in: 'Walk-in', phone: 'Phone / WhatsApp', website: 'Website', booking_com: 'Booking.com',
  airbnb: 'Airbnb', mmt: 'MakeMyTrip / Goibibo', agoda: 'Agoda', vrbo: 'Vrbo', other: 'Other',
};
export const METHODS = { cash: 'Cash', upi: 'UPI', card: 'Card', bank: 'Bank transfer', ota: 'Paid via OTA', other: 'Other' };
