import {criterionSchema,criterionText} from './criteria.js'
import { z } from 'zod'
import { indicatorInputs, primaryKeys } from './soil-planning.js'
import { calculateSoil } from '../soil-analysis/calculate.js'
import { maxBenchParameters, benchFields, type Definition } from './calculation.js'

const label = z.string().trim().min(1).max(120)
const key = z.string().regex(/^[a-zA-Z][a-zA-Z0-9_-]{0,39}$/)
const item = z.strictObject({
  name: label, methodId:z.uuid().optional(), familyId: z.uuid().optional(), required: z.boolean(),
  parameters: z.array(z.strictObject({
    key, noCriterionReason:z.string().trim().min(1).max(500).optional(), position:z.number().int().nonnegative().optional(), analyticalMethod:label.optional(), reportGroup:label.optional(), criterion:criterionSchema.optional(), auxiliary:z.boolean().optional(), unit: z.string().max(40), expression: z.string().max(20), required: z.boolean(), reference: z.string().trim().max(160),
  })).max(maxBenchParameters).refine(rows => new Set(rows.map(row => row.key)).size === rows.length),
})
export const packageSchema = z.strictObject({
  name: label, potability:z.boolean().optional(), model:label.optional(), context:label.optional(), matrix: z.enum(['WATER','SOIL']), origin: z.string().trim().max(120), purpose: label,
  source: z.string().trim().max(160), validFrom: z.iso.date().optional(), validUntil: z.iso.date().optional(),
  items: z.array(item).min(1).max(24),
}).refine(value => {
  if(value.items.some(i=>i.parameters.some(p=>p.criterion?.operator==='Máximo por pH'&&(
    value.matrix!=='WATER'||value.source!=='CONAMA 357/2005'||!/^Água doce · classe [123](?: · |$)/.test(value.origin)||
    p.key!=='ammoniacal'||p.unit!=='mg/L N'||p.criterion.basis?.source!==value.source
  ))))return false
  if(value.items.some(i=>i.parameters.some(p=>p.criterion?.operator==='Máximo por ambiente'&&(
    value.matrix!=='WATER'||value.source!=='CONAMA 357/2005'||!/^Água doce · classe [123]$/.test(value.origin)||
    p.key!=='phosphorus'||p.unit!=='mg/L'||p.criterion.basis?.source!==value.source
  ))))return false
  const ids = value.items.flatMap(row => row.familyId ? [row.familyId] : [])
  if(value.items.some(i=>i.parameters.some(p=>p.criterion&&((p.criterion.basis&&p.criterion.basis.unit!==p.unit)||!value.source||criterionText(p.criterion)!==p.reference))))return false
  return new Set(ids).size === ids.length && (!value.validFrom || !value.validUntil || value.validFrom <= value.validUntil)
})
export const assignPackage = z.strictObject({
  action: z.literal('assign-package'), packageId: z.uuid(), orderId: z.uuid(), sampleId: z.uuid(),
  choices: z.array(z.strictObject({ methodId: z.uuid(), parameterKeys: z.array(key).max(maxBenchParameters) })).min(1).max(24),
})
export type PackageDefinition = z.infer<typeof packageSchema>
export type PackageAssignment = z.infer<typeof assignPackage>


export function serviceFields(definition:Definition){
  if(definition.kind==='DIRECT')return benchFields(definition)
  if(definition.kind==='PIGMENTS')return []
  return calculateSoil({},definition.massUnits,definition.sodium,definition.decimals).results.flatMap((row,i)=>{
    if(!definition.ratios&&i>=5&&i<=8)return []
    const key='index'+i
    return [{key,label:row.label,unit:row.unit,required:true,
      inputs:indicatorInputs(key,definition.sodium).map(n=>({key:'soil'+n,primary:primaryKeys[n]}))}]
  })
}

export function compatible(item:PackageDefinition['items'][number],definition:Definition){
  // Legacy whole-method assignments have no per-output list.
  if(!item.parameters.length)return definition.kind==='PIGMENTS'||(!item.methodId&&!(definition.kind==='DIRECT'&&definition.reportPanel))
  const fields=serviceFields(definition)
  return item.parameters.every(p=>fields.some(f=>p.key===f.key&&p.unit===f.unit&&
    p.expression===('expression' in f?f.expression??'':'')&&
    (!p.auxiliary||(definition.kind==='DIRECT'&&definition.reportPanel==='SOIL_PRIMARY'&&primaryKeys.some(k=>k===p.key)))))
}

export const isPrimary=(item:PackageDefinition['items'][number])=>
  item.parameters.some(p=>p.key.startsWith('soil-'))
