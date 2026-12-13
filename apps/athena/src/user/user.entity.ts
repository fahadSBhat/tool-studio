import { relations, sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { userGroups } from '../group/group.entity';
import { USER_STATUS_VALUES } from '../constants/user';
import { USER_KIND_VALUES, USER_ROLE_VALUES } from './user.constants';

export const userRole = pgEnum('user_role', USER_ROLE_VALUES);
export const userKind = pgEnum('user_kind', USER_KIND_VALUES);
export const userStatus = pgEnum('user_status', USER_STATUS_VALUES);

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    email: varchar('email', { length: 255 }).unique(),
    passwordHash: text('password_hash'),
    role: userRole('role').notNull().default('USER'),
    kind: userKind('kind').notNull().default('GUEST'),
    status: userStatus('status').notNull().default('ACTIVE'),
    displayName: varchar('display_name', { length: 100 }),
    avatarUrl: text('avatar_url'),
    locale: varchar('locale', { length: 16 }).notNull().default('en'),
    timezone: varchar('timezone', { length: 64 }).notNull().default('UTC'),
    defaultCurrency: varchar('default_currency', { length: 3 }),
    tokenVersion: integer('token_version').notNull().default(0),
    emailVerifiedAt: timestamp('email_verified_at', { withTimezone: true }),
    lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
    claimedAt: timestamp('claimed_at', { withTimezone: true }),
    isDeleted: boolean('is_deleted').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdateFn(() => new Date()),
  },
  (table) => [
    index('users_kind_last_login_idx').on(table.kind, table.lastLoginAt),
    check('users_member_has_email', sql`${table.kind} = 'GUEST' or ${table.email} is not null`),
  ],
);

export const usersRelations = relations(users, ({ many }) => ({
  groups: many(userGroups),
}));

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
