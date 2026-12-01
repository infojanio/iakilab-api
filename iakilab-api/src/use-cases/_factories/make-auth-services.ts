import { makeGetLaboratoryProfileUseCase } from './make-get-laboratory-profile-use-case.js'
import { AuthService } from '../auth/auth-service.js'
import type { RecoveryMailer } from '../auth/recovery-mailer.js'
import type { AuthRepository } from '../../repositories/prisma/Iprisma/auth-repository.js'
import { makeAuthenticateUseCase } from './make-authenticate-use-case.js'
import { makeRefreshUseCase } from './make-refresh-use-case.js'
import { makeLogoutUseCase } from './make-logout-use-case.js'
import { makeForgotPasswordUseCase } from './make-forgot-password-use-case.js'
import { makeResetPasswordUseCase } from './make-reset-password-use-case.js'
import { makeListUsersUseCase } from './make-list-users-use-case.js'

export function makeAuthServices(repo: AuthRepository, dummyHash: string, mailer?: RecoveryMailer) {
  const auth = new AuthService(repo)
  return {
    auth,
    getLaboratoryProfile: makeGetLaboratoryProfileUseCase(auth, repo),
    authenticate: makeAuthenticateUseCase(auth, repo, dummyHash),
    refresh: makeRefreshUseCase(auth, repo),
    logout: makeLogoutUseCase(repo),
    forgotPassword: makeForgotPasswordUseCase(repo, mailer),
    resetPassword: makeResetPasswordUseCase(repo),
    listUsers: makeListUsersUseCase(auth, repo),
  }
}
