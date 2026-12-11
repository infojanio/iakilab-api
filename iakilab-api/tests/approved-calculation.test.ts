import { randomUUID } from 'node:crypto'
import { PrismaClient } from '@prisma/client'
import { expect, it } from 'vitest'
import { PrismaReportIssuanceRepository } from '../src/repositories/prisma/prisma-report-issuance-repository.js'
import { PrismaReportDraftsRepository } from '../src/repositories/prisma/prisma-report-drafts-repository.js'
import { PrismaServiceOrderRepository } from '../src/repositories/prisma/prisma-service-order-repository.js'
import { calculatePigments } from '../src/use-cases/pigment-analysis/calculate.js'
import { approvedCalculation } from '../src/use-cases/reports/approved-calculation.js'
import { requireReportResults } from '../src/use-cases/reports/require-report-results.js'
import { serviceOrderDetail } from '../src/use-cases/service-orders/service-order-detail.js'
import { calculateSoil, chargeUnit } from '../src/use-cases/soil-analysis/calculate.js'

const entry = (value: string) => ({ value, unit: chargeUnit })
const soil = calculateSoil({
 Ca: entry('2.5'), Mg: entry('1.4'), K: entry('2.2'), Na: entry('1.2'), 'H + Al': entry('4'), Al: entry('2'),
})
const highReading = {
 volumeMl: '1000', original: { before664: '1.1', before750: '0.1', after665: '0.5', after750: '0.1' },
}
const pigments = calculatePigments({
 volumeMl: '1000', original: { before664: '0.01', before750: '0.003', after665: '0.709', after750: '0.336' },
})
const stage = 'APPROVED' as const

it('reaproveita somente resultados aprovados e aptos das duas rotinas', () => {
 expect(approvedCalculation({ kind: 'SOIL', version: 1, stage, calculation: soil })?.rows
  .filter(row => row.id.includes('indice')).map(row => row.result))
  .toEqual(['7,30', '11,30', '9,30', '64,60', '21,51', '22,12', '12,39', '19,47', '35,40', '3,90', '1,79'])
 expect(approvedCalculation({ kind: 'PIGMENTS', version: 1, stage, calculation: pigments })?.rows)
  .toMatchObject([{ parameter: 'Clorofila a', result: '0,00' }, { parameter: 'Feofitina a', result: '50,23' }])
 expect(approvedCalculation({ kind: 'PIGMENTS', version: 1, stage, calculation: calculatePigments(highReading) })).toBeUndefined()
 expect(approvedCalculation({ kind: 'PIGMENTS', version: 1, stage, calculation: calculatePigments(highReading, 'spreadsheet') })).toBeUndefined()
 expect(approvedCalculation({ kind: 'PIGMENTS', version: 1, stage: 'DRAFT', calculation: pigments })).toBeUndefined()
})

