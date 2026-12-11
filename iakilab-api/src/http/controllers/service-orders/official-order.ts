import type { FastifyReply, FastifyRequest } from 'fastify'
import { z } from 'zod'
import type { OfficialOrderUseCase } from '../../../use-cases/service-orders/official-order.js'
import { identifier, scope } from '../request-scope.js'

export function officialOrder(useCase: OfficialOrderUseCase) {
  return {
    list: (request: FastifyRequest) => useCase.execute(scope(request), identifier(request), { action: 'list' }),
    publish: async (request: FastifyRequest, reply: FastifyReply) => {
      const { previous } = z.object({ previous: z.number().int().min(0).max(2_147_483_646) }).strict().parse(request.body)
      const result = await useCase.execute(scope(request), identifier(request), { action: 'publish', previous })
      return reply.code(201).send(result)
    },
    download: async (request: FastifyRequest, reply: FastifyReply) => {
      const { version } = z.object({ version: z.coerce.number().int().positive().max(2_147_483_647) }).parse(request.params)
      const bytes = await useCase.execute(scope(request), identifier(request), { action: 'download', version })
      return reply.type('application/pdf').header('Cache-Control', 'private, no-store')
        .header('Content-Disposition', 'inline; filename="ordem-de-servico-v' + version + '.pdf"').send(bytes)
    },
  }
}
