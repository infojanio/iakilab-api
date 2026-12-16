import { officialOrder } from './official-order.js'
import { bench } from './bench.js'
import { confirmOrderCollection, receiveServiceOrder } from './receive-service-order.js'
import { pigmentAnalysis } from '../samples/pigment-analysis.js'
import type { FastifyInstance } from 'fastify'
import type { AuthService } from '../../../use-cases/auth/auth-service.js'
import type { makeLaboratoryUseCases } from '../../../use-cases/_factories/make-laboratory-use-cases.js'
import { verifyJWT } from '../../middlewares/verify-jwt.js'

import { listServiceOrders } from './list-service-orders.js'
import { createServiceOrder } from './create-service-order.js'
import { getServiceOrder } from './get-service-order.js'
import { completeServiceOrderVisit } from './complete-service-order-visit.js'
import { attachSampleToServiceOrder } from './attach-sample-to-service-order.js'
import { detachSampleFromServiceOrder } from './detach-sample-from-service-order.js'
import { attachReportToServiceOrder } from './attach-report-to-service-order.js'

export async function serviceOrderRoutes(
  app: FastifyInstance,
  auth: AuthService,
  operations: NonNullable<ReturnType<typeof makeLaboratoryUseCases>['orders']>,
) {
  const secure = { preHandler: verifyJWT(auth) }
  if (operations.bench) {
    app.get("/bench", secure, bench(operations.bench))
    app.post("/bench", { ...secure, bodyLimit: 1024 * 1024 }, bench(operations.bench, true))
  }
  if (operations.officialOrder) {
    const handlers = officialOrder(operations.officialOrder)
    const path = '/service-orders/:id/official-pdfs'
    app.get(path, secure, handlers.list)
    app.post(path, secure, handlers.publish)
    app.get(path + '/:version', secure, handlers.download)
  }
  app.get('/service-orders', secure, listServiceOrders(operations.listServiceOrders))
  app.post('/service-orders', secure, createServiceOrder(operations.createServiceOrder))
  if (operations.pigmentAnalysis) {
    const path = '/service-orders/:id/pigment-analysis'
    app.get(path, secure, pigmentAnalysis(operations.pigmentAnalysis, 'order'))
    app.post(path, secure, pigmentAnalysis(operations.pigmentAnalysis, 'batch'))
  }
  app.get('/service-orders/:id', secure, getServiceOrder(operations.getServiceOrder))
  app.post('/service-orders/:id/collection-confirmation', secure, confirmOrderCollection(operations.receiveServiceOrder))
  app.post('/service-orders/:id/reception', secure, receiveServiceOrder(operations.receiveServiceOrder))
  app.post(
    '/service-orders/:id/visit/complete',
    secure,
    completeServiceOrderVisit(operations.completeServiceOrderVisit),
  )
  app.post(
    '/service-orders/:id/samples',
    secure,
    attachSampleToServiceOrder(operations.attachSampleToServiceOrder),
  )
  app.delete(
    '/service-orders/:id/samples/:sampleId',
    secure,
    detachSampleFromServiceOrder(operations.detachSampleFromServiceOrder),
  )
  app.post(
    '/service-orders/:id/reports',
    secure,
    attachReportToServiceOrder(operations.attachReportToServiceOrder),
  )
}
