import { z } from 'zod'

export const name = z.string().trim().min(1).max(200)

const optionalText = (limit: number) => z.string().trim().min(1).max(limit).nullable().optional()
const imageUrl = z.union([
  z.url({ protocol: /^https$/ }).max(2048),
  z.string().max(131_100)
    .regex(/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/),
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
