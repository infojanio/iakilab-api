import type { FastifyInstance } from 'fastify'
import type { AuthService } from '../../../use-cases/auth/auth-service.js'
import type { makeReportReadingUseCases } from '../../../use-cases/_factories/make-report-reading-use-cases.js'
import { verifyJWT } from '../../middlewares/verify-jwt.js'
import { listReports } from './list-reports.js'
import { getReport } from './get-report.js'
import { downloadReportPdf } from './download-report-pdf.js'

export async function reportsRoutes(
  app: FastifyInstance,
  auth: AuthService,
  reports: ReturnType<typeof makeReportReadingUseCases>,
) {
  const secure = { preHandler: verifyJWT(auth) }
  app.get('/reports', secure, listReports(auth, reports.listReports))
  app.get('/reports/:id', secure, getReport(auth, reports.getReport))
  app.get('/pdf/:id', secure, downloadReportPdf(auth, reports.downloadReportPdf))
}
