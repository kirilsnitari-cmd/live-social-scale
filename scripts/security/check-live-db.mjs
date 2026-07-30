#!/usr/bin/env node
/**
 * Проверка боевой/staging базы перед релизом.
 * Требует psql и переменные PG* (или DATABASE_URL). Без них шаг пропускается.
 *
 * Проверяет:
 *  - таблицы public без включённого RLS
 *  - таблицы public с RLS, но без политик
 *  - политики USING (true) на чтение
 *  - права на запись у роли anon
 *  - SECURITY DEFINER функции в public, доступные authenticated/anon
 */
import { execFileSync } from "node:child_process";

const hasConn = Boolean(process.env.DATABASE_URL || process.env.PGHOST);
if (!hasConn) {
  console.log("⚠️  Нет подключения к БД (DATABASE_URL / PGHOST) — живая проверка пропущена.");
  process.exit(0);
}

const args = process.env.DATABASE_URL ? [process.env.DATABASE_URL] : [];

function q(sql) {
  const out = execFileSync("psql", [...args, "-At", "-F", "|", "-c", sql], {
    encoding: "utf8",
  });
  return out.split("\n").map((l) => l.trim()).filter(Boolean);
}

const checks = [
  {
    name: "Таблицы public без RLS",
    sql: `select tablename from pg_tables where schemaname='public'
          and not rowsecurity order by 1`,
  },
  {
    name: "Таблицы с RLS, но без политик",
    sql: `select t.tablename from pg_tables t
          where t.schemaname='public' and t.rowsecurity
          and not exists (select 1 from pg_policies p where p.schemaname='public' and p.tablename=t.tablename)
          order by 1`,
  },
  {
    name: "Политики чтения с USING (true)",
    sql: `select tablename||' :: '||policyname from pg_policies
          where schemaname='public' and cmd in ('SELECT','ALL')
          and coalesce(qual,'') ~* '^\\s*true\\s*$' order by 1`,
  },
  {
    name: "Права на запись у роли anon",
    sql: `select table_name||' :: '||privilege_type from information_schema.role_table_grants
          where table_schema='public' and grantee='anon'
          and privilege_type in ('INSERT','UPDATE','DELETE','TRUNCATE') order by 1`,
  },
  {
    name: "SECURITY DEFINER функции в public, доступные клиентам",
    sql: `select p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace
          where n.nspname='public' and p.prosecdef
          and (has_function_privilege('authenticated', p.oid, 'execute')
               or has_function_privilege('anon', p.oid, 'execute'))
          order by 1`,
  },
  {
    name: "SECURITY DEFINER функции без фиксированного search_path",
    sql: `select p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace
          where n.nspname in ('public','private') and p.prosecdef
          and coalesce(array_to_string(p.proconfig,','),'') not like '%search_path%'
          order by 1`,
  },
];

let failed = 0;
for (const check of checks) {
  const rows = q(check.sql);
  if (rows.length) {
    failed += rows.length;
    console.log(`\n❌ ${check.name}:`);
    rows.forEach((r) => console.log(`   - ${r}`));
  } else {
    console.log(`✅ ${check.name}: чисто`);
  }
}

if (failed) {
  console.error(`\nЖивая проверка не пройдена: ${failed} нарушений.`);
  process.exit(1);
}
console.log("\n✅ Живая проверка RLS, грантов и функций пройдена.");
