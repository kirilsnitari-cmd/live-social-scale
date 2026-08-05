alter table public.events add column if not exists ends_at timestamptz;
update public.events set ends_at = starts_at + interval '2 hours' where ends_at is null;
alter table public.events drop constraint if exists events_ends_after_start;
alter table public.events add constraint events_ends_after_start check (ends_at is null or ends_at > starts_at);

alter table public.live_statuses add column if not exists started_at timestamptz not null default now();
alter table public.live_statuses add column if not exists is_active boolean not null default true;
create index if not exists live_statuses_active_idx on public.live_statuses (is_active, expires_at);

drop policy if exists "Active statuses visible to relevant users" on public.live_statuses;
create policy "Active statuses visible to relevant users"
on public.live_statuses for select
using (
  (auth.uid() = user_id)
  or (
    ((is_demo = false) or private.demo_enabled(auth.uid()))
    and is_active
    and (expires_at > now())
    and (not exists (select 1 from public.profiles p where p.id = live_statuses.user_id and p.hide_from_map))
    and (
      community_id is null
      or private.is_community_member(community_id, auth.uid())
      or exists (select 1 from public.communities c where c.id = live_statuses.community_id and c.visibility = 'public'::public.community_visibility)
    )
  )
);