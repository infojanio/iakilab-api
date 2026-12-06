import type { AnalysisWorklistRepository } from '../../repositories/prisma/Iprisma/analysis-worklist-repository.js'
import type { AuthService } from '../auth/auth-service.js'
import { AnalysisWorklistsUseCase } from '../laboratory/analysis-worklists.js'

export function analysisPilots() {
  return { SOIL: process.env.SOIL_ANALYSIS_PILOT_LAB_ID, PIGMENTS: process.env.PIGMENT_ANALYSIS_PILOT_LAB_ID }
}

export function makeAnalysisWorklistsUseCase(auth: AuthService, repository: AnalysisWorklistRepository) {
  return new AnalysisWorklistsUseCase(auth, repository, analysisPilots())
}
