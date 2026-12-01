import { UpdateDraftUseCase } from '../reports/update-draft.js'

export function makeUpdateDraftUseCase(
  ...dependencies: ConstructorParameters<typeof UpdateDraftUseCase>
) {
  return new UpdateDraftUseCase(...dependencies)
}
