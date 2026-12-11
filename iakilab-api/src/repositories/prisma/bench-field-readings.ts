import type { Prisma } from '@prisma/client'

export const benchFieldSource = {
  where: { collected: true },
  select: { stop: { select: { id: true, fieldRecord: true } } },
} satisfies Prisma.Sample$collectionBottlesArgs

const day = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' })
const aliases: Record<string,string> = {
  'cloro livre':'freeChlorine','cloro residual livre':'freeChlorine',
  'cloro total':'totalChlorine','cloro residual total':'totalChlorine',
  temperatura:'waterTemperature','temperatura da agua':'waterTemperature',
  ph:'ph',turbidez:'turbidity','cor aparente':'apparentColor',
  condutividade:'conductivity','condutividade eletrica':'conductivity',fluoreto:'fluoride',
}
type Reading = { sampleId?:string; parameter?:string; value?:string; notApplicable?:boolean; unit?:string; measuredAt?:string }
type Source = { stop:{ id:string; fieldRecord:unknown } }

export function benchFieldReadings(sampleId:string, bottles:Source[]) {
  const stops = new Map(bottles.map(({stop})=>[stop.id,stop]))
  return Array.from(stops.values()).flatMap(stop=>{
    const measurements=(stop.fieldRecord as {measurements?:Reading[]}|null)?.measurements
    return (Array.isArray(measurements)?measurements:[]).flatMap((row,index)=>{
      if(row.notApplicable || row.sampleId&&row.sampleId!==sampleId || typeof row.value!=='string' || !row.value.trim() || !row.measuredAt) return []
      const key=aliases[row.parameter?.normalize('NFD').replace(/\p{Diacritic}/gu,'').trim().toLowerCase()??'']
      const stamp=new Date(row.measuredAt)
      if(!key || !Number.isFinite(stamp.getTime()))return []
      return [{id:stop.id+':'+index,key,parameter:row.parameter!,value:row.value.trim(),unit:row.unit??'',date:day.format(stamp)}]
    })
  })
}
