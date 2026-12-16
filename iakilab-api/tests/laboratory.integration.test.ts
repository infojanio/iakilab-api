import { makeGetSignerStatusUseCase } from '../src/use-cases/_factories/make-get-signer-status-use-case.js'
import { PrismaCollectionPreparationRepository } from '../src/repositories/prisma/prisma-collection-preparation-repository.js'
import { makeCollectionPreparationUseCase } from '../src/use-cases/_factories/make-collection-preparation-use-case.js'
import { PrismaFieldOperationsRepository } from '../src/repositories/prisma/prisma-field-operations-repository.js'
import { makeFieldOperationsUseCase } from '../src/use-cases/_factories/make-field-operations-use-case.js'
import { PrismaCollectionPlanningRepository } from '../src/repositories/prisma/prisma-collection-planning-repository.js'
import { makeCollectionPlanningUseCase } from '../src/use-cases/_factories/make-collection-planning-use-case.js'
import { PrismaCollectionRoutesRepository } from '../src/repositories/prisma/prisma-collection-routes-repository.js'
import { makeCollectionRoutesUseCase } from '../src/use-cases/_factories/make-collection-routes-use-case.js'
import type { InjectOptions } from 'fastify'
import { PrismaServiceOrderRepository } from '../src/repositories/prisma/prisma-service-order-repository.js'
import { PDFDocument } from 'pdf-lib'
import QRCode from 'qrcode'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { writeFile } from 'node:fs/promises'
import { PdfA1 } from '../src/lib/pdf-a1.js'
import { PrismaReportIssuanceRepository } from '../src/repositories/prisma/prisma-report-issuance-repository.js'
import { makeIssueReportUseCase } from '../src/use-cases/_factories/make-issue-report-use-case.js'
import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { hash } from 'bcryptjs'
import { afterAll, describe, expect, it } from 'vitest'
import { PrismaClient } from '@prisma/client'
import { buildApp } from '../src/app.js'
import { LocalPdfStorage } from '../src/lib/pdf-storage.js'
import { PrismaAuthRepository } from '../src/repositories/prisma/prisma-auth-repository.js'
import { PrismaReportsRepository } from '../src/repositories/prisma/prisma-reports-repository.js'
import { PrismaClientsRepository } from '../src/repositories/prisma/prisma-clients-repository.js'
import { PrismaSamplesRepository } from '../src/repositories/prisma/prisma-samples-repository.js'
import { PrismaDashboardRepository } from '../src/repositories/prisma/prisma-dashboard-repository.js'
import { PrismaReportDraftsRepository } from '../src/repositories/prisma/prisma-report-drafts-repository.js'
import { makeAuthServices } from '../src/use-cases/_factories/make-auth-services.js'
import {makeLaboratoryUseCases} from '../src/use-cases/_factories/make-laboratory-use-cases.js'
import { PrismaUsersRepository } from '../src/repositories/prisma/prisma-users-repository.js'
import { PrismaLaboratoriesRepository } from '../src/repositories/prisma/prisma-laboratories-repository.js'
import { PrismaPlansRepository } from '../src/repositories/prisma/prisma-plans-repository.js'
import { PrismaSubscriptionsRepository } from '../src/repositories/prisma/prisma-subscriptions-repository.js'
import {makePlatformUseCases} from '../src/use-cases/_factories/make-platform-use-cases.js'
import { makeStartRectificationUseCase } from '../src/use-cases/_factories/make-start-rectification-use-case.js'
import { makeRectificationHistoryUseCase } from '../src/use-cases/_factories/make-rectification-history-use-case.js'
import { makeReportIssuanceUseCases, makePublicReportUseCases } from '../src/use-cases/_factories/make-report-issuance-use-cases.js'
import { makeReportReadingUseCases } from '../src/use-cases/_factories/make-report-reading-use-cases.js'

