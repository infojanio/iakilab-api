import type { FastifyRequest } from 'fastify'
import { z } from 'zod'
import type { PrintLabelsUseCase } from '../../../use-cases/samples/print-labels.js'
import { scope } from '../request-scope.js'

const id=z.uuid().transform(value=>value.toLowerCase())
const ref=z.object({stopId:id,sampleId:id,number:z.number().int().positive()}).strict()
const body=z.union([
  z.object({ids:z.array(id).min(1).refine(ids=>new Set(ids).size===ids.length),detailed:z.boolean().optional()}).strict(),
  z.object({bottles:z.array(ref).min(1).refine(rows=>new Set(rows.map(row=>JSON.stringify(row))).size===rows.length)}).strict(),
])
const metadata=z.object({purpose:z.string().trim().max(60).nullable(),preservation:z.string().trim().max(80).nullable()}).strict()
const code=z.string().regex(/^F-\d{6,10}$/i).transform(value=>Number(value.slice(2))).refine(value=>value>0&&value<=2147483647)

export function printLabels(service:PrintLabelsUseCase) {
  return (request:FastifyRequest)=>{
    const input=body.parse(request.body)
    return 'bottles' in input?service.bottles(scope(request),input.bottles):service.execute(scope(request),input.ids,input.detailed)
  }
}

export function bottleLabel(service:PrintLabelsUseCase,update=false) {
  return (request:FastifyRequest)=>{
    const params=z.object({code}).parse(request.params)
    return service.bottle(scope(request),params.code,update?metadata.parse(request.body):undefined)
  }
}
