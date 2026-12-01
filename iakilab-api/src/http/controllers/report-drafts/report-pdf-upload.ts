import type { FastifyRequest } from 'fastify'
import { AppError } from '../../../domain.js'

export async function readPdfUpload(req: FastifyRequest, fieldSize = 10000) {
  const values: Record<string, unknown> = Object.create(null)
  let bytes: Buffer | undefined
  for await (const part of req.parts({
    limits: {
      files: 1,
      fields: 4,
      parts: 6,
      fileSize: 20 * 1024 * 1024,
      fieldSize,
    },
  })) {
    if (part.type === 'file') {
      bytes = await part.toBuffer()
      if (part.fieldname !== 'file' || part.mimetype !== 'application/pdf')
        throw new AppError(415, 'PDF_REQUIRED')
    } else {
      if (part.fieldname in values || part.fieldnameTruncated || part.valueTruncated)
        throw new AppError(400, 'INVALID_MULTIPART_FIELD')
      values[part.fieldname] = part.value
    }
  }
  if (!bytes) throw new AppError(400, 'FILE_REQUIRED')
  return { values, bytes }
}
