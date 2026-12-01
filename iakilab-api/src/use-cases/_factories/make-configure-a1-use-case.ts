import { ConfigureA1UseCase } from '../reports/configure-a1.js'

export function makeConfigureA1UseCase(
  ...dependencies: ConstructorParameters<typeof ConfigureA1UseCase>
) {
  return new ConfigureA1UseCase(...dependencies)
}
