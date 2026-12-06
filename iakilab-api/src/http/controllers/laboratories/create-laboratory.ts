import type { FastifyRequest, FastifyReply } from 'fastify'
import type { CreateLaboratoryUseCase } from '../../../use-cases/laboratories/create-laboratory.js'
import { z } from 'zod'
import { name, profileFields } from './schemas.js'
import { email } from '../auth/credentials.js'
import { date, id } from '../subscriptions/schemas.js'

export function createLaboratory(service: CreateLaboratoryUseCase) {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    const data = z
      .object({
        name,
        ...profileFields,
        active: z.boolean().optional(),
        slug: z
          .string()
          .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
          .max(80),
        document: z.string().trim().min(1).max(32).optional(),
        admin: z.object({ name, email }).strict().optional(),
        subscription: z.object({ planId: id, startsAt: date, expiresAt: date }).strict().optional(),
      })
      .strict()
      .parse(req.body)
    return reply.code(201).send(await service.execute(req.actor, data))
  }
}
