import { Prisma, type PrismaClient, type SampleAnalysisKind } from '@prisma/client'
import type { AnalysisWorklistQuery, AnalysisWorklistRepository, AnalysisWorklistRow } from './Iprisma/analysis-worklist-repository.js'
import { reportSampleKind } from '../../use-cases/reports/order-draft-source.js'

const pageSize = 25

export class PrismaAnalysisWorklistRepository implements AnalysisWorklistRepository {
  constructor(private db: PrismaClient) {}

  async list(laboratoryId: string, kind: SampleAnalysisKind, query: AnalysisWorklistQuery) {
    const matrix = kind === 'SOIL' ? 'SOIL' : 'WATER'
    const types = await this.db.sample.groupBy({
      by: ['type'], where: { laboratoryId, active: true, collectedAt: { not: null } },
    })
    const eligible = types.map(({ type }) => type).filter(type => reportSampleKind(type) === matrix)
    if (!eligible.length) return { rows: [], hasNext: false }

    const search = query.search ? Prisma.sql`AND (
      strpos(lower(s.identification), lower(${query.search})) > 0 OR
      strpos(lower(o.number), lower(${query.search})) > 0
    )` : Prisma.empty
    const stage = query.stage === 'UNSTARTED' ? Prisma.sql`AND latest.stage IS NULL`
      : query.stage ? Prisma.sql`AND latest.stage::text = ${query.stage}` : Prisma.empty
    const sample = query.sampleId ? Prisma.sql`AND s.id = ${query.sampleId}::uuid` : Prisma.empty

    const rows = await this.db.$queryRaw<AnalysisWorklistRow[]>`
      SELECT s.id, s.identification, s."collectedAt", s."collectionPoint", s.origin,
             o.number AS "orderNumber", latest.stage::text AS stage
      FROM "Sample" s
      LEFT JOIN "ServiceOrder" o ON o."laboratoryId" = s."laboratoryId" AND o.id = s."serviceOrderId"
      LEFT JOIN LATERAL (
        SELECT a.stage FROM "SoilAnalysis" a
        WHERE a."laboratoryId" = s."laboratoryId" AND a."sampleId" = s.id
          AND a.kind = ${kind}::"SampleAnalysisKind"
        ORDER BY a.version DESC LIMIT 1
      ) latest ON true
      WHERE s."laboratoryId" = ${laboratoryId}::uuid AND s.active AND s."collectedAt" IS NOT NULL
        AND s.type IN (${Prisma.join(eligible)})
        ${sample} ${search} ${stage}
      ORDER BY s."collectedAt" DESC, s.id DESC
      LIMIT ${pageSize + 1} OFFSET ${(query.page - 1) * pageSize}
    `
    return { rows: rows.slice(0, pageSize), hasNext: rows.length > pageSize }
  }
}
