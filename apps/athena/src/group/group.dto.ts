import { z } from 'zod';

const groupName = z
  .string()
  .trim()
  .min(3)
  .max(50)
  .regex(/^[a-z][a-z0-9_]*$/, 'Use lowercase letters, digits and underscores');
const groupDescription = z.string().trim().min(3).max(255);

export const createGroupSchema = z.strictObject({
  name: groupName,
  description: groupDescription,
});
export type CreateGroupDto = z.output<typeof createGroupSchema>;

export const updateGroupSchema = z
  .strictObject({
    name: groupName.optional(),
    description: groupDescription.optional(),
  })
  .refine((value) => Object.keys(value).length > 0, 'Provide at least one field');
export type UpdateGroupDto = z.output<typeof updateGroupSchema>;
