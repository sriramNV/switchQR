import type { Issued, Owned, Options, Changes, Totals } from '../application/contracts.js';
import { mayEdit, requireValue, uuid, text, color, destination } from '../domain/rules.js';
import { milliseconds, type Session } from './database.js';
import type { Account } from './accounts.js';

export type CodeRow = {
  id: string;
  slug: string;
  version: number;
  created_at: number | string;
  updated_at: number | string;
  name: string;
  content_type: Owned['contentType'];
  destination: string;
  design_version: number;
  foreground: string;
  logo_key: string | null;
  folder_id: string | null;
  free_slot: number | null;
  paused: boolean | number;
  restricted: boolean | number;
};
export type Aggregate = { total: string | null; latest: number | string | null };
export const columns =
  'c.id,c.slug,c.version,c.created_at,c.updated_at,c.name,c.content_type,c.destination,c.design_version,c.foreground,c.logo_key,c.folder_id,c.free_slot,c.paused,c.restricted';
export const summary = `SELECT ${columns},cast(sum(d.request_count) as text) AS total,max(d.last_request_at) AS latest
 FROM editable_codes c LEFT JOIN daily_scans d ON c.id=d.code_id WHERE c.owner_id=?`;
export function totals(row: Aggregate): Totals {
  return {
    lifetime: BigInt(row.total ?? 0),
    lastRequestAt: row.latest === null ? null : milliseconds(row.latest),
  };
}
export function issued(origin: string, { id, slug }: { id: string; slug: string }): Issued {
  return { id, slug, address: origin + '/r/' + slug };
}
export function owned(origin: string, a: Account, c: CodeRow & Aggregate): Owned {
  const edit = a.valid && mayEdit(a.state.selection, c.free_slot);
  const premium = edit && a.state.plan === 'pro';
  return {
    ...issued(origin, c),
    ...totals(c),
    ownerId: a.id,
    name: c.name,
    version: c.version,
    createdAt: milliseconds(c.created_at),
    updatedAt: milliseconds(c.updated_at),
    contentType: c.content_type,
    destination: c.destination,
    hostname: new URL(c.destination).hostname,
    designVersion: c.design_version,
    foreground: c.foreground,
    logoKey: c.logo_key,
    folderId: c.folder_id,
    paused: Boolean(c.paused),
    restricted: Boolean(c.restricted),
    freeSlot: c.free_slot,
    actions: {
      edit,
      folders: premium,
      logo: premium,
      download: true,
      pause: !c.paused,
      resume: Boolean(c.paused && !c.restricted),
    },
  };
}
export async function current(
  db: Session,
  owner: string,
  id: string,
  missing: 'NOT_FOUND' | 'INVALID_INPUT' = 'NOT_FOUND',
) {
  uuid(id);
  const [row] = await db.query<CodeRow>(
    'SELECT ' + columns + ' FROM editable_codes c WHERE c.owner_id=? AND c.id=?' + db.lock,
    owner,
    id,
  );
  requireValue(row, missing);
  return row;
}
export function values(input: Changes, origin: string, before?: CodeRow) {
  const {
    name = before?.name,
    foreground = before?.foreground ?? '#14231F',
    folderId = before?.folder_id ?? null,
    logoKey = before?.logo_key ?? null,
  } = input;
  if (folderId !== null) uuid(folderId);
  if (logoKey !== null) requireValue(text(logoKey) === logoKey);
  return {
    name: text(name),
    foreground: color(foreground),
    folderId,
    logoKey,
    destination:
      input.destination === undefined && before
        ? before.destination
        : destination(input.destination ?? '', origin),
  };
}
export async function permissions(
  db: Session,
  a: Account,
  options: Options,
  v: ReturnType<typeof values>,
  before?: CodeRow,
) {
  // Creation treats unavailable design and folder references as invalid draft input.
  const denied = before ? 'EDIT_DENIED' : 'INVALID_INPUT';
  requireValue(a.valid && mayEdit(a.state.selection, before?.free_slot ?? null), denied);
  if (v.folderId !== (before?.folder_id ?? null)) {
    requireValue(a.state.plan === 'pro', denied);
    if (v.folderId)
      requireValue(
        (await db.query('SELECT id FROM folders WHERE owner_id=? AND id=?', a.id, v.folderId))
          .length,
        before ? 'NOT_FOUND' : 'INVALID_INPUT',
      );
  }
  if (v.logoKey !== (before?.logo_key ?? null)) {
    requireValue(a.state.plan === 'pro', denied);
    if (v.logoKey) requireValue(options.authorizeLogo?.(a.id, v.logoKey) === true, denied);
  }
}
export async function history(db: Session, a: Account, id: string, version: number) {
  await db.query(
    'INSERT INTO destination_changes(code_id,code_version,actor_id,changed_at,change_type) VALUES (?,?,?,?,?)',
    id,
    version,
    a.id,
    new Date(a.now),
    version === 1 ? 'created' : 'destination_changed',
  );
}
