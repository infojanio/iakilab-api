import { rectificationHistory } from './rectification-history.js'
import { startRectification } from './start-rectification.js'
import type { FastifyInstance } from 'fastify'
import type { AuthService } from '../../../use-cases/auth/auth-service.js'
import type { makeReportIssuanceUseCases } from '../../../use-cases/_factories/make-report-issuance-use-cases.js'
import { configureA1 } from './configure-a1.js'
import { getSignerStatus } from './get-signer-status.js'
import { verifyJWT } from '../../middlewares/verify-jwt.js'
import { downloadPublicReport } from './download-public-report.js'
import { getPublicReport } from './get-public-report.js'
import { issueReport } from './issue-report.js'
import { legacyReport } from './get-legacy-report.js'
import { legacyReportPdf } from './download-legacy-report.js'

type IssuanceOperations = ReturnType<typeof makeReportIssuanceUseCases>
export type ReportIssuanceRoutesOptions = Pick<IssuanceOperations, 'issue' | 'publicReport'> &
  Partial<Pick<IssuanceOperations, 'getSignerStatus' | 'configureA1' | 'rectification'>>

export async function reportIssuanceRoutes(
  app: FastifyInstance,
  auth: AuthService,
  useCases: ReportIssuanceRoutesOptions,
) {
  app.post(
    '/reports/:id/issue',
    { preHandler: verifyJWT(auth), config: { rateLimit: { max: 10, timeWindow: '1 minute' } } },
    issueReport(useCases.issue),
  )
  if (useCases.rectification) {
    const secure = { preHandler: verifyJWT(auth) }
    app.get(
      '/reports/:id/versions',
      secure,
      rectificationHistory(useCases.rectification.rectificationHistory),
    )
    app.post(
      '/reports/:id/rectifications',
      secure,
      startRectification(useCases.rectification.startRectification),
    )
  }
  const { getSignerStatus: signerStatus } = useCases
  if (signerStatus) {
    app.get(
      '/reports/a1/status',
      {
        preHandler: verifyJWT(auth),
        config: { rateLimit: { max: 20, timeWindow: '1 minute' } },
      },
      getSignerStatus(signerStatus),
    )
  }
  if (useCases.configureA1) {
    app.post(
      '/reports/a1/configuration',
      {
        preHandler: verifyJWT(auth),
        config: { rateLimit: { max: 4, timeWindow: '1 minute' } },
      },
      configureA1(useCases.configureA1),
    )
  }
  const rate = { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }
  app.get('/public/reports/:code', rate, getPublicReport(useCases.publicReport.getPublicReport))
  app.get(
    '/public/reports/:code/pdf',
    rate,
    downloadPublicReport(useCases.publicReport.downloadPublicReport),
  )
  app.get('/legacy/reports/:id', rate, legacyReport(useCases.publicReport.getPublicReport))
  app.get(
    '/legacy/pdf/:filename',
    rate,
    legacyReportPdf(useCases.publicReport.downloadLegacyReport),
  )
}
