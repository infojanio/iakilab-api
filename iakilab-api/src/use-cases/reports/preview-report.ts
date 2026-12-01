import { renderReportPreview } from '../../lib/render-report-pdf.js'
import type { GetLaboratoryProfileUseCase } from '../users/get-laboratory-profile.js'
import type { DraftData } from '../../repositories/prisma/Iprisma/report-drafts-repository.js'
import { requireRecord, type Scope } from '../laboratory/scope.js'
import { AppError } from '../../domain.js'
import type { ReportsRepository } from '../../repositories/prisma/Iprisma/reports-repository.js'

export class PreviewReportUseCase {
  constructor(
    private getLaboratoryProfile: GetLaboratoryProfileUseCase,
    private reports: Pick<ReportsRepository, 'find'>,
  ) {}

  async execute(scope: Scope, input: { draft: DraftData } | { id: string }) {
    const laboratory = requireRecord(
      await this.getLaboratoryProfile.execute(scope.actor, scope.laboratoryId),
    )
    const report =
      'draft' in input
        ? input.draft
        : requireRecord(await this.reports.find(laboratory.id, input.id))
    if (report.kind === 'PDF_UPLOAD') throw new AppError(422, 'STRUCTURED_REPORT_REQUIRED')
    if ('stage' in report && report.stage === 'ISSUED')
      throw new AppError(409, 'REPORT_ALREADY_ISSUED')
    return renderReportPreview(report, laboratory.name)
  }
}
