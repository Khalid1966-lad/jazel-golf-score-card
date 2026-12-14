// Schema sync guard: fails if the SQLite and PostgreSQL Prisma schema
// variants drift apart. The project keeps two schemas because dev runs on
// SQLite while Vercel production runs on PostgreSQL; the build script
// (package.json "build") swaps the PostgreSQL variant in on every deploy.
//
// The two files must be IDENTICAL except for:
//   1. the first-line header comment
//   2. the datasource provider ("sqlite" vs "postgresql")
//
// Run: bun run schema:check   (or: node prisma/check-schema-sync.mjs)
// Exit code 0 = in sync, 1 = drift detected.

import { readFileSync } from 'node:fs';

const load = (name) =>
  readFileSync(new URL(`./schema.${name}.prisma`, import.meta.url), 'utf8');

// Strip everything the two files are allowed to differ in, plus comments
// and whitespace, so only real structure (models, fields, attributes) is compared.
const normalize = (text) =>
  text
    .split(/\r?\n/) // handle CRLF so comment stripping below works on Windows
    .map((line) => line.replace(/\/\/.*$/, '')) // strip comments (standalone and trailing)
    .join('\n')
    .replace(/datasource\s+db\s*\{[^}]*\}/, '') // strip the datasource block (provider difference)
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .join('\n');

const sqlite = normalize(load('sqlite'));
const postgres = normalize(load('postgresql'));

if (sqlite !== postgres) {
  console.error('DRIFT DETECTED: prisma/schema.sqlite.prisma and prisma/schema.postgresql.prisma differ.');
  console.error('Local dev and Vercel production would use different database structures.');
  console.error('Fix: make the SQLite variant a mirror of the PostgreSQL one (only the header');
  console.error('comment and the datasource provider may differ).');

  // Best-effort hint: show the first differing structure line.
  const a = sqlite.split('\n');
  const b = postgres.split('\n');
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (a[i] !== b[i]) {
      console.error(`First difference at structure line ${i + 1}:`);
      console.error(`  sqlite : ${a[i] ?? '(missing)'}`);
      console.error(`  pg     : ${b[i] ?? '(missing)'}`);
      break;
    }
  }
  process.exit(1);
}

console.log('OK: SQLite and PostgreSQL schemas are in sync.');
