import { CreateLaboratoryUseCase } from '../laboratories/create-laboratory.js'

export function makeCreateLaboratoryUseCase(
  ...dependencies: ConstructorParameters<typeof CreateLaboratoryUseCase>
) {
  return new CreateLaboratoryUseCase(...dependencies)
}
