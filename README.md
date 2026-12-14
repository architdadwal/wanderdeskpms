# Wanderdesk 🏔️
**The front desk for homestays with fewer than 15 rooms.**
React (Vite) + Supabase, runs entirely on free tiers.

## What's inside
| Area | Who | What it does |
|---|---|---|
| `/` | Public | Landing page |
| `/signup` | Owners & managers | Owner signs up with property name → property auto-created. Invited managers sign up with the invited email → auto-linked |
| `/login` | Owners & managers | Property login |
| `/admin/login` → `/admin` | You (master) | All properties, owners, usage, change plan, pause/reactivate a property |
| `/app` | Owner + manager | Today dashboard (occupancy, arrivals, departures, revenue, dues) |
| `/app/calendar` | Owner + manager | 14-day room × night calendar, tap an empty night to book |
| `/app/bookings` | Owner + manager | Create bookings, check in/out, cancel, record payments, OTA source |
| `/app/guests` | Owner + manager | Guest records with ID (Aadhaar/Passport…) |
| `/app/rooms` | Owner edits, manager views | Rooms, rates, maintenance, 15-room plan limit |
| `/app/rates` | Owner edits, manager views | Seasonal & weekend pricing, applied per night automatically |
| `/app/channels` | Owner | Airbnb / Booking.com / MMT / Agoda calendar sync (iCal both ways) |
| `/app/billing` | Owner | Upgrade / cancel plan via Razorpay subscriptions |
| `/invoice/:id` | Owner + manager | Printable GST invoice / receipt → save as PDF |
| `/app/team` | Owner | Invite/remove managers |
| `/app/settings` | Owner | Property details, GST, invoice prefix, tax %, WhatsApp template |

Also on every booking: a **payments ledger** (cash/UPI/card/bank, refunds) and **WhatsApp** buttons (confirmation, payment reminder, pre-arrival, thank-you) that open WhatsApp with the message filled in.

### Plans (edit in `src/lib/plans.js` and `supabase/functions/_shared/common.ts`)
| Plan | Price | Rooms | Channel sync |
|---|---|---|---|
| Free | ₹0 | 5 | – |
| Starter | ₹499/mo | 10 | ✓ |
| Pro | ₹999/mo | 15 | ✓ |

Safety built into the database: double bookings are impossible (Postgres exclusion constraint), room limit is enforced by trigger, and Row Level Security keeps every property's data private.

---

## Step 1 — Create the Supabase project (free)
1. Go to https://supabase.com → **New project**. Pick a region close to your users (e.g. Mumbai `ap-south-1`). Save the DB password.
2. Wait ~2 minutes for it to start.

## Step 2 — Run the database schema
1. Supabase dashboard → **SQL Editor** → **New query**.
2. Paste the whole of `supabase/schema.sql` → **Run**. You should see "Success. No rows returned".
   (Run it once on a fresh project. Re-running will complain that policies already exist.)

## Step 2b — Run the v2 upgrade
Same SQL Editor → paste `supabase/upgrade_v2.sql` → **Run**. (Always run `schema.sql` first, then `upgrade_v2.sql`.)

## Step 3 — Auth settings
Dashboard → **Authentication**:
- **Sign In / Providers → Email**: enabled (default).
- **Confirm email**: keep ON for production. For quick local testing you can turn it OFF so signups log in instantly.
- **URL Configuration** → Site URL: `http://localhost:5173` while developing; change to your live URL after deploying, and add both to **Redirect URLs**.
- Free tier sends only a few emails/hour. For real use add custom SMTP (Authentication → SMTP Settings — Brevo/Resend free tiers work).

## Step 4 — Run the app locally
Requires Node 18+.
```bash
cp .env.example .env
# fill in from Supabase → Project Settings → API (or "Connect"):
#   VITE_SUPABASE_URL       = Project URL
#   VITE_SUPABASE_ANON_KEY  = anon / publishable key   (NEVER the service_role key)
npm install
npm run dev
```
Open http://localhost:5173

## Step 5 — Make yourself the master admin
1. Sign up at `/signup` with your own email (choose "I own a property" if you also want a test property, or "invited as manager" for an admin-only account).
2. In SQL Editor run:
```sql
update public.profiles set is_super_admin = true where email = 'you@example.com';
```
3. Sign in at `/admin/login`.

## Step 6 — Try the full flow
1. Owner: sign up → add rooms → open Room calendar → tap a night → save booking.
2. Owner → Team → invite `manager@example.com`.
3. Manager: `/signup` → "I was invited as manager" with that email → lands in the owner's property with manager rights.
4. Master: `/admin` → see the property, change plan, pause it (team becomes read-only).

