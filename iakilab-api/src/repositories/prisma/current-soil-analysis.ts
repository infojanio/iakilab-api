import type { Prisma } from '@prisma/client'
import { AppError } from '../../domain.js'
import { orderDraftSource } from '../../use-cases/reports/order-draft-source.js'

type SoilSource = NonNullable<ReturnType<typeof orderDraftSource>>

// Use the same sample lock as soil-sheet writes, so publication cannot race a new revision.
export async function hasCurrentSoilAnalysis(db: Prisma.TransactionClient, laboratoryId: string, source: SoilSource) {
  const { sampleIds, calculations } = source
  if (!calculations || sampleIds.some(id => !Object.hasOwn(calculations, id))) return false
  await db.$queryRaw`SELECT id FROM "Sample" WHERE "laboratoryId"=${laboratoryId}::uuid
    AND id=ANY(${sampleIds}::uuid[]) ORDER BY id FOR UPDATE`
  const rows = await db.soilAnalysis.findMany({
    where: { laboratoryId, sampleId: { in: sampleIds }, kind: 'SOIL',
      sample: { active: true, serviceOrderId: source.orderId, inspectionDecision: { in: ['ACCEPTED', 'ACCEPTED_WITH_RESERVATION'] } } },
    orderBy: [{ sampleId: 'asc' }, { version: 'desc' }], distinct: ['sampleId'],
    select: { sampleId: true, stage: true, version: true },
  })
  return rows.length === sampleIds.length &&
    rows.every(row => row.stage === 'APPROVED' && row.version === calculations[row.sampleId])
}

export async function requireCurrentSoilAnalysis(db: Prisma.TransactionClient, laboratoryId: string, kind: string, draft: unknown) {
  if (kind !== 'SOIL') return
  const source = orderDraftSource(draft)
  if (!source || (!source.soilAnalysisRequired && !source.calculations)) return
  if (!source.calculations) throw new AppError(422, 'REPORT_SOIL_APPROVAL_REQUIRED')
  if (!await hasCurrentSoilAnalysis(db, laboratoryId, source)) throw new AppError(409, 'REPORT_SOIL_ANALYSIS_CHANGED')
}
