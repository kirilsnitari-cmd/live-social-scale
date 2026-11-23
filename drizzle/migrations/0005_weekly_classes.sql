-- Bounded weekly copies, with a host-approved preview and atomic retries.
CREATE TABLE private.weekly_class_batches (
  request_id uuid PRIMARY KEY,
  author_id uuid NOT NULL,
  fingerprint text NOT NULL,
  event_ids uuid[] NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE private.weekly_class_occurrences (
  source_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  starts_at timestamptz NOT NULL,
  event_id uuid NOT NULL UNIQUE REFERENCES public.events(id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
  PRIMARY KEY(source_id,starts_at)
);
ALTER TABLE private.weekly_class_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.weekly_class_occurrences ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.weekly_class_batches, private.weekly_class_occurrences FROM PUBLIC,anon,authenticated;

CREATE FUNCTION private.weekly_class_plan(p_source uuid,p_days integer[],p_weeks integer,p_zone text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE e public.events; terms public.event_payment_terms; wall timestamp;
  slot timestamp; instant timestamptz; slots jsonb := '[]'; d integer; duration interval;
BEGIN
  SELECT * INTO e FROM public.events WHERE id=p_source;
  IF NOT FOUND OR auth.uid() IS NULL OR e.host_id<>auth.uid() OR e.community_id IS NULL
    OR NOT private.can_manage_community(e.community_id,auth.uid())
    OR e.external_event_id IS NOT NULL OR e.status<>'active' OR e.review_status<>'approved'
    OR coalesce(e.ends_at,e.starts_at+interval '2 hours')<=now()
    THEN RAISE EXCEPTION 'weekly_not_allowed'; END IF;
  IF p_weeks IS NULL OR p_weeks NOT BETWEEN 1 AND 12 OR p_zone IS NULL
    OR NOT EXISTS(SELECT 1 FROM pg_timezone_names WHERE name=p_zone)
    OR p_days IS NULL OR cardinality(p_days) NOT BETWEEN 1 AND 7
    OR EXISTS(SELECT 1 FROM unnest(p_days) day WHERE day IS NULL OR day NOT BETWEEN 0 AND 6)
    OR cardinality(p_days)<>(SELECT count(DISTINCT day) FROM unnest(p_days) day)
    THEN RAISE EXCEPTION 'weekly_invalid'; END IF;
  duration := coalesce(e.ends_at,e.starts_at+interval '2 hours')-e.starts_at;
  IF duration<=interval '0' OR duration>interval '24 hours' THEN RAISE EXCEPTION 'weekly_invalid'; END IF;
  wall := e.starts_at AT TIME ZONE p_zone;
  FOR d IN 1..p_weeks*7 LOOP
    slot := wall+make_interval(days=>d);
    IF extract(dow FROM slot)::integer=ANY(p_days) THEN
      instant := slot AT TIME ZONE p_zone;
      -- Reject a nonexistent spring-forward clock time rather than shift class time.
      IF instant AT TIME ZONE p_zone<>slot THEN RAISE EXCEPTION 'weekly_dst_gap'; END IF;
      IF instant<=now() THEN RAISE EXCEPTION 'weekly_invalid'; END IF;
      slots := slots || jsonb_build_array(jsonb_build_object('starts_at',instant,'ends_at',instant+duration));
    END IF;
  END LOOP;
  IF jsonb_array_length(slots) NOT BETWEEN 1 AND 40 THEN RAISE EXCEPTION 'weekly_limit'; END IF;
  SELECT * INTO terms FROM public.event_payment_terms WHERE event_id=e.id;
  RETURN jsonb_build_object('revision',md5(to_jsonb(e)::text||coalesce(to_jsonb(terms)::text,'')),
    'slots',slots,'name',e.name,'community_id',e.community_id,'time_zone',p_zone,
    'amount_cents',terms.amount_cents,'payment_url',terms.payment_url,
    'method',terms.method,'recipient',terms.recipient,'instructions',terms.instructions);
END;
$$;
REVOKE ALL ON FUNCTION private.weekly_class_plan(uuid,integer[],integer,text) FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.preview_weekly_classes(p_source uuid,p_days integer[],p_weeks integer,p_zone text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT private.weekly_class_plan(p_source,p_days,p_weeks,p_zone);
$$;
REVOKE ALL ON FUNCTION public.preview_weekly_classes(uuid,integer[],integer,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.preview_weekly_classes(uuid,integer[],integer,text) TO authenticated;

CREATE FUNCTION public.create_weekly_classes(p_source uuid,p_days integer[],p_weeks integer,p_zone text,p_revision text,p_request uuid)
RETURNS uuid[] LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e public.events; terms public.event_payment_terms; plan jsonb; slot jsonb;
  ids uuid[] := '{}'; next_id uuid; fingerprint text; batch private.weekly_class_batches;
  recipients uuid[]; community_name text;
BEGIN
  IF auth.uid() IS NULL OR p_request IS NULL OR p_revision IS NULL THEN RAISE EXCEPTION 'weekly_not_allowed'; END IF;
  fingerprint := md5(jsonb_build_array(p_source,p_days,p_weeks,p_zone,p_revision)::text);
  SELECT * INTO batch FROM private.weekly_class_batches WHERE request_id=p_request;
  IF FOUND THEN
    IF batch.author_id<>auth.uid() OR batch.fingerprint<>fingerprint THEN RAISE EXCEPTION 'weekly_retry_mismatch'; END IF;
    RETURN batch.event_ids;
  END IF;
  -- Configuration, event editing and other batch requests serialize on this source.
  SELECT * INTO e FROM public.events WHERE id=p_source FOR UPDATE;
  SELECT * INTO batch FROM private.weekly_class_batches WHERE request_id=p_request;
  IF FOUND THEN
    IF batch.author_id<>auth.uid() OR batch.fingerprint<>fingerprint THEN RAISE EXCEPTION 'weekly_retry_mismatch'; END IF;
    RETURN batch.event_ids;
  END IF;
  plan := private.weekly_class_plan(p_source,p_days,p_weeks,p_zone);
  IF plan->>'revision'<>p_revision THEN RAISE EXCEPTION 'weekly_changed'; END IF;
  SELECT * INTO terms FROM public.event_payment_terms WHERE event_id=p_source;
  FOR slot IN SELECT value FROM jsonb_array_elements(plan->'slots') LOOP
    IF EXISTS(SELECT 1 FROM private.weekly_class_occurrences WHERE source_id=p_source AND starts_at=(slot->>'starts_at')::timestamptz)
      THEN RAISE EXCEPTION 'weekly_overlap'; END IF;
    next_id := gen_random_uuid();
    -- The deferred FK lets the notification trigger recognize the batch before insertion.
    INSERT INTO private.weekly_class_occurrences VALUES(p_source,(slot->>'starts_at')::timestamptz,next_id);
    INSERT INTO public.events(id,host_id,community_id,name,description,place,city,lat,lng,cover_url,
      starts_at,ends_at,capacity,visibility,show_in_city,status,review_status)
    VALUES(next_id,auth.uid(),e.community_id,e.name,e.description,e.place,e.city,e.lat,e.lng,e.cover_url,
      (slot->>'starts_at')::timestamptz,(slot->>'ends_at')::timestamptz,e.capacity,e.visibility,e.show_in_city,'active','approved');
    IF terms.event_id IS NOT NULL THEN
      -- Existing Pro and payment-link guards still apply. Reports/bookings are never copied.
      INSERT INTO public.event_payment_terms(event_id,amount_cents,currency,method,payment_url,recipient,instructions)
      VALUES(next_id,terms.amount_cents,terms.currency,terms.method,terms.payment_url,terms.recipient,terms.instructions);
    END IF;
    ids := array_append(ids,next_id);
  END LOOP;
  INSERT INTO private.weekly_class_batches VALUES(p_request,auth.uid(),fingerprint,ids,now());
  SELECT name INTO community_name FROM public.communities WHERE id=e.community_id;
  SELECT array_agg(m.user_id) INTO recipients FROM public.community_members m
    LEFT JOIN public.community_notification_prefs prefs ON prefs.community_id=m.community_id AND prefs.user_id=m.user_id
    WHERE m.community_id=e.community_id AND m.status='member' AND coalesce(prefs.new_events,true);
  PERFORM private.notify(recipients,'community_event_created','discovery',community_name,e.name,
    ids[1],e.community_id,NULL,auth.uid(),'weekly-classes:'||p_request::text);
  RETURN ids;
END;
$$;
REVOKE ALL ON FUNCTION public.create_weekly_classes(uuid,integer[],integer,text,text,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.create_weekly_classes(uuid,integer[],integer,text,text,uuid) TO authenticated;

-- Ordinary single events keep the existing fanout. A batch sends one summary.
CREATE OR REPLACE FUNCTION private.tg_community_event_notify()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE members uuid[]; community_name text;
BEGIN
  IF NEW.community_id IS NULL OR NEW.review_status IS DISTINCT FROM 'approved'
    OR EXISTS(SELECT 1 FROM private.weekly_class_occurrences WHERE event_id=NEW.id) THEN RETURN NEW; END IF;
  SELECT name INTO community_name FROM public.communities WHERE id=NEW.community_id;
  SELECT array_agg(m.user_id) INTO members FROM public.community_members m
    LEFT JOIN public.community_notification_prefs prefs ON prefs.community_id=m.community_id AND prefs.user_id=m.user_id
    WHERE m.community_id=NEW.community_id AND m.status='member' AND coalesce(prefs.new_events,true);
  PERFORM private.notify(members,'community_event_created','discovery',
    coalesce(community_name,'Community'),NEW.name,NEW.id,NEW.community_id,NULL,NEW.host_id,NULL);
  RETURN NEW;
END;
$$;
