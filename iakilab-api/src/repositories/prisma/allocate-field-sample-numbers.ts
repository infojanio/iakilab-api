import type { Prisma } from '@prisma/client'
import { AppError } from '../../domain.js'

export async function allocateFieldSampleNumbers(tx: Prisma.TransactionClient, laboratoryId: string, count: number) {
 await tx.$queryRaw`
  SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${'iakilab:field-sample:' + laboratoryId}, 0))
 `
 const existing = await tx.$queryRaw<{identification: string}[]>`
  SELECT identification FROM "Sample"
  WHERE "laboratoryId" = ${laboratoryId}::uuid AND identification ~ '^[0-9]{4}$'
 `
 const used = new Set(existing.map(sample => sample.identification))
 const numbers: string[] = []
 for (let number = 1; number <= 9999 && numbers.length < count; number++) {
  const identification = String(number).padStart(4, '0')
  if (!used.has(identification)) numbers.push(identification)
 }
 if (numbers.length < count) throw new AppError(409, 'FIELD_SAMPLE_NUMBERS_EXHAUSTED')
 return numbers
}
