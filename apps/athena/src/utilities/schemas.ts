import { z } from 'zod';
import { DEFAULT_LIMIT, DEFAULT_OFFSET, MAX_LIMIT } from '../constants/common';

/** `:id` route params. */
export const uuidSchema = z.uuid();

/** `?limit=&offset=&query=` list queries. */
export const paginationQuerySchema = z.strictObject({
  limit: z.coerce.number().int().min(1).max(MAX_LIMIT).default(DEFAULT_LIMIT),
  offset: z.coerce.number().int().min(0).default(DEFAULT_OFFSET),
  query: z.string().trim().max(100).optional(),
});

export type PaginationQuery = z.output<typeof paginationQuerySchema>;

/** List query for reference data (countries, states, cities), where clients often need everything. */
export const staticDataQuerySchema = paginationQuerySchema.extend({
  limit: z.coerce.number().int().min(1).max(500).default(250),
});

export type StaticDataQuery = z.output<typeof staticDataQuerySchema>;
