ALTER TABLE public.push_outbox
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS claimed_at timestamptz,
  ADD COLUMN IF NOT EXISTS next_attempt_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS last_error text;

UPDATE public.push_outbox SET status = 'delivered' WHERE processed_at IS NOT NULL AND status = 'pending';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'push_outbox_status_check') THEN
    ALTER TABLE public.push_outbox
      ADD CONSTRAINT push_outbox_status_check
      CHECK (status IN ('pending','processing','delivered','failed'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS push_outbox_due_idx ON public.push_outbox (status, next_attempt_at);

-- Claim due rows under a lease. Stale leases (crash after claim) return to pending.
CREATE OR REPLACE FUNCTION public.push_outbox_claim(_limit integer DEFAULT 50)
RETURNS TABLE (id bigint, notification_id uuid, attempts integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  UPDATE public.push_outbox o
     SET status = 'pending',
         claimed_at = NULL,
         next_attempt_at = LEAST(o.next_attempt_at, now())
   WHERE o.status = 'processing'
     AND o.claimed_at < now() - interval '2 minutes';

  RETURN QUERY
  UPDATE public.push_outbox o
     SET status = 'processing',
         claimed_at = now(),
         attempts = o.attempts + 1
   WHERE o.id IN (
     SELECT o2.id
       FROM public.push_outbox o2
      WHERE o2.status = 'pending'
        AND o2.next_attempt_at <= now()
      ORDER BY o2.created_at
      LIMIT GREATEST(1, LEAST(_limit, 200))
      FOR UPDATE SKIP LOCKED
   )
  RETURNING o.id, o.notification_id, o.attempts;
END;
$$;

-- Finalize a batch: delivered, transient retry with backoff, or permanent failure.
CREATE OR REPLACE FUNCTION public.push_outbox_complete(
  _delivered bigint[] DEFAULT '{}',
  _retry bigint[] DEFAULT '{}',
  _failed bigint[] DEFAULT '{}',
  _error text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  UPDATE public.push_outbox
     SET status = 'delivered', processed_at = now(), claimed_at = NULL, last_error = NULL
   WHERE id = ANY(_delivered);

  UPDATE public.push_outbox
     SET status = 'failed', processed_at = now(), claimed_at = NULL, last_error = _error
   WHERE id = ANY(_failed);

  UPDATE public.push_outbox
     SET status = CASE WHEN attempts >= 5 THEN 'failed' ELSE 'pending' END,
         processed_at = CASE WHEN attempts >= 5 THEN now() ELSE NULL END,
         claimed_at = NULL,
         last_error = _error,
         next_attempt_at = now() + (interval '30 seconds' * power(2, LEAST(attempts, 5)))
   WHERE id = ANY(_retry);
END;
$$;

REVOKE ALL ON FUNCTION public.push_outbox_claim(integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.push_outbox_complete(bigint[], bigint[], bigint[], text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.push_outbox_claim(integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.push_outbox_complete(bigint[], bigint[], bigint[], text) TO service_role;

-- Single wake path, used by the notification trigger and by the recovery sweep.
CREATE OR REPLACE FUNCTION public.push_dispatch_wake()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_secret text;
  v_due boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM public.push_outbox
     WHERE (status = 'pending' AND next_attempt_at <= now())
        OR (status = 'processing' AND claimed_at < now() - interval '2 minutes')
  ) INTO v_due;
  IF NOT v_due THEN RETURN; END IF;

  SELECT decrypted_secret INTO v_secret
    FROM vault.decrypted_secrets WHERE name = 'push_dispatch_secret';
  IF v_secret IS NULL THEN RETURN; END IF;

  PERFORM net.http_post(
    url := 'https://livesocial.app/api/public/push-dispatch',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret),
    body := '{}'::jsonb,
    timeout_milliseconds := 20000
  );
END;
$$;

REVOKE ALL ON FUNCTION public.push_dispatch_wake() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.enqueue_push_for_notification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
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

    PERFORM public.push_dispatch_wake();
    PERFORM public.push_outbox_arm();
  END IF;
  RETURN NEW;
END;
$$;