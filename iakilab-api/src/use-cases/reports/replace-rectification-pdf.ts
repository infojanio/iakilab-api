import type { AuthService } from '../auth/auth-service.js'
import type { ReportDraftsRepository } from '../../repositories/prisma/Iprisma/report-drafts-repository.js'
import { requireRecord, type Scope } from '../laboratory/scope.js'
import { AppError } from '../../domain.js'
import type { LocalPdfStorage } from '../../lib/pdf-storage.js'
import type { ReportsRepository } from '../../repositories/prisma/Iprisma/reports-repository.js'

import { checkUnsignedPdf } from './check-unsigned-pdf.js'

export class ReplaceRectificationPdfUseCase {
  constructor(
    private auth: AuthService,
    private repository: Pick<ReportDraftsRepository, 'transition'>,
    private reports: Pick<ReportsRepository, 'find'>,
    private storage: LocalPdfStorage,
  ) {}

  async execute(scope: Scope, id: string, revision: number, bytes: Buffer) {
    const laboratoryId = await this.auth.tenant(scope.actor, scope.laboratoryId)
    const report = requireRecord(await this.reports.find(laboratoryId, id))
    if (
      !report.rectifiesId ||
      report.kind !== 'PDF_UPLOAD' ||
      report.stage !== 'DRAFT' ||
      report.revision !== revision
    )
      throw new AppError(409, 'REPORT_REVISION_OR_STAGE_CONFLICT')
    await checkUnsignedPdf(bytes)
    const { discard, ...original } = await this.storage.saveOriginal(laboratoryId, bytes)
    // Retain the file if a transport error leaves the transaction outcome unknown.
    const changed = await this.repository.transition(laboratoryId, id, {
      from: 'DRAFT',
      to: 'DRAFT',
      action: 'RECTIFICATION_PDF_REPLACED',
      revision,
      actorId: scope.actor.user.id,
      original,
    })
    if (!changed) {
      await discard().catch(() => undefined)
      throw new AppError(409, 'REPORT_REVISION_OR_STAGE_CONFLICT')
    }
    return requireRecord(await this.reports.find(laboratoryId, id))
  }
}
