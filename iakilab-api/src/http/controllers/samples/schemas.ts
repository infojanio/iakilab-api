import { z } from 'zod'

const required = z.string().trim().min(1).max(200)
export const sample = z
  .object({
    identification: required,
    type: required,
    origin: required,
    collectedAt: z
      .union([z.iso.date(), z.iso.datetime({ offset: true })])
      .transform((value) => new Date(value)),
    status: required,
    analyses: z.array(required).max(100),
    collectionPoint: required.nullable().optional(),
    property: required.nullable().optional(),
    plot: required.nullable().optional(),
    depth: required.nullable().optional(),
  })
  .strict()

export const createSampleInput = z.union([
  sample,
  sample.omit({ origin: true, status: true }).extend({ serviceOrderId: z.string().uuid() }),
])
