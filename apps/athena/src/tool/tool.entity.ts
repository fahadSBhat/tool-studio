import { sql } from 'drizzle-orm';
import {
  bigint,
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { users } from '../user/user.entity';
import {
  TOOL_STATUS_VALUES,
  TOOL_VERSION_KIND_VALUES,
  TOOL_VISIBILITY_VALUES,
} from './tool.constants';

export const toolStatus = pgEnum('tool_status', TOOL_STATUS_VALUES);
export const toolVisibility = pgEnum('tool_visibility', TOOL_VISIBILITY_VALUES);
export const toolVersionKind = pgEnum('tool_version_kind', TOOL_VERSION_KIND_VALUES);

export const tools = pgTable(
  'tools',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    ownerId: uuid('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    title: varchar('title', { length: 120 }).notNull(),
    tagline: varchar('tagline', { length: 200 }),
    category: varchar('category', { length: 40 }).notNull().default('other'),
    kind: toolVersionKind('kind').notNull().default('SPEC'),
    storeMode: varchar('store_mode', { length: 10 }).notNull().default('off'),
    status: toolStatus('status').notNull().default('ACTIVE'),
    visibility: toolVisibility('visibility').notNull().default('PRIVATE'),
    latestVersion: integer('latest_version').notNull().default(0),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdateFn(() => new Date()),
  },
  (table) => [index('tools_owner_updated_idx').on(table.ownerId, table.updatedAt)],
);

export const toolVersions = pgTable(
  'tool_versions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    toolId: uuid('tool_id')
      .notNull()
      .references(() => tools.id, { onDelete: 'cascade' }),
    number: integer('number').notNull(),
    kind: toolVersionKind('kind').notNull(),
    spec: jsonb('spec'),
    source: text('source'),
    /** CODE versions only: the compiled script and the manifest (title, saved-data shape) that go with source. */
    compiled: text('compiled'),
    manifest: jsonb('manifest'),
    prompt: text('prompt').notNull(),
    changeSummary: varchar('change_summary', { length: 300 }),
    restoredFrom: integer('restored_from'),
    generator: varchar('generator', { length: 20 }).notNull(),
    createdBy: uuid('created_by')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique('tool_versions_tool_number_unique').on(table.toolId, table.number),
    check(
      'tool_versions_kind_payload',
      sql`(${table.kind} = 'SPEC' and ${table.spec} is not null and ${table.source} is null) or (${table.kind} = 'CODE' and ${table.source} is not null and ${table.spec} is null)`,
    ),
    check('tool_versions_source_size', sql`octet_length(${table.source}) <= 200000`),
  ],
);

export const toolRecords = pgTable(
  'tool_records',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    seq: bigint('seq', { mode: 'number' }).generatedAlwaysAsIdentity(),
    toolId: uuid('tool_id')
      .notNull()
      .references(() => tools.id, { onDelete: 'cascade' }),
    versionNumber: integer('version_number').notNull(),
    collection: varchar('collection', { length: 60 }).notNull().default('records'),
    authorId: uuid('author_id').references(() => users.id, { onDelete: 'set null' }),
    authorName: varchar('author_name', { length: 120 }).notNull(),
    data: jsonb('data').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    index('tool_records_tool_collection_idx').on(table.toolId, table.collection, table.seq),
    index('tool_records_author_tool_idx').on(table.authorId, table.toolId),
    check('tool_records_data_size', sql`octet_length(${table.data}::text) <= 16384`),
  ],
);

export type Tool = typeof tools.$inferSelect;
export type ToolVersion = typeof toolVersions.$inferSelect;
export type ToolRecord = typeof toolRecords.$inferSelect;
