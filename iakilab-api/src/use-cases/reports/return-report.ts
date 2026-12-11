import type { AuthService } from '../auth/auth-service.js'
import type { ReportDraftsRepository } from '../../repositories/prisma/Iprisma/report-drafts-repository.js'
import { AppError } from '../../domain.js'
import { orderDraftSource } from './order-draft-source.js'
import { requireLaboratoryAdmin, requireRecord, type Scope } from '../laboratory/scope.js'
import type { ReportsRepository } from '../../repositories/prisma/Iprisma/reports-repository.js'

import { applyReportTransition } from './transition-report.js'

export class ReturnReportUseCase {
  constructor(
    private auth: AuthService,
    private repository: Pick<ReportDraftsRepository, 'transition'>,
    private reports: Pick<ReportsRepository, 'find'>,
  ) {}

  async execute(scope: Scope, id: string, revision: number, reason?: string) {
    requireLaboratoryAdmin(scope)
    const laboratoryId = await this.auth.tenant(scope.actor, scope.laboratoryId)
    const report = requireRecord(await this.reports.find(laboratoryId, id))
    const from = report.stage
    if (report.revision !== revision ||
      (from !== 'AWAITING_VALIDATION' && !(from === 'VALIDATED' && orderDraftSource(report.draftData))))
      throw new AppError(409, 'REPORT_REVISION_OR_STAGE_CONFLICT')
    return applyReportTransition(this.repository, laboratoryId, id, {
      from,
      to: 'DRAFT',
      action: 'RETURNED',
      reason,
      revision,
      actorId: scope.actor.user.id,
      draft: undefined,
    })
  }
}