const enabled = process.env.RUN_POSTGRES_TESTS === 'true'
describe.runIf(enabled)('fluxo de laboratório em PostgreSQL', () => {
  const ids: string[] = []
  const users: string[] = []
  const planIds: string[] = []
  const extraLabIds: string[] = []
  let db: PrismaClient
  let storageDir: string

  afterAll(async () => {
    if (db) {
      const laboratoryId = { in: [...ids, ...extraLabIds] }
      await db.subscriptionEvent.deleteMany({ where: { laboratoryId } })
      await db.subscription.deleteMany({ where: { laboratoryId } })
      await db.plan.deleteMany({ where: { id: { in: planIds } } })
      await db.reportEvent.deleteMany({ where: { laboratoryId } })
      await db.reportFile.deleteMany({ where: { laboratoryId } })
      await db.reportVersion.deleteMany({ where: { laboratoryId } })
      await db.report.deleteMany({ where: { laboratoryId } })
      await db.fieldDeviceAllocation.deleteMany({where:{laboratoryId}})
      await db.fieldDeviceParameter.deleteMany({where:{laboratoryId}})
      await db.fieldDeviceEvent.deleteMany({where:{laboratoryId}})
      await db.fieldDevice.deleteMany({where:{laboratoryId}})
      await db.bottlePrepLot.deleteMany({where:{laboratoryId}})
      await db.dispatchRule.deleteMany({where:{laboratoryId}})
      await db.fieldCorrection.deleteMany({where:{laboratoryId}})
      await db.fieldProfile.deleteMany({where:{laboratoryId}})
      await db.collectionBottle.deleteMany({where:{laboratoryId}})
      await db.collectionStop.deleteMany({ where: { laboratoryId } })
      await db.collectionRoute.deleteMany({ where: { laboratoryId } })
      await db.collectionPlan.deleteMany({where:{laboratoryId}})
      await db.sample.deleteMany({ where: { laboratoryId } })
      await db.serviceOrder.deleteMany({ where: { laboratoryId } })
      await db.client.deleteMany({ where: { laboratoryId } })
      await db.session.deleteMany({ where: { userId: { in: users } } })
      await db.laboratoryMembership.deleteMany({ where: { laboratoryId } })
      await db.passwordReset.deleteMany({ where: { userId: { in: users } } })
      await db.user.deleteMany({ where: { id: { in: users } } })
      await db.laboratory.deleteMany({ where: { id: laboratoryId } })
      await db.$disconnect()
    }
    if (storageDir) await rm(storageDir, { recursive: true, force: true })
  })

  it('isola cadastros e preserva a emissão, a retificação e os PDFs históricos', async () => {
    const url = new URL(process.env.DATABASE_URL ?? '')
    if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) || url.pathname !== '/iakilab_test')
      throw new Error('Use PostgreSQL local exclusivo iakilab_test.')
    db = new PrismaClient()
    storageDir = await mkdtemp(join(tmpdir(), 'iakilab-pdf-test-'))
    const password = 'fixture-password-123'
    const digest = await hash(password, 4)
    for (const role of ['ADMIN', 'ADMIN', 'ANALISTA'] as const) {
      const id = randomUUID()
      const laboratoryId = role === 'ANALISTA' ? ids[0] : id
      if (role !== 'ANALISTA') {
        await db.laboratory.create({ data: { id, name: id, slug: id } })
        ids.push(id)
      }
      await db.user.create({ data: {
        id, name: id, email: id + '@example.test', passwordHash: digest,
        memberships: { create: { laboratoryId, role } },
      } })
      users.push(id)
    }
    const globalId = randomUUID()
    await db.user.create({ data: { id: globalId, name: 'Platform test', email: globalId + '@example.test', passwordHash: digest, globalRole: 'SUPER_ADMIN' } })
    users.push(globalId)
    const origin = 'http://localhost:5173'
    const delivery: { token?: string; fail: boolean } = { fail: false }
    const authentication = makeAuthServices(new PrismaAuthRepository(db), digest, {
      async sendRecovery(_email, token) {
        if (delivery.fail) throw new Error('Simulated email failure')
        delivery.token = token
      },
    })
    const { auth } = authentication
    const repo = new PrismaReportsRepository(db)
    const storage = new LocalPdfStorage(storageDir)
    const issuance = new PrismaReportIssuanceRepository(db)
    const testA1 = process.env.TEST_A1_DIRECTORY
    const python = process.env.TEST_A1_PYTHON || 'python3'
    const credentials = testA1 && {
      python, trustRoot: join(testA1, 'root.pem'), certificate: join(testA1, 'signer.p12'),
      passwordFile: join(testA1, 'password'),
    }
    const realSigner = credentials ? new PdfA1(credentials) : undefined
    let activeSigner = realSigner
    let failNext = true
    const issue = makeIssueReportUseCase(authentication.getLaboratoryProfile, repo, issuance, storage, id => id === ids[0] ? {
      publicOrigin: origin, signer: {
        async signAndVerify(bytes) {
          if (failNext || !activeSigner) throw new Error('Simulated signing failure')
          return activeSigner.signAndVerify(bytes)
        },
      },
    } : undefined, true)
    const app = await buildApp({ jwtSecret: 'z'.repeat(64), origins: [origin], cookieSecure: false, storageRoot: storageDir }, {
      issuance: { issue, getSignerStatus: makeGetSignerStatusUseCase(auth, id =>
        id===ids[0] && realSigner ? {publicOrigin:origin,signer:realSigner} : undefined),
        publicReport: makePublicReportUseCases(issuance, storage), rectification: { startRectification: makeStartRectificationUseCase(auth, repo, issuance, true), rectificationHistory: makeRectificationHistoryUseCase(auth, repo, issuance, true) } },
      collectionPreparation: makeCollectionPreparationUseCase(auth,new PrismaCollectionPreparationRepository(db),storage),
      fieldOperations: makeFieldOperationsUseCase(auth,new PrismaFieldOperationsRepository(db)),
      collectionPlanning: makeCollectionPlanningUseCase(auth,new PrismaCollectionPlanningRepository(db)),
      collections: makeCollectionRoutesUseCase(auth, new PrismaCollectionRoutesRepository(db)),
      authentication, reports: makeReportReadingUseCases(repo, storage), platform: makePlatformUseCases({
      reports: repo, downloads: storage,
      users: new PrismaUsersRepository(db),
      laboratories: new PrismaLaboratoriesRepository(db),
      plans: new PrismaPlansRepository(db),
      subscriptions: new PrismaSubscriptionsRepository(db),
    }, authentication.forgotPassword), laboratory: makeLaboratoryUseCases(auth, authentication.getLaboratoryProfile, {
      clients: new PrismaClientsRepository(db),
      samples: new PrismaSamplesRepository(db),
      dashboard: new PrismaDashboardRepository(db),
      drafts: new PrismaReportDraftsRepository(db),
    }, repo, storage, new PrismaServiceOrderRepository(db)),
    })
    // Each phase represents a different client IP in this end-to-end scenario.
    // Requests within a phase still share the API's normal rate-limit buckets.
    let remoteAddress = '192.0.2.20'
    const inject = (options: InjectOptions) => app.inject({ remoteAddress, ...options })
    try {
      const [admin, other, analyst, platform] = await Promise.all(users.map(async id => {
        const response = await inject({ method: 'POST', url: '/sessions', headers: { origin }, payload: { email: id + '@example.test', password } })
        expect(response.statusCode).toBe(200)
        return { authorization: 'Bearer ' + response.json().accessToken }
      }))
      const createUser = (headers: Record<string, string>, payload: object) =>
        inject({ method: 'POST', url: '/users', headers, payload })
      const missingLabEmail = randomUUID() + '@example.test'
      const userInput = {
        name: 'Novo usuário', email: missingLabEmail, role: 'ADMIN',
        laboratoryId: ids[0], password,
      }
      expect((await createUser({}, userInput)).statusCode).toBe(401)
      for (const headers of [admin, analyst]) {
        expect((await createUser(headers, userInput)).statusCode).toBe(403)
      }
      const invalidRole = await createUser(platform, { ...userInput, role: 'SUPER_ADMIN' })
      expect(invalidRole.statusCode).toBe(400)
      expect(invalidRole.json().code).toBe('INVALID_LABORATORY_ROLE')
      const invalidId = await createUser(platform, { ...userInput, laboratoryId: 'invalid' })
      expect(invalidId.statusCode).toBe(400)
      expect(invalidId.json().code).toBe('INVALID_LABORATORY_ID')
      const missingLab = await createUser(platform, { ...userInput, laboratoryId: randomUUID() })
      expect(missingLab.statusCode).toBe(404)
      expect(missingLab.json().code).toBe('ACTIVE_LABORATORY_NOT_FOUND')
      const inactiveLab = await db.laboratory.create({
        data: { name: 'Laboratório inativo', slug: randomUUID(), active: false },
      })
      extraLabIds.push(inactiveLab.id)
      const inactive = await createUser(platform, { ...userInput, laboratoryId: inactiveLab.id })
      expect(inactive.statusCode).toBe(404)
      expect(await db.user.findUnique({ where: { email: missingLabEmail } })).toBeNull()

      for (const [role, laboratoryId, otherLaboratory] of [
        ['ADMIN', ids[0], ids[1]],
        ['ANALISTA', ids[1], ids[0]],
      ]) {
        const email = randomUUID() + '@example.test'
        const payload = { ...userInput, role, laboratoryId, email: ' ' + email.toUpperCase() + ' ' }
        const created = await createUser(platform, payload)
        if (created.statusCode === 201) users.push(created.json().id)
        expect(created.statusCode).toBe(201)
        expect(created.json()).toEqual({ id: expect.any(String), name: userInput.name, email, role, laboratoryId })
        const duplicate = await createUser(platform, { ...payload, email })
        expect(duplicate.statusCode).toBe(409)
        expect(duplicate.json().code).toBe('EMAIL_ALREADY_REGISTERED')
        const session = await inject({ method: 'POST', url: '/sessions', headers: { origin }, payload: { email, password } })
        expect(session.statusCode).toBe(200)
        const headers = { authorization: 'Bearer ' + session.json().accessToken }
        const profile = await inject({ url: '/users/me', headers })
        expect(profile.statusCode).toBe(200)
        expect(profile.json()).toMatchObject({ role, laboratoryId })
        expect((await inject({ url: '/clients', headers })).statusCode).toBe(200)
        expect((await inject({ url: '/users', headers })).statusCode).toBe(role === 'ADMIN' ? 200 : 403)
        expect((await inject({ url: '/clients?laboratoryId=' + otherLaboratory, headers })).statusCode).toBe(403)
        const listing = await inject({ url: '/users?laboratoryId=' + laboratoryId, headers: platform })
        expect(listing.json().users).toEqual(expect.arrayContaining([expect.objectContaining({ email, role })]))

        const id = created.json().id
        const userPath = '/users/' + id
        const updated = { name: 'Usuário atualizado', email, role: role === 'ADMIN' ? 'ANALISTA' : 'ADMIN', laboratoryId }
        const edit = (headers: Record<string, string>, payload = updated) =>
          inject({ method: 'PATCH', url: userPath, headers, payload })
        const remove = (headers: Record<string, string>, scope = laboratoryId) =>
          inject({ method: 'DELETE', url: userPath + '?laboratoryId=' + scope, headers })
        for (const denied of [admin, analyst]) {
          expect((await edit(denied)).statusCode).toBe(403)
          expect((await remove(denied)).statusCode).toBe(403)
        }
        expect((await edit(platform, { ...updated, laboratoryId: otherLaboratory })).statusCode).toBe(404)
        expect((await remove(platform, otherLaboratory)).statusCode).toBe(404)
        const edited = await edit(platform)
        expect(edited.statusCode).toBe(200)
        expect(edited.json()).toEqual({ id, ...updated })
        expect((await inject({ url: '/users/me', headers })).json()).toMatchObject({ name: updated.name, role: updated.role })

        expect((await remove(platform)).statusCode).toBe(204)
        expect((await inject({ url: '/users/me', headers })).statusCode).toBe(401)
        const remaining = await inject({ url: '/users?laboratoryId=' + laboratoryId, headers: platform })
        expect(remaining.json().users.map((member: { id: string }) => member.id)).not.toContain(id)
        expect((await db.user.findUnique({ where: { id } }))?.active).toBe(false)
      }
      if (credentials && testA1) {
        const statusPath = '/reports/a1/status'
        const cases = [
          { status: 'VALID', credentials },
          ...[['expiring', 'EXPIRING_SOON'], ['expired', 'EXPIRED'], ['future', 'NOT_YET_VALID']].map(([folder, status]) => ({
            status, credentials: { ...credentials, certificate: join(testA1, folder, 'signer.p12'), passwordFile: join(testA1, folder, 'password') },
          })),
          { status: 'INVALID_CONFIGURATION', credentials: { ...credentials, passwordFile: join(testA1, 'wrong-password') } },
          { status: 'UNAVAILABLE', credentials: undefined },
        ]
        for (const fixture of cases) {
          const entry = fixture.credentials && { ...fixture.credentials, publicOrigin: origin, laboratoryId: ids[0] }
          const statusApp = await buildApp({ jwtSecret: 'z'.repeat(64), origins: [origin], cookieSecure: false, storageRoot: storageDir }, {
            authentication, reports: makeReportReadingUseCases(repo, storage),
            issuance: makeReportIssuanceUseCases(auth, authentication.getLaboratoryProfile, repo, issuance, storage, entry ? new Map([[ids[0], entry]]) : undefined),
          })
          try {
            const response = await statusApp.inject({ url: statusPath, headers: admin })
            expect(response.statusCode).toBe(200)
            expect(response.json().status).toBe(fixture.status)
            expect(response.body).not.toContain(storageDir)
            expect(Object.keys(response.json()).sort()).toEqual(
              ['UNAVAILABLE','INVALID_CONFIGURATION'].includes(fixture.status) ? ['status'] :
              ['daysUntilExpiry', 'status', 'validFrom', 'validUntil'],
            )
            expect((await statusApp.inject({ url: statusPath, headers: analyst })).statusCode).toBe(403)
            expect((await statusApp.inject({ url: statusPath + '?laboratoryId=' + ids[0], headers: other })).statusCode).toBe(403)
          } finally { await statusApp.close() }
        }
      }
      expect((await inject({ url: '/laboratories', headers: admin })).statusCode).toBe(403)
      const laboratories = await inject({ url: '/laboratories', headers: platform })
      expect(laboratories.statusCode).toBe(200)
      expect(laboratories.json()).toEqual(expect.arrayContaining(ids.map(id => expect.objectContaining({ id }))))
      const labPayload = { name: 'Laboratório de teste', slug: randomUUID() }
      expect((await inject({ method: 'POST', url: '/laboratories', headers: admin, payload: labPayload })).statusCode).toBe(403)
      const registeredLab = await inject({ method: 'POST', url: '/laboratories', headers: platform, payload: labPayload })
      expect(registeredLab.statusCode).toBe(201)
      ids.push(registeredLab.json().id)
      const plan = { name: 'Plano piloto', price: '150.25', users: 5, reports: 100, storageGB: 2, active: true }
      expect((await inject({ method: 'POST', url: '/plans', headers: admin, payload: plan })).statusCode).toBe(403)
      const registeredPlan = await inject({ method: 'POST', url: '/plans', headers: platform, payload: plan })
      expect(registeredPlan.statusCode).toBe(201)
      const planId = registeredPlan.json().id
      planIds.push(planId)
      const rejectedSlug = randomUUID()
      const rejectedEmail = randomUUID() + '@example.test'
      const rollback = await inject({ method: 'POST', url: '/laboratories', headers: platform, payload: {
        name: 'Cadastro com plano inexistente', slug: rejectedSlug,
        admin: { name: 'ADMIN do cadastro', email: rejectedEmail },
        subscription: { planId: randomUUID(), startsAt: '2026-12-01', expiresAt: '2027-01-01' },
      } })
      expect(rollback.statusCode).toBe(404)
      expect(await db.laboratory.count({ where: { slug: rejectedSlug } })).toBe(0)
      expect(await db.user.count({ where: { email: rejectedEmail } })).toBe(0)
      expect((await inject({ url: '/plans/' + planId, headers: analyst })).statusCode).toBe(403)
      expect((await inject({ url: '/plans/' + planId, headers: platform })).json()).toMatchObject({ storageBytes: '2000000000' })
      expect((await inject({ method: 'PATCH', url: '/plans/' + planId, headers: platform, payload: { ...plan, reports: 120 } })).statusCode).toBe(200)
      expect((await inject({ url: '/plans', headers: platform })).json()).toContainEqual(expect.objectContaining({ id: planId, price: 150.25, reports: 120, storageGB: 2 }))
      const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10)
      const subscription = { laboratoryId: registeredLab.json().id, planId, startsAt: day(-10), expiresAt: day(10) }
      expect((await inject({ method: 'POST', url: '/subscriptions', headers: admin, payload: subscription })).statusCode).toBe(403)
      expect((await inject({ method: 'POST', url: '/subscriptions', headers: platform, payload: { ...subscription, expiresAt: subscription.startsAt } })).statusCode).toBe(400)
      const bookings = await Promise.all([1, 2].map(() => inject({ method: 'POST', url: '/subscriptions', headers: platform, payload: subscription })))
      expect(bookings.map(result => result.statusCode).sort()).toEqual([201, 409])
      remoteAddress = '192.0.2.70'
      const detailPath = '/laboratories/' + subscription.laboratoryId
      const periodId = bookings.find((result) => result.statusCode === 201)!.json().id
      const actions = detailPath + '/subscriptions/' + periodId + '/actions'
      for (const headers of [admin, analyst]) {
        expect((await inject({ url: detailPath, headers })).statusCode).toBe(403)
        expect((await inject({ method: 'POST', url: actions, headers, payload: { action: 'cancel' } })).statusCode).toBe(403)
      }
      expect((await inject({ url: detailPath, headers: platform })).json()).toMatchObject({ currentSubscriptionId: periodId })
      expect((await inject({ method: 'POST', url: actions, headers: platform, payload: { action: 'cancel' } })).json()).toMatchObject({ cancelAtPeriodEnd: true })
      expect((await inject({ method: 'POST', url: actions, headers: platform, payload: { action: 'reactivate' } })).json()).toMatchObject({ cancelAtPeriodEnd: false })

      const provisionEmail = randomUUID() + '@example.test'
      delivery.fail = true
      const createdAdmin = await createUser(platform, {
        name: 'ADMIN provisionado', email: provisionEmail, role: 'ADMIN', laboratoryId: subscription.laboratoryId,
      })
      expect(createdAdmin.statusCode).toBe(201)
      expect(createdAdmin.json()).toMatchObject({ firstAccess: 'FAILED' })
      const provisionId = createdAdmin.json().id
      users.push(provisionId)
      const resendUrl = detailPath + '/memberships/' + provisionId + '/first-access'
      delivery.fail = false
      expect((await inject({ method: 'POST', url: resendUrl, headers: platform })).json()).toMatchObject({ firstAccess: 'SENT' })
      expect(await db.user.count({ where: { email: provisionEmail } })).toBe(1)
      expect(await db.laboratoryMembership.count({ where: { userId: provisionId } })).toBe(1)
      const reset = (token: string) => inject({
        method: 'POST', url: '/password/reset', headers: { origin },
        payload: { token, newPassword: password },
      })
      await db.passwordReset.updateMany({ where: { userId: provisionId }, data: { expiresAt: new Date(0) } })
      expect((await reset(delivery.token!)).statusCode).toBe(400)
      expect((await inject({ method: 'POST', url: resendUrl, headers: platform })).statusCode).toBe(200)
      expect((await reset(delivery.token!)).statusCode).toBe(204)
      expect((await reset(delivery.token!)).statusCode).toBe(400)

      const linkAnalyst = (active: boolean) => inject({
        method: 'PUT', url: detailPath + '/memberships', headers: platform,
        payload: { email: users[2] + '@example.test', role: 'ANALISTA', active },
      })
      expect((await linkAnalyst(true)).statusCode).toBe(200)
      expect((await inject({ method: 'PATCH', url: '/plans/' + planId, headers: platform, payload: { ...plan, users: 2 } })).statusCode).toBe(200)
      expect((await inject({ method: 'PUT', url: detailPath + '/memberships', headers: platform,
        payload: { email: users[1] + '@example.test', role: 'ANALISTA', active: true },
      })).statusCode).toBe(409)
      const smallerPlan = await inject({ method: 'POST', url: '/plans', headers: platform, payload: { ...plan, users: 1 } })
      expect(smallerPlan.statusCode).toBe(201)
      const smallerId = smallerPlan.json().id
      planIds.push(smallerId)
      expect((await inject({
        method: 'POST', url: actions, headers: platform,
        payload: { action: 'switch', planId: smallerId, expiresAt: day(40) },
      })).statusCode).toBe(409)
      expect((await linkAnalyst(false)).statusCode).toBe(200)
      expect(await db.laboratoryMembership.findUnique({
        where: { laboratoryId_userId: { laboratoryId: ids[0], userId: users[2] } },
      })).toMatchObject({ active: true })
      const renewals = await Promise.all([1, 2].map(() => inject({
        method: 'POST', url: actions, headers: platform,
        payload: { action: 'renew', expiresAt: day(40) },
      })))
      expect(renewals.map((result) => result.statusCode).sort()).toEqual([200, 409])
      const platformLabDetail = (await inject({ url: detailPath, headers: platform })).json()
      expect(platformLabDetail.subscriptions).toEqual(expect.arrayContaining([expect.objectContaining({ situation: 'SCHEDULED' })]))
      expect(platformLabDetail.subscriptionEvents).toEqual(expect.arrayContaining([
        expect.objectContaining({ action: 'renew', previous: expect.objectContaining({ id: periodId }) }),
      ]))
      const switches = await Promise.all([1, 2].map(() => inject({
        method: 'POST', url: actions, headers: platform,
        payload: { action: 'switch', planId: smallerId, expiresAt: day(35) },
      })))
      expect(switches.map((result) => result.statusCode).sort()).toEqual([200, 409])
      const switched = switches.find((result) => result.statusCode === 200)!.json()
      const switchedDetail = (await inject({ url: detailPath, headers: platform })).json()
      expect(switchedDetail.currentSubscriptionId).toBe(switched.id)
      expect(switchedDetail.subscriptions).toEqual(expect.arrayContaining([
        expect.objectContaining({ id: periodId, expiresAt: switched.startsAt, situation: 'EXPIRED' }),
        expect.objectContaining({ startsAt: subscription.expiresAt + 'T00:00:00.000Z', situation: 'CANCELED' }),
        expect.objectContaining({ id: switched.id, planId: smallerId, situation: 'CURRENT' }),
      ]))
      expect((await inject({ url: '/laboratories/' + ids[1], headers: platform })).json().subscriptions).toEqual([])
      remoteAddress = '192.0.2.21'
      const client = await inject({ method: 'POST', url: '/clients', headers: admin, payload: { name: 'Cliente A', email: 'a@example.test', phone: '11987654321', document: '52998224725', personType: 'PF', address: '' } })
      expect(client.statusCode).toBe(201)
      expect((await inject({ method: 'PATCH', url: '/clients/' + client.json().id, headers: admin, payload: { name: 'Novo nome' } })).json().phone).toBe('11987654321')
      expect((await inject({ url: '/clients/' + client.json().id, headers: other })).statusCode).toBe(404)
      expect((await inject({ url: '/clients?laboratoryId=' + ids[0], headers: other })).statusCode).toBe(403)
      const sample = await inject({ method: 'POST', url: '/samples', headers: analyst, payload: { identification: 'A-01', type: 'Water', origin: 'Coleta', status: 'Recebida', collectedAt: '2026-11-19', analyses: [] } })
      expect(sample.statusCode).toBe(201)
      expect((await inject({ url: '/samples', headers: other })).json()).toEqual([])
      expect((await inject({ url: '/dashboard/metrics', headers: admin })).json()).toMatchObject({ clients: 1, samples: 1 })
      const secondSample = await inject({ method: 'POST', url: '/samples', headers: analyst, payload: {
        identification: 'A-02', type: 'Water', origin: 'Poço 02', collectedAt: '2026-11-19', status: 'Recebida', analyses: [],
      } })
      const foreignSample = await inject({ method: 'POST', url: '/samples', headers: other, payload: {
        identification: 'A-01', type: 'Water', origin: 'Outro laboratório', collectedAt: '2026-11-19', status: 'Recebida', analyses: [],
      } })
      expect(secondSample.statusCode).toBe(201)
      expect(foreignSample.statusCode).toBe(201)
      const idsToPrint = [secondSample.json().id, sample.json().id]
      const labelsRequest = { method: 'POST' as const, url: '/samples/labels', payload: { ids: idsToPrint } }
      expect((await inject(labelsRequest)).statusCode).toBe(401)
      const beforePrint = await inject({ url: '/samples', headers: admin })
      const labels = await inject({ ...labelsRequest, headers: analyst })
      expect(labels.statusCode).toBe(200)
      expect(labels.headers['cache-control']).toBe('no-store')
      expect(labels.json()).toEqual([
        { id: idsToPrint[0], identification: 'A-02', origin: 'Poço 02' },
        { id: idsToPrint[1], identification: 'A-01', origin: 'Coleta' },
      ])
      for (const label of labels.json()) {
        const found = beforePrint.json().find((record: { identification: string }) => record.identification === label.identification)
        expect(found?.id).toBe(label.id)
      }
      expect((await inject({ ...labelsRequest, headers: analyst })).body).toBe(labels.body)
      expect((await inject({ url: '/samples', headers: admin })).body).toBe(beforePrint.body)
      expect((await inject({ ...labelsRequest, headers: other })).statusCode).toBe(404)
      const mixed = await inject({ ...labelsRequest, headers: analyst, payload: { ids: [idsToPrint[0], foreignSample.json().id] } })
      expect(mixed.statusCode).toBe(404)
      expect(mixed.json()).toMatchObject({ code: 'RECORD_NOT_FOUND' })
      expect(mixed.body).not.toContain('A-02')
      expect(mixed.body).not.toContain('Outro laboratório')
      expect((await inject({ ...labelsRequest, headers: analyst, payload: { ids: [idsToPrint[0], idsToPrint[0]] } })).statusCode).toBe(400)
      const thirdSample = await inject({ method: 'POST', url: '/samples', headers: analyst, payload: {
        identification: 'A-03', type: 'Water', origin: 'Poço 03', collectedAt: '2026-11-19', status: 'Aguardando recebimento', analyses: [],
      } })
      expect(thirdSample.statusCode).toBe(201)
      const [acceptedId, reservedId, rejectedId] = [sample, secondSample, thirdSample].map(response => response.json().id)
      const createdOrder = await inject({ method: 'POST', url: '/service-orders', headers: analyst, payload: { number: 'OS-FICTICIA-01' } })
      expect(createdOrder.statusCode, createdOrder.body).toBe(201)
      const orderRoute = '/service-orders/' + createdOrder.json().id
      const orderDetail = async (headers = admin) => (await inject({ url: orderRoute, headers })).json()
      for (const id of [acceptedId, reservedId, rejectedId]) {
        const attachment = await inject({ method: 'POST', url: orderRoute + '/samples', headers: analyst, payload: { id } })
        expect(attachment.statusCode, attachment.body).toBe(200)
      }
      const sampleLink = orderRoute + '/samples/' + acceptedId
      expect((await inject({ method: 'DELETE', url: sampleLink, headers: other })).statusCode).toBe(404)
      const detached = await inject({ method: 'DELETE', url: sampleLink, headers: analyst })
      expect(detached.statusCode, detached.body).toBe(200)
      expect(detached.json().pending.reception).not.toContain(acceptedId)
      expect(await db.sample.findUnique({ where: { id: acceptedId } })).toMatchObject({ serviceOrderId: null, active: true })
      const reattached = await inject({ method: 'POST', url: orderRoute + '/samples', headers: analyst, payload: { id: acceptedId } })
      expect(reattached.statusCode, reattached.body).toBe(200)
      expect((await inject({ method: 'POST', url: orderRoute + '/samples', headers: analyst, payload: { id: foreignSample.json().id } })).statusCode).toBe(404)
      expect((await inject({ url: orderRoute, headers: other })).statusCode).toBe(404)
      expect((await inject({ method: 'POST', url: orderRoute + '/visit/complete', headers: other })).statusCode).toBe(404)
      const completed = await inject({ method: 'POST', url: orderRoute + '/visit/complete', headers: analyst })
      expect(completed.statusCode).toBe(200)
      const visitCompletedAt = completed.json().visitCompletedAt
      expect(visitCompletedAt).toBeTruthy()
      expect(completed.json().nextStep).toBe('RECEIVE_SAMPLES')
      expect((await orderDetail()).pending).toEqual({ reception: [acceptedId, reservedId, rejectedId], analysis: [], recollection: [], review: [] })
      const inspect = (id: string, decision: string, reason?: string, headers = analyst) =>
        inject({ method: 'POST', url: '/samples/' + id + '/inspection', headers, payload: { decision, reason, condition: 'Condição fictícia' } })
      expect(await orderDetail()).toMatchObject({
        client: null, internalUnit: null, requestedService: null, sampleOrigin: null, deliveryDueDate: null,
      })

      remoteAddress = '192.0.2.24'
      const waterIntake = {
        number: 'OS-AGUA', clientId: client.json().id, requestedService: 'Análise de água',
        sampleOrigin: 'OWN_COLLECTION', deliveryDueDate: '2026-12-10',
      }
      const createOrder = (headers: typeof analyst, payload: object) =>
        inject({ method: 'POST', url: '/service-orders', headers, payload })
      const automaticIntake = {
        internalUnit: 'Unidade de pesquisa',
        requestedService: 'Análise de água',
        sampleOrigin: 'OWN_COLLECTION',
      }
      const manualOrder = await createOrder(admin, { ...automaticIntake, number: '000041' })
      expect(manualOrder.statusCode, manualOrder.body).toBe(201)
      const automaticOrders = await Promise.all([analyst, admin, analyst].map(headers =>
        createOrder(headers, automaticIntake)))
      for (const order of automaticOrders) expect(order.statusCode, order.body).toBe(201)
      expect(automaticOrders.map(order => order.json().number).sort()).toEqual(['000042', '000043', '000044'])
      const firstInOtherLab = await createOrder(other, automaticIntake)
      expect(firstInOtherLab.statusCode, firstInOtherLab.body).toBe(201)
      expect(firstInOtherLab.json().number).toBe('000001')
      const waterOrder = await createOrder(analyst, waterIntake)
      expect(waterOrder.statusCode, waterOrder.body).toBe(201)
      expect((await createOrder(analyst, waterIntake)).statusCode).toBe(409)
      expect((await createOrder(analyst, { ...waterIntake, internalUnit: 'Unidade' })).statusCode).toBe(400)
      const foreignClientAttempt = await createOrder(other, { ...waterIntake, number: 'OS-CLIENTE-EXTERNO' })
      expect(foreignClientAttempt.statusCode, foreignClientAttempt.body).toBe(404)
      expect(await db.serviceOrder.count({ where: { number: 'OS-CLIENTE-EXTERNO', laboratoryId: ids[1] } })).toBe(0)
      const waterOrderId = waterOrder.json().id
      const readOrder = async (id: string) => (await inject({ url: '/service-orders/' + id, headers: analyst })).json()
      expect(await readOrder(waterOrderId)).toMatchObject({
        client: { id: client.json().id, name: 'Novo nome' },
        sampleOrigin: 'OWN_COLLECTION', requestedService: 'Análise de água', deliveryDueDate: '2026-12-10T00:00:00.000Z',
      })
      const createLinkedSample = (headers: typeof analyst, payload: object) =>
        inject({ method: 'POST', url: '/samples', headers, payload: { collectedAt: '2026-11-29', analyses: [], ...payload } })
      const waterSample = { identification: 'AGUA-1', type: 'Água', serviceOrderId: waterOrderId, collectionPoint: 'Poço 1' }
      const foreignOrderAttempt = await createLinkedSample(other, waterSample)
      expect(foreignOrderAttempt.statusCode, foreignOrderAttempt.body).toBe(404)
      expect(await db.sample.count({ where: { identification: waterSample.identification, laboratoryId: ids[1] } })).toBe(0)
      const waterFirst = await createLinkedSample(analyst, waterSample)
      const waterSecond = await createLinkedSample(analyst, { ...waterSample, identification: 'AGUA-2', collectionPoint: 'Poço 2' })
      expect(waterFirst.statusCode, waterFirst.body).toBe(201)
      expect(waterSecond.statusCode, waterSecond.body).toBe(201)
      expect((await createLinkedSample(analyst, waterSample)).statusCode).toBe(409)
      const waterIds = [waterFirst.json().id, waterSecond.json().id]
      expect((await readOrder(waterOrderId)).pending.reception).toEqual(waterIds)
      expect((await inject({ ...labelsRequest, headers: analyst, payload: { ids: waterIds } })).json()).toEqual(waterIds.map((id, index) =>
        ({ id, identification: 'AGUA-' + (index + 1), origin: 'Coleta própria', serviceOrderNumber: 'OS-AGUA' })))
      expect((await inspect(waterIds[0], 'ACCEPTED_WITH_RESERVATION', 'Volume abaixo da referência.')).statusCode).toBe(200)
      expect((await inspect(waterIds[1], 'REJECTED', 'Frasco danificado.')).statusCode).toBe(200)
      const waterDetail = await readOrder(waterOrderId)
      expect(waterDetail.pending.reception).toEqual([])
      expect(waterDetail.samples).toMatchObject([
        { collectionPoint: 'Poço 1', inspectionDecision: 'ACCEPTED_WITH_RESERVATION', inspectionReason: 'Volume abaixo da referência.' },
        { collectionPoint: 'Poço 2', inspectionDecision: 'REJECTED', inspectionReason: 'Frasco danificado.' },
      ])

      for (const [index, headers] of [analyst, admin].entries()) {
        const soilOrder = await createOrder(headers, {
          number: 'OS-SOLO-' + index, internalUnit: 'Unidade de pesquisa',
          requestedService: 'Análise de solo', sampleOrigin: 'EXTERNAL_DELIVERY',
        })
        expect(soilOrder.statusCode, soilOrder.body).toBe(201)
        const soilOrderId = soilOrder.json().id
        const soilSample = {
          identification: 'SOLO-' + index, type: 'Solo', serviceOrderId: soilOrderId,
          property: 'Fazenda A', plot: 'Talhão 2', depth: '0–20 cm',
        }
        const soil = await createLinkedSample(headers, soilSample)
        expect(soil.statusCode, soil.body).toBe(201)
        expect(soil.json()).toMatchObject({ ...soilSample, origin: 'Entrega externa', status: 'Aguardando recebimento' })
        expect(await readOrder(soilOrderId)).toMatchObject({
          client: null, internalUnit: 'Unidade de pesquisa', samples: [soilSample],
        })
      }

      remoteAddress = '192.0.2.26'
      const routeSamples: string[] = []
      for (const index of [1, 2, 3]) {
        const response = await createLinkedSample(analyst, {
          serviceOrderId: waterOrderId, identification: 'CAMPO-' + index, type: 'Água', collectionPoint: 'Ponto ' + index,
        })
        expect(response.statusCode, response.body).toBe(201)
        routeSamples.push(response.json().id)
      }
      const collectionPath = '/collection-routes'
      const createRoute = {
        method: 'POST' as const, url: collectionPath,
        payload: {
          plannedDate: '2026-12-04', collector: 'Coletadora de teste',
          stops: routeSamples.map((sampleId, index) => ({
            sampleId, location: 'Ponto ' + (index + 1), sheet: 'Ficha ' + (index + 1), bottles: index + 1,
          })),
        },
      }
      expect((await inject({ url: collectionPath + '/candidates', headers: analyst })).json())
        .toEqual(expect.arrayContaining(routeSamples.map(id => expect.objectContaining({ id, serviceOrderId: waterOrderId }))))
      expect((await inject({ ...createRoute, headers: other })).statusCode).toBe(409)
      expect(await db.collectionRoute.count({ where: { laboratoryId: ids[1] } })).toBe(0)
      const competingPlans = await Promise.all([analyst, admin].map(headers => inject({ ...createRoute, headers })))
      expect(competingPlans.map(result => result.statusCode).sort()).toEqual([201,409])
      const planned = competingPlans.find(result => result.statusCode === 201)!.json()
      const fieldRoute = collectionPath + '/' + planned.id
      const stopIds = planned.stops.map((row:{id:string})=>row.id)
      expect((await inject({ url: fieldRoute, headers: other })).statusCode).toBe(404)
      const edited = await inject({ method: 'PATCH', url: fieldRoute, headers: admin, payload: {
        plannedDate: '2026-12-05', collector: 'Outro coletador', stopIds: [...stopIds].reverse(),
      } })
      expect(edited.statusCode, edited.body).toBe(200)
      expect(edited.json().stops.map((stop:{id:string})=>stop.id)).toEqual([...stopIds].reverse())
      expect((await inject({ url: collectionPath + '?month=2026-12', headers: analyst })).json()).toContainEqual(
        expect.objectContaining({id:planned.id, collector:'Outro coletador', stopCount:3, executedCount:0}))
      const execute = (index: number, outcome: string, reason?: string) => inject({
        method:'POST', url:fieldRoute+'/stops/'+stopIds[index]+'/execution', headers:analyst, payload:{outcome, reason},
      })
      expect((await execute(0,'COLLECTED')).statusCode).toBe(409)
      const items = { cooler:'1 caixa', bottles:'6 frascos', reagents:'1 kit', sheets:'3 fichas', devices:'1 medidor' }
      const dispatch = { method:'POST' as const, url:fieldRoute+'/dispatch', headers:analyst, payload:items }
      const dispatched = await inject(dispatch)
      expect(dispatched.statusCode, dispatched.body).toBe(200)
      expect(dispatched.json()).toMatchObject({ dispatchedBy:users[2], dispatchItems:items })
      expect(dispatched.json().dispatchedAt).toBeTruthy()
      expect((await inject(dispatch)).statusCode).toBe(409)
      expect((await execute(0,'COLLECTED')).statusCode).toBe(200)
      expect((await execute(1,'PARTIAL')).statusCode).toBe(400)
      expect((await execute(1,'PARTIAL','Volume insuficiente')).statusCode).toBe(200)
      expect((await execute(2,'NOT_COLLECTED','Local sem acesso')).statusCode).toBe(200)
      const reschedule = {
        method:'POST' as const, url:fieldRoute+'/stops/'+stopIds[2]+'/reschedule', headers:analyst,
        payload:{plannedDate:'2026-12-12',collector:'Coletadora de retorno'},
      }
      const rescheduled = await inject(reschedule)
      expect(rescheduled.statusCode, rescheduled.body).toBe(201)
      expect((await inject(reschedule)).statusCode).toBe(409)
      const newVisit = rescheduled.json()
      expect(newVisit.stops).toMatchObject([{ previousStop:{ routeId:planned.id }, outcome:null, sampleId:routeSamples[2] }])
      expect((await inject({url:fieldRoute,headers:analyst})).json().stops[0]).toMatchObject({
        outcome:'NOT_COLLECTED', reason:'Local sem acesso', nextStop:{routeId:newVisit.id},
      })
      const fieldOrder = await readOrder(waterOrderId)
      expect(fieldOrder.collectionRoutes.map((route:{id:string})=>route.id)).toEqual([planned.id,newVisit.id])
      expect(fieldOrder.collectionRoutes).toMatchObject([
        {id:planned.id,dispatchedAt:expect.any(String),executionPending:false},
        {id:newVisit.id,dispatchedAt:null,executionPending:true},
      ])
      expect(fieldOrder.pending.reception).toEqual(expect.arrayContaining(routeSamples.slice(0,2)))
      expect(fieldOrder.pending.reception).not.toContain(routeSamples[2])

      remoteAddress = '192.0.2.27'
      const postField = (path:string,payload?:object,headers=analyst) =>
        inject({method:'POST',url:collectionPath+path,headers,payload})
      expect((await inject({url:collectionPath+'/collectors?laboratoryId='+ids[0],headers:platform})).statusCode).toBe(403)
      const points = ['Monte Alegre','Teresina','Cavalcante','Alto Paraíso','São Jorge'].flatMap(locality=>
        [1,2,3,4,5].map(index=>({locality,location:locality+' · Ponto '+index,collectionType:'Coleta de água',
          samples:[{type:'Água',bottles:1}]})))
      const fieldInput={name:'Rota 12',collectorId:users[2],plannedDate:'2026-12-02',points}
      expect((await postField('/field',{...fieldInput,collectorId:users[1]})).statusCode).toBe(409)
      const independent=await postField('/field',fieldInput)
      expect(independent.statusCode,independent.body).toBe(201)
      const independentId=independent.json().id
      const getField=async (id=independentId)=>(await inject({url:collectionPath+'/'+id,headers:analyst})).json()
      const originalFieldRoute=await getField()
      expect(originalFieldRoute.stops).toHaveLength(25)
      const originalCodes=originalFieldRoute.stops.flatMap((stop:{plannedBottles:{sample:{identification:string}}[]})=>
        stop.plannedBottles.map(bottle=>bottle.sample.identification))
      expect(new Set(originalCodes).size).toBe(25)
      for (const code of originalCodes) expect(code).toMatch(/^\d{4}$/)
      const firstFieldSample=originalFieldRoute.stops[0].plannedBottles[0].sample
      const secondFieldSample=originalFieldRoute.stops[1].plannedBottles[0].sample
      expect(firstFieldSample.serviceOrderId).toBeNull()
      expect(await db.sample.findUnique({where:{id:firstFieldSample.id}})).toMatchObject({collectedAt:null,status:'Planejada'})
      expect((await inject({url:'/samples/'+firstFieldSample.id,headers:analyst})).statusCode).toBe(404)
      expect((await inspect(firstFieldSample.id,'ACCEPTED')).statusCode).toBe(404)
      const plannedOrder = await createOrder(admin,{...waterIntake,number:'OS-PLANEJADA'})
      expect(plannedOrder.statusCode,plannedOrder.body).toBe(201)
      const plannedOrderId = plannedOrder.json().id
      const selectedIds = [firstFieldSample.id,secondFieldSample.id]
      const linkPlanned = () => postField('/'+independentId+'/link-order',{orderId:plannedOrderId,sampleIds:selectedIds})
      expect((await linkPlanned()).statusCode).toBe(204)
      expect((await linkPlanned()).statusCode).toBe(204)
      const withPlanned = await readOrder(plannedOrderId)
      expect(withPlanned.samples.map((sample:{id:string})=>sample.id).sort()).toEqual([...selectedIds].sort())
      expect(withPlanned.samples).toEqual(expect.arrayContaining(selectedIds.map(id=>expect.objectContaining({
        id,collectedAt:null,status:'Planejada',
        collectionOrigin:expect.objectContaining({outcome:null,route:expect.objectContaining({id:independentId})}),
      }))))
      expect(withPlanned.pending.reception).toEqual([])
      for (const id of selectedIds) {
        const response = await inject({method:'DELETE',url:'/service-orders/'+plannedOrderId+'/samples/'+id,headers:analyst})
        expect(response.statusCode,response.body).toBe(200)
      }

      const editField=await inject({method:'PATCH',url:collectionPath+'/'+independentId,headers:admin,payload:{
        plannedDate:'2026-12-03', collector:'Ignorado quando há ID', collectorId:users[0],
        stopIds:originalFieldRoute.stops.map((row:{id:string})=>row.id).reverse(),
      }})
      expect(editField.statusCode,editField.body).toBe(200)
      expect(editField.json().stops[0].locality).toBe('São Jorge')
      expect(editField.json().collector).toBe(users[0])
      {
        const prepPath = '/preparation'
        const deviceInput = { code:'PH-12', name:'Medidor de pH', type:'pHmetro', serial:'S-12', active:true }
        expect((await postField(prepPath+'/devices',deviceInput)).statusCode).toBe(403)
        const deviceResponse = await postField(prepPath+'/devices',deviceInput,admin)
        expect(deviceResponse.statusCode,deviceResponse.body).toBe(200)
        const deviceId = deviceResponse.json().id
        const foreignDevice = (await postField(prepPath+'/devices',deviceInput,other)).json().id
        const eventInput = {
          occurredAt: new Date(Date.now()-3600000).toISOString(), responsible:'Coletador', procedure:'POP-12',
          standards:[{name:'Tampão pH 4',lot:'P-4'},{name:'Tampão pH 7',lot:'P-7'}],
        }
        const pdf = await PDFDocument.create()
        pdf.addPage()
        const evidence = Buffer.from(await pdf.save())
        const eventPath = prepPath+'/devices/'+deviceId+'/events'
        const calibrationData = {
          ...eventInput,kind:'CALIBRATION',certificate:'CERT-12',nextAt:new Date(Date.now()-1800000).toISOString(),
        }
        const boundary = 'collection-preparation-test'
        const calibration = await inject({
          method:'POST',url:collectionPath+eventPath,
          headers:{...analyst,'content-type':'multipart/form-data; boundary='+boundary},
          payload:Buffer.concat([
            Buffer.from('--'+boundary+'\r\nContent-Disposition: form-data; name="event"\r\n\r\n'+JSON.stringify(calibrationData)+'\r\n'),
            Buffer.from('--'+boundary+'\r\nContent-Disposition: form-data; name="file"; filename="certificate.pdf"\r\nContent-Type: application/pdf\r\n\r\n'),
            evidence, Buffer.from('\r\n--'+boundary+'--\r\n'),
          ]),
        })
        expect(calibration.statusCode,calibration.body).toBe(200)
        const evidencePath = collectionPath+prepPath+'/events/'+calibration.json().id+'/evidence'
        expect((await inject({url:evidencePath,headers:other})).statusCode).toBe(404)
        const downloaded = await inject({url:evidencePath,headers:analyst})
        expect(downloaded.statusCode).toBe(200)
        expect(downloaded.rawPayload.equals(evidence)).toBe(true)

        const adjustment = await postField(eventPath,{...eventInput,kind:'ADJUSTMENT',adjustment:'Ajuste do zero'})
        expect(adjustment.statusCode,adjustment.body).toBe(200)
        const lotInput = {
          code:'F-12',bottleType:'Vidro',quantity:25,preparedAt:eventInput.occurredAt,available:true,
          responsible:'Preparador',inputs:[{name:'Água reagente',lot:'I-12',quantity:'5',unit:'L'}],
        }
        const lot = await postField(prepPath+'/lots',lotInput)
        expect(lot.statusCode,lot.body).toBe(200)
        const lotId = lot.json().id
        const foreignLot = (await postField(prepPath+'/lots',lotInput,other)).json().id
        const assignments = originalFieldRoute.stops.map((row:{id:string;plannedBottles:{sample:{id:string};number:number}[]}) =>
          ({stopId:row.id,sampleId:row.plannedBottles[0].sample.id,number:1,lotId}))
        const selection = {deviceIds:[deviceId],assignments}
        const rules = [
          {condition:'CALIBRATION_EXPIRED',action:'WARN',deviceType:'pHmetro'},
          {condition:'POST_ADJUSTMENT',action:'BLOCK',collectionType:'Coleta de água'},
          {condition:'LOT_MISSING',action:'BLOCK',collectionType:'Coleta de água'},
        ]
        const saveRules = (payload:object,headers=admin) =>
          inject({method:'PUT',url:collectionPath+prepPath+'/rules',headers,payload})
        expect((await saveRules(rules,analyst)).statusCode).toBe(403)
        expect((await saveRules(rules)).statusCode).toBe(200)
        const preview = (payload:object) => postField('/'+independentId+'/preparation/preview',payload)
        expect((await preview({...selection,deviceIds:[foreignDevice]})).statusCode).toBe(404)
        expect((await preview({...selection,assignments:[{...assignments[0],lotId:foreignLot}]})).statusCode).toBe(404)
        expect((await preview({...selection,assignments:[{...assignments[0],number:2}]})).statusCode).toBe(422)
        expect((await preview({...selection,assignments:[]})).json().issues).toEqual(expect.arrayContaining([
          expect.objectContaining({condition:'LOT_MISSING',action:'BLOCK'}),
        ]))
        expect((await inject({method:'PUT',url:collectionPath+'/'+independentId+'/preparation',headers:analyst,payload:selection})).statusCode).toBe(200)
        const blocked = await postField('/'+independentId+'/dispatch',items)
        expect(blocked.statusCode).toBe(409)
        expect(blocked.json().message).toContain('Ajuste sem verificação')
        expect(await getField()).toMatchObject({dispatchedAt:null,dispatchEvidence:null,preparation:selection})
        expect((await db.bottlePrepLot.findUniqueOrThrow({where:{id:lotId}})).used).toBe(0)
        const verification = await postField(eventPath,{
          ...eventInput,kind:'VERIFICATION',result:'APPROVED',adjustmentId:adjustment.json().id,
          readings:[{name:'pH',value:'7,0',unit:'pH',criterion:'6,9 a 7,1'}],
        })
        expect(verification.statusCode,verification.body).toBe(200)
        const catalog = await inject({url:collectionPath+prepPath,headers:analyst})
        expect(catalog.json().devices[0].events.map((row:{kind:string})=>row.kind).sort()).toEqual(['ADJUSTMENT','CALIBRATION','VERIFICATION'])
        const dispatched = await postField('/'+independentId+'/dispatch',items)
        expect(dispatched.statusCode,dispatched.body).toBe(200)
        const snapshot = dispatched.json().dispatchEvidence
        expect(snapshot).toMatchObject({
          devices:[{id:deviceId,calibration:{id:calibration.json().id},verification:{id:verification.json().id},
            postAdjustmentVerification:{id:verification.json().id}}],
          lots:[{id:lotId,assigned:25,record:{inputs:lotInput.inputs}}],
          issues:[{condition:'CALIBRATION_EXPIRED',action:'WARN'}],
        })
        expect(snapshot.bottles).toHaveLength(25)
        expect(snapshot.bottles.every((row:{lotId:string}) => row.lotId === lotId)).toBe(true)
        expect(dispatched.json().dispatchItems.reagents).toBe(items.reagents)
        expect((await db.bottlePrepLot.findUniqueOrThrow({where:{id:lotId}})).used).toBe(25)
        const newVerification = await postField(eventPath,{
          ...eventInput,occurredAt:new Date().toISOString(),kind:'VERIFICATION',result:'APPROVED',readings:[],
        })
        expect(newVerification.statusCode,newVerification.body).toBe(200)
        expect((await getField()).dispatchEvidence).toEqual(snapshot)
        const correction = await postField(eventPath,{
          ...eventInput,kind:'VERIFICATION',result:'FAILED',readings:[],adjustmentId:adjustment.json().id,
          supersedesId:verification.json().id,correctionReason:'Revisão da leitura',
        })
        expect(correction.statusCode,correction.body).toBe(200)
        expect((await getField()).dispatchEvidence).toEqual(snapshot)
        expect((await saveRules([])).statusCode).toBe(200)
        expect((await getField()).dispatchEvidence).toEqual(snapshot)
        const legacy = await db.collectionRoute.create({ data:{
          laboratoryId:ids[0],plannedDate:new Date('2026-11-26'),collector:'Coletor',dispatchedAt:new Date(),
          dispatchedBy:'Operador antigo',dispatchItems:{reagents:'Reagente de campo'},
        } })
        expect(await getField(legacy.id)).toMatchObject({dispatchEvidence:null,dispatchItems:{reagents:'Reagente de campo'}})
      }
      expect((await postField('/'+independentId+'/complete')).statusCode).toBe(409)
      const executeField=(routeId:string,stopId:string,payload:object)=>
        postField('/'+routeId+'/stops/'+stopId+'/field-execution',payload)
      const collectedAt='2026-12-03T12:17:00.000Z'
      expect((await executeField(independentId,originalFieldRoute.stops[0].id,{
        outcome:'COLLECTED',collectedAt,bottles:[{sampleId:firstFieldSample.id,number:1}],
      })).statusCode).toBe(204)
      expect((await executeField(independentId,originalFieldRoute.stops[1].id,{
        outcome:'NOT_COLLECTED',reason:'Acesso fechado',bottles:[],
      })).statusCode).toBe(204)
      expect((await inject({url:'/samples/'+firstFieldSample.id,headers:analyst})).json())
        .toMatchObject({collectedAt,status:'Aguardando recebimento'})
      expect((await inject({url:'/samples/'+secondFieldSample.id,headers:analyst})).statusCode).toBe(404)
      const linkField=(orderId:string,sampleIds:string[])=>postField('/'+independentId+'/link-order',{orderId,sampleIds})
      expect((await linkField(waterOrderId,[firstFieldSample.id,secondFieldSample.id])).statusCode).toBe(409)
      expect(await db.sample.findUnique({where:{id:firstFieldSample.id}})).toMatchObject({serviceOrderId:null})
      const otherOrder=await createOrder(other,{number:'OS-OUTRO-CAMPO'})
      expect((await linkField(otherOrder.json().id,[firstFieldSample.id])).statusCode).toBe(404)
      expect((await linkField(waterOrderId,[firstFieldSample.id])).statusCode).toBe(204)
      expect((await linkField(waterOrderId,[firstFieldSample.id])).statusCode).toBe(204)
      const fieldLabels = await inject({
        method:'POST',url:'/samples/labels',headers:analyst,payload:{ids:[firstFieldSample.id]},
      })
      expect(fieldLabels.statusCode,fieldLabels.body).toBe(200)
      expect(fieldLabels.json()).toEqual([{
        id:firstFieldSample.id, identification:firstFieldSample.identification, origin:'Coleta própria',
        serviceOrderNumber:'OS-AGUA', bottles:[{number:1,location:points[0].location}],
      }])
      const linkedStop = (await getField()).stops.find((stop:{id:string}) => stop.id === originalFieldRoute.stops[0].id)
      expect(linkedStop.plannedBottles[0].sample.serviceOrder).toEqual({number:'OS-AGUA'})
      expect((await readOrder(waterOrderId)).samples).toEqual(expect.arrayContaining([expect.objectContaining({
        identification:firstFieldSample.identification,collectionPoint:points[0].location,
        collectionOrigin:expect.objectContaining({locality:'Monte Alegre',route:expect.objectContaining({id:independentId})}),
      })]))
      const partial=await postField('/field',{...fieldInput,name:'Rota parcial',points:[{
        ...points[0],samples:[{type:'Água',bottles:2,externalIdentification:'Identificação externa'}],
      }]})
      expect(partial.statusCode,partial.body).toBe(201)
      const partialId=partial.json().id
      const partialStop=(await getField(partialId)).stops[0]
      expect((await postField('/'+partialId+'/dispatch',items)).statusCode).toBe(200)
      const partialData={outcome:'PARTIAL',reason:'Volume insuficiente',collectedAt,
        bottles:[{sampleId:partialStop.plannedBottles[0].sample.id,number:1}]}
      expect((await executeField(partialId,partialStop.id,{...partialData,reason:undefined})).statusCode).toBe(400)
      expect((await executeField(partialId,partialStop.id,partialData)).statusCode).toBe(204)
      expect((await inject({url:'/samples/'+partialStop.plannedBottles[0].sample.id,headers:analyst})).json())
        .toMatchObject({fieldBottles:[1]})
      const followUp=await postField('/'+partialId+'/stops/'+partialStop.id+'/reschedule',{
        plannedDate:'2026-12-06',collector:'Selecionado',collectorId:users[2],
      })
      expect(followUp.statusCode,followUp.body).toBe(201)
      expect(followUp.json().stops[0].plannedBottles).toMatchObject([{number:2,sample:{
        id:partialStop.plannedBottles[0].sample.id,identification:partialStop.plannedBottles[0].sample.identification,
      }}])
      expect((await getField(partialId)).stops[0]).toMatchObject({outcome:'PARTIAL',reason:'Volume insuficiente'})
      expect((await postField('/'+partialId+'/complete')).statusCode).toBe(204)
      const savedPlan=await postField('/plans',{name:'Plano mensal',collectorId:users[2],recurrence:'MONTHLY',day:2,points:[points[0]]})
      expect(savedPlan.statusCode,savedPlan.body).toBe(200)
      const generatePath='/plans/'+savedPlan.json().id+'/generate'
      const occurrenceResults=await Promise.all([analyst,admin].map(headers=>postField(generatePath,{month:'2026-12'},headers)))
      expect(occurrenceResults.map(response=>response.json().created).sort()).toEqual([0,1])
      const occurrence=await db.collectionRoute.findFirstOrThrow({where:{planId:savedPlan.json().id}})
      const occurrenceDetail=await getField(occurrence.id)
      expect((await inject({method:'PATCH',url:collectionPath+'/'+occurrence.id,headers:analyst,payload:{
        plannedDate:'2027-01-02',collector:'Selecionado',collectorId:users[2],stopIds:[occurrenceDetail.stops[0].id],
      }})).statusCode).toBe(200)
      expect((await postField(generatePath,{month:'2026-12'})).json()).toEqual({created:0})
      expect((await getField()).stops.flatMap((stop:{plannedBottles:{sample:{identification:string}}[]})=>
        stop.plannedBottles.map(bottle=>bottle.sample.identification)).sort()).toEqual(originalCodes.sort())

      remoteAddress = '192.0.2.29'
      const fieldType='Água com medições'
      const profileInput={collectionType:fieldType,parameters:[
        {name:'Temperatura ambiente',unit:'°C',level:'POINT',required:true},
        {name:'Temperatura da amostra em campo',unit:'°C',level:'SAMPLE',required:true},
        {name:'Cloro residual',unit:'mg/L',level:'POINT',required:false},
      ]}
      const profileRequest={method:'PUT' as const,url:collectionPath+'/field-profiles',payload:profileInput}
      expect((await inject({...profileRequest,headers:analyst})).statusCode).toBe(403)
      expect((await inject({...profileRequest,headers:admin})).statusCode).toBe(200)
      const fieldSheetRoute=await postField('/field',{...fieldInput,points:[{
        ...points[0],collectionType:fieldType,referencePoint:'Ponte',pointCode:'P12',
        samples:[{type:'Água',bottles:2},{type:'Água',bottles:1}],
      }]})
      expect(fieldSheetRoute.statusCode,fieldSheetRoute.body).toBe(201)
      const fieldSheetRouteId=fieldSheetRoute.json().id
      const fieldSheet=(await getField(fieldSheetRouteId)).stops[0]
      expect(fieldSheet).toMatchObject({fieldRecord:null,referencePoint:'Ponte',pointCode:'P12',collectedAt:null})
      const sheetSamples=[...new Set<string>(fieldSheet.plannedBottles.map((row:{sample:{id:string}})=>row.sample.id))]
      const expectedBottles=sheetSamples.map(sampleId=>({sampleId,number:1}))
      const clock='2026-12-03T12:17:00.000Z'
      const recordFor=(samples:string[])=>({
        collectorId:users[2],conditions:'Tempo aberto',rainToday:'NO',rainYesterday:'UNKNOWN',
        measurements:[
          {parameter:'Temperatura ambiente',value:'0,0',measuredAt:clock},
          ...samples.map(sampleId=>({parameter:'Temperatura da amostra em campo',sampleId,value:'14,2',measuredAt:clock})),
          {parameter:'Cloro residual',notApplicable:true},
        ],
      })
      const loggedField={outcome:'PARTIAL',collectedAt:clock,reason:'Um frasco faltou',observations:'Margem direita',
        bottles:expectedBottles,fieldRecord:recordFor(sheetSamples)}
      expect((await postField('/'+fieldSheetRouteId+'/dispatch',items)).statusCode).toBe(200)
      const incompleteRecord=await executeField(fieldSheetRouteId,fieldSheet.id,{...loggedField,
        fieldRecord:{...loggedField.fieldRecord,measurements:[]}})
      expect(incompleteRecord.statusCode,incompleteRecord.body).toBe(400)
      const executedField=await executeField(fieldSheetRouteId,fieldSheet.id,loggedField)
      expect(executedField.statusCode,executedField.body).toBe(204)
      const measuredField=(await getField(fieldSheetRouteId)).stops[0]
      expect(measuredField).toMatchObject({outcome:'PARTIAL',observations:'Margem direita',fieldRecord:{
        rainToday:'NO',rainYesterday:'UNKNOWN',measurements:[{value:'0.0',unit:'°C'}, {value:'14.2'}, {value:'14.2'}, {notApplicable:true}],
      }})
      expect(measuredField.fieldRecord.author).toEqual({id:users[2],name:users[2]})
      expect((await inspect(sheetSamples[0],'ACCEPTED')).statusCode).toBe(409)
      const receiveBox={arrivedAt:clock,condition:'Caixa fechada',temperature:'4,0',storage:'Geladeira A'}
      expect((await postField('/'+fieldSheetRouteId+'/receive-box',receiveBox,other)).statusCode).toBe(409)
      expect((await postField('/'+fieldSheetRouteId+'/receive-box',receiveBox)).statusCode).toBe(204)
      expect((await postField('/'+fieldSheetRouteId+'/receive-box',receiveBox)).statusCode).toBe(409)
      const mixedInspection=(sampleId:string,decision:string,reason:string,selectedRoute=fieldSheetRouteId)=>
        inject({method:'POST',url:'/samples/'+sampleId+'/inspection',headers:analyst,payload:{
          decision,reason,condition:'Conferida',arrival:{routeId:selectedRoute,temperature:'5,1',receivedBottles:[1]},
        }})
      const remarked=await mixedInspection(sheetSamples[0],'ACCEPTED_WITH_RESERVATION','Etiqueta úmida')
      expect(remarked.statusCode,remarked.body).toBe(200)
      expect(remarked.json()).toMatchObject({inspectionReason:'Etiqueta úmida',receptionData:{temperature:'5.1'},
        fieldVisits:[{route:{boxReceipt:{temperature:'4.0'}}}]})
      const rejectField=()=>mixedInspection(sheetSamples[1],'REJECTED','Frasco danificado')
      expect((await rejectField()).statusCode).toBe(200)
      expect((await rejectField()).statusCode).toBe(409)
      expect((await inject({method:'POST',url:'/samples/'+sheetSamples[1]+'/analysis/start',headers:analyst})).statusCode).toBe(409)
      const correctionResponse=await postField('/corrections/INSPECTION/'+sheetSamples[1],{
        reason:'Complemento',description:'Dano confirmado no lacre',
      })
      expect(correctionResponse.statusCode,correctionResponse.body).toBe(200)
      expect(correctionResponse.json()).toMatchObject({authorName:users[2],reason:'Complemento'})
      const replacements=await Promise.all([analyst,admin].map(headers=>postField('/recollection/'+sheetSamples[1],{
        plannedDate:'2026-12-08',collectorId:users[2],
      },headers)))
      expect(replacements.map(response=>response.statusCode).sort()).toEqual([201,409])
      const replacement=replacements.find(response=>response.statusCode===201)!.json()
      expect(replacement.identification).toMatch(/^\d{4}$/)
      const replacementStop=(await getField(replacement.routeId)).stops[0]
      expect(replacementStop.pointCode).toBe('P12')
      expect(replacement.sampleId).not.toBe(sheetSamples[1])
      expect((await postField('/'+replacement.routeId+'/dispatch',items)).statusCode).toBe(200)
      const recollected=await executeField(replacement.routeId,replacementStop.id,{
        outcome:'COLLECTED',collectedAt:clock,fieldRecord:recordFor([replacement.sampleId]),
        bottles:replacementStop.plannedBottles.map((row:{number:number})=>({sampleId:replacement.sampleId,number:row.number})),
      })
      expect(recollected.statusCode,recollected.body).toBe(204)
      expect((await postField('/'+replacement.routeId+'/receive-box',receiveBox)).statusCode).toBe(204)
      const acceptedReplacement=await inject({method:'POST',url:'/samples/'+replacement.sampleId+'/inspection',
        headers:analyst,payload:{decision:'ACCEPTED',condition:'Em boas condições',arrival:{
          routeId:replacement.routeId,receivedBottles:replacementStop.plannedBottles.map((row:{number:number})=>row.number),
        }}})
      expect(acceptedReplacement.statusCode,acceptedReplacement.body).toBe(200)
      const sourceInspection=await inject({url:'/samples/'+sheetSamples[1],headers:analyst})
      expect(sourceInspection.json()).toMatchObject({recollectionResolvedAt:expect.any(String),recollectionHistory:[
        {id:sheetSamples[1],inspectionDecision:'REJECTED'}, {id:replacement.sampleId,inspectionDecision:'ACCEPTED'},
      ]})

      const analysis = (id: string, action='start', headers = analyst) =>
        inject({ method: 'POST', url: '/samples/' + id + '/analysis/' + action, headers, ...(action==='result'&&{payload:{result:'Resultado fictício'}}) })
      expect((await analysis(acceptedId)).json().code).toBe('SAMPLE_INSPECTION_REQUIRED')
      expect((await inspect(acceptedId, 'ACCEPTED', undefined, other)).statusCode).toBe(404)
      expect((await inspect(reservedId, 'ACCEPTED_WITH_RESERVATION', '  ')).statusCode).toBe(400)
      expect((await inspect(rejectedId, 'REJECTED')).statusCode).toBe(400)
      const receipts = await Promise.all([inspect(acceptedId, 'ACCEPTED'), inspect(acceptedId, 'ACCEPTED')])
      expect(receipts.map(result=>result.statusCode).sort()).toEqual([200,409])
      expect(receipts.find(result=>result.statusCode===409)?.json().code).toBe('SAMPLE_ALREADY_INSPECTED')
      const received = receipts.find(result=>result.statusCode===200)!.json()
      expect(received).toMatchObject({ receivedById: users[2], receivedByName: users[2], collectedAt: sample.json().collectedAt })
      expect(received.receivedAt).toBeTruthy()
      expect((await inspect(reservedId, 'ACCEPTED_WITH_RESERVATION', 'Chegou com volume abaixo da referência.')).statusCode).toBe(200)
      expect((await inspect(rejectedId, 'REJECTED', 'Frasco danificado.')).statusCode).toBe(200)
      expect((await analysis(rejectedId)).json().code).toBe('SAMPLE_REJECTED')
      expect((await analysis(rejectedId, 'result')).json().code).toBe('SAMPLE_REJECTED')
      expect((await analysis(reservedId, 'start', other)).statusCode).toBe(404)
      expect((await inject({method:'PATCH',url:'/samples/'+rejectedId,headers:analyst,payload:{status:'Em análise'}})).statusCode).toBe(409)
      expect((await orderDetail()).pending).toEqual({ reception: [], analysis: [acceptedId,reservedId], recollection: [rejectedId], review: [] })
      expect((await analysis(acceptedId)).statusCode).toBe(200)
      expect((await analysis(reservedId)).json()).toMatchObject({ status:'Em análise', inspectionReason:'Chegou com volume abaixo da referência.' })
      expect((await analysis(acceptedId,'result')).statusCode).toBe(200)
      const currentOrder = await orderDetail()
      expect(currentOrder.visitCompletedAt).toBe(visitCompletedAt)
      expect(currentOrder.pending.analysis).toEqual([reservedId])
      expect(currentOrder.samples.find((row: {id:string})=>row.id===rejectedId)).toMatchObject({inspectionReason:'Frasco danificado.',analysisStartedAt:null})
      expect((await analysis(reservedId,'result')).json()).toMatchObject({analysisResult:'Resultado fictício',inspectionReason:'Chegou com volume abaixo da referência.'})
      expect((await orderDetail()).pending.analysis).toEqual([])
      const orderLabels = await inject({ ...labelsRequest, headers: analyst })
      expect(orderLabels.json()).toEqual(expect.arrayContaining([expect.objectContaining({serviceOrderNumber:'OS-FICTICIA-01'})]))
      const draft = {
        identification: 'L-01', customerName: 'Cliente A', reportKind: 'WATER', templateVersion: '1',
        waterResults: [{ id: 'ph', parameter: 'pH', unit: '', method: '', reference: '', group: 'PHYSICOCHEMICAL', result: '7,0', assayDate: '' }],
      }
      const previewRequest = { method: 'POST' as const, url: '/reports/drafts/preview', payload: { ...draft, identification: '', customerName: '' } }
      expect((await inject(previewRequest)).statusCode).toBe(401)
      const unsavedPreview = await inject({ ...previewRequest, headers: analyst })
      expect(unsavedPreview.statusCode).toBe(200)
      expect(unsavedPreview.headers['content-type']).toContain('application/pdf')
      expect(await db.report.count({ where: { laboratoryId: ids[0] } })).toBe(0)
      remoteAddress = '192.0.2.22'
      const report = await inject({ method: 'POST', url: '/reports/drafts', headers: analyst, payload: draft })
      expect(report.statusCode).toBe(201)
      const route = '/reports/' + report.json().id
      expect((await inject({ method:'POST',url:orderRoute+'/reports',headers:analyst,payload:{id:report.json().id} })).statusCode).toBe(200)
      const edit = { revision: 1, draft: { ...draft, customerName: 'Cliente A atualizado' } }
      expect((await inject({ method: 'PATCH', url: route, headers: other, payload: edit })).statusCode).toBe(404)
      expect((await inject({ method: 'PATCH', url: route + '?laboratoryId=' + ids[0], headers: other, payload: edit })).statusCode).toBe(403)
      expect((await inject({ method: 'PATCH', url: route, headers: analyst, payload: edit })).json()).toMatchObject({ revision: 2, customerName: edit.draft.customerName })
      expect((await inject({ method: 'PATCH', url: route, headers: analyst, payload: edit })).statusCode).toBe(409)
      expect((await inject({ method: 'POST', url: route + '/submit', headers: analyst, payload: { revision: 2 } })).statusCode).toBe(200)
      expect((await inject({ method: 'POST', url: route + '/return', headers: analyst, payload: { revision: 3 } })).statusCode).toBe(403)
      expect((await inject({ method: 'POST', url: route + '/return', headers: admin, payload: { revision: 3 } })).json()).toMatchObject({ revision: 4, status: 'RASCUNHO' })
      expect((await inject({ method: 'POST', url: route + '/submit', headers: analyst, payload: { revision: 4 } })).statusCode).toBe(200)
      expect((await inject({ method: 'PATCH', url: route + '/validate', headers: analyst, payload: { revision: 5 } })).statusCode).toBe(403)
      expect((await orderDetail()).pending.review).toEqual([report.json().id])
      expect((await inject({url:route,headers:admin})).json().serviceOrderId).toBe(createdOrder.json().id)
      const validations = await Promise.all([1, 2].map(() => inject({ method: 'PATCH', url: route + '/validate', headers: admin, payload: { revision: 5 } })))
      expect(validations.map(result => result.statusCode).sort()).toEqual([200, 409])
      expect((await orderDetail()).pending.review).toEqual([])
      expect((await inject({method:'DELETE',url:'/samples/'+rejectedId,headers:admin})).statusCode).toBe(204)
      const withArchived = await orderDetail()
      expect(withArchived).toMatchObject({
        nextStep: 'ISSUE_REPORT',
        reports: [{ id: report.json().id, stage: 'VALIDATED', signatureVerified: false }],
      })
      const pendingList = await inject({ url: '/service-orders', headers: analyst })
      expect(pendingList.statusCode, pendingList.body).toBe(200)
      expect(pendingList.json()).toContainEqual(expect.objectContaining({ id: createdOrder.json().id, nextStep: 'ISSUE_REPORT' }))
      expect(withArchived.pending.recollection).toEqual([])
      expect(withArchived.samples.find((row:{id:string})=>row.id===rejectedId)).toMatchObject({active:false,inspectionReason:'Frasco danificado.'})
      expect(await db.reportEvent.count({ where: { laboratoryId: ids[0], reportId: report.json().id } })).toBe(6)
      const detail = await inject({ url: route, headers: admin })
      expect(detail.statusCode, detail.body).toBe(200)
      expect(detail.json().validationHistory.map((event: { description: string }) => event.description))
        .toEqual(['Rascunho criado', 'Rascunho editado', 'Enviado para revisão', 'Devolvido para ajustes', 'Enviado para revisão', 'Laudo validado'])
      expect((await inject({ url: route, headers: other })).statusCode).toBe(404)
      expect((await inject({ url: route + '/preview', headers: other })).statusCode).toBe(404)
      const savedPreview = await inject({ url: route + '/preview', headers: admin })
      expect(savedPreview.statusCode).toBe(200)
      expect(savedPreview.headers['cache-control']).toBe('no-store')

      const boundary = 'iakilab-test-boundary'
      const sourcePdf = await PDFDocument.create()
      sourcePdf.addPage()
      const sourceBytes = Buffer.from(await sourcePdf.save())
      const prefix = '--' + boundary + '\r\n'
        + 'Content-Disposition: form-data; name="identification"\r\n\r\nI-01\r\n--' + boundary + '\r\n'
        + 'Content-Disposition: form-data; name="customerName"\r\n\r\nCliente A\r\n--' + boundary + '\r\n'
        + 'Content-Disposition: form-data; name="file"; filename="test.pdf"\r\nContent-Type: application/pdf\r\n\r\n'
      const importRequest = { method: 'POST' as const, url: '/reports/drafts/import-pdf',
        headers: { ...analyst, 'content-type': 'multipart/form-data; boundary=' + boundary },
        payload: Buffer.concat([Buffer.from(prefix), sourceBytes, Buffer.from('\r\n--' + boundary + '--\r\n')]),
      }
      const imported = await inject(importRequest)
      expect(imported.statusCode, imported.body).toBe(201)
      const duplicate = await inject(importRequest)
      expect(duplicate.statusCode).toBe(409)
      expect(duplicate.json()).toEqual({ code: 'DUPLICATE_RECORD' })
      expect(await db.report.count({ where: { laboratoryId: ids[0], identification: 'I-01' } })).toBe(1)
      expect(imported.json().signedPdfUrl).toBeUndefined()
      expect((await inject({ url: '/pdf/' + imported.json().id, headers: admin })).statusCode).toBe(409)
      const importedDetail = await inject({ url: '/reports/' + imported.json().id, headers: admin })
      const originalUrl = importedDetail.json().originalPdfUrl
      expect(originalUrl).toBe('/pdf/' + imported.json().id + '?variant=original')
      const original = await inject({ url: originalUrl, headers: admin })
      expect(original.statusCode).toBe(200)
      expect(original.headers['content-type']).toContain('application/pdf')
      expect(original.rawPayload.equals(sourceBytes)).toBe(true)
      expect((await inject({ url: originalUrl, headers: other })).statusCode).toBe(404)
      expect((await inject({ url: originalUrl })).statusCode).toBe(401)
      const importedRoute = '/reports/' + imported.json().id
      expect((await inject({ method: 'POST', url: importedRoute + '/submit', headers: analyst, payload: {revision: 1} })).statusCode).toBe(200)
      expect((await inject({ method: 'PATCH', url: importedRoute + '/validate', headers: admin, payload: {revision: 2} })).statusCode).toBe(200)
      const emission = { method: 'POST' as const, url: importedRoute + '/issue', payload: {revision: 3} }
      expect((await inject({...emission, headers: analyst})).statusCode).toBe(403)
      expect((await inject({...emission, headers: other})).statusCode).toBe(404)
      expect((await inject({...emission, headers: admin})).json()).toMatchObject({ code: 'REPORT_SIGNING_FAILED' })
      expect((await inject({url: importedRoute, headers: admin})).json()).toMatchObject({ signatureStatus: 'FAILED', revision: 4, issuanceFailureCode: 'REPORT_SIGNING_FAILED' })
      expect((await inject({url: '/public/reports/' + imported.json().id})).statusCode).toBe(404)
      if (realSigner && credentials && testA1) {
        failNext = false
        let retryRevision = 4
        const failures = [
          { folder: 'expired', code: 'A1_CERTIFICATE_EXPIRED' },
          { folder: 'future', code: 'A1_CERTIFICATE_NOT_YET_VALID' },
          { passwordFile: join(testA1, 'wrong-password'), code: 'LABORATORY_SIGNER_INVALID_CONFIGURATION' },
          { trustRoot: join(testA1, 'wrong-root.pem'), code: 'REPORT_SIGNATURE_VERIFICATION_FAILED' },
        ]
        for (const { folder, code, ...overrides } of failures) {
          const options = folder ? { certificate: join(testA1, folder, 'signer.p12'), passwordFile: join(testA1, folder, 'password') } : overrides
          activeSigner = new PdfA1({ ...credentials, ...options })
          const failure = await inject({...emission, headers: admin, payload: { revision: retryRevision++ }})
          expect(failure.json().code, failure.body).toBe(code)
          const detail = (await inject({url: importedRoute, headers: admin})).json()
          expect(detail).toMatchObject({ status: 'VALIDADO', signatureStatus: 'FAILED', revision: retryRevision, issuanceFailureCode: code })
          expect(detail.publicCode).toBeUndefined()
          expect(detail.signedPdfUrl).toBeUndefined()
        }
        activeSigner = realSigner
        const retry = {...emission, headers: admin, payload: {revision: retryRevision}}
        const attempts = await Promise.all([inject(retry), inject(retry)])
        expect(attempts.map(result => result.statusCode).sort(), attempts.map(result => result.body).join(' | ')).toEqual([200,409])
        const issued = attempts.find(result => result.statusCode===200)!.json()
        expect(issued).toMatchObject({status:'ASSINADO',signatureStatus:'VERIFIED',revision:retryRevision + 1})
        expect((await inject(retry)).json().publicCode).toBe(issued.publicCode)
        expect(await db.reportFile.count({ where: { laboratoryId: ids[0], kind: 'SIGNED', version: { reportId: imported.json().id } } })).toBe(1)
        expect(issued.issuanceFailureCode).toBeUndefined()
        const publicPath = '/public/reports/' + issued.publicCode
        const metadata = await inject({url:publicPath})
        expect(metadata.json()).toMatchObject({identification:'I-01',signatureStatus:'VERIFIED'})
        expect(metadata.json()).not.toHaveProperty('customerName')
        const final = await inject({url:publicPath + '/pdf'})
        expect(final.statusCode).toBe(200)
        expect((await PDFDocument.load(final.rawPayload)).getPageCount()).toBe(2)
        await realSigner.verify(final.rawPayload)
        expect((await inject({url:originalUrl,headers:admin})).rawPayload.equals(sourceBytes)).toBe(true)
        const structured = await inject({remoteAddress:'192.0.2.1', method:'POST', url:route+'/issue', headers:admin, payload:{revision:6}})
        expect(structured.statusCode, structured.body).toBe(200)
        expect(structured.json().signatureStatus).toBe('VERIFIED')
        expect(await orderDetail()).toMatchObject({
          nextStep: 'COMPLETED',
          reports: [{ id: report.json().id, stage: 'ISSUED', signatureVerified: true }],
        })
        const structuredPdf = (await inject({url:'/public/reports/'+structured.json().publicCode+'/pdf'})).rawPayload
        await realSigner.verify(structuredPdf)
        const previewPages = (await PDFDocument.load(savedPreview.rawPayload)).getPageCount()
        expect((await PDFDocument.load(structuredPdf)).getPageCount()).toBe(previewPages + 1)

        const rectificationRequest = (options: InjectOptions) => inject({...options,remoteAddress:'192.0.2.10'})
        const reason = 'Correção interna da leitura de pH.'
        const rectify = {method:'POST' as const,url:route+'/rectifications',payload:{reason}}
        expect((await rectificationRequest(rectify)).statusCode).toBe(401)
        expect((await rectificationRequest({...rectify,headers:analyst})).statusCode).toBe(403)
        expect((await rectificationRequest({...rectify,headers:other})).statusCode).toBe(404)
        expect((await rectificationRequest({...rectify,url:rectify.url+'?laboratoryId='+ids[0],headers:other})).statusCode).toBe(403)
        expect((await rectificationRequest({...rectify,headers:admin,payload:{reason:' '}})).statusCode).toBe(400)
        expect((await rectificationRequest({url:route+'/versions'})).statusCode).toBe(401)
        expect((await rectificationRequest({url:route+'/versions',headers:other})).statusCode).toBe(404)
        const children = await Promise.all([rectificationRequest({...rectify,headers:admin}),rectificationRequest({...rectify,headers:admin})])
        expect(children.map(result=>result.statusCode).sort(),children.map(result=>result.body).join(' | ')).toEqual([201,409])
        const child = children.find(result=>result.statusCode===201)!.json()
        const childRoute = '/reports/'+child.id
        const childDraft = (await rectificationRequest({url:childRoute,headers:admin})).json()
        expect(childDraft).toMatchObject({rectifiesId:structured.json().id,status:'RASCUNHO',revision:1,serviceOrderId:createdOrder.json().id})
        expect(childDraft.draftData).toMatchObject({customerName:edit.draft.customerName,waterResults:draft.waterResults})
        const correctedDraft = {...childDraft.draftData,waterResults:[{...draft.waterResults[0],result:'7,1'}]}
        const changed = await rectificationRequest({method:'PATCH',url:childRoute,headers:analyst,payload:{revision:1,draft:correctedDraft}})
        expect(changed.statusCode,changed.body).toBe(200)
        expect((await rectificationRequest({method:'POST',url:childRoute+'/submit',headers:analyst,payload:{revision:2}})).statusCode).toBe(200)
        expect((await rectificationRequest({method:'PATCH',url:childRoute+'/validate',headers:admin,payload:{revision:3}})).statusCode).toBe(200)
        const oldPath = '/public/reports/'+structured.json().publicCode
        const oldDownload = async () => (await rectificationRequest({url:oldPath+'/pdf'})).rawPayload
        const childIssue = {method:'POST' as const,url:childRoute+'/issue',headers:admin,payload:{revision:4}}
        failNext = true
        expect((await rectificationRequest(childIssue)).json()).toMatchObject({code:'REPORT_SIGNING_FAILED'})
        expect((await rectificationRequest({url:childRoute,headers:admin})).json()).toMatchObject({status:'VALIDADO',revision:5,signatureStatus:'FAILED'})
        expect((await rectificationRequest({url:'/public/reports/'+child.id})).statusCode).toBe(404)
        const before = (await rectificationRequest({url:oldPath})).json()
        expect(before.documentStatus).toBe('CURRENT')
        expect(before).not.toHaveProperty('currentCode')
        expect(await oldDownload()).toEqual(structuredPdf)
        const failedHistory = (await rectificationRequest({url:route+'/versions',headers:analyst})).json()
        expect(failedHistory).toMatchObject({canStart:false,versions:[
          {id:structured.json().id,status:'ISSUED',current:true},
          {id:child.id,status:'ISSUANCE_FAILED',current:false,reason,actorName:users[0]},
        ]})
        failNext = false
        const childRetry = {...childIssue,payload:{revision:5}}
        const publications = await Promise.all([rectificationRequest(childRetry),rectificationRequest(childRetry)])
        expect(publications.map(result=>result.statusCode).sort(),publications.map(result=>result.body).join(' | ')).toEqual([200,409])
        const published = publications.find(result=>result.statusCode===200)!.json()
        expect(published.publicCode).not.toBe(structured.json().publicCode)
        expect((await rectificationRequest(childRetry)).json().publicCode).toBe(published.publicCode)
        expect(await db.reportFile.count({where:{laboratoryId:ids[0],kind:'SIGNED',version:{reportId:child.id}}})).toBe(1)
        const oldMetadata = await rectificationRequest({url:oldPath})
        expect(oldMetadata.json()).toMatchObject({documentStatus:'SUPERSEDED',currentCode:published.publicCode,downloadPath:oldPath+'/pdf'})
        expect(oldMetadata.body).not.toContain(reason)
        expect(oldMetadata.body).not.toContain(users[0])
        expect(await oldDownload()).toEqual(structuredPdf)
        const newPath = '/public/reports/'+published.publicCode
        expect((await rectificationRequest({url:newPath})).json()).toMatchObject({documentStatus:'CURRENT'})
        await realSigner.verify((await rectificationRequest({url:newPath+'/pdf'})).rawPayload)
        expect((await rectificationRequest({url:childRoute+'/versions',headers:admin})).json()).toMatchObject({canStart:true,versions:[
          {number:1,status:'SUPERSEDED',current:false},
          {number:2,status:'ISSUED',current:true,issuerName:users[0]},
        ]})

        const soil = await inject({method:'POST',url:'/reports/drafts',headers:analyst,payload:{
          identification:'SOIL-01',customerName:'Cliente teste',reportKind:'SOIL',templateVersion:'1',
          soilParameters:[{id:'soil-ph',parameter:'pH',unit:'',method:'',reference:'',group:'SOIL'}],
          soilSamples:[{id:'sample-1',analyticalCode:'A-1',identification:'Ponto A',depth:'0–20 cm',results:{'soil-ph':'6,2'}}],
        }})
        expect(soil.statusCode,soil.body).toBe(201)
        const soilRoute = '/reports/' + soil.json().id
        expect((await inject({method:'POST',url:soilRoute+'/submit',headers:analyst,payload:{revision:1}})).statusCode).toBe(200)
        expect((await inject({method:'PATCH',url:soilRoute+'/validate',headers:admin,payload:{revision:2}})).statusCode).toBe(200)
        const issuedSoil = await inject({remoteAddress:'192.0.2.1', method:'POST',url:soilRoute+'/issue',headers:admin,payload:{revision:3}})
        expect(issuedSoil.statusCode,issuedSoil.body).toBe(200)
        const soilPdf = await inject({url:'/public/reports/'+issuedSoil.json().publicCode+'/pdf'})
        await realSigner.verify(soilPdf.rawPayload)

        const legacyRequest = (options: InjectOptions) => inject({...options,remoteAddress:'192.0.2.11'})
        const legacyId = randomUUID()
        const legacyFilename = 'Laudo histórico.pdf'
        const manifest = join(storageDir, 'legacy.json')
        const legacyPdf = await PDFDocument.create()
        const legacyQr = await QRCode.toBuffer('https://legado.example.test/reports/' + legacyId)
        legacyPdf.addPage().drawImage(await legacyPdf.embedPng(legacyQr))
        const legacyBytes = await realSigner.signAndVerify(Buffer.from(await legacyPdf.save()))
        await writeFile(join(storageDir, legacyFilename), legacyBytes)
        await writeFile(manifest, JSON.stringify({laboratoryId:ids[0],reports:[{
          id:legacyId,identification:'LEGADO-01',customerName:'Cliente legado',createdAt:'2025-01-01T10:00:00Z',
          pdf:legacyFilename,legacyPdfFilename:legacyFilename,
        }]}))
        const importer = (manifest: string, mode: string) => promisify(execFile)(
          './node_modules/.bin/tsx', ['scripts/import-legacy-reports.ts',manifest,mode], {env:{
            ...process.env, APP_ENV:'homologation', JWT_SECRET:'z'.repeat(64), WEB_ORIGINS:origin,
            COOKIE_SECURE:'false', STORAGE_ROOT:storageDir, LEGACY_A1_TRUST_ROOT:join(testA1,'root.pem'),
            A1_PYTHON:python,
          }},
        )
        for (const mode of ['--check','--apply','--apply']) await importer(manifest, mode)
        expect(await db.report.count({where:{legacyPublicId:legacyId}})).toBe(1)
        const tampered = Buffer.from(legacyBytes)
        const byte = tampered.indexOf(Buffer.from('%PDF-')) + 7
        tampered[byte] = tampered[byte] === 0x37 ? 0x36 : 0x37
        await writeFile(join(storageDir, 'tampered.pdf'), tampered)
        await writeFile(join(storageDir, 'unsigned.pdf'), sourceBytes)
        const triage = join(storageDir, 'triage.json')
        await writeFile(triage, JSON.stringify({laboratoryId:ids[0],reports:['unsigned.pdf','tampered.pdf'].map(pdf=>({
          id:randomUUID(),createdAt:'2025-01-01T10:00:00Z',pdf,
        }))}))
        await expect(importer(triage, '--check')).rejects.toMatchObject({
          code: 1, stderr: expect.stringMatching(/PDF_HAS_NO_SIGNATURE[\s\S]*SIGNATURE_VERIFICATION_FAILED/),
        })
        expect((await legacyRequest({url:'/legacy/reports/'+legacyId})).json().report).toMatchObject({id:legacyId,createdAt:'2025-01-01T10:00:00.000Z'})
        expect((await legacyRequest({url:'/public/reports/'+legacyId})).json()).toMatchObject({signatureStatus:'VERIFIED'})
        const legacyReport = await db.report.findFirstOrThrow({where:{legacyPublicId:legacyId}})
        const usedNumber = await legacyRequest({
          method:'POST',url:'/reports/drafts',headers:analyst,payload:{...draft,identification:'LEGADO-01 - R1'},
        })
        expect(usedNumber.statusCode,usedNumber.body).toBe(201)
        const legacyDraft = await legacyRequest({method:'POST',url:'/reports/'+legacyReport.id+'/rectifications',headers:admin,payload:{reason:'Correção do PDF histórico fictício.'}})
        expect(legacyDraft.statusCode,legacyDraft.body).toBe(201)
        expect(legacyDraft.json().identification).not.toBe(usedNumber.json().identification)
        const legacyChild = '/reports/'+legacyDraft.json().id
        const submitLegacy = {method:'POST' as const,url:legacyChild+'/submit',headers:analyst,payload:{revision:1}}
        expect((await legacyRequest(submitLegacy)).json()).toMatchObject({code:'ORIGINAL_PDF_REQUIRED'})
        const replacePdf = (bytes:Buffer) => ({
          method:'POST' as const, url:legacyChild+'/rectification-pdf',
          headers:{...analyst,'content-type':'multipart/form-data; boundary='+boundary},
          payload:Buffer.concat([
            Buffer.from('--'+boundary+'\r\nContent-Disposition: form-data; name="revision"\r\n\r\n1\r\n--'+boundary+'\r\n'
              +'Content-Disposition: form-data; name="file"; filename="corrected.pdf"\r\nContent-Type: application/pdf\r\n\r\n'),
            bytes, Buffer.from('\r\n--'+boundary+'--\r\n'),
          ]),
        })
        const attemptedUpload = replacePdf(sourceBytes)
        expect((await legacyRequest({...attemptedUpload,headers:{...attemptedUpload.headers,...other}})).statusCode).toBe(404)
        expect((await legacyRequest(replacePdf(legacyBytes))).json()).toMatchObject({code:'ALREADY_SIGNED_ORIGINAL'})
        const correctedPdf = await legacyRequest(replacePdf(sourceBytes))
        expect(correctedPdf.statusCode,correctedPdf.body).toBe(200)
        expect((await legacyRequest({...submitLegacy,payload:{revision:2}})).statusCode).toBe(200)
        expect((await legacyRequest({method:'PATCH',url:legacyChild+'/validate',headers:admin,payload:{revision:3}})).statusCode).toBe(200)
        const legacySuccessor = await legacyRequest({method:'POST',url:legacyChild+'/issue',headers:admin,payload:{revision:4}})
        expect(legacySuccessor.statusCode,legacySuccessor.body).toBe(200)
        expect((await legacyRequest({url:'/legacy/reports/'+legacyId})).json().report).toMatchObject({
          id:legacyId,signedPdfUrl:'/public/reports/'+legacyId+'/pdf',documentStatus:'SUPERSEDED',currentCode:legacySuccessor.json().publicCode,
        })
        expect((await legacyRequest({url:'/public/reports/'+legacyId})).json()).toMatchObject({documentStatus:'SUPERSEDED',currentCode:legacySuccessor.json().publicCode})
        for (const url of [
          ...[legacyFilename,'laudo-'+legacyId+'.pdf'].map(filename => '/legacy/pdf/'+encodeURIComponent(filename)),
          '/public/reports/'+legacyId+'/pdf',
        ]) {
          const historical = await legacyRequest({url})
          expect(historical.statusCode).toBe(200)
          expect(historical.rawPayload.equals(legacyBytes)).toBe(true)
        }
      }
      remoteAddress = '192.0.2.31'
      const dashboard = () => inject({url:'/dashboard/metrics',headers:analyst})
      const initialDashboard = await dashboard()
      expect(initialDashboard.statusCode,initialDashboard.body).toBe(200)
      const baseline = initialDashboard.json().overview
      const time = new Date(baseline.month+'-01T12:00:00Z')
      const sampleTypes = ['Matriz teste · água','Matriz teste · solo','']
      await db.sample.createMany({data:sampleTypes.map((type,index)=>({
        laboratoryId:ids[0],identification:'DASH-'+index,type,origin:'Origem teste',status:'Recebida',
        analyses:[],collectedAt:time,receivedAt:time,inspectionDecision:'ACCEPTED' as const,
        receivedById:users[2],receivedByName:'Técnico teste',arrivalCondition:'Íntegra',
      }))})
      await db.collectionRoute.create({data:{
        laboratoryId:ids[0],plannedDate:new Date(baseline.today+'T00:00:00Z'),collector:'Teste',
      }})
      for(const issued of [true,false]) await db.report.create({data:{
        laboratoryId:ids[0],identification:issued?'DASH-EMITIDO':'DASH-VALIDADO',customerName:'Cliente teste',
        kind:'WATER',draftData:{},stage:issued?'ISSUED':'VALIDATED',
        versions:{create:{number:1,snapshot:{},validatedAt:time,...(issued?{issuedAt:time,signatureStatus:'VERIFIED' as const,signatureVerifiedAt:time,signedSha256:'a'.repeat(64)}:{})}},
      }})
      await db.report.createMany({data:[
        {identification:'DASH-PROCESSANDO',issuanceStartedAt:new Date(),issuanceAttempt:randomUUID()},
        {identification:'DASH-FALHA',issuanceFailedAt:new Date()},
      ].map(row=>({...row,laboratoryId:ids[0],customerName:'Cliente teste',kind:'WATER' as const,
        stage:'VALIDATED' as const,draftData:{}}))})
      const updated = (await dashboard()).json().overview
      expect(updated.publication).toEqual({
        ready:baseline.publication.ready+1,processing:baseline.publication.processing+1,failed:baseline.publication.failed+1,
      })
      expect(updated.issuance).toHaveLength(6)
      expect(updated.issuance.at(-1)).toEqual({month:baseline.month,count:baseline.issuance.at(-1).count+1})
      expect(updated.issuance.slice(0,5)).toEqual(baseline.issuance.slice(0,5))
      expect(updated.issuance.some((entry:{count:number})=>entry.count===0)).toBe(true)
      expect(updated.collectionsToday).toBe(baseline.collectionsToday+1)
      expect(updated.matrices).toEqual(expect.arrayContaining([
        {id:'custom:matriz teste · água',name:'Matriz teste · água',count:1},{id:'custom:matriz teste · solo',name:'Matriz teste · solo',count:1},{id:'UNCLASSIFIED',name:'Sem classificação',count:1},
      ]))
      expect(updated.activity).toHaveLength(6)
      expect(updated.activity.map((event:{at:string})=>event.at)).toEqual(updated.activity.map((event:{at:string})=>event.at).sort().reverse())
      const foreignDashboard = (await inject({url:'/dashboard/metrics',headers:other})).json().overview
      expect(foreignDashboard.matrices).not.toEqual(expect.arrayContaining([{id:'custom:matriz teste · água',name:'Matriz teste · água',count:1}]))
      expect((await inject({url:'/dashboard/metrics?laboratoryId='+ids[0],headers:other})).statusCode).toBe(403)
      remoteAddress = '192.0.2.41'
      const mixedOrder = await createOrder(analyst,{...waterIntake,number:'OS-LAUDOS-MISTOS'})
      expect(mixedOrder.statusCode,mixedOrder.body).toBe(201)
      const mixedOrderId = mixedOrder.json().id
      const makeReportSample = async (identification:string, type:string, depth?:string) => {
        const response = await createLinkedSample(analyst,{
          serviceOrderId:mixedOrderId,identification,type,
          ...(depth ? {depth,property:'Área teste',plot:'Talhão teste'} : {collectionPoint:'Poço teste'}),
        })
        expect(response.statusCode,response.body).toBe(201)
        const id = response.json().id
        expect((await inspect(id,'ACCEPTED')).statusCode).toBe(200)
        expect((await analysis(id)).statusCode).toBe(200)
        return id as string
      }
      const waterId = await makeReportSample('LAUDO-AGUA','Água tratada')
      const soilIds = [await makeReportSample('LAUDO-SOLO-A','Solo','0–20 cm'),await makeReportSample('LAUDO-SOLO-B','Solo','20–40 cm')]
      const benchPath = (id:string) => '/samples/'+id+'/analysis/result'
      const saveBench = (id:string,result:string) => inject({method:'POST',url:benchPath(id),headers:analyst,payload:{result}})
      for (const [index,id] of soilIds.entries()) expect((await saveBench(id,'pH: '+index)).statusCode).toBe(200)
      const scopedDraft = {
        ...draft, identification:'TESTE-OS/26', orderReference:'OS-LAUDOS-MISTOS', sampleCode:'LAUDO-AGUA',
        sampleOrigin:'Poço teste',collectionDate:'2026-11-29',entryDate:'2026-12-01',notes:'Nota manual',
        sampleType:'Água tratada',collectionAgent:'Coletora de teste',municipality:'Município teste / MA',
        orderSource:{orderId:mixedOrderId,requestId:randomUUID(),sampleIds:[waterId],bench:{[waterId]:''}},
        waterResults:[{...draft.waterResults[0],result:''}],
        fieldResults:[{...draft.waterResults[0],result:'0',unit:'un'}],
      }
      const createSourced = (payload:object,headers=analyst) => inject({method:'POST',url:'/reports/drafts',headers,payload})
      for (const id of [acceptedId,foreignSample.json().id,soilIds[0]]) {
        const denied = await createSourced({...scopedDraft,orderSource:{...scopedDraft.orderSource,sampleIds:[id],bench:{[id]:''}}})
        expect(denied.statusCode,denied.body).toBe(422)
      }
      expect((await createSourced(scopedDraft,other)).statusCode).toBe(404)
      const requests=await Promise.all([createSourced(scopedDraft),createSourced(scopedDraft)])
      for(const response of requests) expect(response.statusCode,response.body).toBe(201)
      expect(requests[0].json()).toMatchObject({id:requests[1].json().id,serviceOrderId:mixedOrderId,draftData:scopedDraft})
      const sourcedPath='/reports/'+requests[0].json().id
      const submitSourced=(revision:number)=>inject({method:'POST',url:sourcedPath+'/submit',headers:analyst,payload:{revision}})
      expect((await submitSourced(1)).statusCode).toBe(422)
      const currentBench='pH: 0\nTurbidez: < LQ | uT'
      expect((await saveBench(waterId,currentBench)).statusCode).toBe(200)
      const refreshedDraft={...scopedDraft,orderSource:{...scopedDraft.orderSource,bench:{[waterId]:currentBench}},
        waterResults:[{...draft.waterResults[0],result:'0'},{...draft.waterResults[0],id:'turbidez',parameter:'Turbidez',result:'< LQ',unit:'uT'}]}
      const patchSourced=(next:object)=>inject({method:'PATCH',url:sourcedPath,headers:analyst,payload:{revision:1,draft:next}})
      const {orderSource:_,...withoutSource}=refreshedDraft
      expect((await patchSourced(withoutSource)).statusCode).toBe(409)
      expect((await patchSourced({...refreshedDraft,orderSource:scopedDraft.orderSource})).json()).toMatchObject({code:'REPORT_SOURCE_REFRESH'})
      const refreshed=await patchSourced(refreshedDraft)
      expect(refreshed.statusCode,refreshed.body).toBe(200)
      expect(refreshed.json().draftData).toMatchObject({notes:'Nota manual',waterResults:refreshedDraft.waterResults})
      expect((await submitSourced(2)).statusCode).toBe(200)
      expect((await inject({method:'PATCH',url:sourcedPath+'/validate',headers:admin,payload:{revision:3}})).statusCode).toBe(200)

      const soilPayload={
        identification:'SOLO-OS/26',customerName:'Cliente teste',reportKind:'SOIL',templateVersion:'1',
        orderReference:'OS-LAUDOS-MISTOS', entryDate:'2026-12-01',municipality:'Município teste / MA',property:'Área teste',
        orderSource:{orderId:mixedOrderId,requestId:randomUUID(),sampleIds:soilIds,
          bench:Object.fromEntries(soilIds.map((id,i)=>[id,'pH: '+i]))},
        soilParameters:[{id:'soil-ph',parameter:'pH',unit:'',method:'',reference:'',group:'SOIL'}],
        soilSamples:soilIds.map((id,i)=>({id,analyticalCode:['LAUDO-SOLO-A','LAUDO-SOLO-B'][i],
          identification:'Talhão teste',depth:['0–20 cm','20–40 cm'][i],results:{'soil-ph':String(i)}})),
      }
      const sourcedSoil=await createSourced(soilPayload)
      expect(sourcedSoil.statusCode,sourcedSoil.body).toBe(201)
      expect(sourcedSoil.json()).toMatchObject({serviceOrderId:mixedOrderId,draftData:{soilSamples:soilPayload.soilSamples}})
      const soilPreview = await inject({url:'/reports/'+sourcedSoil.json().id+'/preview',headers:analyst})
      expect(soilPreview.statusCode,soilPreview.body.slice(0,200)).toBe(200)

      if(realSigner){
        activeSigner=realSigner
        failNext=false
        const issued=await inject({method:'POST',url:sourcedPath+'/issue',headers:admin,payload:{revision:4}})
        expect(issued.statusCode,issued.body).toBe(200)
        const pdfPath='/public/reports/'+issued.json().publicCode+'/pdf'
        const signed=await inject({url:pdfPath})
        expect(signed.statusCode,signed.body).toBe(200)
        await realSigner.verify(signed.rawPayload)
        const correction={previous:currentBench,result:'pH: 8',reason:'Conferência da bancada'}
        expect((await inject({method:'PATCH',url:benchPath(waterId),headers:analyst,payload:correction})).statusCode).toBe(403)
        const corrected=await inject({method:'PATCH',url:benchPath(waterId),headers:admin,payload:correction})
        expect(corrected.statusCode,corrected.body).toBe(200)
        expect(corrected.json().analysisResult).toBe('pH: 8')
        expect((await inject({url:pdfPath})).rawPayload.equals(signed.rawPayload)).toBe(true)
        const issuedDto=await inject({url:sourcedPath,headers:analyst})
        expect(issuedDto.json()).toMatchObject({status:'ASSINADO',draftData:{waterResults:refreshedDraft.waterResults}})
      }

      // Use an isolated LabMoura homologation fixture for both operational exercises.
      await db.laboratory.update({ where: { id: ids[0] }, data: { name: 'LabMoura · homologação fictícia' } })
      remoteAddress = '192.0.2.49'
      const intake = { clientId: client.json().id, requestedService: 'Análise de água' }
      const ownExercise = await createOrder(analyst, { ...intake, sampleOrigin: 'OWN_COLLECTION' })
      const externalExercise = await createOrder(analyst, { ...intake, sampleOrigin: 'EXTERNAL_DELIVERY' })
      expect(ownExercise.statusCode, ownExercise.body).toBe(201)
      expect(externalExercise.statusCode, externalExercise.body).toBe(201)
      const ownOrder = ownExercise.json()
      const externalOrder = externalExercise.json()
      console.log('OS LabMoura homologação · coleta própria %s · entrega do cliente %s', ownOrder.number, externalOrder.number)
      const exerciseGuide = async (orderId: string) => {
        const response = await inject({ url: '/service-orders/'+orderId, headers: analyst })
        expect(response.statusCode, response.body).toBe(200)
        return response.json().guide
      }
      const assertGuide = async (orderId: string, kind: string, target: object = {}) =>
        expect((await exerciseGuide(orderId)).next).toMatchObject({ kind, ...target })
      await assertGuide(ownOrder.id,'ADD')
      await assertGuide(externalOrder.id,'ADD')

      const receiveOrder=(orderId:string,payload:object,headers=analyst)=>
        inject({method:'POST',url:'/service-orders/'+orderId+'/reception',headers,payload})
      const confirmCollection=(orderId:string,checkpoint:string,routeIds:string[])=>
        inject({method:'POST',url:'/service-orders/'+orderId+'/collection-confirmation',headers:analyst,payload:{checkpoint,routeIds}})
      const externalSample = await createLinkedSample(analyst,{
        serviceOrderId:externalOrder.id, identification:'ENTREGA GUIADA', type:'Água tratada', collectionPoint:'Entrega do cliente',
      })
      expect(externalSample.statusCode,externalSample.body).toBe(201)
      const deliveredId = externalSample.json().id
      await assertGuide(externalOrder.id,'INSPECT',{sampleId:deliveredId})
      const deliveredReceipt={boxes:[],samples:[{sampleId:deliveredId,inspection:{decision:'ACCEPTED',condition:'Íntegra'}}],close:true}
      expect((await receiveOrder(externalOrder.id,deliveredReceipt,other)).statusCode).toBe(404)
      const receivedDelivery=await receiveOrder(externalOrder.id,deliveredReceipt)
      expect(receivedDelivery.statusCode,receivedDelivery.body).toBe(200)
      expect(receivedDelivery.json()).toMatchObject({nextStep:'COMPLETED',pending:{reception:[]}})
      expect(receivedDelivery.json().operationalClosedAt).toBeTruthy()
      expect((await receiveOrder(externalOrder.id,deliveredReceipt)).statusCode).toBe(409)
      await assertGuide(externalOrder.id,'START',{sampleId:deliveredId})
      expect((await analysis(deliveredId)).statusCode).toBe(200)
      await assertGuide(externalOrder.id,'RESULT',{sampleId:deliveredId})

      const guidedRoute = await postField('/field',{
        name:'Rota de homologação da OS',collectorId:users[2],plannedDate:'2026-12-07',orderId:ownOrder.id,
        points:['P01 — Captação','P02 — Saída do reservatório'].map(location=>({
          locality:'Município fictício',location,collectionType:'Coleta guiada de água',
          samples:[{type:'Água tratada',externalIdentification:location,bottles:1}],
        })),
      })
      expect(guidedRoute.statusCode,guidedRoute.body).toBe(201)
      const guidedRouteId=guidedRoute.json().id
      const [p01,p02]=(await getField(guidedRouteId)).stops
      const firstId=p01.plannedBottles[0].sample.id
      const secondId=p02.plannedBottles[0].sample.id
      expect(p01.plannedBottles[0].sample.serviceOrderId).toBe(ownOrder.id)
      expect(p02.plannedBottles[0].sample.serviceOrderId).toBe(ownOrder.id)
      expect((await confirmCollection(ownOrder.id,'planning',[secondId])).statusCode).toBe(409)
      const confirmedPlan=await confirmCollection(ownOrder.id,'planning',[guidedRouteId])
      expect(confirmedPlan.statusCode,confirmedPlan.body).toBe(200)
      expect(confirmedPlan.json().collectionPlanConfirmedAt).toBeTruthy()
      expect((await confirmCollection(ownOrder.id,'printing',[guidedRouteId])).statusCode).toBe(409)
      await assertGuide(ownOrder.id,'DISPATCH',{routeId:guidedRouteId,stopId:p01.id})
      expect((await postField('/'+guidedRouteId+'/dispatch',{cooler:'Caixa de teste'})).statusCode).toBe(200)
      await assertGuide(ownOrder.id,'FIELD',{stopId:p01.id})
      const guidedClock=new Date().toISOString()
      const fieldEntry=(stop:{id:string},sampleId:string,number:number)=>({
        routeId:guidedRouteId,stopId:stop.id,input:{outcome:'COLLECTED',collectedAt:guidedClock,bottles:[{sampleId,number}],
          fieldRecord:{collectorId:users[2],rainToday:'NO',rainYesterday:'UNKNOWN',measurements:[]}},
      })
      const entries=[fieldEntry(p01,firstId,p01.plannedBottles[0].number),fieldEntry(p02,secondId,p02.plannedBottles[0].number)]
      const executeOrderBatch=(payload:object,headers=analyst)=>inject({
        method:'POST',url:'/service-orders/'+ownOrder.id+'/field-execution',headers,payload,
      })
      expect((await executeOrderBatch({entries},other)).statusCode).toBe(404)
      expect((await executeOrderBatch({entries})).json().code).toBe('ORDER_PRINTING_REQUIRED')
      const printedDocuments=await confirmCollection(ownOrder.id,'printing',[guidedRouteId])
      expect(printedDocuments.statusCode,printedDocuments.body).toBe(200)
      expect(printedDocuments.json().collectionDocumentsPrintedAt).toBeTruthy()
      const invalidEntries=structuredClone(entries)
      invalidEntries.sort((a,b)=>a.stopId.localeCompare(b.stopId))[1].input.bottles[0].number=20
      expect((await executeOrderBatch({entries:invalidEntries})).statusCode).toBe(400)
      expect((await getField(guidedRouteId)).stops.map((stop:{outcome:string|null})=>stop.outcome)).toEqual([null,null])
      const savedFieldBatch=await executeOrderBatch({entries})
      expect(savedFieldBatch.statusCode,savedFieldBatch.body).toBe(204)
      expect((await getField(guidedRouteId)).stops.map((stop:{outcome:string|null})=>stop.outcome)).toEqual(['COLLECTED','COLLECTED'])
      const options=await inject({url:'/collection-routes/planning-options',headers:analyst})
      expect(options.statusCode,options.body).toBe(200)
      expect(options.json()).toMatchObject({
        services:expect.arrayContaining(['Análise de água']),sampleTypes:expect.arrayContaining(['Água tratada']),
      })
      await assertGuide(ownOrder.id,'BOX',{routeId:guidedRouteId})
      const batchReceipt = {
        boxes:[{routeId:guidedRouteId,receipt:{arrivedAt:guidedClock,condition:'Conferida',storage:'Geladeira de teste'}}],
        samples:[{sampleId:firstId,number:p01.plannedBottles[0].number},{sampleId:secondId,number:p02.plannedBottles[0].number}]
          .map(({sampleId,number})=>({sampleId,inspection:{decision:'ACCEPTED',condition:'Íntegra',arrival:{routeId:guidedRouteId,receivedBottles:[number]}}})),
        close:true,
      }
      const inconsistent=structuredClone(batchReceipt)
      inconsistent.samples[1].inspection.arrival.receivedBottles=[20]
      expect((await receiveOrder(ownOrder.id,inconsistent)).statusCode).toBe(400)
      expect((await getField(guidedRouteId)).boxReceipt).toBeNull()
      expect((await readOrder(ownOrder.id)).pending.reception).toEqual(expect.arrayContaining([firstId,secondId]))
      const receivedBatch=await receiveOrder(ownOrder.id,batchReceipt)
      expect(receivedBatch.statusCode,receivedBatch.body).toBe(200)
      expect(receivedBatch.json()).toMatchObject({nextStep:'COMPLETED',pending:{reception:[]}})
      expect(receivedBatch.json().operationalClosedAt).toBeTruthy()
      const ordersAfterReceipt=await inject({url:'/service-orders',headers:analyst})
      expect(ordersAfterReceipt.json()).toContainEqual(expect.objectContaining({id:ownOrder.id,nextStep:'COMPLETED'}))
      expect(ordersAfterReceipt.json()).toContainEqual(expect.objectContaining({id:externalOrder.id,nextStep:'COMPLETED'}))
      expect((await getField(guidedRouteId)).boxReceipt.condition).toBe('Conferida')
      expect((await getField(guidedRouteId)).completedAt).toBeTruthy()
      expect((await analysis(firstId)).statusCode).toBe(200)
      expect((await analysis(secondId)).statusCode).toBe(200)

      for (const id of [firstId,secondId,deliveredId]) expect((await saveBench(id,'pH: 7')).statusCode).toBe(200)
      await assertGuide(ownOrder.id,'CREATE_REPORT',{sampleId:firstId})
      await assertGuide(externalOrder.id,'CREATE_REPORT',{sampleId:deliveredId})

      const exerciseDraft = async (order: {id:string;number:string}, sampleId:string, suffix:string) => {
        const response = await createSourced({
          ...scopedDraft,identification:'GUIA-'+order.number+'-'+suffix,orderReference:order.number,
          sampleCode:suffix,orderSource:{orderId:order.id,requestId:randomUUID(),sampleIds:[sampleId],bench:{[sampleId]:'pH: 7'}},
          waterResults:[{...draft.waterResults[0],result:'7'}],
        })
        expect(response.statusCode,response.body).toBe(201)
        return '/reports/'+response.json().id
      }
      const ownFirstReport=await exerciseDraft(ownOrder,firstId,'P01')
      // A report for P01 must never suppress the unserved P02.
      await assertGuide(ownOrder.id,'CREATE_REPORT',{sampleId:secondId})
      const ownSecondReport=await exerciseDraft(ownOrder,secondId,'P02')
      const externalReport=await exerciseDraft(externalOrder,deliveredId,'ENT')
      await assertGuide(externalOrder.id,'DRAFT',{reportId:externalReport.split('/').at(-1)})
      const changeReport=(url:string,action:string,revision:number,headers=admin,reason?:string) =>
        inject({method:action==='validate'?'PATCH':'POST',url:url+'/'+action,headers,payload:{revision,reason}})
      for (const url of [ownFirstReport,ownSecondReport,externalReport]) {
        expect((await changeReport(url,'submit',1,analyst)).statusCode).toBe(200)
        expect((await changeReport(url,'validate',2,analyst)).statusCode).toBe(403)
      }
      await assertGuide(externalOrder.id,'REVIEW')
      expect((await changeReport(externalReport,'return',2,admin,'Conferir a identificação da amostra.')).statusCode).toBe(200)
      await assertGuide(externalOrder.id,'RETURNED')
      expect((await readOrder(externalOrder.id)).reports).toMatchObject([{returned:true,returnReason:'Conferir a identificação da amostra.'}])
      expect((await changeReport(externalReport,'submit',3,analyst)).statusCode).toBe(200)
      for (const [url,revision] of [[ownFirstReport,2],[ownSecondReport,2],[externalReport,4]] as const)
        expect((await changeReport(url,'validate',revision)).statusCode).toBe(200)
      await assertGuide(ownOrder.id,'ISSUE')
      await assertGuide(externalOrder.id,'ISSUE')
      const signerStatus=await inject({url:'/reports/a1/status',headers:admin})
      expect(signerStatus.statusCode,signerStatus.body).toBe(200)
      if (realSigner) {
        activeSigner=realSigner
        failNext=false
        for (const [url,revision] of [[ownFirstReport,3],[ownSecondReport,3],[externalReport,5]] as const)
          expect((await changeReport(url,'issue',revision)).statusCode).toBe(200)
        await assertGuide(ownOrder.id,'OPEN_REPORT')
        await assertGuide(externalOrder.id,'OPEN_REPORT')
      } else {
        expect(signerStatus.json().status).toBe('UNAVAILABLE')
        console.log('OS LabMoura homologação · revisão concluída · assinatura indisponível (%s)', signerStatus.json().status)
      }
    } finally { await app.close() }
  }, process.env.TEST_A1_DIRECTORY ? 360_000 : 180_000)
})
