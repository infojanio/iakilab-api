import { z } from 'zod'
import { email, newPassword } from '../auth/credentials.js'
import { name } from '../laboratories/schemas.js'

export const input = z
  .object({
    name,
    email,
    role: z.enum(['ADMIN', 'ANALISTA']),
    laboratoryId: z.string().uuid(),
    password: newPassword,
  })
  .strict()

export const userParams = z.object({ id: z.string().uuid() })

export const laboratoryQuery = z.object({ laboratoryId: z.string().uuid() }).strict()
