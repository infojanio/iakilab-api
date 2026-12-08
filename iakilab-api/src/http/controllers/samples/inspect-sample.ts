import { sampleArrival } from '../../../lib/field-record-input.js'
import type { FastifyRequest } from 'fastify'
import { z } from 'zod'
import type { InspectSampleUseCase } from '../../../use-cases/samples/inspect-sample.js'
import { identifier, scope } from '../request-scope.js'

export const inspection = z
  .object({
    decision: z.enum(['ACCEPTED', 'ACCEPTED_WITH_RESERVATION', 'REJECTED']),
    condition: z.string().trim().min(1).max(2000),
    arrival: sampleArrival.optional(),
    reason: z.string().trim().max(2000).optional(),
  })
  .strict()
  .refine((value) => value.decision === 'ACCEPTED' || Boolean(value.reason))

export function inspectSample(service: InspectSampleUseCase) {
  return (request: FastifyRequest) =>
    service.execute(scope(request), identifier(request), inspection.parse(request.body))
}
