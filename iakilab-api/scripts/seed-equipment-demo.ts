import { PrismaClient } from '@prisma/client'
import { randomUUID } from 'node:crypto'
import { equipmentDay, equipmentProfile } from '../src/lib/equipment.js'
import { PrismaCollectionPreparationRepository } from '../src/repositories/prisma/prisma-collection-preparation-repository.js'

const url = new URL(process.env.DATABASE_URL ?? '')
if (process.env.RUN_POSTGRES_TESTS !== 'true' || !['localhost','127.0.0.1','[::1]'].includes(url.hostname) || url.pathname !== '/iakilab_test')
 throw new Error('Use RUN_POSTGRES_TESTS=true e o banco local iakilab_test.')

const db = new PrismaClient()
const repository = new PrismaCollectionPreparationRepository(db)
const slug = 'equipamentos-demonstracao'
const name = 'Laboratório fictício de equipamentos'
const users = { id: randomUUID(), name: 'Equipe demonstrativa' }
const devices = [
 ['pHmetro portátil','pHmetro','Instrumentos de medição','FIELD',['pH','Temperatura']],
 ['Turbidímetro','Turbidímetro','Instrumentos de medição','BOTH',['Turbidez']],
 ['Colorímetro','Colorímetro','Equipamentos analíticos','FIELD',['Cloro residual livre','Cloro residual total']],
 ['Medidor multiparâmetro','Medidor multiparâmetro','Instrumentos de medição','BOTH',['pH','Oxigênio dissolvido','Temperatura','Condutividade elétrica']],
 ['Espectrofotômetro','Espectrofotômetro','Equipamentos analíticos','LABORATORY',['Cor aparente','Fósforo']],
 ['Fotômetro de chama','Fotômetro de chama','Equipamentos analíticos','LABORATORY',['Potássio','Sódio']],
 ['Balança analítica','Balança analítica','Equipamentos de pesagem','LABORATORY',['Massa']],
 ['Estufa','Estufa','Equipamentos térmicos','LABORATORY',['Temperatura']],
 ['Refrigerador','Refrigerador','Equipamentos de conservação','LABORATORY',['Temperatura']],
 ['Agitador magnético','Agitador magnético','Equipamentos de preparação','LABORATORY',[]],
] as const

try {
 const existing = await db.laboratory.findUnique({ where: { slug } })
 if (existing && existing.name !== name) throw new Error('Identificador já reservado por outro laboratório.')
 const lab = existing ?? await db.laboratory.create({ data: { slug, name } })
 const day = (offset: number) => equipmentDay(new Date(Date.now() + offset * 86400000))
 for (const [index, [name, type, category, usage, parameters]] of devices.entries()) {
  const code = 'EQP-' + String(index + 1).padStart(3, '0')
  if (await db.fieldDevice.findUnique({ where: { laboratoryId_code: { laboratoryId: lab.id, code } } })) continue
  const profile = equipmentProfile.parse({
   category, usage, status: index === 3 ? 'MAINTENANCE' : 'AVAILABLE',
   controls: index === 1 || index === 2 ? { calibration: { initialNext: day(index === 1 ? 7 : -7), block: true } }
    : index === 4 ? { verification: { block: true } } : {},
  })
  const device = await repository.saveDevice(lab.id, undefined, { code, type, name, active: true, profile, parameters: [...parameters] }, users)
  if (index === 5) await repository.addEvent(lab.id, device.id, {
   kind: 'VERIFICATION', result: 'FAILED', occurredAt: new Date().toISOString(), responsible: users.name,
   procedure: 'Controle demonstrativo', standards: [], readings: [],
  }, users)
 }
 console.log('Equipamentos demonstrativos cadastrados somente no laboratório fictício', lab.id)
} finally {
 await db.$disconnect()
}
