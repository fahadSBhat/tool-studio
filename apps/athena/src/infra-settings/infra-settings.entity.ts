import { boolean, jsonb, pgTable, text, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';
import { users } from '../user/user.entity';

/** Key/value store for admin-editable content (CMS-style JSON blobs). */
export const infraSettings = pgTable('infra_settings', {
  id: uuid('id').primaryKey().defaultRandom(),
  key: varchar('key', { length: 100 }).notNull().unique(),
  value: jsonb('value').$type<unknown>().notNull(),
  description: text('description'),
  /** Public settings are readable without signing in. */
  isPublic: boolean('is_public').notNull().default(false),
  createdById: uuid('created_by')
    .notNull()
    .references(() => users.id),
  updatedById: uuid('updated_by').references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdateFn(() => new Date()),
});

export type InfraSetting = typeof infraSettings.$inferSelect;
export type NewInfraSetting = typeof infraSettings.$inferInsert;
