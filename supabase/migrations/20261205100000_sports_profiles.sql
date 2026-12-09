-- Sports marketplace foundation: discoverable player, coach and club profiles.
CREATE TABLE IF NOT EXISTS public.sports_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('player', 'coach', 'club')),
  sports text[] NOT NULL DEFAULT ARRAY['tennis']::text[],
  skill_level text,
  city text,
  hourly_rate numeric(10,2) CHECK (hourly_rate IS NULL OR hourly_rate >= 0),
  bio text,
  is_available boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT sports_profiles_sports_nonempty CHECK (cardinality(sports) > 0),
  CONSTRAINT sports_profiles_sports_valid CHECK (sports <@ ARRAY['tennis', 'padel']::text[])
);

CREATE INDEX IF NOT EXISTS sports_profiles_discovery_idx
  ON public.sports_profiles (city, role, is_available);

ALTER TABLE public.sports_profiles ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.sports_profiles TO anon, authenticated;
GRANT INSERT, UPDATE ON public.sports_profiles TO authenticated;
GRANT ALL ON public.sports_profiles TO service_role;

CREATE POLICY sports_profiles_public_discovery
  ON public.sports_profiles FOR SELECT TO anon, authenticated
  USING (is_available = true OR user_id = (SELECT auth.uid()));

CREATE POLICY sports_profiles_insert_own
  ON public.sports_profiles FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY sports_profiles_update_own
  ON public.sports_profiles FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

CREATE OR REPLACE FUNCTION public.set_sports_profiles_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER sports_profiles_updated_at
  BEFORE UPDATE ON public.sports_profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_sports_profiles_updated_at();
