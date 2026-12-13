import { z } from 'zod';
import { paginationQuerySchema } from '../utilities/schemas';

export const listUsersQuerySchema = paginationQuerySchema;
export type ListUsersQuery = z.output<typeof listUsersQuerySchema>;

export const userGroupParamsSchema = z.strictObject({
  id: z.uuid(),
  groupId: z.uuid(),
});
export type UserGroupParams = z.output<typeof userGroupParamsSchema>;
