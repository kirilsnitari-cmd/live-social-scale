-- Community event notifications are already created only for approved members
-- who kept `new_events` enabled, so making them push-eligible cannot reach
-- outsiders or pending users. Foreground presentation stays the activity peek.
CREATE OR REPLACE FUNCTION public.enqueue_push_for_notification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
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
    'community_announcement',
    'community_event_created'
  ) THEN
    INSERT INTO public.push_outbox (notification_id, user_id, kind)
    VALUES (NEW.id, NEW.user_id, NEW.kind)
    ON CONFLICT (notification_id) DO NOTHING;

    PERFORM public.push_dispatch_wake();
    PERFORM public.push_outbox_arm();
  END IF;
  RETURN NEW;
END;
$$;