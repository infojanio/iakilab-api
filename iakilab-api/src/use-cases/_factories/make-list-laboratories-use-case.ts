import { ListLaboratoriesUseCase } from '../laboratories/list-laboratories.js'

export function makeListLaboratoriesUseCase(
  ...dependencies: ConstructorParameters<typeof ListLaboratoriesUseCase>
) {
  return new ListLaboratoriesUseCase(...dependencies)
}
