import type { FastifyRequest } from 'fastify'
import { z } from 'zod'
import { assayInput, catalogImportInput, draftInput, entryInput, itemInput, movementFilters, movementInput, reverseInput, revision, settingsInput } from '../../../use-cases/inventory/input.js'
import type { ManageInventoryUseCase } from '../../../use-cases/inventory/manage-inventory.js'
import { identifier, scope } from '../request-scope.js'

export function inventoryController(service: ManageInventoryUseCase) {
 return {
  availability: (request: FastifyRequest) => service.execute(scope(request), { action: 'availability' }),
  overview: (request: FastifyRequest) => service.execute(scope(request), { action: 'overview' }),
  movements(request: FastifyRequest) {
   const { laboratoryId, ...query } = z.object({ laboratoryId: z.uuid().optional() }).passthrough().parse(request.query)
   return service.execute({ actor: request.actor, laboratoryId }, { action: 'movements', filters: movementFilters.parse(query) })
  },
  catalog: (request: FastifyRequest) => service.execute(scope(request), { action: 'catalog' }),
  importCatalog: (request: FastifyRequest) => service.execute(scope(request), {
   action: 'importCatalog', data: catalogImportInput.parse(request.body),
  }),
  createItem: (request: FastifyRequest) => service.execute(scope(request), { action: 'item', data: itemInput.parse(request.body) }),
  updateItem: (request: FastifyRequest) => service.execute(scope(request), { action: 'item', id: identifier(request), data: itemInput.parse(request.body) }),
  entry: (request: FastifyRequest) => service.execute(scope(request), { action: 'entry', data: entryInput.parse(request.body) }),
  assay: (request:FastifyRequest)=>service.execute(scope(request),{action:'assay',data:assayInput.parse(request.body)}),
  movement: (request: FastifyRequest) => service.execute(scope(request), { action: 'movement', data: movementInput.parse(request.body) }),
  settings: (request: FastifyRequest) => service.execute(scope(request), { action: 'settings', ...settingsInput.parse(request.body) }),
  draft: (request: FastifyRequest) => service.execute(scope(request), { action: 'draft', id: identifier(request), data: draftInput.parse(request.body) }),
  finalize: (request: FastifyRequest) => service.execute(scope(request), {
   action: 'finalize', id: identifier(request), ...z.object({ revision }).strict().parse(request.body),
  }),
  reverse: (request: FastifyRequest) => service.execute(scope(request), {
   action: 'reverse', id: identifier(request), ...reverseInput.parse(request.body),
  }),
 }
}
