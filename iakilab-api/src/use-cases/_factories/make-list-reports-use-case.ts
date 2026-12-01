import { ListReportsUseCase } from '../reports/list-reports.js'

export function makeListReportsUseCase(
  ...dependencies: ConstructorParameters<typeof ListReportsUseCase>
) {
  return new ListReportsUseCase(...dependencies)
}
