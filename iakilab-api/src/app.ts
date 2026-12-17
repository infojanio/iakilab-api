import {MissingProcedure} from './use-cases/bench/analytical.js'
import { backupRoutes } from './http/controllers/backups/routes.js'
import type { PlatformBackupUseCase } from './use-cases/backups/platform-backup.js'
import { inventoryRoutes } from './http/controllers/inventory/routes.js'
import { analysisWorklistRoutes } from './http/controllers/analysis-worklists/routes.js'
import type { ManageCollectionPreparationUseCase } from './use-cases/collection-routes/manage-collection-preparation.js'
import type { ManageFieldOperationsUseCase } from './use-cases/collection-routes/manage-field-operations.js'
import type { ManageCollectionPlanningUseCase } from './use-cases/collection-routes/manage-collection-planning.js'
import {
  reportIssuanceRoutes,
  type ReportIssuanceRoutesOptions,
} from './http/controllers/report-issuance/routes.js'
import multipart from '@fastify/multipart'
import { Prisma } from '@prisma/client'
import Fastify from 'fastify'
import jwt from '@fastify/jwt'
import cookie from '@fastify/cookie'
import cors from '@fastify/cors'
import rateLimit from '@fastify/rate-limit'
import { ZodError } from 'zod'
import { AppError, DispatchBlocked } from './domain.js'
import type { Config } from './config.js'
import type { makeAuthServices } from './use-cases/_factories/make-auth-services.js'
import type { makeReportReadingUseCases } from './use-cases/_factories/make-report-reading-use-cases.js'
import { authRoutes } from './http/controllers/auth/routes.js'
import { usersRoutes } from './http/controllers/users/routes.js'
import { reportsRoutes } from './http/controllers/reports/routes.js'
import { laboratoriesRoutes } from './http/controllers/laboratories/routes.js'
import { plansRoutes } from './http/controllers/plans/routes.js'
import { subscriptionsRoutes } from './http/controllers/subscriptions/routes.js'
import type { makePlatformUseCases } from './use-cases/_factories/make-platform-use-cases.js'
import { clientsRoutes } from './http/controllers/clients/routes.js'
import { collectionRoutes } from './http/controllers/collection-routes/routes.js'
import type { ManageCollectionRoutesUseCase } from './use-cases/collection-routes/manage-collection-routes.js'
import { serviceOrderRoutes } from './http/controllers/service-orders/routes.js'
import { samplesRoutes } from './http/controllers/samples/routes.js'
import { dashboardRoutes } from './http/controllers/dashboard/routes.js'
import { reportDraftRoutes } from './http/controllers/report-drafts/routes.js'
import type { makeLaboratoryUseCases } from './use-cases/_factories/make-laboratory-use-cases.js'
export async function buildApp(
  config: Config,
  services: {
    authentication: ReturnType<typeof makeAuthServices>
    reports: ReturnType<typeof makeReportReadingUseCases>
    issuance?: ReportIssuanceRoutesOptions
    collectionPreparation?: ManageCollectionPreparationUseCase
    fieldOperations?:ManageFieldOperationsUseCase
    collectionPlanning?: ManageCollectionPlanningUseCase
    collections?: ManageCollectionRoutesUseCase
    laboratory?: ReturnType<typeof makeLaboratoryUseCases>
    platformBackup?: PlatformBackupUseCase
    platform?: ReturnType<typeof makePlatformUseCases>
  },
  logger = false,
) {
  const app = Fastify({
    logger: logger
      ? {
          redact: [
            'req.headers.authorization',
            'req.url',
            'req.headers.cookie',
            'res.headers.set-cookie',
          ],
          level: 'info',
        }
      : false,
    bodyLimit: 65536,
    trustProxy: false,
  })
  await app.register(cookie)
  await app.register(multipart)
  await app.register(jwt, {
    secret: config.jwtSecret,
    sign: { iss: 'iakilab-homolog', aud: 'iakilab-admin' },
    verify: { allowedIss: 'iakilab-homolog', allowedAud: 'iakilab-admin' },
  })
  await app.register(cors, {
    origin: config.origins,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    exposedHeaders: ['Retry-After', 'Content-Disposition', 'X-Iakilab-Backup-Sha256'],
    allowedHeaders: ['Authorization', 'Content-Type'],
  })
  await app.register(rateLimit, { max: 120, timeWindow: '1 minute' })
  app.addHook('onSend', async (_req, reply) => {
    reply.header('Cache-Control', 'no-store')
    reply.header('X-Content-Type-Options', 'nosniff')
    reply.header('Referrer-Policy', 'no-referrer')
  })
  app.setErrorHandler((e, req, reply) => {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')
      return reply.status(409).send({ code: 'DUPLICATE_RECORD' })
    if (e instanceof ZodError)
      return reply.status(400).send({
        code: 'INVALID_REQUEST',
        message: 'Revise os campos enviados.',
      })
    if (e instanceof DispatchBlocked) return reply.status(e.status).send({ code: e.code, message: e.reasons.join(' '), reasons: e.reasons })
    if (e instanceof MissingProcedure) return reply.status(e.status).send({code:e.code,message:'Vincule um método analítico aprovado para '+e.parameter+'.'})
    if (e instanceof AppError) return reply.status(e.status).send({ code: e.code, message: e.code })
    const statusCode =
      e instanceof Error && 'statusCode' in e && typeof e.statusCode === 'number'
        ? e.statusCode
        : 500
    if (statusCode === 413) return reply.status(413).send({ code: 'PAYLOAD_TOO_LARGE' })
    if (statusCode === 429) return reply.status(429).send({ code: 'RATE_LIMITED' })
    if (statusCode < 500) return reply.status(statusCode).send({ code: 'INVALID_REQUEST' })
    req.log.error({ event: 'INTERNAL_ERROR', requestId: req.id })
    return reply.status(500).send({ code: 'INTERNAL_ERROR' })
  })
  const { auth } = services.authentication
  if (services.platformBackup) await backupRoutes(app, auth, services.platformBackup, Boolean(config.platformBackup))
  app.get('/health', async () => ({
    status: 'ok',
    environment: 'homologation',
  }))
  await authRoutes(app, services.authentication, config)
  await usersRoutes(app, services.authentication, services.platform?.users)
  await reportsRoutes(app, auth, services.reports)
  if (services.issuance) await reportIssuanceRoutes(app, auth, services.issuance)
  if (services.collections) await collectionRoutes(app, auth, services.collections, services.collectionPlanning, services.fieldOperations, services.collectionPreparation)
  if (services.laboratory) {
    if (services.laboratory.inventory) await inventoryRoutes(app, auth, services.laboratory.inventory)
    if (services.laboratory.analysisWorklists) await analysisWorklistRoutes(app, auth, services.laboratory.analysisWorklists)
    await clientsRoutes(app, auth, services.laboratory.clients)
    await samplesRoutes(app, auth, services.laboratory.samples)
    if (services.laboratory.orders) await serviceOrderRoutes(app, auth, services.laboratory.orders)
    await dashboardRoutes(app, auth, services.laboratory.dashboard)
    await reportDraftRoutes(app, auth, services.laboratory.drafts)
  }
  if (services.platform) {
    await laboratoriesRoutes(app, auth, services.platform.laboratories)
    await plansRoutes(app, auth, services.platform.plans)
    await subscriptionsRoutes(app, auth, services.platform.subscriptions)
  }
  return app
}
