import type { FastifyRequest } from 'fastify'
import type { ValidateReportUseCase } from '../../../use-cases/reports/validate-report.js'
import { reportDTO } from '../../../use-cases/reports/report-dto.js'
import { identifier, scope } from '../request-scope.js'
import { revision } from './schemas.js'

export function validateReport(service: ValidateReportUseCase) {
  return async (req: FastifyRequest) => {
    const updated = await service.execute(
      scope(req),
      identifier(req),
      revision.parse(req.body).revision,
    )
    return reportDTO({ ...updated, versions: [] })
  }
}
