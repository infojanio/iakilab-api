import { Prisma, type PrismaClient } from '@prisma/client'
import type {
  ReportDraftsRepository,
  DraftData,
  OriginalPdf,
  DraftTransition,
} from './Iprisma/report-drafts-repository.js'

export class PrismaReportDraftsRepository implements ReportDraftsRepository {
  constructor(private db: PrismaClient) {}

  createDraft(laboratoryId: string, actorId: string, data: DraftData, original?: OriginalPdf) {
    return this.db.$transaction(async (db) => {
      const report = await db.report.create({
        data: {
          ...data,
          laboratoryId,
          events: { create: { actorId, revision: 1, action: 'CREATED' } },
        },
      })
      if (original) await this.saveOriginalVersion(db, report, 1, original)
      return report
    })
  }

  private async saveOriginalVersion(
    db: Prisma.TransactionClient,
    report: { id: string; laboratoryId: string; draftData: Prisma.JsonValue },
    number: number,
    original: OriginalPdf,
  ) {
    const { id: reportId, laboratoryId, draftData } = report
    const version = await db.reportVersion.create({
      data: { laboratoryId, reportId, number, snapshot: draftData ?? Prisma.JsonNull },
    })
    await db.reportFile.create({
      data: { ...original, laboratoryId, versionId: version.id, kind: 'ORIGINAL' },
    })
  }

  async transition(laboratoryId: string, id: string, change: DraftTransition) {
    return this.db.$transaction(async (db) => {
      const updated = await db.report.updateMany({
        where: { id, laboratoryId, stage: change.from, revision: change.revision },
        data: { ...change.draft, stage: change.to, revision: { increment: 1 } },
      })
      if (updated.count === 0) return null
      const report = await db.report.findUniqueOrThrow({
        where: { laboratoryId_id: { laboratoryId, id } },
      })
      if (change.original) {
        const previous = await db.reportVersion.findFirst({
          where: { laboratoryId, reportId: id },
          orderBy: { number: 'desc' },
        })
        await this.saveOriginalVersion(db, report, (previous?.number ?? 0) + 1, change.original)
      }
      await db.reportEvent.create({
        data: {
          laboratoryId,
          reportId: id,
          actorId: change.actorId,
          action: change.action,
          revision: report.revision,
        },
      })
      return report
    })
  }
}