## Step 7 — Edge Functions (channel sync + billing)
Install the Supabase CLI: https://supabase.com/docs/guides/cli (`npm i -g supabase` or `brew install supabase/tap/supabase`).
```bash
supabase login
supabase link --project-ref YOUR-PROJECT-REF
supabase functions deploy ical-export      --no-verify-jwt
supabase functions deploy ical-sync        --no-verify-jwt
supabase functions deploy razorpay-webhook --no-verify-jwt
supabase functions deploy billing
```
`SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are provided to functions automatically.

### 7a — Automatic channel sync every 30 minutes
```bash
supabase secrets set CRON_SECRET=pick-a-long-random-string
```
Dashboard → **Database → Extensions** → enable `pg_cron` and `pg_net`. Then in SQL Editor:
```sql
select cron.schedule('wanderdesk-ical-sync', '*/30 * * * *', $$
  select net.http_post(
    url := 'https://YOUR-PROJECT-REF.supabase.co/functions/v1/ical-sync',
    headers := '{"Content-Type":"application/json","x-cron-secret":"pick-a-long-random-string"}'::jsonb,
    body := '{}'::jsonb);
$$);
```
How owners connect a channel (shown in the app too):
- **Wanderdesk → channel:** copy a room's link from Channels → in Airbnb: *Listing → Availability → Connect calendars → Import*; Booking.com: *Rates & Availability → Sync calendars*.
- **Channel → Wanderdesk:** copy the channel's *Export calendar* .ics link → paste in Channels → Add link.
Calendar sync is the free, standard way small stays connect to OTAs. Channels refresh links on their own schedule (often every few hours), so it's not instant; a paid channel manager API is the step up later.

### 7b — Razorpay subscriptions
1. Create an account at https://razorpay.com and stay in **Test mode** first.
2. **Subscriptions → Plans → Create plan**: "Wanderdesk Starter" ₹499 monthly, "Wanderdesk Pro" ₹999 monthly. Copy both `plan_…` IDs.
3. **Account & Settings → API keys** → generate key ID + secret.
4. **Account & Settings → Webhooks → Add**: URL `https://YOUR-PROJECT-REF.supabase.co/functions/v1/razorpay-webhook`, set a secret, tick all `subscription.*` events.
5. Save secrets:
```bash
supabase secrets set RAZORPAY_KEY_ID=rzp_test_xxx RAZORPAY_KEY_SECRET=xxx \
  RAZORPAY_WEBHOOK_SECRET=xxx RAZORPAY_PLAN_STARTER=plan_xxx RAZORPAY_PLAN_PRO=plan_yyy
```
6. Test: owner → Plan & billing → Choose Starter → pay with a Razorpay test card/UPI → plan switches within seconds.
7. Go live: complete Razorpay KYC, switch to live keys/plans/webhook, and set the secrets again.
Owners can't change their own plan in the database. Only the webhook (service role) or you in the master console can.

## Step 8 — WhatsApp & invoices
- WhatsApp uses click-to-chat (`wa.me`) links: free, no API approval, works from phone or WhatsApp Web. 10-digit numbers are treated as Indian (+91). Edit the confirmation text in Property settings.
- Fully automatic sending needs the WhatsApp Business Cloud API (Meta business verification + per-message fees). The templates in `src/lib/whatsapp.js` are ready to reuse when you get there.
- Invoices: set prefix and tax % in Property settings. Numbers are sequential per property (`INV-26-0001`) and fixed once issued. Prices are treated as tax-inclusive. Check the GST rate that applies to your room tariffs with an accountant.

## Step 9 — Deploy free
**Vercel**: push to GitHub → vercel.com → Import → framework Vite → add the two `VITE_` env vars → Deploy. (`vercel.json` handles SPA routes.)
**Netlify**: build `npm run build`, publish `dist`, add env vars. (`public/_redirects` handles SPA routes.)
Then put the live URL into Supabase → Authentication → URL Configuration.

## Free-tier notes
- Supabase free projects pause after ~1 week of no activity. Upgrading to Pro ($25/mo) removes that once you have paying customers.
- 500 MB database is plenty for hundreds of small properties.

## Project structure
```
supabase/schema.sql         tables, RLS, triggers, admin RPC
supabase/upgrade_v2.sql     seasons, payments, invoices, channels, billing
supabase/functions/         ical-export, ical-sync, billing, razorpay-webhook
src/lib/supabase.js         client
src/lib/format.js           dates, money, friendly errors
src/context/AuthContext.jsx session, profile, property switching, roles
src/components/             Layout, Guards, Modal, Brand
src/pages/                  Landing, Login, Signup, Dashboard, Calendar, Bookings, Guests, Rooms, Team, Settings
src/pages/admin/            AdminLogin, AdminDashboard (master)
```

## Ideas for v3
Housekeeping status board, expense tracking & profit report, guest self check-in form (Form C for foreign guests), direct booking page per property, automatic WhatsApp via Cloud API.
