#!/usr/bin/env node
/**
 * Статическая проверка SQL-миграций перед релизом.
 * Проверяется ИТОГОВОЕ состояние схемы (учитываются drop policy / drop table),
 * а не отдельные исторические миграции.
 *
 * Правила:
 *  1. Каждая таблица в схеме public обязана иметь GRANT.
 *  2. Каждая таблица в схеме public обязана включать RLS.
 *  3. Каждая таблица в схеме public обязана иметь хотя бы одну политику.
 *  4. Запрещены действующие политики USING (true) / WITH CHECK (true) на чтение.
 *  5. Запрещены GRANT ALL для public/anon и права записи для anon.
 *  6. SECURITY DEFINER функции обязаны фиксировать search_path.
 *  7. Запрещены изменения объектов системных схем и ALTER DATABASE.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const ALLOWLIST_PATH = "scripts/security/allowlist.json";
const allowlist = existsSync(ALLOWLIST_PATH)
  ? JSON.parse(readFileSync(ALLOWLIST_PATH, "utf8"))
  : { policies: [] };
const isAllowed = (table, name) =>
  (allowlist.policies ?? []).some(
    (a) => a.table === table && a.policy.toLowerCase() === name.toLowerCase(),
  );
const isServiceOnly = (table) => (allowlist.serviceOnlyTables ?? []).some((a) => a.table === table);

const MIGRATIONS_DIR = "supabase/migrations";
const problems = [];
const warnings = [];

const files = readdirSync(MIGRATIONS_DIR)
  .filter((f) => f.endsWith(".sql"))
  .sort();

const stripComments = (sql) => sql.replace(/--[^\n]*/g, " ").replace(/\/\*[\s\S]*?\*\//g, " ");

/** Разбивает SQL на statements, уважая $$ ... $$ тела функций. */
function splitStatements(sql) {
  const out = [];
  let buf = "";
  let dollar = null;
  for (let i = 0; i < sql.length; i++) {
    const rest = sql.slice(i);
    const tag = rest.match(/^\$[a-z_]*\$/i);
    if (tag) {
      if (dollar === null) dollar = tag[0];
      else if (dollar === tag[0]) dollar = null;
      buf += tag[0];
      i += tag[0].length - 1;
      continue;
    }
    const ch = sql[i];
    if (ch === ";" && dollar === null) {
      if (buf.trim()) out.push(buf.trim());
      buf = "";
    } else buf += ch;
  }
  if (buf.trim()) out.push(buf.trim());
  return out;
}

const push = (list, file, rule, message) => list.push({ file, rule, message });
const firstLine = (t) => t.trim().split("\n")[0].slice(0, 90);
const norm = (t) => t.replace(/"/g, "").replace(/^public\./, "");

// Итоговое состояние
const tables = new Map(); // table -> { file }
const grants = new Set();
const rlsEnabled = new Set();
const policies = new Map(); // `${table}::${name}` -> { table, name, body, file }

for (const file of files) {
  const sql = stripComments(readFileSync(join(MIGRATIONS_DIR, file), "utf8"));
  for (const stmtRaw of splitStatements(sql)) {
    const s = stmtRaw.toLowerCase();

    let m;
    if (
      (m = s.match(
        /^create\s+table\s+(?:if\s+not\s+exists\s+)?(?:public\.)?"?([a-z0-9_]+)"?(?![a-z0-9_."])/,
      ))
    ) {
      tables.set(norm(m[1]), { file });
    }
    if (
      (m = s.match(
        /^drop\s+table\s+(?:if\s+exists\s+)?(?:public\.)?"?([a-z0-9_]+)"?(?![a-z0-9_."])/,
      ))
    ) {
      tables.delete(norm(m[1]));
    }
    if ((m = s.match(/^grant\s[\s\S]*?\son\s+(?:table\s+)?(?:public\.)?"?([a-z0-9_]+)"?/))) {
      grants.add(norm(m[1]));
    }
    if (
      (m = s.match(
        /^alter\s+table\s+(?:public\.)?"?([a-z0-9_]+)"?[\s\S]*enable\s+row\s+level\s+security/,
      ))
    ) {
      rlsEnabled.add(norm(m[1]));
    }
    if ((m = s.match(/^create\s+policy\s+"?([^"\n]+?)"?\s+on\s+(?:public\.)?"?([a-z0-9_]+)"?/))) {
      const key = `${norm(m[2])}::${m[1].trim()}`;
      policies.set(key, { table: norm(m[2]), name: m[1].trim(), body: s, file });
    }
    if (
      (m = s.match(
        /^drop\s+policy\s+(?:if\s+exists\s+)?"?([^"\n]+?)"?\s+on\s+(?:public\.)?"?([a-z0-9_]+)"?/,
      ))
    ) {
      policies.delete(`${norm(m[2])}::${m[1].trim()}`);
    }

    // 5. опасные гранты (в рамках одного statement)
    if (/^grant\s+all\b[\s\S]*\bto\b[\s\S]*\b(public|anon)\b/.test(s)) {
      push(problems, file, "dangerous-grant", `GRANT ALL для public/anon: ${firstLine(s)}`);
    }
    if (/^grant\s[\s\S]*\b(insert|update|delete|truncate)\b[\s\S]*\bto\b[\s\S]*\banon\b/.test(s)) {
      push(problems, file, "dangerous-grant", `права записи для anon: ${firstLine(s)}`);
    }

    // 6. SECURITY DEFINER без search_path
    if (
      /^create\s+(or\s+replace\s+)?function/.test(s) &&
      /security\s+definer/.test(s) &&
      !/set\s+search_path/.test(s)
    ) {
      push(
        problems,
        file,
        "definer-search-path",
        `SECURITY DEFINER без SET search_path: ${firstLine(s)}`,
      );
    }

    // 7. системные схемы — проверяем именно целевой объект, а не auth.uid() в теле
    const target =
      s.match(
        /^(?:create|alter|drop)\s+table\s+(?:if\s+(?:not\s+)?exists\s+)?([a-z0-9_."]+)/,
      )?.[1] ??
      s.match(/^(?:create|alter|drop)\s+(?:policy|trigger)\s[\s\S]*?\son\s+([a-z0-9_."]+)/)?.[1] ??
      s.match(/^create\s+(?:or\s+replace\s+)?function\s+([a-z0-9_."]+)/)?.[1] ??
      null;
    const normalizedStatement = s.replace(/\s+/g, " ").trim();
    const allowedSystem = (allowlist.systemObjects ?? []).some((a) =>
      normalizedStatement.startsWith(a.toLowerCase().replace(/\s+/g, " ").trim()),
    );
    if (
      !allowedSystem &&
      target &&
      /^(auth|storage|realtime|vault|supabase_functions)\./.test(target.replace(/"/g, ""))
    ) {
      push(problems, file, "system-schema", `изменение системной схемы: ${firstLine(s)}`);
    }
    if (/^alter\s+database\b/.test(s)) {
      push(problems, file, "alter-database", "ALTER DATABASE запрещён");
    }
  }
}

// 1-3. состояние таблиц
for (const [table, meta] of tables) {
  if (!grants.has(table)) push(problems, meta.file, "missing-grant", `public.${table}: нет GRANT`);
  if (!rlsEnabled.has(table))
    push(problems, meta.file, "missing-rls", `public.${table}: RLS не включён`);
  const has = [...policies.values()].some((p) => p.table === table);
  // A service-role-only table is intentionally deny-by-default for every Data
  // API client: RLS is enabled and zero policies means zero client access.
  if (!has && !isServiceOnly(table))
    push(problems, meta.file, "missing-policy", `public.${table}: нет RLS-политик`);
}

// 4. действующие политики
for (const p of policies.values()) {
  if (isAllowed(p.table, p.name)) continue;
  const readCmd =
    /for\s+select|for\s+all/.test(p.body) || !/\bfor\s+(insert|update|delete)\b/.test(p.body);
  if (readCmd && /using\s*\(\s*true\s*\)/.test(p.body)) {
    push(problems, p.file, "permissive-policy", `${p.table} :: ${p.name} — USING (true) на чтение`);
  }
  if (/with\s+check\s*\(\s*true\s*\)/.test(p.body)) {
    push(problems, p.file, "permissive-policy", `${p.table} :: ${p.name} — WITH CHECK (true)`);
  }
  if (!/\bto\s+(authenticated|anon|service_role|public)\b/.test(p.body)) {
    push(warnings, p.file, "policy-without-role", `${p.table} :: ${p.name} — нет явного TO <role>`);
  }
}

const report = (list, label) => {
  if (!list.length) return;
  console.log(`\n${label}:`);
  for (const i of list) console.log(`  [${i.rule}] ${i.file}: ${i.message}`);
};

console.log(
  `Миграций: ${files.length} | таблиц: ${tables.size} | действующих политик: ${policies.size}`,
);
report(warnings, "Предупреждения");
report(problems, "Ошибки");

if (problems.length) {
  console.error(`\n❌ Security check не пройден: ${problems.length} нарушений.`);
  process.exit(1);
}
console.log("\n✅ Статическая проверка RLS, грантов и политик пройдена.");
