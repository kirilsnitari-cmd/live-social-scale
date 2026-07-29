-- ENUMS
create type public.app_role as enum ('user', 'business', 'admin');
create type public.account_type as enum ('user', 'business');
create type public.community_visibility as enum ('public', 'private');

-- SHARED TRIGGER FN
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- PROFILES
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique,
  display_name text,
  avatar_url text,
  bio text,
  city text,
  account_type public.account_type not null default 'user',
  last_lat double precision,
  last_lng double precision,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select, insert, update, delete on public.profiles to authenticated;
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;
create policy "Profiles are viewable by authenticated users" on public.profiles for select to authenticated using (true);
create policy "Users can insert their own profile" on public.profiles for insert to authenticated with check (auth.uid() = id);
create policy "Users can update their own profile" on public.profiles for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);
create trigger profiles_set_updated_at before update on public.profiles for each row execute function public.set_updated_at();

-- USER ROLES
create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null,
  created_at timestamptz not null default now(),
  unique (user_id, role)
);
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;

create policy "Users can view their own roles" on public.user_roles for select to authenticated using (auth.uid() = user_id);
create policy "Admins can view all roles" on public.user_roles for select to authenticated using (public.has_role(auth.uid(), 'admin'));
create policy "Admins can manage roles" on public.user_roles for all to authenticated using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));

-- NEW USER TRIGGER
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  _account_type public.account_type := coalesce((new.raw_user_meta_data ->> 'account_type')::public.account_type, 'user');
begin
  insert into public.profiles (id, display_name, avatar_url, account_type)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'display_name', new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    new.raw_user_meta_data ->> 'avatar_url',
    _account_type
  )
  on conflict (id) do nothing;

  insert into public.user_roles (user_id, role)
  values (new.id, (_account_type::text)::public.app_role)
  on conflict (user_id, role) do nothing;

  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- COMMUNITIES
create table public.communities (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  slug text unique,
  description text,
  category text,
  cover_url text,
  visibility public.community_visibility not null default 'public',
  city text,
  lat double precision,
  lng double precision,
  member_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select, insert, update, delete on public.communities to authenticated;
grant select on public.communities to anon;
grant all on public.communities to service_role;
alter table public.communities enable row level security;
create policy "Public communities are viewable by everyone" on public.communities for select using (visibility = 'public');
create policy "Owners can view their communities" on public.communities for select to authenticated using (auth.uid() = owner_id);
create policy "Authenticated users can create communities" on public.communities for insert to authenticated with check (auth.uid() = owner_id);
create policy "Owners can update their communities" on public.communities for update to authenticated using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
create policy "Owners can delete their communities" on public.communities for delete to authenticated using (auth.uid() = owner_id);
create trigger communities_set_updated_at before update on public.communities for each row execute function public.set_updated_at();

-- COMMUNITY MEMBERS
create table public.community_members (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member',
  created_at timestamptz not null default now(),
  unique (community_id, user_id)
);
grant select, insert, update, delete on public.community_members to authenticated;
grant all on public.community_members to service_role;
alter table public.community_members enable row level security;
create policy "Members are viewable by authenticated users" on public.community_members for select to authenticated using (true);
create policy "Users can join communities" on public.community_members for insert to authenticated with check (auth.uid() = user_id);
create policy "Users can leave communities" on public.community_members for delete to authenticated using (auth.uid() = user_id);

-- PLACES
create table public.places (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users(id) on delete set null,
  name text not null,
  category text,
  description text,
  address text,
  city text,
  lat double precision,
  lng double precision,
  cover_url text,
  is_verified boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select, insert, update, delete on public.places to authenticated;
grant select on public.places to anon;
grant all on public.places to service_role;
alter table public.places enable row level security;
create policy "Verified places are public" on public.places for select using (is_verified = true);
create policy "Owners can view their places" on public.places for select to authenticated using (auth.uid() = owner_id);
create policy "Business users can create places" on public.places for insert to authenticated with check (auth.uid() = owner_id and public.has_role(auth.uid(), 'business'));
create policy "Owners can update their places" on public.places for update to authenticated using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
create policy "Owners can delete their places" on public.places for delete to authenticated using (auth.uid() = owner_id);
create trigger places_set_updated_at before update on public.places for each row execute function public.set_updated_at();

-- LIVE STATUSES
create table public.live_statuses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  intention text not null,
  category text,
  place_id uuid references public.places(id) on delete set null,
  community_id uuid references public.communities(id) on delete set null,
  lat double precision,
  lng double precision,
  expires_at timestamptz not null default (now() + interval '4 hours'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select, insert, update, delete on public.live_statuses to authenticated;
grant all on public.live_statuses to service_role;
alter table public.live_statuses enable row level security;
create policy "Active statuses are viewable by authenticated users" on public.live_statuses for select to authenticated using (expires_at > now() or auth.uid() = user_id);
create policy "Users can create their own status" on public.live_statuses for insert to authenticated with check (auth.uid() = user_id);
create policy "Users can update their own status" on public.live_statuses for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users can delete their own status" on public.live_statuses for delete to authenticated using (auth.uid() = user_id);
create trigger live_statuses_set_updated_at before update on public.live_statuses for each row execute function public.set_updated_at();

create index live_statuses_expires_idx on public.live_statuses (expires_at desc);
create index communities_city_idx on public.communities (city);
create index places_city_idx on public.places (city);