import { fieldRecord } from './field-record-input.js'
import { z } from 'zod'

const name=z.string().trim().min(1).max(200)
export const id=z.string().uuid().transform(value=>value.toLowerCase())
export const month=z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/)
const points=z.array(z.object({
 locality:name,location:name,collectionType:name,
 referencePoint:name.optional(),pointCode:name.optional(),interestedParty:name.optional(),protocol:name.optional(),
 samples:z.array(z.object({type:name,externalIdentification:name.optional(),bottles:z.number().int().min(1).max(20)}).strict()).min(1).max(10),
}).strict()).min(1).max(50)
const base=z.object({name,collectorId:id,points}).strict()
export const fieldPlan=base.extend({plannedDate:z.iso.date().transform(value=>new Date(value))})
export const recurringPlan=base.extend({
 recurrence:z.enum(['WEEKLY','MONTHLY']),day:z.number().int().min(0).max(31),
}).refine(plan=>plan.recurrence==='WEEKLY'?plan.day<=6:plan.day>=1)
export const fieldExecution=z.object({
 fieldRecord:fieldRecord.optional(),
 outcome:z.enum(['COLLECTED','PARTIAL','NOT_COLLECTED']),
 reason:z.string().trim().min(1).max(1000).optional(),
 observations:z.string().trim().min(1).max(2000).optional(),
 collectedAt:z.iso.datetime({offset:true}).transform(value=>new Date(value)).optional(),
 bottles:z.array(z.object({sampleId:id,number:z.number().int().min(1).max(20)}).strict()).max(200),
}).strict().refine(value=>(value.outcome==='COLLECTED'||!!value.reason)&&
 (value.outcome==='NOT_COLLECTED'?value.bottles.length===0&&!value.collectedAt:!!value.collectedAt&&value.bottles.length>0))
export const orderLink=z.object({orderId:id,sampleIds:z.array(id).min(1).max(500)
 .refine(ids=>new Set(ids).size===ids.length)}).strict()
