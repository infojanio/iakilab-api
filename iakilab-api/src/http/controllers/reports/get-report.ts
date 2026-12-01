import type { FastifyRequest } from 'fastify'
import type { AuthService } from '../../../use-cases/auth/auth-service.js'
import type { GetReportUseCase } from '../../../use-cases/reports/get-report.js'
import { z } from 'zod'

export function getReport(auth: AuthService, useCase: GetReportUseCase) {
  return async (req: FastifyRequest) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params)
    const q = z.object({ laboratoryId: z.string().uuid().optional() }).strict().parse(req.query)
    return useCase.execute(await auth.tenant(req.actor, q.laboratoryId), id)
  }
}
