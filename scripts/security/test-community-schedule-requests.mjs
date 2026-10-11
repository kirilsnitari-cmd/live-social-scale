/** Isolated PostgreSQL tests with real announcement grants, policies and notify.
 * No connection to production; set PGLITE_MODULE_PATH for a separate install.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const { PGlite } = await import(process.env.PGLITE_MODULE_PATH || "@electric-sql/pglite");
const db = new PGlite();
const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, "0")}`;
const [host, student, second, muted, outsider] = [1, 2, 3, 4, 5].map(id);
const [community, otherCommunity, event, hidden, draft, cancelled, ended, otherEvent] = [
  10, 11, 20, 21, 22, 23, 24, 25,
].map(id);
await db.exec(`
 CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
 CREATE SCHEMA auth; CREATE SCHEMA private;
 CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT nullif(current_setting('app.user_id',true),'')::uuid$$;
 GRANT USAGE ON SCHEMA auth,private TO anon,authenticated;
 CREATE TABLE profiles(id uuid PRIMARY KEY,display_name text,avatar_url text);
 CREATE TYPE community_visibility AS ENUM ('public','private');
 CREATE TABLE communities(id uuid PRIMARY KEY,name text,owner_id uuid,visibility community_visibility DEFAULT 'public',slug text,description text,category text,city text,cover_url text,join_policy text,discoverability text,member_count int DEFAULT 0,created_at timestamptz DEFAULT now());
 CREATE TABLE community_members(community_id uuid,user_id uuid,status text,role text);
 CREATE TABLE connections(id uuid PRIMARY KEY);
 CREATE TABLE live_statuses(community_id uuid,is_active boolean,expires_at timestamptz);
 CREATE FUNCTION set_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$BEGIN NEW.updated_at=now(); RETURN NEW; END$$;
 CREATE FUNCTION private.is_community_member(c uuid,u uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$SELECT EXISTS(SELECT 1 FROM community_members WHERE community_id=c AND user_id=u AND status='member')$$;
 CREATE FUNCTION private.can_manage_community(c uuid,u uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$SELECT EXISTS(SELECT 1 FROM communities WHERE id=c AND owner_id=u) OR EXISTS(SELECT 1 FROM community_members WHERE community_id=c AND user_id=u AND status='member' AND role IN ('host','admin'))$$;
 CREATE TYPE event_visibility AS ENUM('public','private');
 CREATE TYPE event_status AS ENUM('active','cancelled');
 CREATE TYPE event_review_status AS ENUM('approved','pending');
 CREATE TABLE events(id uuid PRIMARY KEY,community_id uuid,host_id uuid,submitted_by uuid,name text,place text DEFAULT 'Studio',city text DEFAULT 'Limassol',starts_at timestamptz DEFAULT now()+interval '1 day',ends_at timestamptz DEFAULT now()+interval '2 days',capacity int DEFAULT 8,cover_url text,visibility event_visibility DEFAULT 'public',status event_status DEFAULT 'active',review_status event_review_status DEFAULT 'approved',show_in_city boolean DEFAULT true);
 CREATE TABLE event_participants(event_id uuid,user_id uuid,status text);
 CREATE TABLE event_payment_terms(event_id uuid,amount_cents int);
 ALTER TABLE communities ENABLE ROW LEVEL SECURITY;
 CREATE POLICY readable ON communities FOR SELECT TO anon,authenticated USING(visibility='public' OR owner_id=auth.uid() OR private.is_community_member(id,auth.uid()));
 ALTER TABLE events ENABLE ROW LEVEL SECURITY;
 ALTER TABLE event_participants ENABLE ROW LEVEL SECURITY;
 CREATE POLICY readable ON event_participants FOR SELECT TO authenticated USING(user_id=auth.uid() OR EXISTS(SELECT 1 FROM events WHERE id=event_id));
 ALTER TABLE event_payment_terms ENABLE ROW LEVEL SECURITY;
 CREATE POLICY readable ON event_payment_terms FOR SELECT TO anon,authenticated USING(EXISTS(SELECT 1 FROM events WHERE id=event_id));
 GRANT SELECT ON communities,events,event_payment_terms TO anon,authenticated;
 GRANT SELECT ON profiles,community_members,event_participants TO authenticated;
 CREATE PUBLICATION supabase_realtime;
 INSERT INTO profiles(id,display_name) VALUES('${host}','Coach'),('${student}','Anna'),('${second}','Bob'),('${muted}','Muted'),('${outsider}','Outsider');
 INSERT INTO communities(id,name,owner_id,visibility) VALUES('${community}','Yoga','${host}','public'),('${otherCommunity}','Private yoga','${host}','private');
 INSERT INTO community_members VALUES('${community}','${host}','member','owner'),('${community}','${student}','member','member'),('${community}','${second}','member','member'),('${community}','${muted}','member','member');
 INSERT INTO events(id,community_id,host_id,name) VALUES('${event}','${community}','${host}','Class'),('${hidden}','${community}','${host}','Members only'),('${draft}','${community}','${host}','Draft'),('${cancelled}','${community}','${host}','Cancelled'),('${ended}','${community}','${host}','Ended'),('${otherEvent}','${otherCommunity}','${host}','Private class');
 UPDATE events SET show_in_city=false WHERE id='${hidden}';
 UPDATE events SET review_status='pending' WHERE id='${draft}';
 UPDATE events SET status='cancelled' WHERE id='${cancelled}';
 UPDATE events SET ends_at=now()-interval '1 hour' WHERE id='${ended}';
 INSERT INTO event_participants VALUES('${event}','${student}','going'),('${event}','${second}','going'),('${event}','${muted}','going');
 INSERT INTO event_payment_terms VALUES('${event}',1500);
`);
const eventPolicies = readFileSync(
  "supabase/migrations/20260917134108_f9e16210-ed63-4334-afe9-e24f5f8c4eb2.sql",
  "utf8",
);
await db.exec(
  eventPolicies.slice(0, eventPolicies.indexOf('DROP POLICY IF EXISTS "Hosts can create events"')),
);
const baseline = readFileSync(
  "supabase/migrations/20260827202423_39fe9891-0714-4949-b76a-e2c35b83710f.sql",
  "utf8",
);
await db.exec(baseline.slice(0, baseline.indexOf("-- ============ event change / cancel")));
await db.exec(`CREATE FUNCTION private.tg_announcement_notify() RETURNS trigger LANGUAGE plpgsql AS $$BEGIN RETURN NEW; END$$;
 CREATE TRIGGER announcement_notify AFTER INSERT ON community_announcements FOR EACH ROW EXECUTE FUNCTION private.tg_announcement_notify();
 INSERT INTO community_notification_prefs(community_id,user_id,announcements) VALUES('${community}','${muted}',false);`);
const pushSetup = readFileSync(
  "supabase/migrations/20260830182313_19961261-7212-459f-b8d1-98c581dcd43d.sql",
  "utf8",
);
await db.exec(
  pushSetup.slice(
    pushSetup.indexOf("-- 2. Server-side push outbox"),
    pushSetup.indexOf("CREATE EXTENSION"),
  ),
);
await db.exec(`ALTER TYPE notification_kind ADD VALUE 'connection_hi'; ALTER TYPE notification_kind ADD VALUE 'meeting_change_proposed';
 CREATE FUNCTION push_dispatch_wake() RETURNS void LANGUAGE sql AS $$ SELECT NULL $$;
 CREATE FUNCTION push_outbox_arm() RETURNS void LANGUAGE sql AS $$ SELECT NULL $$;`);
await db.exec(
  readFileSync(
    "supabase/migrations/20260831135505_9ff13f3b-89ff-49f1-bf54-66e40a151301.sql",
    "utf8",
  ),
);
await db.exec(
  `CREATE TRIGGER notifications_enqueue_push AFTER INSERT ON notifications FOR EACH ROW EXECUTE FUNCTION enqueue_push_for_notification();`,
);
await db.exec(
  readFileSync("supabase/migrations/20261011180000_community_schedule_requests.sql", "utf8"),
);
async function as(user, sql) {
  await db.exec("RESET ROLE");
  await db.query("SELECT set_config('app.user_id',$1,false)", [user ?? ""]);
  await db.exec(`SET ROLE ${user ? "authenticated" : "anon"}`);
  return db.query(sql);
}
await db.exec("RESET ROLE");
const publicCard = (await db.query(`SELECT community_public_page('${community}') AS card`)).rows[0]
  .card;
assert.equal(publicCard.upcoming.length, 1);
assert.equal(publicCard.upcoming[0].id, event);
const privateCard = (await db.query(`SELECT community_public_page('${otherCommunity}') AS card`))
  .rows[0].card;
assert.equal(privateCard.teaser, true);
assert.equal(privateCard.upcoming.length, 0);
const schedule = async (user, c = community) =>
  (await as(user, `SELECT community_schedule('${c}') AS items`)).rows[0].items;
const guest = await schedule(null);
assert.equal(guest.length, 1);
assert.equal(guest[0].id, event);
assert.equal(guest[0].going, null); // Anonymous access never reads attendance.
assert.equal(guest[0].mine, false);
assert.equal(guest[0].amount_cents, 1500);
assert.equal("user_id" in guest[0], false);
assert.equal((await schedule(null, otherCommunity)).length, 0);
assert.equal((await schedule(outsider)).length, 1);
const member = await schedule(student);
assert.equal(member.length, 2);
assert.equal(member[0].going, 3);
assert.equal(member[0].mine, true);
assert.equal((await schedule(host)).length, 2); // Even hosts cannot publish draft/ended cards here.
await assert.rejects(as(null, "SELECT * FROM event_participants"));
const send = (messageId, audience = "members", eventId = null, author = host, extra = "") =>
  `INSERT INTO community_announcements(id,community_id,author_id,title,audience,event_id,needs_help${extra ? ",created_at" : ""}) VALUES('${messageId}','${community}','${author}','Water please','${audience}',${eventId ? `'${eventId}'` : "NULL"},true${extra ? `,${extra}` : ""})`;
await assert.rejects(as(student, send(id(30), "members", null, student)));
await assert.rejects(as(host, send(id(30), "members", null, student)));
await assert.rejects(as(host, send(id(30), "event_attendees", otherEvent)));
await assert.rejects(as(host, send(id(30), "event_attendees", draft)));
await assert.rejects(as(host, send(id(30), "members", event)));
await assert.rejects(
  as(
    host,
    `INSERT INTO community_announcements(community_id,author_id,title,helper_id) VALUES('${community}','${host}','Preset helper','${student}')`,
  ),
);
await assert.rejects(
  as(
    host,
    `INSERT INTO community_announcements(community_id,author_id,title,resolved_at) VALUES('${community}','${host}','Already resolved',now())`,
  ),
);
await assert.rejects(
  as(
    host,
    `INSERT INTO community_announcements(community_id,author_id,title) VALUES('${community}','${host}',repeat('x',121))`,
  ),
);
await assert.rejects(
  as(
    host,
    `INSERT INTO community_announcements(community_id,author_id,title,body) VALUES('${community}','${host}','Too long',repeat('x',601))`,
  ),
);
await as(host, send(id(30), "event_attendees", event));
await as(host, send(id(31), "members"));
assert.equal((await as(student, "SELECT * FROM community_announcements")).rows.length, 2);
assert.equal((await as(outsider, "SELECT * FROM community_announcements")).rows.length, 0);
await assert.rejects(as(null, "SELECT * FROM community_announcements"));
await db.exec("RESET ROLE");
await db.exec(`DELETE FROM event_participants WHERE user_id='${second}'`);
assert.equal((await as(second, "SELECT * FROM community_announcements")).rows.length, 1);
await db.exec("RESET ROLE");
const notified = (
  await db.query("SELECT user_id,dedupe_key FROM notifications ORDER BY user_id,dedupe_key")
).rows;
assert.equal(notified.length, 4);
assert.equal((await db.query("SELECT * FROM push_outbox")).rows.length, 4);
await assert.rejects(as(student, "SELECT * FROM push_outbox"));
assert.equal(
  notified.some((n) => n.user_id === muted || n.user_id === host || n.user_id === outsider),
  false,
);
const claim = (n, help = true) => `SELECT claim_community_help('${id(n)}',${help})`;
await assert.rejects(as(second, claim(30)));
await assert.rejects(as(outsider, claim(31)));
await assert.rejects(as(host, claim(30)));
await as(student, claim(30));
await as(student, claim(30)); // Idempotent retries must not spam the host.
assert.equal((await as(host, "SELECT * FROM notifications")).rows.length, 1);
await db.exec("RESET ROLE");
assert.equal((await db.query("SELECT * FROM push_outbox")).rows.length, 5);
await db.exec(
  `INSERT INTO community_notification_prefs(community_id,user_id,announcements) VALUES('${community}','${host}',false)`,
);
await assert.rejects(as(second, claim(30, false)));
await assert.rejects(as(second, claim(31, false)));
await as(second, claim(31));
await assert.rejects(as(student, claim(31))); // Single helper, enforced under row lock.
await as(second, claim(31, false));
await as(student, claim(31));
assert.equal(
  (
    await as(
      student,
      `UPDATE community_announcements SET helper_id='${second}' WHERE id='${id(31)}' RETURNING id`,
    )
  ).rows.length,
  0,
);
await assert.rejects(as(student, `SELECT resolve_community_request('${id(31)}',true)`));
await as(host, `SELECT resolve_community_request('${id(31)}',true)`);
await assert.rejects(as(student, claim(31)));
await as(host, `SELECT resolve_community_request('${id(31)}',false)`);
await as(student, claim(31, false));
assert.equal((await as(host, "SELECT * FROM notifications")).rows.length, 1);
await db.exec("RESET ROLE");
await db.exec(`UPDATE events SET status='cancelled' WHERE id='${event}'`);
await as(student, claim(30, false)); // Can release help after cancellation.
await assert.rejects(as(student, claim(30)));
await as(host, send(id(32), "members", null, host, "now()-interval '1 year'"));
assert.ok(
  new Date(
    (await as(host, `SELECT created_at FROM community_announcements WHERE id='${id(32)}'`)).rows[0]
      .created_at,
  ).getTime() >
    Date.now() - 60000,
);
for (const n of [33, 34, 35]) await as(host, send(id(n)));
await assert.rejects(as(host, send(id(36))), /message_rate_limit/);
await db.close();
console.log(
  "PASS: guest/member schedule privacy, announcement audiences and preferences, single helper, resolution, cancellation, forged timestamps and rate limits",
);
