import { randomUUID } from 'node:crypto'
import { PrismaClient } from '@prisma/client'
import { expect, it, vi } from 'vitest'
import type { Actor } from '../src/domain.js'
import { PrismaAnalysisWorklistRepository } from '../src/repositories/prisma/prisma-analysis-worklist-repository.js'
import { AuthService } from '../src/use-cases/auth/auth-service.js'
import { AnalysisWorklistsUseCase } from '../src/use-cases/laboratory/analysis-worklists.js'
import { MemoryAuth } from './memory-auth.js'

const account = { id: randomUUID(), name: 'Analista', email: 'test@example.test', passwordHash: '', active: true, globalRole: 'USER' as const }

it('autoriza a consulta por laboratório e aplica as ativações de forma independente', async () => {
  const lab = randomUUID()
  const other = randomUUID()
  const repo = { list: vi.fn().mockResolvedValue({ rows: [], hasNext: false }) }
  const authRepo = new MemoryAuth()
  vi.spyOn(authRepo, 'laboratory').mockImplementation(async id => ({ id, name: id, slug: id, active: true }))
  const actor: Actor = { user: account, laboratoryId: lab, sessionId: randomUUID(), role: 'ANALISTA' }
  const useCase = new AnalysisWorklistsUseCase(new AuthService(authRepo), repo, { SOIL: lab, PIGMENTS: other })
  const soil = { kind: 'SOIL', query: { page: 1 } } as const
  expect(await useCase.execute({ actor })).toEqual({ soil: true, pigments: false })
  await expect(useCase.execute({ actor }, { ...soil, kind: 'PIGMENTS' })).rejects.toMatchObject({ status: 404 })
  await expect(useCase.execute({ actor, laboratoryId: other }, soil)).rejects.toMatchObject({ status: 403 })
  await expect(useCase.execute({ actor: { ...actor, role: 'SUPER_ADMIN' } }, soil)).rejects.toMatchObject({ status: 403 })
  expect(repo.list).not.toHaveBeenCalled()
  await useCase.execute({ actor }, soil)
  expect(repo.list).toHaveBeenCalledWith(lab, 'SOIL', { page: 1 })
})

it.runIf(process.env.RUN_POSTGRES_TESTS === 'true')('pagina amostras elegíveis e pesquisa OS, código e estágio da última versão', async () => {
  const url = new URL(process.env.DATABASE_URL ?? '')
  if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) || url.pathname !== '/iakilab_test')
    throw new Error('Use PostgreSQL local exclusivo iakilab_test.')
  const db = new PrismaClient()
  const [lab, other, order, draft, water] = Array.from({ length: 5 }, () => randomUUID())
  const repository = new PrismaAnalysisWorklistRepository(db)
  const laboratoryId = { in: [lab, other] }
  const sample = { laboratoryId: lab, type: 'Solo químico', origin: 'Teste', status: 'Coletada', analyses: [], collectedAt: new Date() }

  try {
    await db.laboratory.createMany({ data: [lab, other].map(id => ({ id, name: id, slug: id })) })
    await db.serviceOrder.create({ data: { id: order, laboratoryId: lab, number: '000047' } })
    await db.sample.createMany({ data: [
      ...Array.from({ length: 26 }, (_, i) => ({ ...sample, identification: 'SEM-' + i })),
      { ...sample, id: draft, identification: 'SOLO-FICHA', serviceOrderId: order },
      { ...sample, id: water, identification: 'WATER-FICHA', type: ' Água superficial' },
      { ...sample, identification: 'SOLONÓIDE', type: 'Solonóide' },
      { ...sample, identification: 'ARQUIVADA', active: false },
      { ...sample, identification: 'SEM-COLETA', collectedAt: null },
      { ...sample, identification: 'FORA-DO-LAB', laboratoryId: other },
    ] })
    await db.soilAnalysis.createMany({ data: [
      { laboratoryId: lab, sampleId: draft, kind: 'SOIL', version: 1, stage: 'APPROVED', calculation: {}, updatedBy: account.id },
      { laboratoryId: lab, sampleId: draft, kind: 'SOIL', version: 2, stage: 'DRAFT', calculation: {}, updatedBy: account.id },
    ] })
    const first = await repository.list(lab, 'SOIL', { page: 1, stage: 'UNSTARTED' })
    expect(first.rows).toHaveLength(25)
    expect(first.hasNext).toBe(true)
    const last = await repository.list(lab, 'SOIL', { page: 2, stage: 'UNSTARTED' })
    expect(last.rows).toHaveLength(1)
    expect(last.hasNext).toBe(false)
    expect(first.rows.some(row => row.id === last.rows[0]?.id)).toBe(false)
    expect(await repository.list(lab, 'SOIL', { page: 1, search: '000047', stage: 'DRAFT' })).toMatchObject({
      rows: [{ id: draft, orderNumber: '000047', stage: 'DRAFT' }],
    })
    expect((await repository.list(lab, 'SOIL', { page: 1, search: 'solo-ficha', stage: 'APPROVED' })).rows).toEqual([])
    expect((await repository.list(lab, 'PIGMENTS', { page: 1 })).rows).toMatchObject([{ id: water, stage: null }])
    expect((await repository.list(other, 'SOIL', { page: 1, sampleId: draft })).rows).toEqual([])
  } finally {
    await db.soilAnalysis.deleteMany({ where: { laboratoryId } })
    await db.sample.deleteMany({ where: { laboratoryId } })
    await db.serviceOrder.deleteMany({ where: { laboratoryId } })
    await db.laboratory.deleteMany({ where: { id: laboratoryId } })
    await db.$disconnect()
  }
})
