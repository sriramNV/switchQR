import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { openSQLite } from './infrastructure/sqlite.js';

try {
  const file = process.argv[2] ?? '/app/data/switchqr.sqlite';
  mkdirSync(dirname(file), { recursive: true });
  await openSQLite(file).close();
  console.log('SQLite migrations applied');
} catch {
  console.error('SQLite migration failed. Check file access and migration history.');
  process.exitCode = 1;
}
