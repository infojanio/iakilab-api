import { randomUUID } from 'node:crypto'
import { PrismaClient } from '@prisma/client'
import { PDFDocument } from 'pdf-lib'
import { describe, expect, it, vi } from 'vitest'
import { PrismaServiceOrderRepository } from '../src/repositories/prisma/prisma-service-order-repository.js'
import type { Actor } from '../src/domain.js'
import type { SoilAnalysisRepository } from '../src/repositories/prisma/Iprisma/soil-analysis-repository.js'
import { PrismaSoilAnalysisRepository } from '../src/repositories/prisma/prisma-soil-analysis-repository.js'
import { AuthService } from '../src/use-cases/auth/auth-service.js'
import { calculateSoil, chargeUnit, soilEntries, soilFields } from '../src/use-cases/soil-analysis/calculate.js'
import { ManageSoilAnalysisUseCase } from '../src/use-cases/soil-analysis/manage-soil-analysis.js'
import { approvedCalculation } from '../src/use-cases/reports/approved-calculation.js'
import { GetLaboratoryProfileUseCase } from '../src/use-cases/users/get-laboratory-profile.js'
import { MemoryAuth } from './memory-auth.js'

const entry = (value: string) => ({ value, unit: chargeUnit } as const)
const example = { Ca: entry('2.5'), Mg: entry('1.4'), K: entry('2.2'), Na: entry('1.2'), 'H + Al': entry('4.0'), Al: entry('2.0') }

function setup(repository: SoilAnalysisRepository, lab: string) {
  const actor: Actor = {
    laboratoryId: lab, role: 'ANALISTA', sessionId: randomUUID(),
    user: { id: randomUUID(), name: 'Analista', email: 'test@example.com', active: true, globalRole: 'USER', passwordHash: '' },
  }
  const admin: Actor = { ...actor, role: 'ADMIN', user: { ...actor.user, id: randomUUID() } }
  const authRepo = new MemoryAuth()
  vi.spyOn(authRepo, 'laboratory').mockImplementation(async id => ({
    id, name: 'LabMoura', slug: id, active: true,
  }))
  const auth = new AuthService(authRepo)
  const service = new ManageSoilAnalysisUseCase(auth, repository, new GetLaboratoryProfileUseCase(auth, authRepo), lab)
  return { service, analystScope: { actor }, adminScope: { actor: admin } }
}

