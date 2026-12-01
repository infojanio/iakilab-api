import { ForgotPasswordUseCase } from '../auth/forgot-password.js'

export function makeForgotPasswordUseCase(
  ...dependencies: ConstructorParameters<typeof ForgotPasswordUseCase>
) {
  return new ForgotPasswordUseCase(...dependencies)
}
