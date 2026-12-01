import type { A1CredentialStore } from '../../lib/a1-credential-store.js'
import { AppError } from '../../domain.js'
import { PdfA1, type A1Config } from '../../lib/pdf-a1.js'

export function makeResolveSigner(
  config: ReadonlyMap<string, A1Config> | undefined,
  configurationInvalid: boolean,
  credentials?: A1CredentialStore,
) {
  const setups = new Map(
    Array.from(config ?? [], ([id, entry]) => [
      id,
      { publicOrigin: entry.publicOrigin, signer: new PdfA1(entry) },
    ]),
  )

  return async function resolveSigner(id: string) {
    if (credentials) {
      const material = await credentials.load(id)
      if (material)
        return {
          publicOrigin: credentials.publicOrigin,
          signer: {
            inspect: () => credentials.withSigner(material, (signer) => signer.inspect()),
            signAndVerify: (bytes: Buffer, reason: string) =>
              credentials.withSigner(material, (signer) => signer.signAndVerify(bytes, reason)),
          },
        }
    }
    if (configurationInvalid) throw new AppError(503, 'LABORATORY_SIGNER_INVALID_CONFIGURATION')
    return setups.get(id.toLowerCase())
  }
}

export type ResolveSigner = ReturnType<typeof makeResolveSigner>
