-- Data API grants (were missing entirely)
GRANT SELECT, INSERT, UPDATE, DELETE ON public.places TO authenticated;
GRANT SELECT ON public.places TO anon;
GRANT ALL ON public.places TO service_role;

-- owner_id auto-assigned to the current user
ALTER TABLE public.places ALTER COLUMN owner_id SET DEFAULT auth.uid();
UPDATE public.places SET owner_id = owner_id WHERE false;
ALTER TABLE public.places ALTER COLUMN owner_id SET NOT NULL;

DROP POLICY IF EXISTS "Business users can create places" ON public.places;
CREATE POLICY "Authenticated users can create their own places"
ON public.places FOR INSERT TO authenticated
WITH CHECK (auth.uid() = owner_id);
