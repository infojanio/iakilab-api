import { AppError } from '../../domain.js'
import type { ReportsRepository } from '../../repositories/prisma/Iprisma/reports-repository.js'

import { reportDTO } from './report-dto.js'

export class GetReportUseCase {
  constructor(private repo: Pick<ReportsRepository, 'find'>) {}

  async execute(lab: string, id: string) {
    const r = await this.repo.find(lab, id)
    if (!r) throw new AppError(404, 'REPORT_NOT_FOUND')
    return reportDTO(r)
  }
}
