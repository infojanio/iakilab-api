import { analysisPilots } from './make-analysis-worklists-use-case.js'
import type { PigmentAnalysisRepository } from '../../repositories/prisma/Iprisma/pigment-analysis-repository.js'
import type { AuthService } from '../auth/auth-service.js'
import { ManagePigmentAnalysisUseCase } from '../pigment-analysis/manage-pigment-analysis.js'
import type { GetLaboratoryProfileUseCase } from '../users/get-laboratory-profile.js'

export function makeManagePigmentAnalysisUseCase(
  auth: AuthService, repository: PigmentAnalysisRepository, profile: GetLaboratoryProfileUseCase,
) {
  return new ManagePigmentAnalysisUseCase(auth, repository, profile, analysisPilots().PIGMENTS)
}
