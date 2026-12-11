import { analysisPilots } from './make-analysis-worklists-use-case.js'
import type { SoilAnalysisRepository } from '../../repositories/prisma/Iprisma/soil-analysis-repository.js'
import type { AuthService } from '../auth/auth-service.js'
import { ManageSoilAnalysisUseCase } from '../soil-analysis/manage-soil-analysis.js'
import type { GetLaboratoryProfileUseCase } from '../users/get-laboratory-profile.js'

export function makeManageSoilAnalysisUseCase(
  auth: AuthService, repository: SoilAnalysisRepository, profile: GetLaboratoryProfileUseCase,
) {
  return new ManageSoilAnalysisUseCase(auth, repository, profile, analysisPilots().SOIL,
    process.env.SOIL_ANALYSIS_MASS_METHOD_VALIDATED === 'true', process.env.SOIL_ANALYSIS_INCLUDE_SODIUM !== 'false')
}