describe('cálculo químico de solo', () => {
  it('reproduz a ODS com o exemplo em cmolc/dm³', () => {
    const calculation = calculateSoil(example)
    expect(calculation.results.map(row => row.display)).toEqual([
      '7,30', '11,30', '9,30', '64,60', '21,51', '22,12', '12,39', '19,47', '35,40', '3,90', '1,79',
    ])
    expect(calculation.results[3]?.value).not.toBe('64.60')
    expect(calculation.original['H + Al']?.value).toBe('4.0')
    expect(calculation.conversions).toEqual([])
  })

  it('converte K e Na apenas com método validado e rejeita outras conversões', () => {
    const mass = { ...example, K: { value: '860.2', unit: 'mg/dm³' }, Na: { value: '276', unit: 'mg/dm³' } } as const
    expect(() => calculateSoil(mass)).toThrow('SOIL_UNIT_UNSUPPORTED')
    const calculation = calculateSoil(mass, true)
    expect(calculation.results).toEqual(calculateSoil(example).results)
    expect(calculation.conversions).toEqual([{ field: 'K', divisor: 391 }, { field: 'Na', divisor: 230 }])
    expect(() => calculateSoil({ 'H + Al': mass.K }, true)).toThrow('SOIL_UNIT_UNSUPPORTED')
    for (const invalid of ['-1', '1e4', 'NaN', '1,2', '']) {
      expect(soilEntries.safeParse({ Ca: entry(invalid) }).success).toBe(false)
    }
    expect(() => calculateSoil(soilEntries.parse({ Ca: { value: '1', unit: 'mg/cm³' } }))).toThrow('SOIL_UNIT_CLARIFICATION')
    expect(soilEntries.safeParse({ Unknown: entry('1') }).success).toBe(false)
  })

  it('versiona a inclusão de Na e preserva qualificadores sem convertê-los em números', () => {
    const withoutNa = calculateSoil({ ...example, Na: null }, false, false)
    expect(withoutNa.method).toMatchObject({ includeSodium: false })
    expect(withoutNa.missing).toEqual([])
    const projection = approvedCalculation({ kind: 'SOIL', stage: 'APPROVED', version: 1, calculation: withoutNa })
    expect(projection?.rows.find(row => row.parameter === 'Na')).toBeUndefined()
    expect(projection?.rows.find(row => row.parameter === 'SB')?.result).toBe('6,10')
    expect(withoutNa.results.slice(0, 3).map(row => row.value)).toEqual(['6.1', '10.1', '8.1'])
    expect(withoutNa.results.find(row => row.label === 'Ca / Mg')).toMatchObject({ display: '1,79', unit: '' })
    const qualified = calculateSoil({ ...example, Mg: { ...entry('0.01'), qualifier: '<' } })
    expect(qualified.original.Mg).toMatchObject({ value: '0.01', qualifier: '<' })
    expect(qualified.normalized).not.toHaveProperty('Mg')
    expect(qualified.results.find(row => row.label === 'SB')).toMatchObject({ value: null, reason: 'QUALIFIED_INPUT' })
    expect(qualified.origin.Mg).toBe('MANUAL')
  })

  it('distingue dados pendentes de zero e calcula resultados independentes', () => {
    const partial = calculateSoil({ ...example, Al: null })
    expect(partial.missing).toEqual(['Al'])
    expect(partial.results[1]?.display).toBe('11,30')
    expect(partial.results[4]?.reason).toBe('PENDING_INPUT')
    const zero = calculateSoil(Object.fromEntries(soilFields.map(field => [field, entry('0')])))
    expect(zero.missing).toEqual([])
    expect(zero.results.slice(0, 3).map(row => row.value)).toEqual(['0', '0', '0'])
    expect(zero.results.filter(row => row.label !== 'Ca + Mg').slice(3).every(row => row.reason === 'ZERO_DENOMINATOR' && row.value === null)).toBe(true)
  })
})

it('exige acesso ao laboratório piloto, amostra de solo e perfil de revisão', async () => {
  const repository: SoilAnalysisRepository = {
    sample: vi.fn().mockResolvedValue({ type: 'Solo', identification: 'S1', inspectionDecision: 'ACCEPTED' }),
    latest: vi.fn(), change: vi.fn(),
  }
  const lab = randomUUID()
  const id = randomUUID()
  const { service, analystScope, adminScope } = setup(repository, lab)
  const approve = { action: 'approve', expected: { version: 1, revision: 2 } } as const
  await expect(service.execute(analystScope, id, approve)).rejects.toMatchObject({ status: 403 })
  await expect(service.execute({ ...adminScope, laboratoryId: randomUUID() }, id, approve)).rejects.toMatchObject({ status: 403 })
  expect(repository.change).not.toHaveBeenCalled()
  expect(repository.sample).toHaveBeenCalledTimes(1)
  await expect(service.execute(adminScope, id, approve)).resolves.toBeUndefined()
  expect(repository.change).toHaveBeenCalledWith(lab, id, adminScope.actor.user.id, approve, undefined)
  vi.mocked(repository.sample).mockResolvedValue({ type: 'Água', identification: 'W1', inspectionDecision: null })
  await expect(service.execute(analystScope, id, { action: 'get' })).resolves.toEqual({ enabled: false })
})

