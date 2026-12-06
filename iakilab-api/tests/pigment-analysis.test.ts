import { randomUUID } from 'node:crypto'
import { PrismaClient } from '@prisma/client'
import { PDFDocument } from 'pdf-lib'
import { describe, expect, it, vi } from 'vitest'
import type { Actor } from '../src/domain.js'
import { PrismaSoilAnalysisRepository } from '../src/repositories/prisma/prisma-soil-analysis-repository.js'
import { AuthService } from '../src/use-cases/auth/auth-service.js'
import { calculatePigments, pigmentEntries } from '../src/use-cases/pigment-analysis/calculate.js'
import { ManagePigmentAnalysisUseCase } from '../src/use-cases/pigment-analysis/manage-pigment-analysis.js'
import { GetLaboratoryProfileUseCase } from '../src/use-cases/users/get-laboratory-profile.js'
import { MemoryAuth } from './memory-auth.js'

const input = (volumeMl: string, before664: string, before750: string, after665: string, after750: string) =>
  ({ volumeMl, original: { before664, before750, after665, after750 } })
const positive = input('1000', '0.6', '0.1', '0.5', '0.1')

describe('Clorofila a e feofitina a', () => {
  it.each([
    ['1051', '0.006', '0.07', '0.995', '1.125', '-0.064', '-0.13', '0'],
    ['1000', '0.001', '0.003', '0', '0', '-0.002', '0', '0.1602'],
    ['1000', '0.005', '0.009', '1.394', '1.306', '-0.004', '0.088', '12.30336'],
    ['1000', '0.01', '0.003', '0.709', '0.336', '0.007', '0.373', '50.23071'],
    ['1000', '0.008', '0.008', '0.08', '0.078', '0', '0.002', '0.27234'],
    ['1000', '0.005', '0.004', '1.68', '1.016', '0.001', '0.664', '90.33678'],
    ['1000', '0.002', '0.003', '0', '0', '-0.001', '0', '0.0801'],
    ['1000', '0.033', '0.012', '0.947', '0.875', '0.021', '0.072', '8.12214'],
    ['1000', '0', '0', '0', '0', '0', '0', '0'],
    ['1000', '0.013', '0.011', '0.775', '0.733', '0.002', '0.042', '5.55894'],
    ['1000', '0.012', '0.01', '0.032', '0.03', '0.002', '0.002', '0.11214'],
    ['1000', '0.006', '0.002', '0.778', '0.669', '0.004', '0.109', '14.52213'],
  ])('reproduz a coluna da planilha com leituras %s mL, %s, %s, %s, %s', (volume, before664, before750, after665, after750, a, d, result) => {
    const calculation = calculatePigments(input(volume, before664, before750, after665, after750), 'spreadsheet')
    expect(calculation.corrected).toMatchObject({ a, d })
    expect(calculation.dilutionFactor).toBe('1')
    expect(calculation.chlorophyll.reportable).toBe('0')
    expect(calculation.pheophytin.reportable).toBe(result)
    if (volume === '1051') {
      expect(Number(calculation.chlorophyll.raw)).toBeGreaterThan(0)
      expect(calculation.occurrences).toEqual(expect.arrayContaining(['A_NON_POSITIVE', 'D_NON_POSITIVE']))
    }
  })

  it('calcula um exemplo positivo com A=0,5, D=0,4 e K=80,1', () => {
    const calculation = calculatePigments(positive)
    expect(calculation.corrected).toEqual({ a: '0.5', d: '0.4', k: '80.1', v2: '1' })
    expect(calculation.chlorophyll).toMatchObject({ raw: '8.01', display: '8,01' })
    expect(calculation.pheophytin).toMatchObject({ raw: '14.418', display: '14,42' })
  })

  it('distingue os limites da planilha da diluição executada', () => {
    expect(calculatePigments(input('1000', '0.1', '0', '0', '0')).alerts).toEqual([])
    const edge = calculatePigments(input('1000', '1.0', '0', '0', '0'), 'spreadsheet')
    expect(edge.alerts).toEqual([])
    expect(edge.dilutionFactor).toBe('1')
    const high = input('1000', '1.0001', '0', '0', '0')
    expect(calculatePigments(high, 'spreadsheet').dilutionFactor).toBe('10')
    expect(calculatePigments(high).dilutionFactor).toBe('1')
    const diluted = calculatePigments({ ...high, dilution: { factor: '4', readings: positive.original } })
    expect(diluted.alerts).toEqual([{ reading: 'before664', source: 'original', range: 'HIGH', value: '1.0001' }])
    expect(diluted.dilutionFactor).toBe('4')
    expect(diluted.readingsUsed).toEqual(positive.original)
    expect(diluted.chlorophyll.raw).toBe('32.04')
    expect(diluted.pheophytin.raw).toBe('57.672')
  })

  it('distingue ausência de zero e exige volume positivo e diluição válida', () => {
    expect(() => calculatePigments({ ...positive, volumeMl: '0' })).toThrow('PIGMENT_VOLUME_POSITIVE')
    expect(() => calculatePigments({ ...positive, dilution: { factor: '1', readings: {} } })).toThrow('PIGMENT_DILUTION_FACTOR')
    const pending = calculatePigments({ original: { before664: '0', before750: '0' } })
    expect(pending.corrected.a).toBe('0')
    expect(pending.missing).toEqual(['volumeMl', 'original.after665', 'original.after750'])
    expect(pending.pheophytin.raw).toBeNull()
    expect(pigmentEntries.safeParse({ original: { before664: 'abc' } }).success).toBe(false)
    expect(calculatePigments({ ...positive, dilution: { factor: '2', readings: {} } }).missing).toHaveLength(4)
    expect(calculatePigments({ ...positive, dilution: { readings: positive.original } })).toMatchObject({
      missing: ['dilution.factor'], dilutionFactor: null, chlorophyll: { raw: null },
    })
  })
})

