#!/usr/bin/env node
/**
 * Проверка, что серверные секреты и admin-клиент не попадают в клиентский бандл.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const ROOT = "src";
const SERVER_SAFE = /(\.server\.[tj]sx?$|^src\/routes\/api\/|\.functions\.[tj]sx?$)/;
const FORBIDDEN = [
  { re: /SUPABASE_SERVICE_ROLE_KEY/, msg: "ссылка на service role key" },
  { re: /VITE_[A-Z_]*SERVICE_ROLE/, msg: "service role key прокинут во VITE_ переменную" },
  { re: /LOVABLE_API_KEY/, msg: "серверный LOVABLE_API_KEY в клиентском коде" },
];
const ADMIN_IMPORT = /^\s*import[\s\S]{0,120}?integrations\/supabase\/client\.server/m;

const files = [];
(function walk(dir) {
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.[tj]sx?$/.test(p)) files.push(p);
  }
})(ROOT);

const problems = [];
for (const file of files) {
  if (SERVER_SAFE.test(file)) continue;
  const src = readFileSync(file, "utf8");
  for (const rule of FORBIDDEN) {
    if (rule.re.test(src)) problems.push(`${file}: ${rule.msg}`);
  }
  if (ADMIN_IMPORT.test(src)) {
    problems.push(`${file}: статический импорт admin-клиента в клиентском модуле`);
  }
}

if (problems.length) {
  console.error("❌ Найдены утечки серверных секретов:");
  problems.forEach((p) => console.error(`   - ${p}`));
  process.exit(1);
}
console.log(`✅ Клиентский код чист (проверено файлов: ${files.length}).`);
