-- 1. Web Push device subscriptions -------------------------------------------
CREATE TABLE public.push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  endpoint text NOT NULL UNIQUE,
  p256dh text NOT NULL,
  auth text NOT NULL,
  locale text NOT NULL DEFAULT 'ru',
  user_agent text,
  enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX push_subscriptions_user_enabled_idx
  ON public.push_subscriptions (user_id)
  WHERE enabled;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.push_subscriptions TO authenticated;
GRANT ALL ON public.push_subscriptions TO service_role;

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage their own push subscriptions"
  ON public.push_subscriptions FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE TRIGGER push_subscriptions_updated_at
  BEFORE UPDATE ON public.push_subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2. Server-side push outbox (service role only, never exposed to clients) ----
CREATE TABLE public.push_outbox (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  notification_id uuid NOT NULL UNIQUE REFERENCES public.notifications(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  kind public.notification_kind NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz,
  attempts integer NOT NULL DEFAULT 0
);

CREATE INDEX push_outbox_pending_idx ON public.push_outbox (created_at) WHERE processed_at IS NULL;

GRANT ALL ON public.push_outbox TO service_role;

-- Intentionally no policies: only the service-role dispatcher touches this table.
ALTER TABLE public.push_outbox ENABLE ROW LEVEL SECURITY;

CREATE EXTENSION IF NOT EXISTS pg_net;

-- 3. One dispatch path, event driven: every durable notification decides push
--    eligibility, queues one row, and wakes the sender immediately (pg_net is
--    asynchronous, so the originating transaction is never blocked).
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
        url := 'https://livesocial.app/api/public/push/dispatch',
        headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret),
        body := '{}'::jsonb,
        timeout_milliseconds := 20000
      );
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.enqueue_push_for_notification() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER notifications_enqueue_push
  AFTER INSERT ON public.notifications
  FOR EACH ROW EXECUTE FUNCTION public.enqueue_push_for_notification();

-- 4. Incoming Hi becomes a durable notification (so it can also push) --------
CREATE OR REPLACE FUNCTION public.notify_connection_hi()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.kind = 'hi' AND NEW.status = 'pending' THEN
    INSERT INTO public.notifications (user_id, kind, priority, title, body, actor_id, dedupe_key)
    VALUES (
      NEW.recipient_id,
      'connection_hi',
      'critical',
      'Новый привет',
      NULL,
      NEW.sender_id,
      'connection-hi:' || NEW.id
    );
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.notify_connection_hi() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER connection_requests_notify_hi
  AFTER INSERT ON public.connection_requests
  FOR EACH ROW EXECUTE FUNCTION public.notify_connection_hi();