it.runIf(process.env.RUN_POSTGRES_TESTS === 'true')('vincula versões aprovadas ao laudo da OS encerrada e valida a transferência', async () => {
 const url = new URL(process.env.DATABASE_URL ?? '')
 if (!['localhost','127.0.0.1','[::1]'].includes(url.hostname) || url.pathname !== '/iakilab_test')
  throw new Error('Use PostgreSQL local exclusivo iakilab_test.')
 const db = new PrismaClient()
 const [lab, other] = [randomUUID(), randomUUID()]
 const ids = { in: [lab, other] }
 const [actor, waterId, soilId, secondSoilId] = Array.from({length:4},()=>randomUUID())
 const repository = new PrismaReportDraftsRepository(db, lab)
 const orders = new PrismaServiceOrderRepository(db)
 const now = new Date()
 try {
  await db.laboratory.createMany({ data: [lab, other].map(id => ({ id, name: id, slug: id })) })
  const order = await db.serviceOrder.create({ data: { laboratoryId: lab, number: 'OS-1' } })
  await db.sample.createMany({ data: [waterId, soilId, secondSoilId].map((id, index) => ({
   id, laboratoryId: lab, serviceOrderId: order.id, identification: 'AM-' + index,
   type: index ? 'Solo' : 'Água', origin: 'Ponto', status: 'Em análise', analyses: [],
   collectedAt: now, inspectionDecision: 'ACCEPTED', receivedAt: now,
   receivedById: actor, receivedByName: 'Analista', arrivalCondition: 'Íntegra',
  })) })
  const second = calculateSoil({...soil.original,Ca:entry('8')})
  await db.soilAnalysis.createMany({ data: [
   { laboratoryId: lab, sampleId: waterId, kind: 'PIGMENTS', version: 1, stage, updatedBy: actor, calculation: pigments },
   { laboratoryId: lab, sampleId: soilId, kind: 'SOIL', version: 1, stage, updatedBy: actor, calculation: soil },
   { laboratoryId: lab, sampleId: secondSoilId, kind: 'SOIL', version: 1, stage, updatedBy: actor, calculation: second },
  ] })
  const detail = await serviceOrderDetail(orders, lab, order.id)
  const [waterSample, soilSample, secondSoilSample] = detail.samples
  const water = waterSample.approvedCalculation!
  const calculatedSoil = soilSample.approvedCalculation!
  const metadata = { templateVersion: '1', orderReference: order.number, municipality: 'Município', sampleType: 'Água',
   entryDate: '2026-12-08', collectionDate: '2026-12-08', sampleOrigin: 'Ponto', collectionAgent: 'Equipe' }
  const source = (id: string, version = 1) => ({
   orderId: order.id, sampleIds: [id], requestId: randomUUID(), bench: { [id]: '' }, calculations: { [id]: version },
  })
  const waterDraft = () => ({
   kind: 'WATER' as const, identification: 'Pigmentos', customerName: 'Cliente',
   draftData: { ...metadata, sampleCode: waterId, orderSource: source(waterId),
    waterResults: water.rows.map(row => ({ ...row, method: water.method, group: 'PHYSICOCHEMICAL', assayDate: '', reference: '' })),
   },
  })
  await expect(repository.createDraft(lab, actor, waterDraft())).rejects.toMatchObject({ code: 'REPORT_CALCULATION_REQUIRED' })
  await db.serviceOrder.update({ where: { id: order.id }, data: { operationalClosedAt: now } })
  const edited = waterDraft()
  edited.draftData.waterResults[1].result = '999'
  await expect(repository.createDraft(lab, actor, edited)).rejects.toMatchObject({ code: 'REPORT_CALCULATION_REFRESH' })
  const missing = waterDraft()
  missing.draftData.orderSource = source(waterId, 99)
  await expect(repository.createDraft(lab, actor, missing)).rejects.toMatchObject({ code: 'REPORT_CALCULATION_REQUIRED' })
  await expect(repository.createDraft(other, actor, waterDraft())).rejects.toMatchObject({ status: 404 })
  const validWater = waterDraft()
  const report = await repository.createDraft(lab, actor, validWater)
  expect(report).toMatchObject({ serviceOrderId: order.id })
  expect(() => requireReportResults('WATER', validWater.draftData)).not.toThrow()
  await expect(repository.transition(lab, report.id, {
   action: 'SUBMITTED', from: 'DRAFT', to: 'AWAITING_VALIDATION', actorId: actor, revision: 1,
  })).resolves.toMatchObject({ stage: 'AWAITING_VALIDATION' })
  const manualSource = { orderId: order.id, sampleIds: [soilId, secondSoilId], requestId: randomUUID(),
   bench: { [soilId]: '', [secondSoilId]: '' }, soilAnalysisRequired: true as const }
  const soilDraft = {
   kind: 'SOIL' as const, identification: 'Química do solo', customerName: 'Cliente',
   draftData: {
    ...metadata, property: 'Propriedade', orderSource: manualSource,
    soilParameters: calculatedSoil.rows.map(({ id, parameter, unit }) => ({
     id, parameter, unit, method: calculatedSoil.method, group: 'SOIL', reference: '',
    })),
    // Deliberately invert report columns relative to the OS order.
    soilSamples: [
     { id: secondSoilId, sheet: secondSoilSample.approvedCalculation! },
     { id: soilId, sheet: calculatedSoil },
    ].map(({ id, sheet }) => ({
     id, analyticalCode: id, identification: 'Talhão ' + id, depth: '',
     results: Object.fromEntries(sheet.rows.map(row => [row.id, row.result])),
    })),
   },
  }
  const base = await repository.createDraft(lab, actor, { ...soilDraft, draftData: {
   ...soilDraft.draftData, soilParameters: [], soilSamples: soilDraft.draftData.soilSamples.map(row=>({...row,results:{}})),
  } })
  const submit = { action:'SUBMITTED', from:'DRAFT', to:'AWAITING_VALIDATION', actorId:actor, revision:1 } as const
  await expect(repository.transition(lab, base.id, submit)).rejects.toMatchObject({ code:'REPORT_SOIL_APPROVAL_REQUIRED' })
  const applied = { ...soilDraft, draftData: { ...soilDraft.draftData, orderSource: {
   ...manualSource, calculations: { [soilId]: 1, [secondSoilId]: 1 },
  } } }
  expect(()=>requireReportResults('SOIL', applied.draftData)).not.toThrow()
  const edit = { action:'EDITED', from:'DRAFT', to:'DRAFT', actorId:actor, revision:1 } as const
  const swapped = {...applied,draftData:{...applied.draftData,soilSamples:applied.draftData.soilSamples.map((row,index)=>({
   ...row,results:applied.draftData.soilSamples[1-index].results,
  }))}}
  await expect(repository.transition(lab, base.id, {...edit,draft:swapped})).rejects.toMatchObject({ code:'REPORT_CALCULATION_REFRESH' })
  await expect(repository.transition(lab, base.id, {...edit,draft:applied})).resolves.toMatchObject({ revision:2 })
  await repository.transition(lab, base.id, {...submit, revision:2})
  await repository.transition(lab, base.id, { action:'VALIDATED', from:'AWAITING_VALIDATION', to:'VALIDATED', actorId:actor, revision:3 })
  const issuance = new PrismaReportIssuanceRepository(db)
  const claim = { laboratoryId:lab, reportId:base.id, revision:4, actorId:actor, attempt:randomUUID() }
  expect(await issuance.claim(claim, now, new Date(now.getTime()-120_000))).toBe(true)
  await db.soilAnalysis.create({data:{laboratoryId:lab,sampleId:soilId,kind:'SOIL',version:2,stage:'DRAFT',updatedBy:actor,calculation:soil}})
  await expect(issuance.complete(claim,'unused-test-code',{
   storageKey:'synthetic.pdf',sha256:'a'.repeat(64),byteLength:1,
  })).rejects.toMatchObject({ code:'REPORT_SOIL_ANALYSIS_CHANGED' })
  expect(await db.reportVersion.count({where:{laboratoryId:lab,reportId:base.id}})).toBe(0)
  await issuance.fail(claim,'REPORT_SOIL_ANALYSIS_CHANGED')
  await expect(repository.transition(lab, base.id, {
   action:'RETURNED', from:'VALIDATED', to:'DRAFT', actorId:actor, revision:5, reason:'Atualizar a ficha',
  })).resolves.toMatchObject({ stage:'DRAFT' })
 } finally {
  await db.reportEvent.deleteMany({ where: { laboratoryId: ids } })
  await db.report.deleteMany({ where: { laboratoryId: ids } })
  await db.soilAnalysis.deleteMany({ where: { laboratoryId: ids } })
  await db.sample.deleteMany({ where: { laboratoryId: ids } })
  await db.serviceOrder.deleteMany({ where: { laboratoryId: ids } })
  await db.laboratory.deleteMany({ where: { id: ids } })
  await db.$disconnect()
 }
})
