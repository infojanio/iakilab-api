import { AppError } from '../../domain.js'
import { renderReportPreview } from '../../lib/render-report-pdf.js'
import type { SoilAnalysisRepository, SoilChange } from '../../repositories/prisma/Iprisma/soil-analysis-repository.js'
import type { AuthService } from '../auth/auth-service.js'
import { requireLaboratoryAdmin, requireRecord, type Scope } from '../laboratory/scope.js'
import { reportSampleKind } from '../reports/order-draft-source.js'
import type { GetLaboratoryProfileUseCase } from '../users/get-laboratory-profile.js'
import { calculateSoil, chargeUnit, soilFields, soilMethod, type SoilCalculation, type SoilEntries } from './calculate.js'

export type SoilOperation =
  | { action: 'get' }
  | { action: 'preview'; entries: SoilEntries }
  | { action: 'pdf'; version: number }
  | Exclude<SoilChange, { action: 'save' }>
  | (Omit<Extract<SoilChange, { action: 'save' }>, 'calculation'> & { entries: SoilEntries })

export class ManageSoilAnalysisUseCase {
  constructor(
    private auth: AuthService,
    private repository: SoilAnalysisRepository,
    private profile: GetLaboratoryProfileUseCase,
    private pilotLaboratoryId?: string,
    private massMethodValidated = false,
    private includeSodium = true,
  ) {}

  async execute(scope: Scope, id: string, operation: SoilOperation, orderId?: string) {
    const lab = await this.auth.tenant(scope.actor, scope.laboratoryId)
    const sample = requireRecord(await this.repository.sample(lab, id, orderId))
    if (lab !== this.pilotLaboratoryId || reportSampleKind(sample.type) !== 'SOIL') {
      if (operation.action === 'get') return { enabled: false }
      throw new AppError(404, 'RECORD_NOT_FOUND')
    }
    const canAnalyze = sample.inspectionDecision === 'ACCEPTED' || sample.inspectionDecision === 'ACCEPTED_WITH_RESERVATION'
    if (operation.action === 'get') {
      const [current, approved, history] = await Promise.all([
        this.repository.latest(lab, id),
        this.repository.latest(lab, id, true),
        this.repository.history?.(lab, id),
      ])
      return {
        enabled: true, current, approvedVersion: approved?.version, canAnalyze, history: history ?? [],
        method: soilMethod(this.includeSodium, this.massMethodValidated),
        canReview: scope.actor.role !== 'ANALISTA', massMethodValidated: this.massMethodValidated,
      }
    }
    if (operation.action !== 'pdf' && !canAnalyze) throw new AppError(422, 'SOIL_INSPECTION_REQUIRED')
    if (operation.action === 'preview') return calculateSoil(operation.entries, this.massMethodValidated, this.includeSodium)
    if (operation.action === 'pdf') {
      const approved = requireRecord(await this.repository.latest(lab, id, true, operation.version))
      const laboratory = requireRecord(await this.profile.execute(scope.actor, lab))
      const calculation = approved.calculation as unknown as SoilCalculation
      const rows = [
        ...soilFields.map(field => ({
          label: field, unit: chargeUnit, display: calculation.normalized[field]?.replace('.', ',') ?? '—',
        })),
        ...calculation.results,
      ]
      return renderReportPreview({
        kind: 'SOIL',
        identification: sample.identification + ' · Ficha v' + approved.version,
        draftData: {
          soilParameters: rows.map(({ label, unit }) => ({ id: label, parameter: label, unit })),
          soilSamples: [{
            id, identification: sample.identification, analyticalCode: sample.identification,
            results: Object.fromEntries(rows.map(row => [row.label, row.display ?? 'Indefinido'])),
          }],
        },
      }, laboratory.name)
    }
    if (operation.action === 'approve' || operation.action === 'return') requireLaboratoryAdmin(scope)
    const change = operation.action === 'save' ? {
      action: operation.action, expected: operation.expected,
      calculation: calculateSoil(operation.entries, this.massMethodValidated, this.includeSodium),
    } : operation
    return this.repository.change(lab, id, scope.actor.user.id, change, orderId)
  }
}
