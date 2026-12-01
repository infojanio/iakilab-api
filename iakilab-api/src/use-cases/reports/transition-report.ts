import type {
  DraftTransition,
  ReportDraftsRepository,
} from '../../repositories/prisma/Iprisma/report-drafts-repository.js'
import { requireRecord } from '../laboratory/scope.js'
import { AppError } from '../../domain.js'
import type { ReportsRepository } from '../../repositories/prisma/Iprisma/reports-repository.js'

export async function requireReportRevision(
  reports: Pick<ReportsRepository, 'find'>,
  laboratoryId: string,
  id: string,
  revision: number,
  stage: DraftTransition['from'],
) {
  const report = requireRecord(await reports.find(laboratoryId, id))
  if (report.stage !== stage || report.revision !== revision)
    throw new AppError(409, 'REPORT_REVISION_OR_STAGE_CONFLICT')
  return report
}

export async function applyReportTransition(
  repository: Pick<ReportDraftsRepository, 'transition'>,
  laboratoryId: string,
  id: string,
  change: DraftTransition,
) {
  const changed = await repository.transition(laboratoryId, id, change)
  if (!changed) throw new AppError(409, 'REPORT_REVISION_OR_STAGE_CONFLICT')
  return changed
}
