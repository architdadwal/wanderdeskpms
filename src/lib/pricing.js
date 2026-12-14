import { addDays } from './format';

// Price each night: room-specific season > all-rooms season > room base rate.
// Weekend (Fri & Sat nights) uses weekend_rate when set.
export function priceStay(room, seasons, checkIn, checkOut) {
  const nights = [];
  if (!room || !checkIn || !checkOut || checkOut <= checkIn) return { nights, total: 0 };
  for (let d = checkIn; d < checkOut; d = addDays(d, 1)) {
    const inSeason = seasons.filter((s) => d >= s.start_date && d <= s.end_date && (!s.room_id || s.room_id === room.id));
    const season = inSeason.find((s) => s.room_id === room.id) || inSeason[0];
    const dow = new Date(d + 'T00:00').getDay();
    const weekend = dow === 5 || dow === 6;
    let rate = Number(room.base_rate);
    if (season) rate = Number(weekend && season.weekend_rate ? season.weekend_rate : season.rate);
    nights.push({ date: d, rate, season: season?.name || null });
  }
  return { nights, total: nights.reduce((s, n) => s + n.rate, 0) };
}
