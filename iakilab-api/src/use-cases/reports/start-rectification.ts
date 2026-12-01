import { AppError } from '../../domain.js'
import type { ReportIssuanceRepository } from '../../repositories/prisma/Iprisma/report-issuance-repository.js'
import type { ReportsRepository } from '../../repositories/prisma/Iprisma/reports-repository.js'
import type { AuthService } from '../auth/auth-service.js'
import { requireLaboratoryAdmin, requireRecord, type Scope } from '../laboratory/scope.js'
import { reportDTO, verifiedFile } from './report-dto.js'

export class StartRectificationUseCase {
  constructor(
    private auth: AuthService,
    private reports: Pick<ReportsRepository, 'find'>,
    private repository: Pick<ReportIssuanceRepository, 'series' | 'createRectification'>,
    private enabled: boolean,
  ) {}

  async execute(scope: Scope, id: string, reason: string) {
    requireLaboratoryAdmin(scope)
    const laboratoryId = await this.auth.tenant(scope.actor, scope.laboratoryId)
    const report = requireRecord(await this.reports.find(laboratoryId, id))
    if (!this.enabled) throw new AppError(403, 'RECTIFICATION_DISABLED')
    if (!report.publicCode || !verifiedFile(report))
      throw new AppError(409, 'RECTIFICATION_REQUIRES_ISSUED_REPORT')
    const rows = await this.repository.series(laboratoryId, report.rectificationRootId ?? report.id)
    const root = requireRecord(rows[0] ?? null)
    if (rows.at(-1)?.id !== id) throw new AppError(409, 'RECTIFICATION_ALREADY_EXISTS')
    const actor = { id: scope.actor.user.id, name: scope.actor.user.name }
    const next = await this.repository.createRectification(
      report,
      root.identification,
      reason,
      actor,
    )
    return reportDTO({ ...next, versions: [] })
  }
}
