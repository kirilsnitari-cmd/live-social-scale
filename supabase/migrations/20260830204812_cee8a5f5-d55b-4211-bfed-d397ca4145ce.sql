ALTER TYPE public.notification_kind ADD VALUE IF NOT EXISTS 'meeting_change_proposed';

CREATE OR REPLACE FUNCTION private.tg_meeting_notify()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare _actor uuid; _peer uuid; _name text;
begin
  -- A change requested against an already confirmed meeting keeps
  -- meeting_status = 'accepted', so it must be detected on its own.
  if new.proposal_by is not null
     and new.proposal_by is distinct from old.proposal_by then
    _actor := new.proposal_by;
    _peer := case when new.user_a = _actor then new.user_b else new.user_a end;
    select display_name into _name from public.profiles where id = _actor;
    perform private.notify(array[_peer], 'meeting_change_proposed', 'critical',
      'Изменение встречи',
      coalesce(_name, 'Участник') || ' предложил изменить встречу.',
      null, null, new.id, _actor,
      'meeting-change:' || new.id::text || ':' || coalesce(new.proposal_at::text, 'no-time'));
  end if;

  if new.meeting_status is not distinct from old.meeting_status then return new; end if;

  if new.meeting_status = 'proposed' then
    _actor := new.meeting_proposed_by;
    _peer := case when new.user_a = _actor then new.user_b else new.user_a end;
    select display_name into _name from public.profiles where id = _actor;
    perform private.notify(array[_peer], 'meeting_proposed', 'critical',
      'Приглашение на встречу',
      coalesce(_name, 'Участник') || ' предлагает встретиться' ||
      coalesce(': ' || new.meeting_label, '') || '.',
      null, null, new.id, _actor, null);
  elsif new.meeting_status = 'accepted' then
    _actor := case when new.meeting_proposed_by = new.user_a then new.user_b else new.user_a end;
    _peer := new.meeting_proposed_by;
    select display_name into _name from public.profiles where id = _actor;
    perform private.notify(array[_peer], 'meeting_accepted', 'critical',
      'Встреча подтверждена',
      coalesce(_name, 'Участник') || ' согласился встретиться.',
      null, null, new.id, _actor, null);
  elsif new.meeting_status = 'declined' then
    _actor := case when new.meeting_proposed_by = new.user_a then new.user_b else new.user_a end;
    _peer := new.meeting_proposed_by;
    perform private.notify(array[_peer], 'meeting_declined', 'critical',
      'Приглашение отклонено',
      'Предложите другое время или активность.',
      null, null, new.id, _actor, null);
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.enqueue_push_for_notification()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.kind IN (
    'connection_hi',
    'meeting_proposed',
    'meeting_change_proposed',
    'meeting_accepted',
    'meeting_declined',
    'event_time_changed',
    'event_location_changed',
    'event_cancelled',
    'event_reminder',
    'community_announcement'
  ) THEN
    INSERT INTO public.push_outbox (notification_id, user_id, kind)
    VALUES (NEW.id, NEW.user_id, NEW.kind)
    ON CONFLICT (notification_id) DO NOTHING;

    PERFORM public.push_dispatch_wake();
    PERFORM public.push_outbox_arm();
  END IF;
  RETURN NEW;
END;
$function$;