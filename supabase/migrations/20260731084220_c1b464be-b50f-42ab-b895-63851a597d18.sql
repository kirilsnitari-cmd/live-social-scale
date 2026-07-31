ALTER TABLE public.event_participants
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'going';

ALTER TABLE public.event_participants
  DROP CONSTRAINT IF EXISTS event_participants_status_check;

ALTER TABLE public.event_participants
  ADD CONSTRAINT event_participants_status_check
  CHECK (status IN ('going', 'interested'));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.event_participants TO authenticated;
GRANT SELECT ON public.event_participants TO anon;

DROP POLICY IF EXISTS "Users can update their own participation" ON public.event_participants;
CREATE POLICY "Users can update their own participation"
  ON public.event_participants FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.tg_event_capacity()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare _cap integer; _taken integer;
begin
  if new.status <> 'going' then
    return new;
  end if;
  select capacity into _cap from public.events where id = new.event_id;
  if _cap is not null then
    select count(*) into _taken
      from public.event_participants
     where event_id = new.event_id
       and status = 'going'
       and (tg_op = 'INSERT' or id <> new.id);
    if _taken >= _cap then
      raise exception 'мест больше нет' using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$function$;

DROP TRIGGER IF EXISTS tg_event_capacity_ins ON public.event_participants;
CREATE TRIGGER tg_event_capacity_ins
  BEFORE INSERT OR UPDATE OF status ON public.event_participants
  FOR EACH ROW EXECUTE FUNCTION public.tg_event_capacity();