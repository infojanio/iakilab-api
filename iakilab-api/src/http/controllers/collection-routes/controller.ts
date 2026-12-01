import { preparationInput } from '../../../lib/collection-preparation-input.js'
import type { FastifyReply, FastifyRequest } from 'fastify'
import { z } from 'zod'
import type { ManageCollectionRoutesUseCase } from '../../../use-cases/collection-routes/manage-collection-routes.js'
import { identifier, scope } from '../request-scope.js'

const uuid = z.string().uuid().transform(id => id.toLowerCase())
const text = z.string().trim().min(1).max(200)
const monthSchema = z.object({ month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/), laboratoryId: uuid.optional() }).strict()
const plan = z.object({ plannedDate: z.iso.date().transform(value => new Date(value)), collector: text, collectorId: uuid.optional() }).strict()
const distinct = (values: string[]) => new Set(values).size === values.length
const stops = z.array(z.object({
  sampleId: uuid, location: text, sheet: text, bottles: z.number().int().min(1).max(20),
}).strict()).min(1).max(50).refine(rows => distinct(rows.map(row => row.sampleId)))
const create = plan.extend({ stops })
const edit = plan.extend({ stopIds: z.array(uuid).min(1).max(50).refine(distinct) })
const items = z.object({
  cooler: text.optional(), bottles: text.optional(), reagents: text.optional(),
  sheets: text.optional(), devices: text.optional(), preparation: preparationInput.optional(),
}).strict().refine(({ preparation, ...delivered }) =>
  Object.keys(delivered).length > 0 || Boolean(preparation?.deviceIds.length || preparation?.assignments.length))
const stopParams = z.object({ id: uuid, stopId: uuid })
const execution = z.object({
  outcome: z.enum(['COLLECTED', 'PARTIAL', 'NOT_COLLECTED']), reason: z.string().trim().min(1).max(1000).optional(),
}).strict().refine(value => value.outcome === 'COLLECTED' || value.reason !== undefined)

export function collectionRoutesController(useCase: ManageCollectionRoutesUseCase) {
  return {
    list(request: FastifyRequest) {
      const { month, laboratoryId } = monthSchema.parse(request.query)
      return useCase.execute({ actor: request.actor, laboratoryId }, { action: 'list', month })
    },
    candidates(request: FastifyRequest) {
      return useCase.execute(scope(request), { action: 'candidates' })
    },
    detail(request: FastifyRequest) {
      return useCase.execute(scope(request), { action: 'detail', id: identifier(request) })
    },
    async create(request: FastifyRequest, reply: FastifyReply) {
      const { stops, ...plan } = create.parse(request.body)
      return reply.code(201).send(await useCase.execute(scope(request), { action: 'create', plan, stops }))
    },
    edit(request: FastifyRequest) {
      const { stopIds, ...plan } = edit.parse(request.body)
      return useCase.execute(scope(request), { action: 'edit', id: identifier(request), plan, stopIds })
    },
    dispatch(request: FastifyRequest) {
      const { preparation, ...dispatchItems } = items.parse(request.body)
      return useCase.execute(scope(request), { action: 'dispatch', id: identifier(request), items: dispatchItems, preparation })
    },
    executeStop(request: FastifyRequest) {
      return useCase.execute(scope(request), { action: 'executeStop', ...stopParams.parse(request.params), ...execution.parse(request.body) })
    },
    async reschedule(request: FastifyRequest, reply: FastifyReply) {
      return reply.code(201).send(await useCase.execute(scope(request), {
        action: 'reschedule', ...stopParams.parse(request.params), plan: plan.parse(request.body),
      }))
    },
  }
}
