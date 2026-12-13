import { z } from 'zod';

const key = z
  .string()
  .trim()
  .min(2)
  .max(100)
  .regex(
    /^[A-Za-z0-9][A-Za-z0-9._:-]*$/,
    'Use letters, digits, dots, dashes, colons or underscores',
  );
const description = z.string().trim().max(500);

export const createInfraSettingSchema = z.strictObject({
  key,
  value: z.json(),
  description: description.optional(),
  isPublic: z.boolean().default(false),
});
export type CreateInfraSettingDto = z.output<typeof createInfraSettingSchema>;

/** The key is an identifier and cannot be renamed. */
export const updateInfraSettingSchema = z
  .strictObject({
    value: z.json().optional(),
    description: description.nullable().optional(),
    isPublic: z.boolean().optional(),
  })
  .refine((body) => Object.keys(body).length > 0, 'Provide at least one field');
export type UpdateInfraSettingDto = z.output<typeof updateInfraSettingSchema>;
