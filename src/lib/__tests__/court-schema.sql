-- Read-only regression checks; each division fails if the access rule is broken.
SELECT
  1 / (has_table_privilege('anon', 'public.courts', 'SELECT')::int) AS guests_can_read_courts,
  1 / ((NOT has_table_privilege('anon', 'public.booking_requests', 'INSERT'))::int) AS guests_cannot_request,
  1 / ((NOT has_table_privilege('anon', 'public.booking_requests', 'SELECT'))::int) AS guests_cannot_read_requests,
  1 / (has_table_privilege('authenticated', 'public.booking_requests', 'INSERT')::int) AS members_can_request,
  1 / ((SELECT relrowsecurity FROM pg_class WHERE oid='public.booking_requests'::regclass)::int) AS requests_have_rls,
  1 / (EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='booking_requests'
      AND policyname='booking_requests_insert_own' AND cmd='INSERT'
      AND with_check LIKE '%user_id%auth.uid()%'
  )::int) AS requests_bind_author,
  1 / (EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='booking_requests'
      AND policyname='booking_requests_read_own' AND cmd='SELECT'
      AND qual LIKE '%user_id%auth.uid()%'
  )::int) AS requests_limit_reader,
  1 / (EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='booking_requests'
      AND policyname='booking_requests_admin_read' AND cmd='SELECT'
      AND qual LIKE '%has_role%admin%'
  )::int) AS admins_can_read_requests;