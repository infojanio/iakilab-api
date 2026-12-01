import { z } from 'zod'

export const attachment = z.object({ id: z.string().uuid() }).strict()
