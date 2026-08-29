create or replace function private.tg_announcement_notify()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare _users uuid[]; _cname text;
begin
  select name into _cname from public.communities where id = new.community_id;

  if new.audience = 'event_attendees' and new.event_id is not null then
    select array_agg(user_id) into _users
      from public.event_participants
     where event_id = new.event_id and status = 'going';
  else
    select array_agg(m.user_id) into _users
      from public.community_members m
      left join public.community_notification_prefs p
        on p.community_id = m.community_id and p.user_id = m.user_id
     where m.community_id = new.community_id
       and coalesce(m.status, 'member') not in
           ('pending', 'requested', 'invited', 'declined', 'rejected', 'removed', 'banned', 'left')
       and coalesce(p.announcements, true);
  end if;

  -- An ordinary community announcement is community news, not a critical alert.
  perform private.notify(_users, 'community_announcement', 'discovery',
    coalesce(_cname, 'Community') || ': ' || new.title,
    new.body, new.event_id, new.community_id, null, new.author_id, null);
  return new;
end;
$$;

delete from public.notifications where community_id = '3cf0b7b7-c4d6-4e13-b216-6673b44b5772' and title like '%realtime probe%';
delete from public.community_announcements where id = '498dc59a-868f-443a-90d0-028081dc717a';