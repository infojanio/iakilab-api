import { PrintLabelsUseCase } from '../samples/print-labels.js'

export function makePrintLabelsUseCase(
  ...dependencies: ConstructorParameters<typeof PrintLabelsUseCase>
) {
  return new PrintLabelsUseCase(...dependencies)
}
