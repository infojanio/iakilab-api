import { expect, it } from 'vitest'
import type { ServiceOrderDetail } from '../src/repositories/prisma/Iprisma/service-order-repository.js'
import { serviceOrderGuide } from '../src/use-cases/service-orders/service-order-guide.js'
import { serviceOrderNextStep } from '../src/use-cases/service-orders/service-order-next-step.js'

const date = new Date('2026-12-07T14:00:00Z')
type Sample = ServiceOrderDetail['samples'][number]
function sample(id: string, fields: Partial<Sample> = {}): Sample {
 return {
  id, type: 'Água', identification: id, active: true, collectedAt: date, inspectionDecision: null,
  analysisResult: null, analysisStartedAt: null, recollectionResolvedAt: null, collectionBottles: [], collectionStops: [],
  ...fields,
 } as Sample
}
function order(fields: Partial<ServiceOrderDetail> = {}): ServiceOrderDetail {
 return { sampleOrigin: 'EXTERNAL_DELIVERY', visitCompletedAt: null, samples: [], collectionStops: [], reports: [], ...fields } as ServiceOrderDetail
}

it('prioriza o ponto de coleta pendente sem esconder a amostra já coletada', () => {
 const route = { id:'rota', name:'Rota água', plannedDate:date, collector:'Coletador', dispatchedAt:date, stops:[{id:'02'}] }
 const first = { id:'01', location:'Captação', locality:null, outcome:'COLLECTED' as const, route }
 const second = { id:'02', location:'Saída do reservatório', locality:null, outcome:null, route }
 const guide = serviceOrderGuide(order({ sampleOrigin:'OWN_COLLECTION', samples:[
  sample('P01',{collectionBottles:[{collected:true,stop:first}]}),
  sample('P02',{collectedAt:null,collectionBottles:[{collected:false,stop:second}]}),
 ] }))
 expect(guide.next).toMatchObject({ kind:'FIELD', stopId:'02', routeId:'rota' })
 expect(guide.samples).toMatchObject([
  { sampleId:'P01', next:{kind:'BOX'} }, { sampleId:'P02', next:{kind:'FIELD'} },
 ])
})

it('mantém a amostra restante aberta quando uma parte do atendimento já tem laudo emitido', () => {
 const data = order({ samples:[
  sample('entrega-1',{inspectionDecision:'ACCEPTED',analysisResult:'pH: 7'}),
  sample('entrega-2',{inspectionDecision:'ACCEPTED_WITH_RESERVATION',analysisResult:'pH: 7'}),
 ], reports:[{
  id:'laudo-1', identification:'L-01', stage:'ISSUED',
  versions:[{signatureStatus:'VERIFIED'}],
  draftData:{orderSource:{orderId:'ordem',sampleIds:['entrega-1'],requestId:'id',bench:{}}},
 }] })
 expect(serviceOrderNextStep(data)).toBe('LINK_REPORT')
 const guide = serviceOrderGuide(data)
 expect(guide.next).toMatchObject({kind:'CREATE_REPORT',sampleId:'entrega-2'})
 expect(guide.samples[0]?.next).toMatchObject({kind:'OPEN_REPORT',reportId:'laudo-1'})
 expect(serviceOrderGuide(order({samples:[sample('entregue')]})).next).toMatchObject({kind:'INSPECT',sampleId:'entregue'})
})
