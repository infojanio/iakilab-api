import type { A1CredentialStore } from '../../lib/a1-credential-store.js'
import { AppError } from '../../domain.js'
import { requireLaboratoryAdmin, type Scope } from '../laboratory/scope.js'
import type { AuthService } from '../auth/auth-service.js'

import type { ResolveSigner } from './resolve-signer.js'

export class GetSignerStatusUseCase {
  constructor(
    private auth: AuthService,
    private resolveSigner: ResolveSigner,
    private credentials?: A1CredentialStore,
  ) {}

  async execute(scope: Scope) {
    requireLaboratoryAdmin(scope)
    const laboratoryId = await this.auth.tenant(scope.actor, scope.laboratoryId)
    try {
      const setup = await this.resolveSigner(laboratoryId.toLowerCase())
      const status = setup ? await setup.signer.inspect() : { status: 'UNAVAILABLE' as const }
      return { ...status, ...(this.credentials && { manageable: true }) }
    } catch (error) {
      if (error instanceof AppError && error.code === 'LABORATORY_SIGNER_INVALID_CONFIGURATION')
        return {
          status: 'INVALID_CONFIGURATION' as const,
          ...(this.credentials && { manageable: true }),
        }
      throw error
    }
  }
}
