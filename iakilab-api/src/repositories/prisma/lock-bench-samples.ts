import type { Prisma } from '@prisma/client'

export async function lockBenchSamples(db: Prisma.TransactionClient, lab:string, ids:string[]) {
  await db.$queryRaw`SELECT id FROM "Sample" WHERE "laboratoryId"=${lab}::uuid AND id=ANY(${ids}::uuid[]) ORDER BY id FOR UPDATE`
}
