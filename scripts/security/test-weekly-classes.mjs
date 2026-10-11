/** Disposable PostgreSQL regression tests; never connects to production. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const { PGlite } = await import(process.env.PGLITE_MODULE_PATH || "@electric-sql/pglite");
const db = new PGlite();
const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, "0")}`;
const [host, student, muted, community, source, spring, restricted] = [1, 2, 3, 10, 20, 21, 22].map(
  id,
);
await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
 CREATE SCHEMA auth; CREATE SCHEMA private;
 CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT nullif(current_setting('app.user_id',true),'')::uuid$$;
 GRANT USAGE ON SCHEMA auth,private TO anon,authenticated;
 CREATE TABLE profiles(id uuid PRIMARY KEY,display_name text);
 CREATE TABLE communities(id uuid PRIMARY KEY,name text,owner_id uuid);
 CREATE TABLE community_members(community_id uuid,user_id uuid,status text,role text);
 CREATE TABLE connections(id uuid PRIMARY KEY);
 CREATE FUNCTION set_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$BEGIN NEW.updated_at=now(); RETURN NEW; END$$;
 CREATE FUNCTION private.can_manage_community(c uuid,u uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$SELECT EXISTS(SELECT 1 FROM communities WHERE id=c AND owner_id=u)$$;
 CREATE FUNCTION private.is_community_member(c uuid,u uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$SELECT EXISTS(SELECT 1 FROM community_members WHERE community_id=c AND user_id=u AND status='member')$$;
 CREATE TYPE community_visibility AS ENUM('public','private');
 ALTER TABLE communities ADD COLUMN visibility community_visibility DEFAULT 'public';
 CREATE TABLE events(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),host_id uuid,community_id uuid,name text,description text,place text,city text,lat float8,lng float8,cover_url text,starts_at timestamptz,ends_at timestamptz,capacity int,visibility text DEFAULT 'public',show_in_city boolean DEFAULT false,status text DEFAULT 'active',review_status text DEFAULT 'approved',external_event_id uuid);
 CREATE TABLE event_participants(event_id uuid,user_id uuid,status text);
 ALTER TABLE events ENABLE ROW LEVEL SECURITY;
 CREATE POLICY visible ON events FOR SELECT TO anon,authenticated USING(show_in_city OR host_id=auth.uid() OR private.is_community_member(community_id,auth.uid()));
 GRANT SELECT ON events TO anon,authenticated;
 CREATE PUBLICATION supabase_realtime;
 INSERT INTO profiles VALUES('${host}','Coach'),('${student}','Anna'),('${muted}','Muted');
 INSERT INTO communities(id,name,owner_id) VALUES('${community}','Yoga','${host}');
 INSERT INTO community_members VALUES('${community}','${host}','member','owner'),('${community}','${student}','member','member'),('${community}','${muted}','member','member');
 INSERT INTO events(id,host_id,community_id,name,place,city,lat,lng,starts_at,ends_at,capacity,cover_url) VALUES
 ('${source}','${host}','${community}','Yoga','Studio','Limassol',34.7,33.0,'2030-10-20 18:00 Asia/Nicosia','2030-10-20 19:00 Asia/Nicosia',8,'cover/path'),
 ('${spring}','${host}','${community}','Early yoga','Studio','Limassol',34.7,33.0,'2030-03-24 03:30 Asia/Nicosia','2030-03-24 04:30 Asia/Nicosia',8,NULL),
 ('${restricted}','${host}',NULL,'Personal','Studio','Limassol',34.7,33.0,'2030-10-20 18:00 Asia/Nicosia','2030-10-20 19:00 Asia/Nicosia',8,NULL);
 INSERT INTO event_participants VALUES('${source}','${student}','going');`);
const baseline = readFileSync(
  "supabase/migrations/20260827202423_39fe9891-0714-4949-b76a-e2c35b83710f.sql",
  "utf8",
);
await db.exec(baseline.slice(0, baseline.indexOf("-- ============ event change / cancel")));
await db.exec(readFileSync("supabase/migrations/20261011160000_external_payments.sql", "utf8"));
await db.exec(`CREATE TABLE pro_offer(id boolean,tools_paywalled boolean);
 CREATE TABLE pro_access(user_id uuid,valid_until timestamptz);
 CREATE TYPE app_role AS ENUM('admin');
 CREATE FUNCTION private.has_role(u uuid,r app_role) RETURNS boolean LANGUAGE sql AS $$SELECT false$$;
 INSERT INTO pro_offer VALUES(true,false);`);
const pro = readFileSync("supabase/migrations/20261011170000_manual_pro.sql", "utf8");
await db.exec(
  pro.slice(
    pro.indexOf("CREATE FUNCTION public.guard_pro_payment_tools"),
    pro.indexOf("REVOKE ALL ON FUNCTION public.set_pro_sales"),
  ),
);
await db.exec(`CREATE FUNCTION private.tg_community_event_notify() RETURNS trigger LANGUAGE plpgsql AS $$BEGIN RETURN NEW; END$$;
 CREATE TRIGGER community_event_notify AFTER INSERT ON events FOR EACH ROW EXECUTE FUNCTION private.tg_community_event_notify();
 INSERT INTO community_notification_prefs(community_id,user_id,new_events) VALUES('${community}','${muted}',false);`);
await db.exec(readFileSync("supabase/migrations/20261011190000_weekly_classes.sql", "utf8"));
async function as(user, sql, args = []) {
  await db.exec("RESET ROLE");
  await db.query("SELECT set_config('app.user_id',$1,false)", [user ?? ""]);
  await db.exec(`SET ROLE ${user ? "authenticated" : "anon"}`);
  return db.query(sql, args);
}
const preview = async (user = host, src = source, days = [0], weeks = 2, zone = "Asia/Nicosia") =>
  (await as(user, "SELECT preview_weekly_classes($1,$2,$3,$4) AS plan", [src, days, weeks, zone]))
    .rows[0].plan;
const create = async (
  revision,
  request = id(100),
  src = source,
  days = [0],
  weeks = 2,
  user = host,
) =>
  (
    await as(user, "SELECT create_weekly_classes($1,$2,$3,$4,$5,$6) AS ids", [
      src,
      days,
      weeks,
      "Asia/Nicosia",
      revision,
      request,
    ])
  ).rows[0].ids;
await assert.rejects(preview(null));
await assert.rejects(preview(student));
await assert.rejects(preview(host, restricted));
await assert.rejects(preview(host, source, [], 2));
await assert.rejects(preview(host, source, [7], 2));
await assert.rejects(preview(host, source, [0, 0], 2));
await assert.rejects(preview(host, source, [0], 13));
await assert.rejects(preview(host, source, [0], 2, "bad/timezone"));
await assert.rejects(preview(host, source, [0, 1, 2, 3, 4, 5, 6], 12), /weekly_limit/);
await assert.rejects(preview(host, spring, [0], 1), /weekly_dst_gap/);
await as(
  host,
  `SELECT configure_event_payment('${source}',1500,'link','https://revolut.me/coach','Coach','Pay before class; cancel 24h before.')`,
);
let plan = await preview();
assert.equal(plan.slots.length, 2);
assert.equal(new Date(plan.slots[0].starts_at).toISOString(), "2030-10-27T16:00:00.000Z"); // 18:00 remains 18:00 after DST.
assert.equal(plan.amount_cents, 1500);
assert.equal(new Date(plan.slots[0].ends_at) - new Date(plan.slots[0].starts_at), 3600000);
await db.exec("RESET ROLE");
await db.exec(`UPDATE events SET name='Updated yoga' WHERE id='${source}'`);
await assert.rejects(create(plan.revision), /weekly_changed/);
plan = await preview();
await db.exec("RESET ROLE");
await db.exec("UPDATE pro_offer SET tools_paywalled=true");
await assert.rejects(create(plan.revision), /pro_required/);
await db.exec("RESET ROLE");
assert.equal((await db.query("SELECT * FROM private.weekly_class_occurrences")).rows.length, 0);
assert.equal((await db.query("SELECT * FROM private.weekly_class_batches")).rows.length, 0);
assert.equal((await db.query("SELECT * FROM events")).rows.length, 3); // Entire batch rolled back.
await db.exec(`INSERT INTO pro_access VALUES('${host}',now()+interval '1 day')`);
const ids = await create(plan.revision);
assert.equal(ids.length, 2);
assert.deepEqual(await create(plan.revision), ids); // Network retry is idempotent.
await assert.rejects(create(plan.revision, id(101)), /weekly_overlap/);
await assert.rejects(create(plan.revision, id(100), source, [1], 2), /weekly_retry_mismatch/);
await assert.rejects(
  create(plan.revision, id(100), source, [0], 2, student),
  /weekly_retry_mismatch/,
);
await assert.rejects(as(student, "SELECT * FROM private.weekly_class_batches"));
await db.exec("RESET ROLE");
const copies = (await db.query("SELECT * FROM events WHERE id=ANY($1)", [ids])).rows;
assert.equal(copies.length, 2);
assert.ok(
  copies.every(
    (e) =>
      e.name === "Updated yoga" &&
      e.community_id === community &&
      e.show_in_city === false &&
      e.capacity === 8 &&
      e.cover_url === "cover/path" &&
      e.lat === 34.7,
  ),
);
assert.equal(
  (await db.query("SELECT * FROM event_participants WHERE event_id=ANY($1)", [ids])).rows.length,
  0,
);
assert.equal(
  (await db.query("SELECT * FROM event_payment_reports WHERE event_id=ANY($1)", [ids])).rows.length,
  0,
);
const terms = (await db.query("SELECT * FROM event_payment_terms WHERE event_id=ANY($1)", [ids]))
  .rows;
assert.equal(terms.length, 2);
assert.ok(
  terms.every((t) => t.amount_cents === 1500 && t.payment_url === "https://revolut.me/coach"),
);
const notices = (await db.query("SELECT * FROM notifications")).rows;
assert.equal(notices.length, 1);
assert.equal(notices[0].user_id, student);
await db.exec(`UPDATE events SET status='cancelled' WHERE id='${ids[0]}'`);
assert.equal(
  (await db.query("SELECT status FROM events WHERE id=$1", [ids[1]])).rows[0].status,
  "active",
);
assert.equal((await as(null, "SELECT * FROM events WHERE id=ANY($1)", [ids])).rows.length, 0);
await db.exec("RESET ROLE");
await db.exec(`UPDATE events SET status='cancelled' WHERE id='${source}'`);
await assert.rejects(preview(), /weekly_not_allowed/);
await db.close();
console.log(
  "PASS: weekly class authorization, Cyprus DST, preview revisions, atomic payment guard rollback, idempotency, overlap protection, copied terms/privacy and one notification",
);
