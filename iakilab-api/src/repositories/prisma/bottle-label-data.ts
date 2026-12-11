import type { Prisma } from '@prisma/client'

export const bottleLabelSelect = {
  stopId:true, sampleId:true, number:true, labelNumber:true, collected:true, purpose:true, preservation:true,
  stop:{select:{pointCode:true,location:true,locality:true,collectedAt:true,fieldRecord:true,routeId:true,serviceOrder:{select:{number:true}}}},
  sample:{select:{id:true,identification:true,origin:true,type:true,depth:true,plot:true,property:true,
    collectionPoint:true,serviceOrder:{select:{number:true}},laboratory:{select:{name:true}}}},
} satisfies Prisma.CollectionBottleSelect

export type BottleLabelRow = Prisma.CollectionBottleGetPayload<{select:typeof bottleLabelSelect}>

export function bottleLabel(row:BottleLabelRow) {
  const {sample,stop}=row
  const record=stop.fieldRecord as {collectorName?:string}|null
  return {
    id:row.stopId+':'+row.sampleId+':'+row.number,
    sampleId:row.sampleId,routeId:stop.routeId,collected:row.collected,
    identification:sample.identification,origin:sample.origin,type:sample.type,laboratory:sample.laboratory.name,
    serviceOrderNumber:sample.serviceOrder?.number??stop.serviceOrder?.number,
    pointCode:stop.pointCode,location:stop.location,locality:stop.locality,depth:sample.depth,
    plot:sample.plot,property:sample.property,
    collectedAt:row.collected?stop.collectedAt:null,collector:row.collected?record?.collectorName:undefined,
    bottleNumber:row.number,code:'F-'+String(row.labelNumber).padStart(6,'0'),
    purpose:row.purpose,preservation:row.preservation,
  }
}

export type BottleLabel = ReturnType<typeof bottleLabel>
export type BottleReference = Pick<BottleLabelRow,'stopId'|'sampleId'|'number'>
