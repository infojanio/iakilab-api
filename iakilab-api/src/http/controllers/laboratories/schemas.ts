import { z } from 'zod'

export const name = z.string().trim().min(1).max(200)

const optionalText = (limit: number) => z.string().trim().min(1).max(limit).nullable().optional()
const maxImageBytes = 2 * 1024 * 1024
const maxDataUrlLength = 23 + 4 * Math.ceil(maxImageBytes / 3)

// Allow both encoded images plus the other registration fields.
export const laboratoryRegistrationBodyLimit = 2 * maxDataUrlLength + 32 * 1024

const imageUrl = z.union([
  z.url({ protocol: /^https$/ }).max(2048),
  z.string().max(maxDataUrlLength)
    .regex(/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/)
    .refine((value) => {
      const encodedLength = value.length - value.indexOf(',') - 1
      const padding = value.endsWith('==') ? 2 : value.endsWith('=') ? 1 : 0
      return encodedLength % 4 === 0 && (encodedLength * 3) / 4 - padding <= maxImageBytes
    }),
]).nullable().optional()
export const profileFields = {
  phone: optionalText(32),
  city: optionalText(120),
  postalCode: optionalText(16),
  street: optionalText(240),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
  avatarUrl: imageUrl,
  bannerUrl: imageUrl,
}
