import { addAbortSignal, Readable } from 'node:stream'
import { GetObjectCommand, PutObjectCommand, S3Client, S3ServiceException } from '@aws-sdk/client-s3'
import { ArchiveConflict, type ArchiveObjects } from './document-archive.js'

export type R2Config = { endpoint: string; bucket: string; accessKeyId: string; secretAccessKey: string }

export function r2Archive(config: R2Config): ArchiveObjects {
  const client = new S3Client({
    region: 'auto', endpoint: config.endpoint, forcePathStyle: true,
    credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
  })
  return {
    async read(key, maxBytes) {
      try {
        const abortSignal = AbortSignal.timeout(25_000)
        const response = await client.send(new GetObjectCommand({ Bucket: config.bucket, Key: key }), { abortSignal })
        const body = response.Body
        if (!(body instanceof Readable)) throw new Error('ARCHIVE_BODY_MISSING')
        addAbortSignal(abortSignal, body)
        const chunks: Buffer[] = []
        let size = 0
        for await (const chunk of body) {
          const bytes = Buffer.from(chunk)
          size += bytes.length
          if (size > maxBytes) throw new ArchiveConflict()
          chunks.push(bytes)
        }
        return Buffer.concat(chunks, size)
      } catch (error) {
        if (error instanceof Error && error.name === 'NoSuchKey') return undefined
        throw error
      }
    },
    async create(key, bytes) {
      try {
        await client.send(new PutObjectCommand({
          Bucket: config.bucket, Key: key, Body: bytes, ContentType: 'application/pdf', IfNoneMatch: '*',
        }), { abortSignal: AbortSignal.timeout(25_000) })
      } catch (error) {
        // A conditional PUT can lose the race even if the response has no XML error code.
        if (!(error instanceof S3ServiceException && error.$metadata.httpStatusCode === 412)) throw error
      }
    },
  }
}
