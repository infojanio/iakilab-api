import { ResetPasswordUseCase } from '../auth/reset-password.js'

export function makeResetPasswordUseCase(
  ...dependencies: ConstructorParameters<typeof ResetPasswordUseCase>
) {
  return new ResetPasswordUseCase(...dependencies)
}
