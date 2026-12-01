import type { FastifyRequest } from 'fastify'
import type { SubmitReportUseCase } from '../../../use-cases/reports/submit-report.js'
import { reportDTO } from '../../../use-cases/reports/report-dto.js'
import { identifier, scope } from '../request-scope.js'
import { revision } from './schemas.js'

export function submitReport(service: SubmitReportUseCase) {
  return async (req: FastifyRequest) => {
    const updated = await service.execute(
      scope(req),
      identifier(req),
      revision.parse(req.body).revision,
    )
    return reportDTO({ ...updated, versions: [] })
  }
}
