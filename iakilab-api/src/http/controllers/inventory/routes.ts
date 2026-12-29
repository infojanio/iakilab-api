import type { FastifyInstance } from 'fastify'
import type { AuthService } from '../../../use-cases/auth/auth-service.js'
import type { ManageInventoryUseCase } from '../../../use-cases/inventory/manage-inventory.js'
import { verifyJWT } from '../../middlewares/verify-jwt.js'
import { inventoryController } from './controller.js'

export async function inventoryRoutes(app: FastifyInstance, auth: AuthService, service: ManageInventoryUseCase) {
 const secure = { preHandler: verifyJWT(auth) }
 const controller = inventoryController(service)
 app.get('/inventory/availability', secure, controller.availability)
 app.get('/inventory', secure, controller.overview)
 app.get('/inventory/movements', secure, controller.movements)
 app.get('/inventory/catalog', secure, controller.catalog)
 app.post('/inventory/catalog/import', secure, controller.importCatalog)
 app.post('/inventory/items', secure, controller.createItem)
 app.put('/inventory/items/:id', secure, controller.updateItem)
 app.post('/inventory/lots', secure, controller.entry)
 app.post('/inventory/assays', secure, controller.assay)
 app.post('/inventory/movements', secure, controller.movement)
 app.put('/inventory/settings', secure, controller.settings)
 app.put('/inventory/preparations/:id', secure, controller.draft)
 app.post('/inventory/preparations/:id/finalize', secure, controller.finalize)
 app.post('/inventory/preparations/:id/reverse', secure, controller.reverse)
}
