import {packageSchema} from '../../use-cases/bench/packages.js'
import { requireCurrentBench } from './current-bench.js'
import { createHash } from 'node:crypto'
import { collectedForServiceOrder } from '../../use-cases/service-orders/service-order-next-step.js'
import { hasCurrentSoilAnalysis, requireCurrentSoilAnalysis } from './current-soil-analysis.js'
import { AppError } from '../../domain.js'
import { approvedCalculation } from '../../use-cases/reports/approved-calculation.js'
import { orderDraftSource, reportSampleKind } from '../../use-cases/reports/order-draft-source.js'
import { Prisma, type PrismaClient } from '@prisma/client'
import type {
  PdfTemplateKey,
  PdfTemplateRepository,
  ReportDraftsRepository,
  DraftData,
  OriginalPdf,
  DraftTransition,
} from './Iprisma/report-drafts-repository.js'

export class PrismaReportDraftsRepository implements ReportDraftsRepository, PdfTemplateRepository {
  constructor(private db: PrismaClient, private soilPilot?: string) {}

  async getPdfTemplate(key: PdfTemplateKey) {
    const template = await this.db.reportPdfTemplate.findUnique({
      where: { laboratoryId_userId_kind: key },
      select: { fields: true },
    })
    return template?.fields ?? null
  }

  async savePdfTemplate(key: PdfTemplateKey, fields: Prisma.InputJsonObject) {
    await this.db.reportPdfTemplate.upsert({
      where: { laboratoryId_userId_kind: key },
      create: { ...key, fields },
      update: { fields },
    })
  }

  async removePdfTemplate(key: PdfTemplateKey) {
    await this.db.reportPdfTemplate.deleteMany({ where: key })
  }

