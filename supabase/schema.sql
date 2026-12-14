-- =============================================================
--  WANDERDESK — Supabase schema (run once in SQL Editor)
-- =============================================================
create extension if not exists btree_gist;

-- ---------- TABLES ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  email text,
  full_name text,
  phone text,
  is_super_admin boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.properties (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  city text,
  address text,
  phone text,
  email text,
  gst_number text,
  currency text not null default 'INR',
  checkin_time time not null default '12:00',
  checkout_time time not null default '11:00',
  plan text not null default 'free',
  max_rooms int not null default 15,
  is_active boolean not null default true,
  owner_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.property_members (
  property_id uuid not null references public.properties on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  role text not null check (role in ('owner','manager')),
  created_at timestamptz not null default now(),
  primary key (property_id, user_id)
);

create table if not exists public.invites (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties on delete cascade,
  email text not null,
  role text not null default 'manager' check (role in ('owner','manager')),
  accepted boolean not null default false,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  unique (property_id, email)
);

create table if not exists public.rooms (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties on delete cascade,
  name text not null,
  room_type text default 'Standard',
  capacity int not null default 2,
  base_rate numeric(10,2) not null default 0,
  status text not null default 'available' check (status in ('available','maintenance')),
  notes text,
  created_at timestamptz not null default now(),
  unique (property_id, name)
);

create table if not exists public.guests (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties on delete cascade,
  full_name text not null,
  phone text,
  email text,
  nationality text,
  id_type text,
  id_number text,
  address text,
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties on delete cascade,
  room_id uuid not null references public.rooms on delete restrict,
  guest_id uuid references public.guests on delete set null,
  check_in date not null,
  check_out date not null,
  adults int not null default 1,
  children int not null default 0,
  rate numeric(10,2) not null default 0,
  total_amount numeric(10,2) not null default 0,
  paid_amount numeric(10,2) not null default 0,
  source text not null default 'walk_in',
  status text not null default 'confirmed'
    check (status in ('confirmed','checked_in','checked_out','cancelled')),
  notes text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  check (check_out > check_in),
  -- no two active bookings can overlap on the same room
  constraint no_double_booking exclude using gist (
    room_id with =, daterange(check_in, check_out) with &&
  ) where (status <> 'cancelled')
);

create index if not exists bookings_property_dates on public.bookings (property_id, check_in, check_out);
create index if not exists guests_property on public.guests (property_id);

-- ---------- HELPER FUNCTIONS (security definer avoids RLS recursion) ----------
create or replace function public.is_super_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_super_admin from profiles where id = auth.uid()), false);
$$;

