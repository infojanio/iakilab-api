import type { FastifyRequest } from 'fastify'
import { z } from 'zod'
import type { ManagePlatformMembershipUseCase } from '../../../use-cases/users/manage-platform-membership.js'

const params = z.object({ id: z.string().uuid() })
const membership = z.object({
  email: z.email().trim().toLowerCase(),
  role: z.enum(['ADMIN', 'ANALISTA']),
  active: z.boolean(),
}).strict()

export const saveMembership = (service: ManagePlatformMembershipUseCase) =>
  (req: FastifyRequest) => service.execute(req.actor, params.parse(req.params).id, membership.parse(req.body))
