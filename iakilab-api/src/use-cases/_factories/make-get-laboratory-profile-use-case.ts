import { GetLaboratoryProfileUseCase } from '../users/get-laboratory-profile.js'

export function makeGetLaboratoryProfileUseCase(
  ...dependencies: ConstructorParameters<typeof GetLaboratoryProfileUseCase>
) {
  return new GetLaboratoryProfileUseCase(...dependencies)
}
