import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export function migrations(path: string) {
  const files = readdirSync(path)
    .filter(f => f.endsWith('.sql'))
    .sort();
  if (!files.length) throw Error('Missing baseline');
  const first = files[0]?.startsWith('0000_') ? 0 : 1;
  return files.map((file, index) => {
    const version = /^(\d{4})_/.exec(file)?.[1];
    if (!version || Number(version) !== first + index) throw Error('Invalid migration order');
    const sql = readFileSync(join(path, file), 'utf8').replaceAll('\r\n', '\n');
    return { version, sql, checksum: createHash('sha256').update(sql).digest('hex') };
  });
}
export const ledger =
  'CREATE TABLE IF NOT EXISTS schema_migrations(version text PRIMARY KEY NOT NULL, checksum text NOT NULL)';
export function pending(
  files: ReturnType<typeof migrations>,
  rows: readonly { version: unknown; checksum: unknown }[],
) {
  for (const [i, row] of rows.entries()) {
    if (files[i]?.version !== row.version || files[i]?.checksum !== row.checksum)
      throw Error('Migration history mismatch');
  }
  return files.slice(rows.length);
}
