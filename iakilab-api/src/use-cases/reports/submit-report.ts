import { requireReportResults } from './require-report-results.js'
import { AppError } from '../../domain.js'
import type { AuthService } from '../auth/auth-service.js'
import type { ReportDraftsRepository } from '../../repositories/prisma/Iprisma/report-drafts-repository.js'
import { type Scope } from '../laboratory/scope.js'
import type { ReportsRepository } from '../../repositories/prisma/Iprisma/reports-repository.js'

import { applyReportTransition, requireReportRevision } from './transition-report.js'

export class SubmitReportUseCase {
  constructor(
    private auth: AuthService,
    private repository: Pick<ReportDraftsRepository, 'transition'>,
    private reports: Pick<ReportsRepository, 'find'>,
  ) {}

  async execute(scope: Scope, id: string, revision: number) {
    const laboratoryId = await this.auth.tenant(scope.actor, scope.laboratoryId)
    const current = await requireReportRevision(this.reports, laboratoryId, id, revision, 'DRAFT')
    if (current.kind === 'PDF_UPLOAD') {
      if (!current.versions[0]?.files.some((file) => file.kind === 'ORIGINAL'))
        throw new AppError(422, 'ORIGINAL_PDF_REQUIRED')
    } else {
      requireReportResults(current.kind, current.draftData)
    }
    return applyReportTransition(this.repository, laboratoryId, id, {
      from: 'DRAFT',
      to: 'AWAITING_VALIDATION',
      action: 'SUBMITTED',
      revision,
      actorId: scope.actor.user.id,
      draft: undefined,
    })
  }
}
