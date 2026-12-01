import { CreateDraftUseCase } from '../reports/create-draft.js'

export function makeCreateDraftUseCase(
  ...dependencies: ConstructorParameters<typeof CreateDraftUseCase>
) {
  return new CreateDraftUseCase(...dependencies)
}
