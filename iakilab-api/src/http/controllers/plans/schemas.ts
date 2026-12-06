import { z } from 'zod'

const name = z.string().trim().min(1).max(200)
export const id = z.string().uuid()
export const plan = z
  .object({
    name,
    price: z.string().regex(/^\d{1,10}(\.\d{1,2})?$/),
    durationDays: z.number().int().min(1).max(36500).optional(),
    users: z.number().int().min(0).max(2147483647).nullable(),
    reports: z.number().int().min(0).max(2147483647).nullable(),
    storageGB: z.number().int().min(0).max(1000000).optional(),
    storageBytes: z.string().regex(/^\d{1,19}$/).refine(
      (value) => /^\d{1,19}$/.test(value) && BigInt(value) <= 9223372036854775807n,
    ).nullable().optional(),
    active: z.boolean(),
  })
  .strict()
  .refine((input) => (input.storageGB === undefined) !== (input.storageBytes === undefined))
