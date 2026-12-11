import { Prisma, type PrismaClient, type SampleAnalysisKind } from '@prisma/client'
import { AppError } from '../../domain.js'
import { reportSampleKind } from '../../use-cases/reports/order-draft-source.js'
import type { PigmentCalculation } from '../../use-cases/pigment-analysis/calculate.js'
import type { SoilCalculation } from '../../use-cases/soil-analysis/calculate.js'
import type { SoilAnalysisRepository, SoilChange, SoilReviewEvent } from './Iprisma/soil-analysis-repository.js'

export class PrismaSoilAnalysisRepository implements SoilAnalysisRepository<SoilCalculation | PigmentCalculation> {
  constructor(private prisma: PrismaClient, private kind: SampleAnalysisKind = 'SOIL') {}

  sample(laboratoryId: string, id: string, orderId?: string) {
    return this.prisma.sample.findFirst({
      where: { laboratoryId, id, active: true, collectedAt: { not: null }, serviceOrderId: orderId },
      select: { type: true, identification: true, inspectionDecision: true },
    })
  }

  latest(laboratoryId: string, sampleId: string, approved = false, version?: number) {
    return this.prisma.soilAnalysis.findFirst({
      where: { laboratoryId, sampleId, kind: this.kind, version, ...(approved && { stage: 'APPROVED' }) },
      orderBy: { version: 'desc' },
    })
  }

  async history(laboratoryId: string, sampleId: string) {
    const versions = await this.prisma.soilAnalysis.findMany({
      where: { laboratoryId, sampleId, kind: this.kind },
      select: { version: true, stage: true, reviewHistory: true, revision: true, submittedAt: true,
        submittedBy: true, reviewedAt: true, reviewedBy: true, reviewNote: true },
      orderBy: { version: 'desc' },
    })
    const history = versions.map(({ version, stage, reviewHistory, ...row }) => {
      const events = Array.isArray(reviewHistory) ? reviewHistory as unknown as SoilReviewEvent[] : []
      if (!events.length && row.submittedAt && row.submittedBy) events.push({
        action: 'submit', actorId: row.submittedBy, occurredAt: row.submittedAt.toISOString(), revision: row.revision,
      })
      if (!Array.isArray(reviewHistory) && row.reviewedAt && row.reviewedBy) events.push({
        action: row.reviewNote ? 'return' : 'approve', actorId: row.reviewedBy, occurredAt: row.reviewedAt.toISOString(),
        revision: row.revision, ...(row.reviewNote && { note: row.reviewNote }),
      })
      return { version, stage, events }
    })
    const authors = await this.prisma.user.findMany({
      where: { id: { in: [...new Set(history.flatMap(row => row.events.map(event => event.actorId)))] },
        memberships: { some: { laboratoryId } } },
      select: { id: true, name: true },
    })
    const names = new Map(authors.map(row => [row.id, row.name]))
    return history.map(row => ({ ...row, events: row.events.map(event => ({ ...event, author: names.get(event.actorId) })) }))
  }

  async order(laboratoryId: string, id: string) {
    const order = await this.prisma.serviceOrder.findFirst({
      where: { laboratoryId, id },
      select: { samples: {
        where: { active: true, collectedAt: { not: null } },
        select: { id: true, type: true, identification: true, collectedAt: true, collectionPoint: true, origin: true },
        orderBy: [{ identification: 'asc' }, { id: 'asc' }],
      } },
    })
    return order?.samples.filter(sample => reportSampleKind(sample.type) === 'WATER') ?? null
  }

