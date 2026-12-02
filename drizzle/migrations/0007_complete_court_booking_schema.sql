GRANT SELECT ON public.courts TO anon, authenticated;
GRANT ALL ON public.courts TO service_role;

CREATE TABLE public.booking_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  court_id uuid REFERENCES public.courts(id) ON DELETE CASCADE,
  court_name text,
  requested_time text NOT NULL,
  requested_date date DEFAULT current_date,
  user_id uuid REFERENCES public.profiles(id),
  status text DEFAULT 'pending',
  note text,
  created_at timestamptz DEFAULT now()
);
GRANT SELECT, INSERT ON public.booking_requests TO authenticated;
GRANT ALL ON public.booking_requests TO service_role;
ALTER TABLE public.booking_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY booking_requests_insert_own ON public.booking_requests FOR INSERT TO authenticated WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY booking_requests_read_own ON public.booking_requests FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
CREATE POLICY booking_requests_admin_read ON public.booking_requests FOR SELECT TO authenticated USING (private.has_role((SELECT auth.uid()), 'admin'::public.app_role));
CREATE INDEX booking_requests_user_idx ON public.booking_requests(user_id);
