import { AppError } from '../../domain.js'
import type { AuthService } from '../auth/auth-service.js'
import type {
  DraftData,
  ReportDraftsRepository,
} from '../../repositories/prisma/Iprisma/report-drafts-repository.js'
import { type Scope } from '../laboratory/scope.js'
import type { ReportsRepository } from '../../repositories/prisma/Iprisma/reports-repository.js'

import { applyReportTransition, requireReportRevision } from './transition-report.js'

export class UpdateDraftUseCase {
  constructor(
    private auth: AuthService,
    private repository: Pick<ReportDraftsRepository, 'transition'>,
    private reports: Pick<ReportsRepository, 'find'>,
  ) {}

  async execute(scope: Scope, id: string, revision: number, draft: DraftData) {
    const laboratoryId = await this.auth.tenant(scope.actor, scope.laboratoryId)
    const current = await requireReportRevision(this.reports, laboratoryId, id, revision, 'DRAFT')
    if (current.kind !== draft.kind) throw new AppError(409, 'REPORT_KIND_IMMUTABLE')
    return applyReportTransition(this.repository, laboratoryId, id, {
      from: 'DRAFT',
      to: 'DRAFT',
      action: 'EDITED',
      revision,
      actorId: scope.actor.user.id,
      draft,
    })
  }
}
