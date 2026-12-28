import type { FastifyRequest } from 'fastify'
import { z } from 'zod'
import { benchCommand, type ManageBenchUseCase } from '../../../use-cases/bench/manage-bench.js'

export function bench(service:ManageBenchUseCase, write=false) {
  return (request:FastifyRequest) => {
    const {laboratoryId,orderId,versions}=z.object({versions:z.literal('all').optional(),laboratoryId:z.uuid().optional(),orderId:z.uuid().optional()}).strict().parse(request.query)
    return service.execute({actor:request.actor,laboratoryId},write?benchCommand.parse(request.body):{action:'list',orderId,versions})
  }
}
