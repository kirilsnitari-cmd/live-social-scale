alter table public.live_statuses add column if not exists radius_m integer not null default 1500;

create type public.event_visibility as enum ('public','invite');

create table public.events (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  place text not null,
  starts_at timestamptz not null,
  capacity integer,
  visibility public.event_visibility not null default 'public',
  city text,
  lat double precision,
  lng double precision,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

grant select, insert, update, delete on public.events to authenticated;
grant all on public.events to service_role;
alter table public.events enable row level security;

create policy "Public events viewable by authenticated"
  on public.events for select to authenticated
  using (visibility = 'public' or host_id = auth.uid());
create policy "Hosts can create events"
  on public.events for insert to authenticated with check (auth.uid() = host_id);
create policy "Hosts can update their events"
  on public.events for update to authenticated using (auth.uid() = host_id) with check (auth.uid() = host_id);
create policy "Hosts can delete their events"
  on public.events for delete to authenticated using (auth.uid() = host_id);

create type public.offer_kind as enum ('offer','promo');

create table public.offers (
  id uuid primary key default gen_random_uuid(),
  place_id uuid not null references public.places(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  kind public.offer_kind not null default 'offer',
  title text not null,
  description text,
  valid_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

grant select, insert, update, delete on public.offers to authenticated;
grant all on public.offers to service_role;
alter table public.offers enable row level security;

create policy "Offers of verified places are viewable"
  on public.offers for select to authenticated
  using (owner_id = auth.uid() or exists (select 1 from public.places p where p.id = offers.place_id and p.is_verified));
create policy "Owners can create offers"
  on public.offers for insert to authenticated
  with check (auth.uid() = owner_id and exists (select 1 from public.places p where p.id = place_id and p.owner_id = auth.uid()));
create policy "Owners can update offers"
  on public.offers for update to authenticated using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
create policy "Owners can delete offers"
  on public.offers for delete to authenticated using (auth.uid() = owner_id);

create trigger events_updated_at before update on public.events
  for each row execute function public.set_updated_at();
create trigger offers_updated_at before update on public.offers
  for each row execute function public.set_updated_at();