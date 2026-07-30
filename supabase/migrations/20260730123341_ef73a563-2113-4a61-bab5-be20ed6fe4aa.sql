-- 1. status + demo separation
DO $$ BEGIN
  CREATE TYPE public.place_status AS ENUM ('pending', 'approved', 'rejected');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE public.places
  ADD COLUMN IF NOT EXISTS status public.place_status NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS is_demo boolean NOT NULL DEFAULT false;

UPDATE public.places SET status = 'approved' WHERE is_verified = true AND status <> 'approved';

-- 2. server-side ownership + status enforcement
CREATE OR REPLACE FUNCTION public.tg_places_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
declare
  _is_admin boolean := coalesce(private.has_role(auth.uid(), 'admin'::public.app_role), false);
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null then
      new.owner_id := auth.uid();
    end if;
    if not _is_admin then
      new.status := 'pending';
      new.is_demo := false;
    end if;
    new.is_verified := (new.status = 'approved');
    return new;
  end if;

  if not _is_admin then
    new.owner_id := old.owner_id;
    new.status := old.status;
    new.is_demo := old.is_demo;
  end if;
  new.is_verified := (new.status = 'approved');
  new.updated_at := now();
  return new;
end;
$$;

DROP TRIGGER IF EXISTS places_guard ON public.places;
CREATE TRIGGER places_guard
BEFORE INSERT OR UPDATE ON public.places
FOR EACH ROW EXECUTE FUNCTION public.tg_places_guard();

-- 3. read policies
DROP POLICY IF EXISTS "Verified places are public" ON public.places;
DROP POLICY IF EXISTS "Approved places are public" ON public.places;
CREATE POLICY "Approved places are public"
ON public.places FOR SELECT TO anon
USING (status = 'approved' AND is_demo = false);

DROP POLICY IF EXISTS "Approved places visible to authenticated" ON public.places;
CREATE POLICY "Approved places visible to authenticated"
ON public.places FOR SELECT TO authenticated
USING (
  status = 'approved'
  AND (is_demo = false OR private.demo_enabled(auth.uid()))
);

-- 4. moderation
DROP POLICY IF EXISTS "Admins manage places" ON public.places;
CREATE POLICY "Admins manage places"
ON public.places FOR ALL TO authenticated
USING (private.has_role(auth.uid(), 'admin'::public.app_role))
WITH CHECK (private.has_role(auth.uid(), 'admin'::public.app_role));

-- 5. offers follow the approved status
DROP POLICY IF EXISTS "Offers of verified places are viewable" ON public.offers;
CREATE POLICY "Offers of approved places are viewable"
ON public.offers FOR SELECT TO authenticated
USING (
  owner_id = auth.uid()
  OR EXISTS (SELECT 1 FROM public.places p WHERE p.id = offers.place_id AND p.status = 'approved')
);
