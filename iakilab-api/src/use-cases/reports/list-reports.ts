import type {
  ReportsRepository,
  ReportFilters,
} from '../../repositories/prisma/Iprisma/reports-repository.js'

import { reportDTO } from './report-dto.js'

export class ListReportsUseCase {
  constructor(private repo: Pick<ReportsRepository, 'list'>) {}

  async execute(lab: string, f: ReportFilters) {
    const { rows, total } = await this.repo.list(lab, f)
    return {
      reports: rows.map(reportDTO),
      total,
      totalPages: Math.max(1, Math.ceil(total / f.perPage)),
    }
  }
}
