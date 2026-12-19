import { sql } from 'drizzle-orm';
import {
  pgSchema,
  uuid,
  text,
  timestamp,
  integer,
  boolean,
  bigint,
  date,
  check,
  unique,
  index,
  foreignKey,
  primaryKey,
} from 'drizzle-orm/pg-core';
export const model = pgSchema('switchqr');
const instant = (name: string) => timestamp(name, { withTimezone: true, precision: 3 });
const id = () => uuid('id').primaryKey();
const version = () => integer('version').notNull().default(1);
export const accounts = model.table(
  'accounts',
  {
    id: id(),
    authUserId: text('auth_user_id').notNull().unique(),
    email: text('email').notNull(),
    displayName: text('display_name').notNull(),
    createdAt: instant('created_at').notNull(),
    selectionState: text('selection_state').notNull().default('none'),
    selectionLimit: integer('selection_limit'),
  },
  t => [
    check(
      'selection',
      sql`(${t.selectionState}='none' AND ${t.selectionLimit} IS NULL) OR
 (${t.selectionState} IN ('pending','locked') AND ${t.selectionLimit} IS NOT NULL AND ${t.selectionLimit}>0)`,
    ),
  ],
);
const owner = (name = 'owner_id') =>
  uuid(name)
    .notNull()
    .references(() => accounts.id, { onDelete: 'restrict' });
export const subscriptions = model.table(
  'subscriptions',
  {
    accountId: owner('account_id').primaryKey(),
    providerRef: text('provider_ref').unique(),
    plan: text('plan').notNull().default('free'),
    status: text('status').notNull().default('active'),
    paidThrough: instant('paid_through'),
    cancelAtEnd: boolean('cancel_at_end').notNull().default(false),
    version: version(),
  },
  t => [
    check('subscription_version', sql`${t.version}>0`),
    check('valid_status', sql`${t.status} IN ('active','expired')`),
    check(
      'valid_term',
      sql`(${t.plan}='free' AND ${t.status}='active' AND ${t.paidThrough} IS NULL AND NOT ${t.cancelAtEnd}) OR
 (${t.plan}='pro' AND ${t.paidThrough} IS NOT NULL AND (${t.status}='active' OR NOT ${t.cancelAtEnd}))`,
    ),
  ],
);
export const folders = model.table(
  'folders',
  {
    id: id(),
    ownerId: owner(),
    name: text('name').notNull(),
    nameKey: text('name_key').notNull(),
  },
  t => [unique().on(t.ownerId, t.id), unique().on(t.ownerId, t.nameKey)],
);
export const codes = model.table(
  'editable_codes',
  {
    id: id(),
    ownerId: owner(),
    slug: text('slug').notNull().unique(),
    createKey: uuid('create_key').notNull(),
    fingerprint: text('create_fingerprint').notNull(),
    name: text('name').notNull(),
    contentType: text('content_type').notNull(),
    destination: text('destination').notNull(),
    designVersion: integer('design_version').notNull().default(1),
    foreground: text('foreground').notNull().default('#14231F'),
    logoKey: text('logo_key'),
    folderId: uuid('folder_id'),
    paused: boolean('paused').notNull().default(false),
    restricted: boolean('restricted').notNull().default(false),
    freeSlot: integer('free_slot'),
    version: version(),
    createdAt: instant('created_at').notNull(),
    updatedAt: instant('updated_at').notNull(),
  },
  t => [
    unique().on(t.ownerId, t.id),
    unique().on(t.ownerId, t.createKey),
    unique().on(t.ownerId, t.freeSlot),
    foreignKey({
      columns: [t.ownerId, t.folderId],
      foreignColumns: [folders.ownerId, folders.id],
    }).onDelete('restrict'),
    index('owner_page').on(t.ownerId, t.updatedAt, t.id),
    index('membership').on(t.ownerId, t.folderId),
    check('slug_format', sql`${t.slug} ~ '^[0-9a-f]{32}$'`),
    check('fingerprint_format', sql`${t.fingerprint} ~ '^[0-9a-f]{64}$'`),
    check('content', sql`${t.contentType} IN ('website','whatsapp','social')`),
    check('color', sql`${t.foreground} ~ '^#[0-9A-F]{6}$'`),
    check('positive_versions', sql`${t.designVersion}>0 AND ${t.version}>0 AND ${t.freeSlot}>0`),
    check('code_times', sql`${t.updatedAt}>=${t.createdAt}`),
  ],
);
export const changes = model.table(
  'destination_changes',
  {
    codeId: uuid('code_id').notNull(),
    codeVersion: integer('code_version').notNull(),
    actorId: uuid('actor_id').notNull(),
    changedAt: instant('changed_at').notNull(),
    changeType: text('change_type').notNull(),
  },
  t => [
    primaryKey({ columns: [t.codeId, t.codeVersion] }),
    foreignKey({
      columns: [t.actorId, t.codeId],
      foreignColumns: [codes.ownerId, codes.id],
    }).onDelete('restrict'),
    check('change_version', sql`${t.codeVersion}>0`),
    check('change_type', sql`${t.changeType} IN ('created','destination_changed')`),
  ],
);
export const scans = model.table(
  'daily_scans',
  {
    codeId: uuid('code_id')
      .notNull()
      .references(() => codes.id, { onDelete: 'restrict' }),
    utcDay: date('utc_day').notNull(),
    requestCount: bigint('request_count', { mode: 'bigint' }).notNull(),
    lastRequestAt: instant('last_request_at').notNull(),
  },
  t => [
    primaryKey({ columns: [t.codeId, t.utcDay] }),
    check('positive_count', sql`${t.requestCount}>0`),
    check('same_day', sql`(${t.lastRequestAt} AT TIME ZONE 'UTC')::date=${t.utcDay}`),
  ],
);
export const reports = model.table(
  'abuse_reports',
  {
    id: id(),
    slug: text('slug')
      .notNull()
      .references(() => codes.slug, { onDelete: 'restrict' }),
    category: text('category').notNull(),
    description: text('description'),
    submittedAt: instant('submitted_at').notNull(),
    reviewState: text('review_state').notNull().default('pending'),
  },
  t => [
    index('review_queue').on(t.reviewState, t.submittedAt, t.id),
    check('category', sql`${t.category} IN ('phishing','malware','spam','other')`),
    check('review_state', sql`${t.reviewState} IN ('pending','dismissed','upheld')`),
  ],
);
export const access = model.table(
  'access_changes',
  {
    id: id(),
    accountId: owner('account_id'),
    codeId: uuid('code_id'),
    occurredAt: instant('occurred_at').notNull(),
    actorKind: text('actor_kind').notNull(),
    actorRef: text('actor_ref').notNull(),
    action: text('action').notNull(),
  },
  t => [
    index('account_activity').on(t.accountId, t.occurredAt, t.id),
    foreignKey({
      columns: [t.accountId, t.codeId],
      foreignColumns: [codes.ownerId, codes.id],
    }).onDelete('restrict'),
    check('actor_kind', sql`${t.actorKind} IN ('owner','system','support')`),
    check(
      'action',
      sql`${t.action} IN ('plan_changed','selection_locked','paused','resumed','restricted','released')`,
    ),
  ],
);
