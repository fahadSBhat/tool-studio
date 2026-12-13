import { index, pgEnum, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { users } from '../user/user.entity';

export const authTokenType = pgEnum('auth_token_type', ['EMAIL_VERIFICATION', 'PASSWORD_RESET']);

/** Single-use tokens that are emailed to users. Only the SHA-256 hash is stored. */
export const authTokens = pgTable(
  'auth_tokens',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    type: authTokenType('type').notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    consumedAt: timestamp('consumed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('auth_tokens_user_type_idx').on(table.userId, table.type)],
);

export type AuthToken = typeof authTokens.$inferSelect;
export type AuthTokenType = (typeof authTokenType.enumValues)[number];