  createDraft(laboratoryId: string, actorId: string, data: DraftData, original?: OriginalPdf) {
    return this.db.$transaction(async (db) => {
      await checkSheet(db,laboratoryId,data.kind,data.draftData)
      const source = orderDraftSource(data.draftData)
      const draftData = source && data.kind === 'SOIL' && laboratoryId === this.soilPilot
        ? { ...data.draftData, orderSource: { ...source, soilAnalysisRequired: true } }
        : data.draftData
      let id: string | undefined
      if (source) {
        const bytes = createHash('sha256').update(JSON.stringify([laboratoryId, actorId, source.requestId])).digest().subarray(0,16)
        bytes[6] = (bytes[6] & 0x0f) | 0x80
        bytes[8] = (bytes[8] & 0x3f) | 0x80
        id = bytes.toString('hex').replace(/^(........)(....)(....)(....)(............)$/, '$1-$2-$3-$4-$5')
        await db.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${id}, 0))`
        const existing = await db.report.findUnique({ where: { laboratoryId_id: { laboratoryId, id } } })
        if (existing) {
          const previous = orderDraftSource(existing.draftData)
          if (existing.kind !== data.kind || previous?.orderId !== source.orderId || Boolean(previous?.calculations) !== Boolean(source.calculations) ||
            JSON.stringify(previous.sampleIds) !== JSON.stringify(source.sampleIds))
            throw new AppError(409, 'REPORT_SOURCE_CONFLICT')
          return existing
        }
        await this.validateSamples(db, laboratoryId, data.kind, source, draftData)
      }
      const report = await db.report.create({
        data: {
          ...data, draftData,
          ...(source && { id, serviceOrderId: source.orderId }),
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

  private async validateSamples(
    db: Prisma.TransactionClient,
    laboratoryId: string,
    kind: string,
    source: NonNullable<ReturnType<typeof orderDraftSource>>,
    draft: Prisma.InputJsonValue | Prisma.JsonValue,
    requireResults = false,
  ) {
    if (kind === 'WATER' && source.sampleIds.length !== 1) throw new AppError(422, 'REPORT_SOURCE_MATRIX')
    const order = await db.serviceOrder.findUnique({
      where: { laboratoryId_id: { laboratoryId, id: source.orderId } },
      select: { id: true, operationalClosedAt: true },
    })
    if (!order) throw new AppError(404, 'RECORD_NOT_FOUND')

    // Serialize checks with detach, archive and analysis updates on the same samples.
    await db.$queryRaw`SELECT id FROM "Sample" WHERE "laboratoryId"=${laboratoryId}::uuid
      AND id=ANY(${source.sampleIds}::uuid[]) ORDER BY id FOR UPDATE`
    const samples = await db.sample.findMany({
      where: { laboratoryId, serviceOrderId: order.id, id: { in: source.sampleIds },
        active: true, collectedAt: { not: null },
        inspectionDecision: { in: ['ACCEPTED', 'ACCEPTED_WITH_RESERVATION'] } },
      select: { id: true, type: true, analysisResult: true, collectedAt: true, collectionStops: { select: { outcome: true } } },
    })
    if (samples.length !== source.sampleIds.length || samples.some(sample => !collectedForServiceOrder(sample))) throw new AppError(422, 'REPORT_SOURCE_SAMPLES')
    if (samples.some(sample => reportSampleKind(sample.type) !== kind)) throw new AppError(422, 'REPORT_SOURCE_MATRIX')
    const benchReady=await requireCurrentBench(db,laboratoryId,kind,draft,requireResults)
    if (source.assays && !order.operationalClosedAt) throw new AppError(422,'REPORT_CALCULATION_REQUIRED')
    if (source.calculations || (requireResults && !source.sampleIds.every(id=>benchReady.has(id))))
      await requireCurrentSoilAnalysis(db, laboratoryId, kind, draft)
    if (source.calculations) {
      await this.validateCalculations(db, laboratoryId, kind, source, draft, Boolean(order.operationalClosedAt))
    }
    if (requireResults && samples.some(sample => !sample.analysisResult?.trim() && !source.calculations?.[sample.id] && !benchReady.has(sample.id)))
      throw new AppError(422, 'REPORT_SOURCE_PENDING')
    if (Object.keys(source.bench).length !== samples.length ||
      samples.some(sample => source.bench[sample.id] !== (sample.analysisResult ?? '')))
      throw new AppError(422, 'REPORT_SOURCE_REFRESH')
  }

  private async validateCalculations(
    db: Prisma.TransactionClient, laboratoryId: string, kind: string,
    source: NonNullable<ReturnType<typeof orderDraftSource>>, draft: Prisma.InputJsonValue | Prisma.JsonValue, closed: boolean,
  ) {
    const versions = source.calculations ?? {}
    if (!closed || Object.keys(versions).length !== source.sampleIds.length ||
      source.sampleIds.some(id => !Object.hasOwn(versions, id))) throw new AppError(422, 'REPORT_CALCULATION_REQUIRED')
    const sheets = await db.soilAnalysis.findMany({
      where: { laboratoryId, stage: 'APPROVED', kind: kind === 'SOIL' ? 'SOIL' : 'PIGMENTS',
        OR: source.sampleIds.map(sampleId => ({ sampleId, version: versions[sampleId] })) },
    })
    const snapshot = draft as {
      waterResults?: { id: string; parameter: string; unit: string; method: string; group: string; result: string }[]
      soilParameters?: { id: string; parameter: string; unit: string; method: string; group: string }[]
      soilSamples?: { id: string; results: Record<string, string> }[]
    }
    const officialIds = new Set<string>()
    for (const sampleId of source.sampleIds) {
      const calculation = approvedCalculation(sheets.find(sheet => sheet.sampleId === sampleId))
      if (!calculation) throw new AppError(422, 'REPORT_CALCULATION_REQUIRED')
      const soil = kind === 'SOIL'
      const rows = soil ? snapshot.soilParameters : snapshot.waterResults
      const values = soil
        ? snapshot.soilSamples?.find(sample => sample.id === sampleId)?.results
        : Object.fromEntries(snapshot.waterResults?.map(row => [row.id, row.result]) ?? [])
      const allowed = new Set(calculation.rows.map(row => row.id))
      for (const id of allowed) officialIds.add(id)
      if (!values || Object.keys(values).some(id => id.startsWith('os-calculo-') && !allowed.has(id)))
        throw new AppError(422, 'REPORT_CALCULATION_REFRESH')
      for (const expected of calculation.rows) {
        const matching = rows?.filter(row => row.id === expected.id) ?? []
        const [row] = matching
        if (matching.length !== 1 || row.parameter !== expected.parameter || row.unit !== expected.unit ||
          row.method !== calculation.method || row.group !== (soil ? 'SOIL' : 'PHYSICOCHEMICAL') ||
          values[expected.id] !== expected.result) throw new AppError(422, 'REPORT_CALCULATION_REFRESH')
      }
    }
    const parameters = kind === 'SOIL' ? snapshot.soilParameters : snapshot.waterResults
    if (parameters?.some(row => row.id.startsWith('os-calculo-') && !officialIds.has(row.id)))
      throw new AppError(422, 'REPORT_CALCULATION_REFRESH')
  }

  async transition(laboratoryId: string, id: string, change: DraftTransition) {
    return this.db.$transaction(async (db) => {
      if (change.draft || change.action === 'SUBMITTED' || change.action === 'VALIDATED' || change.from === 'VALIDATED') {
        const current = await db.report.findUnique({ where: { laboratoryId_id: { laboratoryId, id } } })
        const source = orderDraftSource(current?.draftData)
        if(change.draft&&current)await checkSheet(db,laboratoryId,current.kind,change.draft.draftData)
        const next = orderDraftSource(change.draft?.draftData)
        if (change.draft && (source || next)) {
          if (!source || !next || source.orderId !== next.orderId || source.requestId !== next.requestId ||
            Boolean(source.soilAnalysisRequired) !== Boolean(next.soilAnalysisRequired) ||
            (source.calculations && !next.calculations) || (source.assays && !next.assays) ||
            (current?.kind !== 'SOIL' && Boolean(source.calculations) !== Boolean(next.calculations)) ||
            JSON.stringify(source.sampleIds) !== JSON.stringify(next.sampleIds))
            throw new AppError(409, 'REPORT_SOURCE_CONFLICT')
        }
        if (source && current && current.revision === change.revision && current.stage === change.from) {
          if (current.serviceOrderId !== source.orderId) throw new AppError(409, 'REPORT_SOURCE_CONFLICT')
          if (change.from === 'VALIDATED') {
            if (current.issuanceAttempt) return null
            let benchChanged=false
            try { await requireCurrentBench(db,laboratoryId,current.kind,current.draftData,true) }
            catch(error) {
              if (!(error instanceof AppError) || error.code!=='REPORT_BENCH_CHANGED') throw error
              benchChanged=true
            }
            if (!benchChanged && (current.kind!=='SOIL' || !source.calculations ||
              await hasCurrentSoilAnalysis(db,laboratoryId,source))) return null
          } else if (change.action === 'VALIDATED') {
            const ready=await requireCurrentBench(db,laboratoryId,current.kind,current.draftData,true)
            if (source.calculations || !source.sampleIds.every(id=>ready.has(id)))
              await requireCurrentSoilAnalysis(db,laboratoryId,current.kind,current.draftData)
          } else {
            await this.validateSamples(db, laboratoryId, current.kind, next ?? source, change.draft?.draftData ?? current.draftData, change.action === 'SUBMITTED')
          }
        }
      }
      const updated = await db.report.updateMany({
        where: { id, laboratoryId, stage: change.from, revision: change.revision,
          ...(change.from === 'VALIDATED' && { issuanceAttempt: null }) },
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
          reason: change.reason,
          revision: report.revision,
        },
      })
      return report
    })
  }
}

async function checkSheet(db:Prisma.TransactionClient,laboratoryId:string,kind:string,data:unknown) {
  const draft=data as {sheet?:{id:string;name:string;version:number};orderSource?:unknown}
  const sheet=draft?.sheet
  if(!sheet)return
  const stored=await db.benchPackage.findFirst({where:{laboratoryId,id:sheet.id,version:sheet.version}})
  const definition=stored&&packageSchema.parse(stored.definition)
  if(!definition||definition.matrix!==kind||definition.name!==sheet.name)
    throw new AppError(409,'REPORT_SOURCE_CONFLICT')
  if(draft.orderSource){
    const source=orderDraftSource(data)
    const ids=Object.keys(source?.assays??{})
    if(!ids.length||await db.benchAssay.count({where:{laboratoryId,packageId:sheet.id,id:{in:ids}}})!==ids.length)
      throw new AppError(409,'REPORT_SOURCE_CONFLICT')
  }
}
