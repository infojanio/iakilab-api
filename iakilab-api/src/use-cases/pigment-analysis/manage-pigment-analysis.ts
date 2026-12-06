import { AppError } from '../../domain.js'
import { renderReportPreview } from '../../lib/render-report-pdf.js'
import type { PigmentAnalysisRepository } from '../../repositories/prisma/Iprisma/pigment-analysis-repository.js'
import type { SoilChange, SoilRevision } from '../../repositories/prisma/Iprisma/soil-analysis-repository.js'
import type { AuthService } from '../auth/auth-service.js'
import { requireLaboratoryAdmin, requireRecord, type Scope } from '../laboratory/scope.js'
import { reportSampleKind } from '../reports/order-draft-source.js'
import type { GetLaboratoryProfileUseCase } from '../users/get-laboratory-profile.js'
import { calculatePigments, pigmentEntries, type PigmentCalculation, type PigmentEntries } from './calculate.js'

type PigmentChange = Exclude<SoilChange<PigmentCalculation>, { action: 'save' }>
type BatchRow = { sampleId: string; entries: unknown; expected: SoilRevision | null }
export type PigmentOperation =
  | { action: 'get' } | { action: 'order' }
  | { action: 'preview'; entries: PigmentEntries; mode?: 'spreadsheet' | 'operational' }
  | { action: 'pdf'; version: number }
  | { action: 'save'; entries: PigmentEntries; expected: SoilRevision | null }
  | { action: 'batch'; rows: BatchRow[] }
  | PigmentChange

export class ManagePigmentAnalysisUseCase {
  constructor(
    private auth: AuthService,
    private repository: PigmentAnalysisRepository,
    private profile: GetLaboratoryProfileUseCase,
    private pilotLaboratoryId?: string,
  ) {}

  async execute(scope: Scope, id: string, operation: PigmentOperation) {
    const lab = await this.auth.tenant(scope.actor, scope.laboratoryId)
    if (lab !== this.pilotLaboratoryId) {
      if (operation.action === 'get' || operation.action === 'order') return { enabled: false }
      throw new AppError(404, 'RECORD_NOT_FOUND')
    }
    if (operation.action === 'order' || operation.action === 'batch') {
      const samples = requireRecord(await this.repository.order(lab, id))
      if (operation.action === 'order') {
        return { enabled: true, samples: await Promise.all(samples.map(async sample => ({
          ...sample, sheet: await this.repository.latest(lab, sample.id),
        }))) }
      }
      const linked = new Set(samples.map(sample => sample.id))
      const counts = new Map<string, number>()
      for (const row of operation.rows) counts.set(row.sampleId, (counts.get(row.sampleId) ?? 0) + 1)
      const results = []
      for (const row of operation.rows) {
        const { sampleId } = row
        const entries = pigmentEntries.safeParse(row.entries)
        const code = (counts.get(sampleId) ?? 0) > 1 ? 'PIGMENT_DUPLICATE_SAMPLE'
          : !linked.has(sampleId) ? 'RECORD_NOT_FOUND' : !entries.success ? 'PIGMENT_INVALID_ENTRIES' : undefined
        if (code || !entries.success) {
          results.push({ sampleId, saved: false, code })
          continue
        }
        try {
          const sheet = await this.repository.change(lab, sampleId, scope.actor.user.id, {
            action: 'save', expected: row.expected, calculation: calculatePigments(entries.data),
          }, id)
          results.push({ sampleId, saved: true, sheet })
        } catch (error) {
          results.push({ sampleId, saved: false, code: error instanceof AppError ? error.code : 'PIGMENT_SAVE_FAILED' })
        }
      }
      return { results }
    }
    const sample = requireRecord(await this.repository.sample(lab, id))
    if (reportSampleKind(sample.type) !== 'WATER') {
      if (operation.action === 'get') return { enabled: false }
      throw new AppError(404, 'RECORD_NOT_FOUND')
    }
    if (operation.action === 'get') {
      const [current, approved] = await Promise.all([this.repository.latest(lab, id), this.repository.latest(lab, id, true)])
      return { enabled: true, current, approvedVersion: approved?.version, canReview: scope.actor.role !== 'ANALISTA' }
    }
    if (operation.action === 'preview') return calculatePigments(operation.entries, operation.mode)
    if (operation.action === 'pdf') {
      const approved = requireRecord(await this.repository.latest(lab, id, true, operation.version))
      const laboratory = requireRecord(await this.profile.execute(scope.actor, lab))
      const calculation = approved.calculation as unknown as PigmentCalculation & {
        sampleSnapshot: { identification: string; type: string; origin: string; collectedAt: string | null; orderNumber: string | null }
      }
      const snapshot = calculation.sampleSnapshot
      return renderReportPreview({
        kind: 'WATER',
        identification: snapshot.identification + ' · Clorofila e feofitina · ficha v' + approved.version,
        draftData: {
          sampleCode: snapshot.identification, sampleType: snapshot.type, orderReference: snapshot.orderNumber,
          sampleOrigin: snapshot.origin, collectionDate: snapshot.collectedAt,
          waterResults: [
            { parameter: 'Clorofila a', result: calculation.chlorophyll.display, unit: calculation.chlorophyll.unit, method: calculation.method.version, group: 'PHYSICOCHEMICAL' },
            { parameter: 'Feofitina a', result: calculation.pheophytin.display, unit: calculation.pheophytin.unit, method: calculation.method.version, group: 'PHYSICOCHEMICAL' },
          ],
        },
      }, laboratory.name)
    }
    if (operation.action === 'approve' || operation.action === 'return') requireLaboratoryAdmin(scope)
    if (operation.action === 'save') {
      return this.repository.change(lab, id, scope.actor.user.id, {
        action: 'save', expected: operation.expected, calculation: calculatePigments(operation.entries),
      })
    }
    return this.repository.change(lab, id, scope.actor.user.id, operation)
  }
}
