import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
const root = mkdtempSync(join(tmpdir(), "livesocial-migration-check-"));
try {
  mkdirSync(join(root, "supabase/migrations"), { recursive: true });
  const checker = join(root, "check.mjs");
  writeFileSync(checker, readFileSync("scripts/security/check-migrations.mjs", "utf8"));
  function check(sql) {
    writeFileSync(join(root, "supabase/migrations/001.sql"), sql);
    return spawnSync(process.execPath, [checker], { cwd: root, encoding: "utf8" });
  }
  assert.equal(check("CREATE TABLE private.only_server(id int);").status, 0);
  assert.notEqual(check("CREATE TABLE public.client_data(id int);").status, 0);
  assert.notEqual(check("CREATE TABLE private(id int);").status, 0); // Unqualified name is a public table.
  assert.notEqual(check('CREATE TABLE public."private"(id int);').status, 0);
  const safe =
    "CREATE TABLE public.x(id uuid); GRANT SELECT ON public.x TO authenticated; ALTER TABLE public.x ENABLE ROW LEVEL SECURITY; CREATE POLICY own ON public.x FOR SELECT TO authenticated USING(id=auth.uid());";
  assert.equal(check(safe).status, 0);
  assert.notEqual(
    check("CREATE TABLE private.x(id int); GRANT ALL ON private.x TO anon;").status,
    0,
  );
  assert.equal(check("CREATE TABLE public.old(id int); DROP TABLE public.old;").status, 0);
  console.log(
    "PASS: private-schema parsing, quoted/unqualified public tables, RLS/grant enforcement and dangerous private grants",
  );
} finally {
  rmSync(root, { recursive: true, force: true });
}
