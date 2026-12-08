import { z } from 'zod'

const text = z.string().trim().min(1).max(500)
const uuid = z.string().uuid().transform(value=>value.toLowerCase())
export const instant = z.iso.datetime({offset:true})
export const decimal = z.string().trim().regex(/^[+-]?\d{1,9}([.,]\d{1,8})?$/).transform(value=>value.replace(',','.'))
export const fieldProfile = z.object({
 collectionType:text,
 parameters:z.array(z.object({
  name:text,unit:z.string().trim().max(30),required:z.boolean(),level:z.enum(['POINT','SAMPLE']),
 }).strict()).max(30).refine(rows=>new Set(rows.map(row=>row.name.toLocaleLowerCase('pt-BR'))).size===rows.length),
}).strict()
const condition = z.enum(['YES','NO','UNKNOWN','NOT_APPLICABLE'])
export const fieldRecord = z.object({
 collectorId:uuid,conditions:text.optional(),rainToday:condition,rainYesterday:condition,
 measurements:z.array(z.object({
  parameter:text,sampleId:uuid.optional(),value:decimal.optional(),notApplicable:z.literal(true).optional(),
  measuredAt:instant.optional(), equipmentId:uuid.optional(),
 }).strict().refine(row=>row.notApplicable?!row.value&&!row.measuredAt&&!row.equipmentId:row.value!==undefined&&!!row.measuredAt)).max(300),
}).strict()
export const boxReceipt = z.object({
 arrivedAt:instant,temperature:decimal.optional(),condition:text,storage:text,
}).strict()
export const sampleArrival = z.object({
 routeId:uuid,temperature:decimal.optional(),storage:text.optional(),
 receivedBottles:z.array(z.number().int().min(1).max(20)).max(20)
  .refine(rows=>new Set(rows).size===rows.length),
 discrepancy:text.optional(),
}).strict()
export type FieldProfileInput=z.output<typeof fieldProfile>
export type FieldRecordInput=z.output<typeof fieldRecord>
export type BoxReceiptInput=z.output<typeof boxReceipt>
export type SampleArrivalInput=z.output<typeof sampleArrival>
