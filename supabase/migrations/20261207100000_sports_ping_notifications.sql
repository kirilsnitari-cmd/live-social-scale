-- Deliver Ping activity through the existing durable notification center and push outbox.
ALTER TYPE public.notification_kind ADD VALUE IF NOT EXISTS 'sports_ping_received';
ALTER TYPE public.notification_kind ADD VALUE IF NOT EXISTS 'sports_ping_response';

CREATE OR REPLACE FUNCTION public.notify_sports_ping_activity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_request public.sports_requests%ROWTYPE;
  v_provider_name text;
BEGIN
  IF TG_OP = 'INSERT' THEN
    SELECT * INTO v_request
    FROM public.sports_requests
    WHERE id = NEW.request_id;

    IF NOT FOUND THEN RETURN NEW; END IF;

    INSERT INTO public.notifications (
      user_id, kind, priority, title, body, actor_id, dedupe_key
    ) VALUES (
      NEW.provider_user_id,
      'sports_ping_received',
      'critical',
      'Новый спортивный запрос',
      CASE
        WHEN v_request.request_type = 'training' THEN 'Вас пригласили откликнуться на тренировку'
        ELSE 'Вас пригласили на спарринг'
      END || ' · ' || v_request.city,
      v_request.requester_id,
      'sports-ping:' || NEW.id::text
    )
    ON CONFLICT DO NOTHING;

    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE'
     AND OLD.status IS DISTINCT FROM NEW.status
     AND NEW.status = 'accepted' THEN
    SELECT * INTO v_request
    FROM public.sports_requests
    WHERE id = NEW.request_id;

    IF NOT FOUND THEN RETURN NEW; END IF;

    INSERT INTO public.notifications (
      user_id, kind, priority, title, body, actor_id, dedupe_key
    ) VALUES (
      v_request.requester_id,
      'sports_ping_response',
      'critical',
      'Ответ на спортивный запрос',
      'Исполнитель готов · ' || v_request.city,
      NEW.provider_user_id,
      'sports-ping-response:' || NEW.id::text
    )
    ON CONFLICT DO NOTHING;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.notify_sports_ping_activity() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS sports_ping_notify_insert ON public.sports_request_recipients;
CREATE TRIGGER sports_ping_notify_insert
AFTER INSERT ON public.sports_request_recipients
FOR EACH ROW EXECUTE FUNCTION public.notify_sports_ping_activity();

DROP TRIGGER IF EXISTS sports_ping_notify_response ON public.sports_request_recipients;
CREATE TRIGGER sports_ping_notify_response
AFTER UPDATE OF status ON public.sports_request_recipients
FOR EACH ROW EXECUTE FUNCTION public.notify_sports_ping_activity();
