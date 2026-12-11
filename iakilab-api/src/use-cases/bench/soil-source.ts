import { definitionSchema, type BenchCalculation, type Readings } from './calculation.js'

const primaryKeys = ['soil-2','soil-3','soil-9','soil-35','soil-6','soil-5'] as const
type Origin = {id:string;sampleId:string;revision:number;method:{definition:unknown};records:{stage:string;snapshot:unknown}[]}

export function soilPrimarySource(assays:Origin[], sampleId:string, pin:NonNullable<Readings['soilSource']>, approved:boolean) {
 const assay=assays.find(row=>row.id===pin.assayId&&row.sampleId===sampleId&&row.revision===pin.revision)
 const record=assay?.records[0]
 if(!assay||!record||(approved&&record.stage!=='APPROVED'))return undefined
 const method=definitionSchema.parse(assay.method.definition)
 if(method.kind!=='DIRECT'||method.reportPanel!=='SOIL_PRIMARY')return undefined
 const original=(record.snapshot as BenchCalculation).original
 return {stage:record.stage, cells:Object.fromEntries(primaryKeys.flatMap((key,index)=>{
  const raw=original.cells[key]
  const field=method.parameters.find(parameter=>parameter.key===key)
  const unit=original.details?.[key]?.unit||field?.unit
  return raw && unit && /^([<>≤≥])?\s*\d+(?:[.,]\d+)?$/.test(raw)?[['soil'+index,raw+' '+unit]]:[]
 }))}
}