create or replace function public.is_member(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_super_admin() or exists (
    select 1 from property_members where property_id = p and user_id = auth.uid());
$$;

create or replace function public.is_owner(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_super_admin() or exists (
    select 1 from property_members where property_id = p and user_id = auth.uid() and role = 'owner');
$$;

-- member of an ACTIVE (not suspended) property → may write
create or replace function public.can_write(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_super_admin() or exists (
    select 1 from property_members m join properties pr on pr.id = m.property_id
    where m.property_id = p and m.user_id = auth.uid() and pr.is_active);
$$;

create or replace function public.shares_property(other uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from property_members a join property_members b on a.property_id = b.property_id
    where a.user_id = auth.uid() and b.user_id = other);
$$;

-- ---------- SIGNUP TRIGGER ----------
-- Owner signup sends metadata {full_name, phone, property_name, city} → property is created.
-- Manager signup (no property_name) → linked to any pending invite for their email.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare pid uuid; inv record;
begin
  insert into profiles (id, email, full_name, phone)
  values (new.id, new.email, new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'phone');

  if coalesce(new.raw_user_meta_data->>'property_name', '') <> '' then
    insert into properties (name, city, email, phone, owner_id)
    values (new.raw_user_meta_data->>'property_name', new.raw_user_meta_data->>'city',
            new.email, new.raw_user_meta_data->>'phone', new.id)
    returning id into pid;
    insert into property_members (property_id, user_id, role) values (pid, new.id, 'owner');
  end if;

  for inv in select * from invites where lower(email) = lower(new.email) and not accepted loop
    insert into property_members (property_id, user_id, role)
    values (inv.property_id, new.id, inv.role) on conflict do nothing;
    update invites set accepted = true where id = inv.id;
  end loop;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Existing users who get invited later: app calls this on every login
create or replace function public.claim_invites() returns void
language plpgsql security definer set search_path = public as $$
declare inv record; em text := lower(auth.jwt()->>'email');
begin
  for inv in select * from invites where lower(email) = em and not accepted loop
    insert into property_members (property_id, user_id, role)
    values (inv.property_id, auth.uid(), inv.role) on conflict do nothing;
    update invites set accepted = true where id = inv.id;
  end loop;
end $$;

-- ---------- ROOM LIMIT (max 15 on free plan) ----------
create or replace function public.check_room_limit() returns trigger
language plpgsql security definer set search_path = public as $$
declare lim int; cnt int;
begin
  select max_rooms into lim from properties where id = new.property_id;
  select count(*) into cnt from rooms where property_id = new.property_id;
  if cnt >= lim then
    raise exception 'Room limit reached: your plan allows % rooms', lim;
  end if;
  return new;
end $$;

drop trigger if exists rooms_limit on public.rooms;
create trigger rooms_limit before insert on public.rooms
  for each row execute function public.check_room_limit();

-- ---------- MASTER (SUPER ADMIN) OVERVIEW ----------
create or replace function public.admin_properties()
returns table (id uuid, name text, city text, plan text, is_active boolean, max_rooms int,
               created_at timestamptz, owner_email text, owner_name text,
               room_count bigint, booking_count bigint, member_count bigint)
language sql stable security definer set search_path = public as $$
  select p.id, p.name, p.city, p.plan, p.is_active, p.max_rooms, p.created_at,
         o.email, o.full_name,
         (select count(*) from rooms r where r.property_id = p.id),
         (select count(*) from bookings b where b.property_id = p.id),
         (select count(*) from property_members m where m.property_id = p.id)
  from properties p left join profiles o on o.id = p.owner_id
  where public.is_super_admin()
  order by p.created_at desc;
$$;

-- ---------- ROW LEVEL SECURITY ----------
alter table public.profiles enable row level security;
alter table public.properties enable row level security;
alter table public.property_members enable row level security;
alter table public.invites enable row level security;
alter table public.rooms enable row level security;
alter table public.guests enable row level security;
alter table public.bookings enable row level security;

-- profiles
create policy "profiles read" on public.profiles for select
  using (id = auth.uid() or public.is_super_admin() or public.shares_property(id));
create policy "profiles update self" on public.profiles for update
  using (id = auth.uid() or public.is_super_admin())
  with check (public.is_super_admin() or (id = auth.uid() and is_super_admin = false));

-- properties
create policy "properties read" on public.properties for select using (public.is_member(id));
create policy "properties update" on public.properties for update using (public.is_owner(id));
create policy "properties admin insert" on public.properties for insert with check (public.is_super_admin());
create policy "properties admin delete" on public.properties for delete using (public.is_super_admin());

-- members
create policy "members read" on public.property_members for select using (public.is_member(property_id));
create policy "members remove managers" on public.property_members for delete
  using (public.is_owner(property_id) and (role = 'manager' or public.is_super_admin()));
create policy "members admin insert" on public.property_members for insert with check (public.is_super_admin());

-- invites (owner only)
create policy "invites read" on public.invites for select using (public.is_owner(property_id));
create policy "invites insert" on public.invites for insert with check (public.is_owner(property_id));
create policy "invites delete" on public.invites for delete using (public.is_owner(property_id));

-- rooms: everyone reads, owner writes
create policy "rooms read" on public.rooms for select using (public.is_member(property_id));
create policy "rooms insert" on public.rooms for insert with check (public.is_owner(property_id) and public.can_write(property_id));
create policy "rooms update" on public.rooms for update using (public.is_owner(property_id) and public.can_write(property_id));
create policy "rooms delete" on public.rooms for delete using (public.is_owner(property_id) and public.can_write(property_id));

-- guests & bookings: owner + manager
create policy "guests read" on public.guests for select using (public.is_member(property_id));
create policy "guests insert" on public.guests for insert with check (public.can_write(property_id));
create policy "guests update" on public.guests for update using (public.can_write(property_id));
create policy "guests delete" on public.guests for delete using (public.is_owner(property_id));

create policy "bookings read" on public.bookings for select using (public.is_member(property_id));
create policy "bookings insert" on public.bookings for insert with check (public.can_write(property_id));
create policy "bookings update" on public.bookings for update using (public.can_write(property_id));
create policy "bookings delete" on public.bookings for delete using (public.is_owner(property_id));

-- =============================================================
-- AFTER you sign up your own account, make it the MASTER admin:
--   update public.profiles set is_super_admin = true where email = 'you@example.com';
-- =============================================================