  async change(laboratoryId: string, sampleId: string, actor: string, change: SoilChange<SoilCalculation | PigmentCalculation>, orderId?: string) {
    const prefix = this.kind === 'SOIL' ? 'SOIL' : 'PIGMENT'
    const conflict = () => new AppError(409, prefix + '_REVISION_CONFLICT')
    try {
      return await this.prisma.$transaction(async tx => {
        if (this.kind === 'SOIL') {
          await tx.$queryRaw`SELECT id FROM "Sample" WHERE "laboratoryId"=${laboratoryId}::uuid AND id=${sampleId}::uuid FOR UPDATE`
        }
        const sample = await tx.sample.findFirst({
          where: { laboratoryId, id: sampleId, active: true, collectedAt: { not: null }, serviceOrderId: orderId },
          select: {
            type: true, identification: true, collectedAt: true, collectionPoint: true, origin: true, inspectionDecision: true,
            serviceOrderId: true, serviceOrder: { select: { number: true } },
          },
        })
        if (!sample || reportSampleKind(sample.type) !== (this.kind === 'SOIL' ? 'SOIL' : 'WATER')) throw new AppError(404, 'RECORD_NOT_FOUND')
        if (this.kind === 'SOIL' && sample.inspectionDecision !== 'ACCEPTED' && sample.inspectionDecision !== 'ACCEPTED_WITH_RESERVATION')
          throw new AppError(422, 'SOIL_INSPECTION_REQUIRED')
        const key = { laboratoryId, sampleId, kind: this.kind }
        const current = await tx.soilAnalysis.findFirst({ where: key, orderBy: { version: 'desc' } })
        const expected = change.expected
        if (expected ? current?.version !== expected.version || current.revision !== expected.revision : current) {
          throw conflict()
        }
        const calculation = change.action === 'save' && this.kind === 'PIGMENTS' ? {
          ...change.calculation,
          sampleSnapshot: {
            identification: sample.identification, type: sample.type,
            collectedAt: sample.collectedAt?.toISOString() ?? null, origin: sample.collectionPoint || sample.origin,
            orderId: sample.serviceOrderId, orderNumber: sample.serviceOrder?.number ?? null,
          },
        } : undefined
        const newVersion = change.action === 'save' && (!current || current.stage === 'APPROVED')
        const event: SoilReviewEvent = {
          action: change.action, actorId: actor, occurredAt: new Date().toISOString(),
          revision: newVersion ? 1 : (current?.revision ?? 0) + 1,
          ...(change.action === 'return' && { note: change.note }),
        }
        if (change.action === 'save' && newVersion) {
          return tx.soilAnalysis.create({
            data: { ...key, version: (current?.version ?? 0) + 1, calculation: calculation ?? change.calculation, updatedBy: actor,
              ...(this.kind === 'SOIL' && { reviewHistory: [event] }) },
          })
        }
        if (!current) throw conflict()
        const data: Prisma.SoilAnalysisUpdateInput = { revision: { increment: 1 } }
        if (change.action === 'save' || change.action === 'submit') {
          if (current.stage !== 'DRAFT' && current.stage !== 'RETURNED') throw conflict()
          if (change.action === 'save') {
            data.calculation = calculation ?? change.calculation
            data.updatedBy = actor
          } else {
            const calculation = current.calculation as unknown as { missing: string[]; qualified?: string[] }
            if (calculation.missing.length || calculation.qualified?.length) throw new AppError(422, prefix + '_INPUTS_PENDING')
            Object.assign(data, { stage: 'IN_REVIEW', submittedBy: actor, submittedAt: new Date() })
          }
        } else {
          if (current.stage !== 'IN_REVIEW') throw conflict()
          Object.assign(data, {
            stage: change.action === 'approve' ? 'APPROVED' : 'RETURNED',
            reviewedBy: actor, reviewedAt: new Date(),
            reviewNote: change.action === 'return' ? change.note : null,
          })
        }
        if (this.kind === 'SOIL') {
          const history = Array.isArray(current.reviewHistory) ? current.reviewHistory as Prisma.InputJsonArray : []
          const legacy: SoilReviewEvent[] = []
          if (!Array.isArray(current.reviewHistory) && current.submittedAt && current.submittedBy)
            legacy.push({ action: 'submit', actorId: current.submittedBy, occurredAt: current.submittedAt.toISOString(), revision: current.revision })
          if (!Array.isArray(current.reviewHistory) && current.reviewedAt && current.reviewedBy)
            legacy.push({ action: current.reviewNote ? 'return' : 'approve', actorId: current.reviewedBy,
              occurredAt: current.reviewedAt.toISOString(), revision: current.revision,
              ...(current.reviewNote && { note: current.reviewNote }) })
          data.reviewHistory = [...history, ...legacy, event]
        }
        const updated = await tx.soilAnalysis.updateMany({
          where: { ...key, version: current.version, revision: current.revision, stage: current.stage }, data,
        })
        if (!updated.count) throw conflict()
        return tx.soilAnalysis.findUniqueOrThrow({
          where: { laboratoryId_sampleId_kind_version: { ...key, version: current.version } },
        })
      }, { isolationLevel: 'Serializable' })
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && ['P2002', 'P2034'].includes(error.code)) throw conflict()
      throw error
    }
  }
}
