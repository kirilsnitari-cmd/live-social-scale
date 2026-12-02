-- Booking requests from map court cards
create table if not exists public.booking_requests (
  id uuid primary key default gen_random_uuid(),
  court_id uuid references public.courts(id) on delete cascade,
  court_name text,
  requested_time text not null,
  requested_date date default current_date,
  user_id uuid references auth.users(id),
  status text default 'pending',
  note text,
  created_at timestamptz default now()
);

alter table public.booking_requests enable row level security;

-- Anyone can create a request (for now)
create policy "Anyone can insert booking requests"
  on public.booking_requests for insert
  with check (true);

-- Club owners / admins can read (simplified)
create policy "Authenticated can read booking requests"
  on public.booking_requests for select
  using (auth.role() = 'authenticated');
