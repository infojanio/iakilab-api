import type { SampleAnalysisKind } from '@prisma/client'
import { AppError } from '../../domain.js'
import type { AnalysisWorklistQuery, AnalysisWorklistRepository } from '../../repositories/prisma/Iprisma/analysis-worklist-repository.js'
import type { AuthService } from '../auth/auth-service.js'
import type { Scope } from './scope.js'

export class AnalysisWorklistsUseCase {
  constructor(
    private auth: AuthService,
    private repository: AnalysisWorklistRepository,
    private pilots: Partial<Record<SampleAnalysisKind, string>>,
  ) {}

  async execute(scope: Scope, list?: { kind: SampleAnalysisKind; query: AnalysisWorklistQuery }) {
    const lab = await this.auth.tenant(scope.actor, scope.laboratoryId)
    if (!['ADMIN', 'ANALISTA'].includes(scope.actor.role)) throw new AppError(403, 'ROLE_NOT_ALLOWED')
    const availability = { soil: this.pilots.SOIL === lab, pigments: this.pilots.PIGMENTS === lab }
    if (!list) return availability
    if (this.pilots[list.kind] !== lab) throw new AppError(404, 'RECORD_NOT_FOUND')
    return this.repository.list(lab, list.kind, list.query)
  }
}
