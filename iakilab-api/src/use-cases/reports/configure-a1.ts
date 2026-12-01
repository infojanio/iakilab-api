import { PDFDocument } from 'pdf-lib'
import type { A1CredentialStore, A1Material } from '../../lib/a1-credential-store.js'
import { AppError } from '../../domain.js'
import { requireLaboratoryAdmin, type Scope } from '../laboratory/scope.js'
import type { AuthService } from '../auth/auth-service.js'

export class ConfigureA1UseCase {
  constructor(
    private auth: AuthService,
    private credentials?: A1CredentialStore,
  ) {}

  async execute(scope: Scope, material: A1Material) {
    requireLaboratoryAdmin(scope)
    const laboratoryId = (await this.auth.tenant(scope.actor, scope.laboratoryId)).toLowerCase()
    if (!this.credentials) throw new AppError(503, 'A1_MANAGEMENT_UNAVAILABLE')
    const status = await this.credentials.withSigner(material, async (signer) => {
      const pdf = await PDFDocument.create()
      pdf.addPage().drawText('Teste de configuracao A1 IAkiLab')
      await signer.signAndVerify(Buffer.from(await pdf.save()))
      return signer.inspect()
    })
    await this.credentials.save(laboratoryId, material)
    return { ...status, manageable: true }
  }
}
