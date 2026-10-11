/** Only an isolated in-memory PostgreSQL database is used. */
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const { PGlite } = await import(process.env.PGLITE_MODULE_PATH || "@electric-sql/pglite");
const db = new PGlite();
const admin = "00000000-0000-0000-0000-000000000001";
const buyer = "00000000-0000-0000-0000-000000000002";
const trainer = "00000000-0000-0000-0000-000000000003";
const event = "00000000-0000-0000-0000-000000000010";
await db.exec(`
CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
CREATE SCHEMA auth; CREATE SCHEMA private;
CREATE TYPE public.app_role AS ENUM('user','business','admin');
CREATE TABLE public.user_roles(user_id uuid,role public.app_role);
INSERT INTO public.user_roles VALUES('${admin}','admin');
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT nullif(current_setting('app.user_id',true),'')::uuid$$;
CREATE FUNCTION private.has_role(p_user uuid,p_role public.app_role) RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path=public AS $$SELECT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=p_user AND role=p_role)$$;
GRANT USAGE ON SCHEMA auth,private TO authenticated,anon;
CREATE TABLE public.profiles(id uuid PRIMARY KEY);
CREATE TABLE public.events(id uuid PRIMARY KEY,host_id uuid,status text DEFAULT 'active',review_status text DEFAULT 'approved',starts_at timestamptz DEFAULT now()+interval '1 day',ends_at timestamptz DEFAULT now()+interval '2 days');
CREATE TABLE public.event_participants(event_id uuid,user_id uuid,status text);
GRANT SELECT ON public.events TO authenticated,anon;
INSERT INTO public.profiles VALUES('${admin}'),('${buyer}'),('${trainer}');
INSERT INTO public.events(id,host_id) VALUES('${event}','${trainer}');
`);
await db.exec(readFileSync("supabase/migrations/20261011160000_external_payments.sql", "utf8"));
await db.exec(readFileSync("supabase/migrations/20261011170000_manual_pro.sql", "utf8"));
async function as(user, query) {
  await db.exec("RESET ROLE");
  await db.query("SELECT set_config('app.user_id',$1,false)", [user ?? ""]);
  await db.exec(`SET ROLE ${user ? "authenticated" : "anon"}`);
  return db.query(query);
}
await assert.rejects(as(buyer, "SELECT public.create_pro_order()"));
await assert.rejects(as(buyer, "SELECT public.set_pro_sales(true)"));
await assert.rejects(as(admin, "SELECT public.set_pro_sales(true)"));
await as(
  admin,
  "SELECT public.set_pro_sales(true,'30-day access. Contact support for payment disputes.','support@example.test')",
);
await assert.rejects(as(null, "SELECT public.create_pro_order()"));
const id = (await as(buyer, "SELECT public.create_pro_order() AS id")).rows[0].id;
assert.equal((await as(buyer, "SELECT public.create_pro_order() AS id")).rows[0].id, id);
assert.equal((await as(trainer, "SELECT * FROM public.pro_payment_orders")).rows.length, 0);
await assert.rejects(as(buyer, `UPDATE public.pro_payment_orders SET status='confirmed'`));
await assert.rejects(
  as(buyer, `INSERT INTO public.pro_access VALUES('${buyer}',now()+interval '1 year',now())`),
);
await assert.rejects(as(trainer, `SELECT public.report_pro_payment('${id}')`));
await assert.rejects(as(admin, `SELECT public.review_pro_payment('${id}',true)`));
await as(buyer, `SELECT public.report_pro_payment('${id}')`);
await assert.rejects(as(buyer, `SELECT public.review_pro_payment('${id}',true)`));
await as(admin, `SELECT public.review_pro_payment('${id}',true)`);
const until = (await as(buyer, "SELECT valid_until FROM public.pro_access")).rows[0].valid_until;
await as(admin, `SELECT public.review_pro_payment('${id}',true)`);
await as(buyer, `SELECT public.report_pro_payment('${id}')`);
assert.equal(
  new Date(
    (await as(buyer, "SELECT valid_until FROM public.pro_access")).rows[0].valid_until,
  ).getTime(),
  new Date(until).getTime(),
);
assert.equal((await as(trainer, "SELECT * FROM public.pro_access")).rows.length, 0);
const next = (await as(buyer, "SELECT public.create_pro_order() AS id")).rows[0].id;
await as(buyer, `SELECT public.report_pro_payment('${next}')`);
await as(admin, `SELECT public.review_pro_payment('${next}',true)`);
const renewed = (await as(buyer, "SELECT valid_until FROM public.pro_access")).rows[0].valid_until;
assert.equal(new Date(renewed).getTime() - new Date(until).getTime(), 30 * 24 * 60 * 60 * 1000);
const configuration = `SELECT public.configure_event_payment('${event}',1500,'on_site',null,'Trainer','Pay on arrival.')`;
await assert.rejects(as(trainer, configuration), /pro_required/);
const trainerOrder = (await as(trainer, "SELECT public.create_pro_order() AS id")).rows[0].id;
await as(trainer, `SELECT public.report_pro_payment('${trainerOrder}')`);
await as(admin, `SELECT public.review_pro_payment('${trainerOrder}',true)`);
await as(trainer, configuration);
await db.exec("RESET ROLE");
await db.exec(
  `UPDATE public.pro_access SET valid_until=now()-interval '1 second' WHERE user_id='${trainer}'`,
);
await assert.rejects(as(trainer, configuration), /pro_required/);
await as(admin, "SELECT public.set_pro_sales(false)");
await assert.rejects(as(trainer, configuration), /pro_required/);
await assert.rejects(as(buyer, "SELECT public.create_pro_order()"));
await db.close();
console.log(
  "PASS: manual Pro authorization, private orders, idempotent confirmation, 30-day renewal, sales gate and expiry enforcement",
);
