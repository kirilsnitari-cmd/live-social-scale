# Going together to an imported event

An imported event now offers **Gather a group / Собрать компанию** and a list of user-hosted companies. A company is an ordinary personal public LiveSocial event with its own host, meeting point, future start/end times, capacity, attendance, calendar and share link. It references the imported listing through `events.external_event_id`; it never claims ticket booking or official organiser registration.

Guests sign in and return to the same `/x/:id?company=create` intent. The form starts with only a short group title and capacity 8; meeting time and place must be deliberately entered. Original venue coordinates and city-centre fallbacks are never copied. Address lookup for companies accepts address/POI results only, with the original city as context. GPS remains an explicit action for choosing a public meeting point.

## Deployment order

1. Apply `supabase/migrations/20261011120000_event_companies.sql` to the connected database through the existing Lovable/Supabase migration workflow.
2. Publish the synced frontend version. A GitHub sync alone does not prove the migration ran or the public website was published.
3. Before migration, company loading fails gracefully and the create button remains disabled. Existing event creation and event-detail reads do not require the new column.

Existing RLS and attendance policies stay intact. Company discovery explicitly filters personal/public/active/approved events with a future end; queries use the caller's ordinary Supabase client. There is no elevated public listing endpoint. The database trigger rejects unavailable source events and meeting times after the source ends. A company cannot be attributed to a community through this flow.

The trigger lets hosts cancel or edit unchanged meeting times after the source expires. Imported event changes do not automatically cancel a user's meetup; users are told to check the official page, and hosts can manage/cancel their company. Removed sources unlink companies via ON DELETE SET NULL without deleting user events. Unknown external end times use the existing two-hour event fallback.

## Verification

Run the three company test files with Vitest, the production build and existing security scripts. Also verify on staging with two accounts:

- A guest opens Gather a group, signs in, and returns to the same form; dismissing the form does not reopen it.
- Host creates a future company using a precise public meeting point, then sees it on the original event card and in Plans.
- Another user opens the company, joins, sees the participant count/list, then leaves; capacity uses existing enforcement.
- Multiple hosts can create independent companies for the same imported event.
- Private, community-only, pending-review, cancelled and finished user events are absent from the public company list.
- Expired, cancelled or unpublished source events cannot accept new companies, including a direct database/API write.
- Editing and cancelling a linked company work; its source link remains independent of editable descriptions.
- City-only geocoding never becomes a precise meeting point. Denying GPS does not prevent manual address entry.
- Existing normal event creation, poster import and community event creation still work.
- Verify mobile sheet scrolling, keyboard handling, RU/EN strings, share links and post-auth return.

No production test accounts, RSVP rows or user events should be created as part of automated deployment verification.
