import { ManageLaboratoryRegistrationUseCase } from '../laboratories/manage-laboratory-registration.js'

export function makeManageLaboratoryRegistrationUseCase(
  ...dependencies: ConstructorParameters<typeof ManageLaboratoryRegistrationUseCase>
) {
  return new ManageLaboratoryRegistrationUseCase(...dependencies)
}
