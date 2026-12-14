// Edit prices/limits here AND in supabase/functions/_shared/common.ts.
// Razorpay plan IDs live in Edge Function secrets (RAZORPAY_PLAN_STARTER / _PRO).
export const PLANS = {
  free: { name: 'Free', price: 0, rooms: 5, channels: false, perks: ['Up to 5 rooms', 'Bookings, calendar, guests', 'Invoices and WhatsApp messages'] },
  starter: { name: 'Starter', price: 499, rooms: 10, channels: true, perks: ['Up to 10 rooms', 'Airbnb, Booking.com and MMT calendar sync', 'Everything in Free'] },
  pro: { name: 'Pro', price: 999, rooms: 15, channels: true, perks: ['Up to 15 rooms', 'Channel sync for every room', 'Everything in Starter'] },
};
export const hasChannels = (plan) => !!PLANS[plan]?.channels;
