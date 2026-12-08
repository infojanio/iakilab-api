import { preparationController } from './preparation-controller.js'
import type { ManageCollectionPreparationUseCase } from '../../../use-cases/collection-routes/manage-collection-preparation.js'
import { fieldController } from './field-controller.js'
import type { ManageFieldOperationsUseCase } from '../../../use-cases/collection-routes/manage-field-operations.js'
import { planningController } from './planning-controller.js'
import type { ManageCollectionPlanningUseCase } from '../../../use-cases/collection-routes/manage-collection-planning.js'
import type { FastifyInstance } from 'fastify'
import type { AuthService } from '../../../use-cases/auth/auth-service.js'
import type { ManageCollectionRoutesUseCase } from '../../../use-cases/collection-routes/manage-collection-routes.js'
import { verifyJWT } from '../../middlewares/verify-jwt.js'
import { collectionRoutesController } from './controller.js'

export async function collectionRoutes(app: FastifyInstance, auth: AuthService, useCase: ManageCollectionRoutesUseCase, planning?:ManageCollectionPlanningUseCase, operations?:ManageFieldOperationsUseCase, preparation?: ManageCollectionPreparationUseCase) {
  const secure = { preHandler: verifyJWT(auth) }
  const withPreparation = { ...secure, bodyLimit: 2 * 1024 * 1024 }
  const controller = collectionRoutesController(useCase)
  app.get('/collection-routes', secure, controller.list)
  app.get('/collection-routes/candidates', secure, controller.candidates)
  app.get('/collection-routes/:id', secure, controller.detail)
  app.post('/collection-routes', secure, controller.create)
  app.patch('/collection-routes/:id', secure, controller.edit)
  app.post('/collection-routes/:id/dispatch', withPreparation, controller.dispatch)
  app.post('/collection-routes/:id/stops/:stopId/execution', secure, controller.executeStop)
  app.post('/collection-routes/:id/stops/:stopId/reschedule', secure, controller.reschedule)
  if (preparation) {
    const prep = preparationController(preparation)
    app.get('/collection-routes/preparation', secure, prep.catalog)
    app.get('/collection-routes/preparation/equipment-catalog', secure, prep.equipmentCatalog)
    app.post('/collection-routes/preparation/equipment-catalog/import', secure, prep.importEquipment)
    app.get('/collection-routes/preparation/devices', secure, prep.equipment)
    app.get('/collection-routes/preparation/devices/:id', secure, prep.device)
    app.post('/collection-routes/preparation/device-categories', secure, prep.category)
    app.post('/collection-routes/preparation/devices/:id/returns', secure, prep.returnDevice)
    app.post('/collection-routes/preparation/devices', secure, prep.createDevice)
    app.put('/collection-routes/preparation/devices/:id', secure, prep.updateDevice)
    app.post('/collection-routes/preparation/devices/:id/events', secure, prep.event)
    app.get('/collection-routes/preparation/events/:id/evidence', secure, prep.evidence)
    app.post('/collection-routes/preparation/lots', secure, prep.createLot)
    app.put('/collection-routes/preparation/lots/:id', secure, prep.updateLot)
    app.put('/collection-routes/preparation/rules', secure, prep.rules)
    app.post('/collection-routes/:id/preparation/preview', withPreparation, prep.preview)
    app.put('/collection-routes/:id/preparation', withPreparation, prep.prepare)
  }
  if (planning) {
    const field=planningController(planning)
    app.get('/collection-routes/planning-options',secure,field.options)
    app.post('/service-orders/:id/field-execution',secure,field.batch)
    app.get('/collection-routes/collectors',secure,field.collectors)
    app.get('/collection-routes/plans',secure,field.plans)
    app.post('/collection-routes/plans',secure,field.savePlan)
    app.patch('/collection-routes/plans/:id',secure,field.editPlan)
    app.post('/collection-routes/plans/:id/generate',secure,field.generate)
    app.post('/collection-routes/field',secure,field.create)
    app.post('/collection-routes/:id/stops/:stopId/field-execution',secure,field.execute)
    app.post('/collection-routes/:id/link-order',secure,field.link)
    app.post('/collection-routes/:id/complete',secure,field.complete)
  }
  if(operations){
    const field=fieldController(operations)
    app.get('/collection-routes/corrections/:kind/:id',secure,field.corrections)
    app.post('/collection-routes/corrections/:kind/:id',secure,field.addCorrection)
    app.get('/collection-routes/field-profiles',secure,field.profiles)
    app.put('/collection-routes/field-profiles',secure,field.save)
    app.post('/collection-routes/:id/receive-box',secure,field.box)
    app.post('/collection-routes/recollection/:id',secure,field.recollect)
  }
}
