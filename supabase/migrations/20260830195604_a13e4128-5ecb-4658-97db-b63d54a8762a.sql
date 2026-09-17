-- lovable-cron-fallback-reviewed: 1440 runs/day; only armed while the outbox is non-empty, unscheduled on drain; a lost pg_net wake would otherwise permanently delay a queued push.
CREATE OR REPLACE FUNCTION public.push_outbox_sweep()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_pending boolean;
BEGIN
  PERFORM public.push_dispatch_wake();

  SELECT EXISTS (
    SELECT 1 FROM public.push_outbox WHERE status IN ('pending','processing')
  ) INTO v_pending;

  IF NOT v_pending THEN
    PERFORM cron.unschedule('push-outbox-recovery')
      WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'push-outbox-recovery');
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.push_outbox_arm()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'push-outbox-recovery') THEN
    PERFORM cron.schedule('push-outbox-recovery', '* * * * *', $cmd$select public.push_outbox_sweep();$cmd$);
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.push_outbox_sweep() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.push_outbox_arm() FROM PUBLIC, anon, authenticated;