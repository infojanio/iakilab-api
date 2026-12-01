import { GetSignerStatusUseCase } from '../reports/get-signer-status.js'

export function makeGetSignerStatusUseCase(
  ...dependencies: ConstructorParameters<typeof GetSignerStatusUseCase>
) {
  return new GetSignerStatusUseCase(...dependencies)
}
