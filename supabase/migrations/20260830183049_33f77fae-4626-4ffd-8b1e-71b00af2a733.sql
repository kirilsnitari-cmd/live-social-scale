CREATE OR REPLACE FUNCTION public.enqueue_push_for_notification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_secret text;
BEGIN
  IF NEW.kind IN (
    'connection_hi',
    'meeting_proposed',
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

    SELECT decrypted_secret INTO v_secret
      FROM vault.decrypted_secrets WHERE name = 'push_dispatch_secret';

    IF v_secret IS NOT NULL THEN
      PERFORM net.http_post(
        url := 'https://livesocial.app/api/public/push-dispatch',
        headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret),
        body := '{}'::jsonb,
        timeout_milliseconds := 20000
      );
    END IF;
  END IF;
  RETURN NEW;
END;
$$;