it.runIf(process.env.RUN_POSTGRES_TESTS === 'true')('persiste lotes parciais, isola laboratórios e preserva a versão aprovada', async () => {
  const url = new URL(process.env.DATABASE_URL ?? '')
  if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) || url.pathname !== '/iakilab_test')
    throw new Error('Use PostgreSQL local exclusivo iakilab_test.')
  const db = new PrismaClient()
  const [lab, other, order, foreignOrder, sample, invalid, foreign] = Array.from({ length: 7 }, () => randomUUID())
  const authRepo = new MemoryAuth()
  vi.spyOn(authRepo, 'laboratory').mockImplementation(async id => ({ id, slug: id, name: 'LabMoura', active: true }))
  const auth = new AuthService(authRepo)
  const repository = new PrismaSoilAnalysisRepository(db, 'PIGMENTS')
  const service = new ManagePigmentAnalysisUseCase(auth, repository, new GetLaboratoryProfileUseCase(auth, authRepo), lab)
  const actor: Actor = {
    user: { id: randomUUID(), name: 'Analista', email: 'test@example.test', globalRole: 'USER', active: true, passwordHash: '' },
    laboratoryId: lab, sessionId: randomUUID(), role: 'ANALISTA',
  }
  const analyst = { actor }
  const admin = { actor: { ...actor, role: 'ADMIN' as const, user: { ...actor.user, id: randomUUID() } } }
  const operation = { action: 'batch', rows: [
    { sampleId: sample, expected: null, entries: positive },
    { sampleId: invalid, expected: null, entries: { ...positive, volumeMl: '0' } },
    { sampleId: foreign, expected: null, entries: positive },
  ] } as const
  const batch = { ...operation, rows: [...operation.rows] }
  try {
    await db.laboratory.createMany({ data: [lab, other].map(id => ({ id, name: id, slug: id })) })
    await db.serviceOrder.createMany({ data: [
      { id: order, laboratoryId: lab, number: '000001' }, { id: foreignOrder, laboratoryId: other, number: '000001' },
    ] })
    await db.sample.createMany({ data: [sample, invalid, foreign].map(id => ({
      id, laboratoryId: id === foreign ? other : lab, serviceOrderId: id === foreign ? foreignOrder : order,
      identification: id, type: 'Água', origin: 'PTP', status: 'Em análise', analyses: [], collectedAt: new Date(),
    })) })
    await expect(service.execute({ ...analyst, laboratoryId: other }, order, batch)).rejects.toMatchObject({ status: 403 })
    await expect(service.execute(analyst, foreignOrder, batch)).rejects.toMatchObject({ status: 404 })
    await expect(service.execute(analyst, order, { action: 'order' })).resolves.toMatchObject({
      enabled: true, samples: expect.arrayContaining([expect.objectContaining({ id: sample }), expect.objectContaining({ id: invalid })]),
    })
    await expect(service.execute(analyst, order, batch)).resolves.toMatchObject({ results: [
      { sampleId: sample, saved: true, sheet: { version: 1, revision: 1, updatedBy: actor.user.id } },
      { sampleId: invalid, saved: false, code: 'PIGMENT_VOLUME_POSITIVE' },
      { sampleId: foreign, saved: false, code: 'RECORD_NOT_FOUND' },
    ] })
    await expect(service.execute(analyst, order, batch)).resolves.toMatchObject({
      results: expect.arrayContaining([expect.objectContaining({ sampleId: sample, saved: false, code: 'PIGMENT_REVISION_CONFLICT' })]),
    })
    await expect(service.execute(analyst, order, { action: 'batch', rows: [batch.rows[0]!, batch.rows[0]!] })).resolves.toMatchObject({
      results: [{ saved: false, code: 'PIGMENT_DUPLICATE_SAMPLE' }, { saved: false, code: 'PIGMENT_DUPLICATE_SAMPLE' }],
    })
    await service.execute(analyst, invalid, { action: 'save', expected: null, entries: { original: {} } })
    await expect(service.execute(analyst, invalid, { action: 'submit', expected: { version: 1, revision: 1 } }))
      .rejects.toMatchObject({ code: 'PIGMENT_INPUTS_PENDING' })
    await service.execute(analyst, sample, { action: 'submit', expected: { version: 1, revision: 1 } })
    const approve = { action: 'approve', expected: { version: 1, revision: 2 } } as const
    await expect(service.execute(analyst, sample, approve)).rejects.toMatchObject({ status: 403 })
    await service.execute(admin, sample, approve)
    const original = await repository.latest(lab, sample, true, 1)
    expect(original?.calculation).toMatchObject({ sampleSnapshot: {
      identification: sample, orderId: order, orderNumber: '000001', origin: 'PTP',
    } })
    await service.execute(analyst, order, { action: 'batch', rows: [
      { sampleId: sample, expected: { version: 1, revision: 3 }, entries: { ...positive, volumeMl: '200' } },
    ] })
    expect(await repository.latest(lab, sample, true, 1)).toEqual(original)
    expect(await repository.latest(lab, sample)).toMatchObject({ version: 2, stage: 'DRAFT' })
    expect(await new PrismaSoilAnalysisRepository(db).latest(lab, sample)).toBeNull()
    const pdf = await service.execute(admin, sample, { action: 'pdf', version: 1 })
    expect((await PDFDocument.load(pdf as Buffer)).getPageCount()).toBeGreaterThan(0)
    await expect(service.execute(admin, sample, { action: 'pdf', version: 2 })).rejects.toMatchObject({ status: 404 })
  } finally {
    const laboratoryId = { in: [lab, other] }
    await db.soilAnalysis.deleteMany({ where: { laboratoryId } })
    await db.sample.deleteMany({ where: { laboratoryId } })
    await db.serviceOrder.deleteMany({ where: { laboratoryId } })
    await db.laboratory.deleteMany({ where: { id: laboratoryId } })
    await db.$disconnect()
  }
})
