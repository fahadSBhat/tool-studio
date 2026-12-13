import { z } from 'zod';

export const SPEC_VERSION = 1;

export const LIMITS = {
  fields: 40,
  compute: 60,
  display: 24,
  options: 30,
  tags: 8,
} as const;

const key = z
  .string()
  .regex(
    /^[a-z][A-Za-z0-9_]{0,39}$/,
    'Keys start with a lowercase letter and use letters, digits or _',
  );

const common = {
  key,
  label: z.string().min(1).max(80),
  help: z.string().max(200).optional(),
  unit: z.string().max(30).optional(),
};

const format = z.enum(['number', 'integer', 'currency', 'percent']);

export const fieldSchema = z.discriminatedUnion('type', [
  z.strictObject({
    ...common,
    type: z.literal('number'),
    default: z.number(),
    min: z.number().optional(),
    max: z.number().optional(),
    step: z.number().positive().optional(),
    format: format.optional(),
    currency: z.string().length(3).optional(),
  }),
  z.strictObject({
    ...common,
    type: z.literal('range'),
    default: z.number(),
    min: z.number(),
    max: z.number(),
    step: z.number().positive().optional(),
    format: format.optional(),
    currency: z.string().length(3).optional(),
  }),
  z.strictObject({
    ...common,
    type: z.literal('select'),
    default: z.number(),
    options: z
      .array(z.strictObject({ value: z.number(), label: z.string().min(1).max(60) }))
      .min(1)
      .max(LIMITS.options),
  }),
  z.strictObject({ ...common, type: z.literal('toggle'), default: z.boolean() }),
  z.strictObject({
    ...common,
    type: z.literal('text'),
    default: z.string().max(200),
    maxLength: z.number().int().max(500).optional(),
  }),
]);

export const computeSchema = z.strictObject({ key, expr: z.string().min(1).max(500) });

export const displaySchema = z.strictObject({
  key,
  label: z.string().min(1).max(80),
  as: format.default('number'),
  currency: z.string().length(3).optional(),
  decimals: z.number().int().min(0).max(8).optional(),
  emphasis: z.boolean().optional(),
});

export const storeSchema = z.strictObject({
  mode: z.enum(['off', 'manual', 'auto']),
  collection: z
    .string()
    .regex(/^[a-z][a-z0-9_-]{0,39}$/)
    .default('records'),
  label: z.string().max(80).optional(),
  save: z.array(z.enum(['inputs', 'outputs'])).default(['inputs', 'outputs']),
  extra: z.array(fieldSchema).max(6).default([]),
});

export const toolSpecSchema = z.strictObject({
  v: z.literal(SPEC_VERSION),
  title: z.string().min(1).max(120),
  tagline: z.string().max(200).optional(),
  category: z.enum(['finance', 'health', 'planning', 'productivity', 'other']).default('other'),
  tags: z.array(z.string().max(30)).max(LIMITS.tags).default([]),
  layout: z.literal('form-result'),
  fields: z.array(fieldSchema).min(1).max(LIMITS.fields),
  compute: z.array(computeSchema).max(LIMITS.compute).default([]),
  display: z.array(displaySchema).min(1).max(LIMITS.display),
  store: storeSchema.default({
    mode: 'off',
    collection: 'records',
    save: ['inputs', 'outputs'],
    extra: [],
  }),
});

export type Field = z.infer<typeof fieldSchema>;
export type ToolSpec = z.infer<typeof toolSpecSchema>;
export type StoreConfig = z.infer<typeof storeSchema>;
export type Display = z.infer<typeof displaySchema>;

export type FieldValue = number | boolean | string;
export type Values = Record<string, FieldValue>;
