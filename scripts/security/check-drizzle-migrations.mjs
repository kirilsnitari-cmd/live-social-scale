#!/usr/bin/env node
/**
 * Validate Drizzle's migration ledger before any migration rollout.
 * Files not registered in meta/_journal.json are not part of its ordered history.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const directory = "drizzle/migrations";
const journalPath = join(directory, "meta", "_journal.json");
const journal = JSON.parse(readFileSync(journalPath, "utf8"));
if (!Array.isArray(journal.entries)) {
  throw new Error(`Invalid Drizzle journal: ${journalPath} has no entries array`);
}

const errors = [];
const seenIndexes = new Set();
const seenTags = new Set();
const entries = [...journal.entries].sort((a, b) => a.idx - b.idx);

for (const entry of entries) {
  if (!Number.isInteger(entry.idx) || entry.idx < 0) {
    errors.push(`Invalid migration index: ${JSON.stringify(entry)}`);
    continue;
  }
  if (seenIndexes.has(entry.idx)) errors.push(`Duplicate journal index: ${entry.idx}`);
  seenIndexes.add(entry.idx);
  if (typeof entry.tag !== "string" || !entry.tag) {
    errors.push(`Missing migration tag at index ${entry.idx}`);
    continue;
  }
  if (seenTags.has(entry.tag)) errors.push(`Duplicate journal tag: ${entry.tag}`);
  seenTags.add(entry.tag);
  const prefix = `${String(entry.idx).padStart(4, "0")}_`;
  if (!entry.tag.startsWith(prefix)) errors.push(`Journal index/tag mismatch: ${entry.idx} -> ${entry.tag}`);
  try {
    readFileSync(join(directory, `${entry.tag}.sql`), "utf8");
  } catch {
    errors.push(`Journal entry has no SQL file: ${entry.tag}.sql`);
  }
}

// This legacy file predates the current journal and is intentionally not
// applied by Drizzle. Keep it visible until a separately reviewed cleanup.
const reviewedUnjournaled = new Map([
  ["0007_booking_requests.sql", "Legacy unjournaled alternative; current journal selects 0007_complete_court_booking_schema.sql."],
]);
const sqlFiles = readdirSync(directory).filter((name) => name.endsWith(".sql"));
for (const file of sqlFiles) {
  if (!seenTags.has(file.slice(0, -4)) && !reviewedUnjournaled.has(file)) {
    errors.push(`Unreviewed SQL file is absent from Drizzle journal: ${file}`);
  }
}
for (const [file, reason] of reviewedUnjournaled) {
  if (sqlFiles.includes(file)) console.warn(`Reviewed unjournaled migration: ${file} — ${reason}`);
}
if (errors.length) {
  console.error("Drizzle migration ledger check failed:");
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}
console.log(`Drizzle migration ledger OK: ${entries.length} ordered entries; reviewed legacy exceptions are documented.`);
