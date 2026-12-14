-- =============================================================
--  WANDERDESK v2 upgrade — run AFTER schema.sql (SQL Editor)
--  Adds: seasonal rates, payments ledger, invoices, WhatsApp
--  templates, channel (iCal) sync, Razorpay subscription billing
-- =============================================================

-- ---------- PROPERTY / ROOM / BOOKING COLUMNS ----------
alter table public.properties
  add column if not exists invoice_prefix text not null default 'INV',
  add column if not exists invoice_counter int not null default 0,
  add column if not exists tax_percent numeric(5,2) not null default 0,
  add column if not exists tax_label text not null default 'GST',
  add column if not exists whatsapp_template text,
  add column if not exists plan_status text not null default 'active',
  add column if not exists plan_renews_at timestamptz,
  add column if not exists razorpay_subscription_id text;

-- New free signups get 5 rooms; existing properties keep what they have.
alter table public.properties alter column max_rooms set default 5;

alter table public.rooms
  add column if not exists ical_token uuid not null default gen_random_uuid();
create unique index if not exists rooms_ical_token on public.rooms (ical_token);

alter table public.bookings
  add column if not exists invoice_no text,
  add column if not exists external_uid text,
  add column if not exists feed_id uuid;

-- ---------- SEASONAL RATES ----------
create table if not exists public.rate_seasons (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties on delete cascade,
  room_id uuid references public.rooms on delete cascade,   -- null = all rooms
  name text not null,
  start_date date not null,
  end_date date not null,                                    -- inclusive
  rate numeric(10,2) not null,
  weekend_rate numeric(10,2),                                -- Fri & Sat nights
  created_at timestamptz not null default now(),
  check (end_date >= start_date)
);

-- ---------- PAYMENTS LEDGER ----------
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties on delete cascade,
  booking_id uuid not null references public.bookings on delete cascade,
  amount numeric(10,2) not null check (amount <> 0),          -- negative = refund
  method text not null default 'cash' check (method in ('cash','upi','card','bank','ota','other')),
  reference text,
  paid_at timestamptz not null default now(),
  received_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists payments_booking on public.payments (booking_id);

-- keep bookings.paid_amount = sum(payments)
create or replace function public.sync_paid_amount() returns trigger
language plpgsql security definer set search_path = public as $$
declare b uuid := coalesce(new.booking_id, old.booking_id);
begin
  update bookings set paid_amount = coalesce((select sum(amount) from payments where booking_id = b), 0) where id = b;
  return null;
end $$;
drop trigger if exists payments_sync on public.payments;
create trigger payments_sync after insert or update or delete on public.payments
  for each row execute function public.sync_paid_amount();

-- carry over v1 paid amounts into the ledger
insert into public.payments (property_id, booking_id, amount, method, reference, received_by)
select b.property_id, b.id, b.paid_amount, 'other', 'Opening balance (v1)', null
from public.bookings b
where b.paid_amount > 0 and not exists (select 1 from public.payments p where p.booking_id = b.id);

-- ---------- CHANNEL FEEDS (Airbnb / Booking.com / MMT iCal) ----------
create table if not exists public.ical_feeds (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties on delete cascade,
  room_id uuid not null references public.rooms on delete cascade,
  source text not null default 'airbnb' check (source in ('airbnb','booking_com','mmt','agoda','vrbo','other')),
  url text not null,
  last_synced_at timestamptz,
  last_status text,
  created_at timestamptz not null default now(),
  unique (room_id, url)
);

-- ---------- PLAN HELPERS ----------
create or replace function public.plan_has_channels(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select plan in ('starter','pro') and is_active from properties where id = p), false);
$$;

-- Owners may edit their property, but never their plan, limits or billing state.
create or replace function public.protect_property_billing() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.is_super_admin() then return new; end if;  -- service role / SQL / master
  new.plan := old.plan;
  new.max_rooms := old.max_rooms;
  new.is_active := old.is_active;
  new.plan_status := old.plan_status;
  new.plan_renews_at := old.plan_renews_at;
  new.razorpay_subscription_id := old.razorpay_subscription_id;
  new.owner_id := old.owner_id;
  return new;
end $$;
drop trigger if exists properties_protect on public.properties;
create trigger properties_protect before update on public.properties
  for each row execute function public.protect_property_billing();

-- ---------- INVOICE NUMBERS ----------
create or replace function public.assign_invoice(b uuid) returns text
language plpgsql security definer set search_path = public as $$
declare pid uuid; existing text; n int; pre text;
begin
  select property_id, invoice_no into pid, existing from bookings where id = b;
  if pid is null or not public.is_member(pid) then raise exception 'Not allowed'; end if;
  if existing is not null then return existing; end if;
  update properties set invoice_counter = invoice_counter + 1 where id = pid
    returning invoice_counter, invoice_prefix into n, pre;
  existing := pre || '-' || to_char(now(), 'YY') || '-' || lpad(n::text, 4, '0');
  update bookings set invoice_no = existing where id = b;
  return existing;
end $$;

-- ---------- RLS ----------
alter table public.rate_seasons enable row level security;
alter table public.payments enable row level security;
alter table public.ical_feeds enable row level security;

create policy "seasons read" on public.rate_seasons for select using (public.is_member(property_id));
create policy "seasons insert" on public.rate_seasons for insert with check (public.is_owner(property_id) and public.can_write(property_id));
create policy "seasons update" on public.rate_seasons for update using (public.is_owner(property_id) and public.can_write(property_id));
create policy "seasons delete" on public.rate_seasons for delete using (public.is_owner(property_id) and public.can_write(property_id));

create policy "payments read" on public.payments for select using (public.is_member(property_id));
create policy "payments insert" on public.payments for insert with check (public.can_write(property_id));
create policy "payments delete" on public.payments for delete using (public.is_owner(property_id) and public.can_write(property_id));

create policy "feeds read" on public.ical_feeds for select using (public.is_member(property_id));
create policy "feeds insert" on public.ical_feeds for insert
  with check (public.is_owner(property_id) and public.plan_has_channels(property_id));
create policy "feeds update" on public.ical_feeds for update using (public.is_owner(property_id));
create policy "feeds delete" on public.ical_feeds for delete using (public.is_owner(property_id));

-- admin overview gains billing columns
drop function if exists public.admin_properties();
create or replace function public.admin_properties()
returns table (id uuid, name text, city text, plan text, plan_status text, plan_renews_at timestamptz,
               is_active boolean, max_rooms int, created_at timestamptz, owner_email text, owner_name text,
               room_count bigint, booking_count bigint, member_count bigint)
language sql stable security definer set search_path = public as $$
  select p.id, p.name, p.city, p.plan, p.plan_status, p.plan_renews_at, p.is_active, p.max_rooms, p.created_at,
         o.email, o.full_name,
         (select count(*) from rooms r where r.property_id = p.id),
         (select count(*) from bookings b where b.property_id = p.id),
         (select count(*) from property_members m where m.property_id = p.id)
  from properties p left join profiles o on o.id = p.owner_id
  where public.is_super_admin()
  order by p.created_at desc;
$$;
