/** Disposable PostgreSQL tests. Never connects to the application's database.
 * PGLITE_MODULE_PATH can point to a separately installed @electric-sql/pglite.
 */
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const { PGlite } = await import(process.env.PGLITE_MODULE_PATH || "@electric-sql/pglite");
const db = new PGlite();
const host = "00000000-0000-0000-0000-000000000001";
const student = "00000000-0000-0000-0000-000000000002";
const other = "00000000-0000-0000-0000-000000000003";
const event = "00000000-0000-0000-0000-000000000010";
const cashEvent = "00000000-0000-0000-0000-000000000011";
await db.exec(`
 CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
 CREATE SCHEMA auth;
 CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT nullif(current_setting('app.user_id', true), '')::uuid$$;
 GRANT USAGE ON SCHEMA auth TO anon, authenticated;
 CREATE TABLE public.profiles(id uuid PRIMARY KEY);
 CREATE TABLE public.events(id uuid PRIMARY KEY, host_id uuid, status text DEFAULT 'active', review_status text DEFAULT 'approved', starts_at timestamptz DEFAULT now()+interval '1 day', ends_at timestamptz DEFAULT now()+interval '2 days', visible boolean DEFAULT true);
 CREATE TABLE public.event_participants(event_id uuid, user_id uuid, status text);
 ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
 CREATE POLICY visible ON public.events FOR SELECT TO anon, authenticated USING(visible OR host_id=auth.uid());
 GRANT SELECT ON public.events TO anon, authenticated;
 INSERT INTO public.profiles VALUES ('${host}'),('${student}'),('${other}');
 INSERT INTO public.events(id,host_id) VALUES ('${event}','${host}'),('${cashEvent}','${host}');
 INSERT INTO public.event_participants VALUES ('${event}','${student}','going'),('${cashEvent}','${student}','going');
`);
await db.exec(readFileSync("supabase/migrations/20261011160000_external_payments.sql", "utf8"));
async function as(user, query) {
  await db.exec("RESET ROLE");
  await db.query("SELECT set_config('app.user_id',$1,false)", [user ?? ""]);
  await db.exec(`SET ROLE ${user ? "authenticated" : "anon"}`);
  return db.query(query);
}
const config = `SELECT public.configure_event_payment('${event}',1500,'link','https://revolut.me/anna','Anna','Pay before class. Contact Anna for cancellation.')`;
await assert.rejects(as(student, config));
await assert.rejects(as(null, config));
await as(host, config);
assert.equal((await as(null, "SELECT * FROM public.event_payment_terms")).rows.length, 1);
await assert.rejects(as(other, `SELECT public.report_event_payment('${event}')`));
await assert.rejects(
  as(
    host,
    `SELECT public.configure_event_payment('${event}',1500,'link','javascript:alert(1)','Anna','Pay before class.')`,
  ),
);
await as(student, `SELECT public.report_event_payment('${event}')`);
await as(student, `SELECT public.report_event_payment('${event}')`);
assert.equal((await as(student, "SELECT * FROM public.event_payment_reports")).rows.length, 1);
assert.equal((await as(other, "SELECT * FROM public.event_payment_reports")).rows.length, 0);
await assert.rejects(as(student, `UPDATE public.event_payment_reports SET status='confirmed'`));
await assert.rejects(
  as(student, `SELECT public.review_event_payment('${event}','${student}',true)`),
);
await as(host, `SELECT public.review_event_payment('${event}','${student}',true)`);
await as(student, `SELECT public.report_event_payment('${event}')`);
assert.equal(
  (await as(student, "SELECT status FROM public.event_payment_reports")).rows[0].status,
  "confirmed",
);
await assert.rejects(as(host, config));
await as(host, `SELECT public.review_event_payment('${event}','${student}',false)`);
await as(student, `SELECT public.report_event_payment('${event}')`);
assert.equal(
  (await as(student, "SELECT status FROM public.event_payment_reports")).rows[0].status,
  "reported",
);
await as(
  host,
  `SELECT public.configure_event_payment('${cashEvent}',1500,'on_site',null,'Anna','Pay on arrival.')`,
);
await assert.rejects(as(student, `SELECT public.report_event_payment('${cashEvent}')`));
await as(host, `SELECT public.review_event_payment('${cashEvent}','${student}',true)`);
await db.exec("RESET ROLE");
await db.exec(`UPDATE public.events SET status='cancelled' WHERE id='${event}'`);
await assert.rejects(as(student, `SELECT public.report_event_payment('${event}')`));
await as(host, `SELECT public.review_event_payment('${event}','${student}',true)`);
await db.exec("RESET ROLE");
await db.exec(
  `UPDATE public.events SET status='active', ends_at=now()-interval '1 hour' WHERE id='${event}'`,
);
await assert.rejects(as(student, `SELECT public.report_event_payment('${event}')`));
await db.exec("RESET ROLE");
await db.exec(
  `UPDATE public.events SET ends_at=now()+interval '1 day', review_status='pending' WHERE id='${event}'`,
);
await assert.rejects(as(student, `SELECT public.report_event_payment('${event}')`));
await db.exec("RESET ROLE");
await db.exec(`UPDATE public.events SET visible=false WHERE id='${event}'`);
assert.equal((await as(null, "SELECT * FROM public.event_payment_terms")).rows.length, 1);
await as(student, `INSERT INTO public.pro_interest_requests(user_id) VALUES('${student}')`);
await assert.rejects(
  as(other, `INSERT INTO public.pro_interest_requests(user_id) VALUES('${host}')`),
);
assert.equal((await as(other, "SELECT * FROM public.pro_interest_requests")).rows.length, 0);
await assert.rejects(as(student, "UPDATE public.pro_interest_requests SET created_at=now()"));
await db.exec("RESET ROLE");
await db.exec(
  `DELETE FROM public.event_participants WHERE event_id='${event}' AND user_id='${student}'`,
);
assert.equal(
  (await as(student, `SELECT * FROM public.event_payment_reports WHERE event_id='${event}'`)).rows
    .length,
  1,
);
await db.exec("RESET ROLE");
await db.exec(`DELETE FROM public.events WHERE id='${event}'`);
assert.equal(
  (await as(student, `SELECT * FROM public.event_payment_reports WHERE event_id='${event}'`)).rows
    .length,
  0,
);
await db.close();
console.log(
  "PASS: external payments authorization, RLS, snapshots, confirmation, cancellation, cash payments and Pro requests",
);