it.runIf(process.env.RUN_POSTGRES_TESTS === 'true')('salva, devolve, aprova e preserva a versão usada no PDF', async () => {
  const url = new URL(process.env.DATABASE_URL ?? '')
  if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) || url.pathname !== '/iakilab_test')
    throw new Error('Use PostgreSQL local exclusivo iakilab_test.')
  const db = new PrismaClient()
  const lab = randomUUID()
  const other = randomUUID()
  const [id, rejected] = [randomUUID(), randomUUID()]
  const repository = new PrismaSoilAnalysisRepository(db)
  const { service, analystScope, adminScope } = setup(repository, lab)
  try {
    await db.laboratory.createMany({ data: [lab, other].map(id => ({ id, name: id, slug: id })) })
    const order = await db.serviceOrder.create({ data: { laboratoryId: lab, number: '1', sampleOrigin: 'EXTERNAL_DELIVERY' } })
    await db.sample.createMany({ data: [id, rejected].map(sampleId=>({
      id: sampleId, laboratoryId: lab, serviceOrderId: order.id, identification: sampleId, type: 'Solo',
      origin: 'Teste', status: 'Em análise', collectedAt: new Date(), analyses: [],
    })) })
    const save = { action: 'save', expected: null, entries: example } as const
    await expect(service.execute(analystScope, id, save, order.id)).rejects.toMatchObject({ code:'SOIL_INSPECTION_REQUIRED' })
    await new PrismaServiceOrderRepository(db).receiveOrder(lab, order.id, { close:false, boxes:[], samples:[
      { sampleId:id, inspection:{decision:'ACCEPTED_WITH_RESERVATION', condition:'Íntegra', reason:'Ressalva de teste'} },
      { sampleId:rejected, inspection:{decision:'REJECTED', condition:'Violada', reason:'Amostra violada'} },
    ] }, {id:analystScope.actor.user.id,name:analystScope.actor.user.name})
    await expect(service.execute(analystScope, rejected, save, order.id)).rejects.toMatchObject({ code:'SOIL_INSPECTION_REQUIRED' })
    await expect(service.execute(analystScope, id, save, randomUUID())).rejects.toMatchObject({ status:404 })
    await expect(service.execute({ actor: { ...analystScope.actor, laboratoryId: other } }, id, { action: 'get' }))
      .rejects.toMatchObject({ status: 404 })
    const concurrent = await Promise.allSettled([
      service.execute(analystScope, id, save, order.id), service.execute(analystScope, id, save, order.id),
    ])
    expect(concurrent.filter(result => result.status === 'fulfilled')).toHaveLength(1)
    expect(concurrent.find(result => result.status === 'rejected')).toMatchObject({ reason: { status: 409 } })
    await service.execute(analystScope, id, { action: 'submit', expected: { version: 1, revision: 1 } })
    await expect(service.execute(adminScope, id, { action: 'approve', expected: { version: 1, revision: 1 } }))
      .rejects.toMatchObject({ status: 409 })
    await service.execute(adminScope, id, { action: 'return', expected: { version: 1, revision: 2 }, note: 'Conferir Ca' })
    await service.execute(analystScope, id, { action: 'submit', expected: { version: 1, revision: 3 } })
    await service.execute(adminScope, id, { action: 'approve', expected: { version: 1, revision: 4 } })
    const approved = await repository.latest(lab, id, true)
    await service.execute(analystScope, id, { action: 'save', expected: { version: 1, revision: 5 },
      entries: { ...example, Ca: entry('8') } })
    expect(await repository.latest(lab, id)).toMatchObject({ version: 2, stage: 'DRAFT' })
    expect(await repository.latest(lab, id, true)).toEqual(approved)
    expect((await repository.history(lab,id))[1].events).toEqual(expect.arrayContaining([
      expect.objectContaining({ action:'return', note:'Conferir Ca' }),
      expect.objectContaining({ action:'approve', actorId:adminScope.actor.user.id }),
    ]))
    const bytes = await service.execute(adminScope, id, { action: 'pdf', version: 1 })
    expect(Buffer.isBuffer(bytes)).toBe(true)
    expect((await PDFDocument.load(bytes as Buffer)).getPageCount()).toBeGreaterThan(0)
    await expect(service.execute(adminScope, id, { action: 'pdf', version: 2 })).rejects.toMatchObject({ status: 404 })
  } finally {
    await db.soilAnalysis.deleteMany({ where: { laboratoryId: lab } })
    await db.sample.deleteMany({ where: { laboratoryId: lab } })
    await db.serviceOrder.deleteMany({ where: { laboratoryId: lab } })
    await db.laboratory.deleteMany({ where: { id: { in: [lab, other] } } })
    await db.$disconnect()
  }
}, 30_000)
