import { PDFDocument } from 'pdf-lib'
import { hasPdfSignature } from '../../lib/pdf-signature-fields.js'
import { AppError } from '../../domain.js'

export async function checkUnsignedPdf(bytes: Buffer) {
  const signed = await PDFDocument.load(bytes)
    .then(hasPdfSignature)
    .catch(() => {
      throw new AppError(422, 'INVALID_PDF')
    })
  if (signed) throw new AppError(422, 'ALREADY_SIGNED_ORIGINAL')
}
