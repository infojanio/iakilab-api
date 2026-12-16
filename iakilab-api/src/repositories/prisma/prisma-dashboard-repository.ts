import { sampleMatrices } from '../../use-cases/dashboard/sample-matrices.js'
import { reportSampleKind } from '../../use-cases/reports/order-draft-source.js'
import { Prisma, type PrismaClient, type ReportStage } from '@prisma/client'
import type { DashboardOverview, DashboardRepository } from './Iprisma/dashboard-repository.js'

const timeZone = 'America/Sao_Paulo'
const localNow = Prisma.sql`CURRENT_TIMESTAMP AT TIME ZONE ${timeZone}`
const monthStart = Prisma.sql`date_trunc('month', ${localNow})`

export class PrismaDashboardRepository implements DashboardRepository {
  constructor(private db: PrismaClient) {}

  async metrics(laboratoryId: string) {
    const lab = Prisma.sql`${laboratoryId}::uuid`
    const [groups, clients, samples, reception, analysis, recollections, [calendar], issuance, matrices, activity, sheets, [publication]] =
      await this.db.$transaction([
        this.db.$queryRaw<{ stage: ReportStage; count: bigint }[]>`
          SELECT stage, COUNT(*) AS count FROM "Report" WHERE "laboratoryId" = ${lab} GROUP BY stage ORDER BY stage`,
        this.db.client.count({ where: { laboratoryId, active: true } }),
        this.db.sample.count({ where: { laboratoryId, active: true, collectedAt: { not: null } } }),
        this.db.sample.count({ where: { laboratoryId, active: true, collectedAt: { not: null }, inspectionDecision: null } }),
        this.db.sample.count({ where: {
          laboratoryId, active: true, inspectionDecision: { in: ['ACCEPTED', 'ACCEPTED_WITH_RESERVATION'] },
          analysisStartedAt: { not: null }, analysisResult: null,
        } }),
        this.db.sample.count({ where: {
          laboratoryId, active: true, inspectionDecision: 'REJECTED', recollectionResolvedAt: null,
        } }),
        this.db.$queryRaw<{ today: string; month: string; collectionsToday: number }[]>`
          SELECT to_char(${localNow}, 'YYYY-MM-DD') AS today, to_char(${localNow}, 'YYYY-MM') AS month,
            (SELECT COUNT(*)::int FROM "CollectionRoute" WHERE "laboratoryId" = ${lab}
             AND "plannedDate" = (${localNow})::date) AS "collectionsToday"`,
        this.db.$queryRaw<DashboardOverview['issuance']>`
          WITH periods AS (
            SELECT generate_series(${monthStart} - interval '5 months', ${monthStart}, interval '1 month') AS start
          ), issued AS (
            SELECT date_trunc('month', "issuedAt" AT TIME ZONE 'UTC' AT TIME ZONE ${timeZone}) AS start, COUNT(*)::int AS count
            FROM "ReportVersion"
            WHERE "laboratoryId" = ${lab}
              AND "issuedAt" >= (((${monthStart} - interval '5 months') AT TIME ZONE ${timeZone}) AT TIME ZONE 'UTC')
              AND "issuedAt" < (((${monthStart} + interval '1 month') AT TIME ZONE ${timeZone}) AT TIME ZONE 'UTC')
            GROUP BY 1
          )
          SELECT to_char(periods.start, 'YYYY-MM') AS month, COALESCE(issued.count, 0) AS count
          FROM periods LEFT JOIN issued USING (start) ORDER BY periods.start`,
        this.db.$queryRaw<{ name: string; count: number }[]>`
          SELECT COALESCE(NULLIF(btrim(type), ''), 'Sem classificação') AS name, COUNT(*)::int AS count
          FROM "Sample"
          WHERE "laboratoryId" = ${lab}
            AND "receivedAt" >= ((${monthStart} AT TIME ZONE ${timeZone}) AT TIME ZONE 'UTC')
            AND "receivedAt" < (((${monthStart} + interval '1 month') AT TIME ZONE ${timeZone}) AT TIME ZONE 'UTC')
          GROUP BY 1 ORDER BY count DESC, name`,
        this.db.$queryRaw<(Omit<DashboardOverview['activity'][number], 'at'> & { at: Date })[]>`
          SELECT * FROM (
            SELECT s.id::text AS id, 'RECEIVED' AS kind, s.id::text AS "recordId",
              s.identification AS label, s."receivedAt" AS at
            FROM "Sample" s WHERE s."laboratoryId" = ${lab} AND s.active AND s."receivedAt" IS NOT NULL
            UNION ALL
            SELECT r.id::text, 'COLLECTION_COMPLETED', r.id::text, COALESCE(r.name, 'Rota de coleta'), r."completedAt"
            FROM "CollectionRoute" r WHERE r."laboratoryId" = ${lab} AND r."completedAt" IS NOT NULL
            UNION ALL
            SELECT st.id::text, 'RECOLLECTION_OPENED', st."routeId"::text, st.location,
              (st."recollectionRecord"->>'recordedAt')::timestamptz AT TIME ZONE 'UTC'
            FROM "CollectionStop" st
            WHERE st."laboratoryId" = ${lab} AND st."recollectionRecord"->>'recordedAt' IS NOT NULL
            UNION ALL
            SELECT v.id::text, 'ISSUED', r.id::text, r.identification, v."issuedAt"
            FROM "ReportVersion" v JOIN "Report" r ON r."laboratoryId" = v."laboratoryId" AND r.id = v."reportId"
            WHERE v."laboratoryId" = ${lab} AND v."issuedAt" IS NOT NULL
          ) events ORDER BY at DESC, kind, id LIMIT 6`,
        this.db.$queryRaw<(DashboardOverview['bench'] & { type: string })[]>`
          SELECT s.type,
            COUNT(*) FILTER (WHERE a.id IS NULL)::int AS unassigned,
            COUNT(*) FILTER (WHERE a.id IS NOT NULL AND (r.stage IS NULL OR r.stage IN ('DRAFT','RETURNED')))::int AS fill,
            COUNT(*) FILTER (WHERE r.stage = 'IN_REVIEW')::int AS review
          FROM "Sample" s
          LEFT JOIN "BenchAssay" a ON a."laboratoryId" = s."laboratoryId" AND a."sampleId" = s.id
          LEFT JOIN "BenchRecord" r ON r."laboratoryId" = a."laboratoryId"
            AND r."assayId" = a.id AND r.revision = a.revision
          WHERE s."laboratoryId" = ${lab} AND s.active AND s."serviceOrderId" IS NOT NULL
            AND s."inspectionDecision" IN ('ACCEPTED','ACCEPTED_WITH_RESERVATION')
          GROUP BY s.type`,
        this.db.$queryRaw<DashboardOverview['publication'][]>`
          SELECT COUNT(*) FILTER (WHERE "issuanceAttempt" IS NULL AND "issuanceFailedAt" IS NULL)::int AS ready,
                 COUNT(*) FILTER (WHERE "issuanceAttempt" IS NOT NULL)::int AS processing,
                 COUNT(*) FILTER (WHERE "issuanceAttempt" IS NULL AND "issuanceFailedAt" IS NOT NULL)::int AS failed
          FROM "Report" WHERE "laboratoryId" = ${lab} AND stage = 'VALIDATED'`,
      ], { isolationLevel: 'RepeatableRead' })
    const byStage = groups.map((group) => ({ stage: group.stage, count: Number(group.count) }))
    return {
      total: byStage.reduce((sum, row) => sum + row.count, 0), clients, samples, byStage,
      overview: {
        timeZone, ...calendar, reception, analysis, recollections, issuance, matrices: sampleMatrices(matrices), publication,
        bench: sheets.reduce((counts, row) => {
          if (reportSampleKind(row.type)) {
            counts.unassigned += row.unassigned
            counts.fill += row.fill
            counts.review += row.review
          }
          return counts
        }, { unassigned: 0, fill: 0, review: 0 }),
        activity: activity.map(event => ({ ...event, at: event.at.toISOString() })),
      },
    }
  }
}
