import type { FastifyReply, FastifyRequest } from 'fastify'
import { z } from 'zod'
import { boxReceipt, fieldProfile } from '../../../lib/field-record-input.js'
import type { ManageFieldOperationsUseCase } from '../../../use-cases/collection-routes/manage-field-operations.js'
import { identifier, scope } from '../request-scope.js'

const recollection = z.union([
 z.object({routeId:z.string().uuid()}).strict(),
 z.object({plannedDate:z.iso.date().transform(value=>new Date(value)),collectorId:z.string().uuid()}).strict(),
])
const correctionTarget=z.object({id:z.string().uuid(),kind:z.enum(['FIELD','BOX','INSPECTION'])})
const correction=z.object({reason:z.string().trim().min(1).max(1000),description:z.string().trim().min(1).max(2000)}).strict()

export function fieldController(service:ManageFieldOperationsUseCase){
 return {
  corrections:(req:FastifyRequest)=>service.execute(scope(req),{action:'corrections',...correctionTarget.parse(req.params)}),
  addCorrection:(req:FastifyRequest)=>service.execute(scope(req),{
   action:'correction',...correctionTarget.parse(req.params),data:correction.parse(req.body),
  }),
  profiles:(req:FastifyRequest)=>service.execute(scope(req),{action:'profiles'}),
  save:(req:FastifyRequest)=>service.execute(scope(req),{action:'profile',data:fieldProfile.parse(req.body)}),
  async box(req:FastifyRequest,reply:FastifyReply){
   await service.execute(scope(req),{action:'box',id:identifier(req),data:boxReceipt.parse(req.body)})
   return reply.code(204).send()
  },
  async recollect(req:FastifyRequest,reply:FastifyReply){
   return reply.code(201).send(await service.execute(scope(req),{
    action:'recollect',id:identifier(req),plan:recollection.parse(req.body),
   }))
  },
 }
}
