#!/usr/bin/env node
/**
 * Статическая проверка SQL-миграций перед релизом.
 *
 * Правила:
 *  1. Каждая новая таблица в схеме public обязана иметь GRANT.
 *  2. Каждая новая таблица в схеме public обязана включать RLS.
 *  3. Каждая новая таблица в схеме public обязана иметь хотя бы одну политику.
 *  4. Запрещены политики вида USING (true) / WITH CHECK (true) для SELECT.
 *  5. Запрещены GRANT ... TO PUBLIC и широкие права для anon на пользовательские данные.
 *  6. SECURITY DEFINER функции обязаны фиксировать search_path.
 *  7. Запрещены изменения системных схем (auth, storage, realtime, vault).
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const MIGRATIONS_DIR = "supabase/migrations";
const problems = [];
const warnings = [];

const files = readdirSync(MIGRATIONS_DIR)
  .filter((f) => f.endsWith(".sql"))
  .sort();

const corpus = files
  .map((f) => ({ file: f, sql: readFileSync(join(MIGRATIONS_DIR, f), "utf8") }))
  .map(({ file, sql }) => ({ file, sql, lower: stripComments(sql).toLowerCase() }));

const allSql = corpus.map((c) => c.lower).join("\n");

function stripComments(sql) {
  return sql.replace(/--[^\n]*/g, " ").replace(/\/\*[\s\S]*?\*\//g, " ");
}

function push(list, file, rule, message) {
  list.push({ file, rule, message });
}

for (const { file, lower } of corpus) {
  // 1-3. таблицы в public
  const tableRe = /create\s+table\s+(?:if\s+not\s+exists\s+)?(?:public\.)?"?([a-z0-9_]+)"?/g;
  let m;
  while ((m = tableRe.exec(lower))) {
    const table = m[1];
    const hasGrant = new RegExp(`grant[\\s\\S]{0,200}?on\\s+(?:table\\s+)?(?:public\\.)?"?${table}"?`).test(allSql);
    const hasRls = new RegExp(`alter\\s+table[\\s\\S]{0,80}?(?:public\\.)?"?${table}"?[\\s\\S]{0,80}?enable\\s+row\\s+level\\s+security`).test(allSql);
    const hasPolicy = new RegExp(`create\\s+policy[\\s\\S]{0,300}?on\\s+(?:public\\.)?"?${table}"?`).test(allSql);

    if (!hasGrant) push(problems, file, "missing-grant", `таблица public.${table} создана без GRANT`);
    if (!hasRls) push(problems, file, "missing-rls", `таблица public.${table} без ENABLE ROW LEVEL SECURITY`);
    if (!hasPolicy) push(problems, file, "missing-policy", `таблица public.${table} без RLS-политик`);
  }

  // 4. слишком широкие политики
  const policyRe = /create\s+policy[\s\S]*?;/g;
  let p;
  while ((p = policyRe.exec(lower))) {
    const body = p[0];
    if (/using\s*\(\s*true\s*\)/.test(body) && /for\s+select|for\s+all/.test(body)) {
      push(problems, file, "permissive-policy", `политика с USING (true) на чтение: ${firstLine(body)}`);
    }
    if (/with\s+check\s*\(\s*true\s*\)/.test(body)) {
      push(problems, file, "permissive-policy", `политика с WITH CHECK (true): ${firstLine(body)}`);
    }
    if (!/\bto\s+(authenticated|anon|service_role|public)/.test(body)) {
      push(warnings, file, "policy-without-role", `политика без явного TO <role>: ${firstLine(body)}`);
    }
  }

  // 5. опасные гранты
  if (/grant\s+all[\s\S]{0,120}?to\s+(public|anon)\b/.test(lower)) {
    push(problems, file, "dangerous-grant", "GRANT ALL для роли public/anon");
  }
  if (/grant[\s\S]{0,120}?(insert|update|delete)[\s\S]{0,120}?to\s+anon\b/.test(lower)) {
    push(problems, file, "dangerous-grant", "запись разрешена анонимной роли (anon)");
  }

  // 6. SECURITY DEFINER без search_path
  const fnRe = /create\s+(?:or\s+replace\s+)?function[\s\S]*?(?:\$\$[\s\S]*?\$\$|\$function\$[\s\S]*?\$function\$)/g;
  let f;
  while ((f = fnRe.exec(lower))) {
    const body = f[0];
    if (/security\s+definer/.test(body) && !/set\s+search_path/.test(body)) {
      push(problems, file, "definer-search-path", `SECURITY DEFINER функция без SET search_path: ${firstLine(body)}`);
    }
  }

  // 7. системные схемы
  if (/(create|alter|drop)\s+(table|policy|trigger|function)[\s\S]{0,80}?\b(auth|storage|realtime|vault|supabase_functions)\./.test(lower)) {
    push(problems, file, "system-schema", "изменение защищённой системной схемы");
  }
  if (/alter\s+database\s+/.test(lower)) {
    push(problems, file, "alter-database", "ALTER DATABASE запрещён");
  }
}

function firstLine(text) {
  return text.trim().split("\n")[0].slice(0, 90);
}

const report = (list, label) => {
  if (!list.length) return;
  console.log(`\n${label}:`);
  for (const item of list) console.log(`  [${item.rule}] ${item.file}: ${item.message}`);
};

console.log(`Проверено миграций: ${files.length}`);
report(warnings, "Предупреждения");
report(problems, "Ошибки");

if (problems.length) {
  console.error(`\n❌ Security check не пройден: ${problems.length} нарушений.`);
  process.exit(1);
}
console.log("\n✅ Статическая проверка политик и грантов пройдена.");
