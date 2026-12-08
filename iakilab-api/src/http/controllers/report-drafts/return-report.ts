import { z } from 'zod'
import type { FastifyRequest } from 'fastify'
import type { ReturnReportUseCase } from '../../../use-cases/reports/return-report.js'
import { reportDTO } from '../../../use-cases/reports/report-dto.js'
import { identifier, scope } from '../request-scope.js'
import { revision } from './schemas.js'

const returnInput = revision.extend({ reason: z.string().trim().min(1).max(2000).optional() })

export function returnReport(service: ReturnReportUseCase) {
  return async (req: FastifyRequest) => {
    const { revision: version, reason } = returnInput.parse(req.body)
    const updated = await service.execute(
      scope(req),
      identifier(req),
      version,
      reason,
    )
    return reportDTO({ ...updated, versions: [] })
  }
}
