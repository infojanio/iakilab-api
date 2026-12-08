import type { FastifyRequest } from 'fastify'
import { z } from 'zod'
import type { ManageLaboratoryRegistrationUseCase } from '../../../use-cases/laboratories/manage-laboratory-registration.js'
import { name, profileFields } from './schemas.js'

const params = z.object({ id: z.string().uuid() })
const registration = z.object({
  name,
  ...profileFields,
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(80),
  document: z.string().trim().min(1).max(32).nullable(),
  active: z.boolean(),
  stockEnabled: z.boolean().optional(),
}).strict()

export const getLaboratoryDetail = (service: ManageLaboratoryRegistrationUseCase) =>
  (req: FastifyRequest) => service.execute(req.actor, params.parse(req.params).id)

export const updateLaboratoryRegistration = (service: ManageLaboratoryRegistrationUseCase) =>
  (req: FastifyRequest) => service.execute(
    req.actor, params.parse(req.params).id, registration.parse(req.body),
  )
