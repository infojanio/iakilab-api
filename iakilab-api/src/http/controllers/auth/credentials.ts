import { z } from 'zod'

export const newPassword = z.string().min(6).max(72)
  .refine((value) => Buffer.byteLength(value, 'utf8') <= 72)

export const email = z.string().trim().toLowerCase().email().max(254)
