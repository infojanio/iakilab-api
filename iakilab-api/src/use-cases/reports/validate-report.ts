import type { AuthService } from '../auth/auth-service.js'
import type { ReportDraftsRepository } from '../../repositories/prisma/Iprisma/report-drafts-repository.js'
import { requireLaboratoryAdmin, type Scope } from '../laboratory/scope.js'
import type { ReportsRepository } from '../../repositories/prisma/Iprisma/reports-repository.js'

import { applyReportTransition, requireReportRevision } from './transition-report.js'

export class ValidateReportUseCase {
  constructor(
    private auth: AuthService,
    private repository: Pick<ReportDraftsRepository, 'transition'>,
    private reports: Pick<ReportsRepository, 'find'>,
  ) {}

  async execute(scope: Scope, id: string, revision: number) {
    requireLaboratoryAdmin(scope)
    const laboratoryId = await this.auth.tenant(scope.actor, scope.laboratoryId)
    await requireReportRevision(this.reports, laboratoryId, id, revision, 'AWAITING_VALIDATION')
    return applyReportTransition(this.repository, laboratoryId, id, {
      from: 'AWAITING_VALIDATION',
      to: 'VALIDATED',
      action: 'VALIDATED',
      revision,
      actorId: scope.actor.user.id,
      draft: undefined,
    })
  }
}
