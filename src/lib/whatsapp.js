import { money, niceDate, nightsBetween } from './format';

export const TEMPLATES = {
  confirm: `Hi {guest}, your stay at {property} is confirmed ✅

Room: {room}
Check-in: {check_in} (from {checkin_time})
Check-out: {check_out} (by {checkout_time})
Nights: {nights}

Total: {total}
Paid: {paid}
Balance: {balance}

Booking ref: {ref}
Questions? Reply here anytime. See you soon!`,
  reminder: `Hi {guest}, a gentle reminder from {property}: {balance} is pending for your stay ({check_in} to {check_out}). You can pay by UPI or at the desk. Thank you!`,
  checkin: `Hi {guest}, we're looking forward to welcoming you to {property} on {check_in}. Check-in is from {checkin_time}. Please carry a government photo ID for each adult. Need directions? Just reply here.`,
  thanks: `Thank you for staying at {property}, {guest}! We hope you enjoyed it. We'd love to host you again 🙏`,
};
export const TEMPLATE_NAMES = { confirm: 'Booking confirmation', reminder: 'Payment reminder', checkin: 'Before arrival', thanks: 'Thank you after stay' };

export function fillTemplate(tpl, b, property) {
  const cur = property.currency;
  const vars = {
    guest: b.guest?.full_name?.split(' ')[0] || 'there',
    property: property.name,
    room: b.room?.name || '',
    check_in: niceDate(b.check_in),
    check_out: niceDate(b.check_out),
    checkin_time: property.checkin_time?.slice(0, 5),
    checkout_time: property.checkout_time?.slice(0, 5),
    nights: nightsBetween(b.check_in, b.check_out),
    total: money(b.total_amount, cur),
    paid: money(b.paid_amount, cur),
    balance: money(Number(b.total_amount) - Number(b.paid_amount), cur),
    ref: b.id.slice(0, 8).toUpperCase(),
  };
  return tpl.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
}

// 10-digit numbers are treated as Indian mobiles (+91).
export function waLink(phone, text) {
  let digits = String(phone || '').replace(/\D/g, '');
  if (digits.length === 10) digits = '91' + digits;
  if (digits.startsWith('0')) digits = digits.replace(/^0+/, '');
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}
