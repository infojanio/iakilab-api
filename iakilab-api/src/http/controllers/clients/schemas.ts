import { z } from 'zod'

const required = z.string().trim().min(1).max(200)
export const client = z
  .object({
    name: required,
    personType: z.enum(['PF','PJ']).optional(),
    tradeName: z.string().trim().max(200).optional(),
    document: z.string().max(32),
    email: z.string().trim().pipe(z.union([z.literal(''), z.string().email().max(254)])),
    phone: z.string().trim().max(40),
    address: z.string().max(500),
  })
  .strict()
