import type { FastifyReply, FastifyRequest } from 'fastify'
import { z } from 'zod'
import { identifier, scope } from '../request-scope.js'
import type { ManageCollectionPlanningUseCase } from '../../../use-cases/collection-routes/manage-collection-planning.js'
import { fieldExecution, fieldPlan, id, month, orderLink, recurringPlan } from '../../../lib/collection-planning-input.js'

export function planningController(service:ManageCollectionPlanningUseCase) {
 return {
  options:(req:FastifyRequest)=>service.execute(scope(req),{action:'options'}),
  async batch(req:FastifyRequest,reply:FastifyReply){
   const {entries}=z.object({entries:z.array(z.object({routeId:id,stopId:id,input:fieldExecution}).strict())
    .min(1).max(100).refine(rows=>new Set(rows.map(row=>row.stopId)).size===rows.length)}).strict().parse(req.body)
   await service.execute(scope(req),{action:'batch',id:identifier(req),entries})
   return reply.code(204).send()
  },
  collectors:(req:FastifyRequest)=>service.execute(scope(req),{action:'collectors'}),
  plans:(req:FastifyRequest)=>service.execute(scope(req),{action:'plans'}),
  savePlan:(req:FastifyRequest)=>service.execute(scope(req),{action:'savePlan',input:recurringPlan.parse(req.body)}),
  editPlan:(req:FastifyRequest)=>service.execute(scope(req),{action:'savePlan',id:identifier(req),input:recurringPlan.parse(req.body)}),
  generate:(req:FastifyRequest)=>service.execute(scope(req),{
   action:'generate',id:identifier(req),...z.object({month}).strict().parse(req.body),
  }),
  async create(req:FastifyRequest,reply:FastifyReply){
   return reply.code(201).send(await service.execute(scope(req),{action:'createField',input:fieldPlan.extend({orderId:id.optional()}).parse(req.body)}))
  },
  async execute(req:FastifyRequest,reply:FastifyReply) {
   await service.execute(scope(req),{action:'executeField',...z.object({id,stopId:id}).parse(req.params),input:fieldExecution.parse(req.body)})
   return reply.code(204).send()
  },
  async link(req:FastifyRequest,reply:FastifyReply){
   await service.execute(scope(req),{action:'link',id:identifier(req),...orderLink.parse(req.body)})
   return reply.code(204).send()
  },
  async complete(req:FastifyRequest,reply:FastifyReply){
   await service.execute(scope(req),{action:'complete',id:identifier(req)})
   return reply.code(204).send()
  },
 }
}
