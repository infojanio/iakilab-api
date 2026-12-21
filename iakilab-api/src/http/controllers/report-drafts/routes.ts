import type { FastifyInstance } from 'fastify'
import type { AuthService } from '../../../use-cases/auth/auth-service.js'
import type { makeLaboratoryUseCases } from '../../../use-cases/_factories/make-laboratory-use-cases.js'
import { verifyJWT } from '../../middlewares/verify-jwt.js'
import { importReportPdf } from './import-report-pdf.js'
import { replaceRectificationPdf } from './replace-rectification-pdf.js'
import { pdfTemplate } from './pdf-template.js'
import { createDraft } from './create-draft.js'
import { updateDraft } from './update-draft.js'
import { submitReport } from './submit-report.js'
import { validateReport } from './validate-report.js'
import { previewDraft } from './preview-draft.js'
import { previewSavedReport } from './preview-saved-report.js'
import { returnReport } from './return-report.js'

export async function reportDraftRoutes(
  app: FastifyInstance,
  auth: AuthService,
  service: ReturnType<typeof makeLaboratoryUseCases>['drafts'],
) {
  const secure = { preHandler: verifyJWT(auth) }
  const preview = { ...secure, config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }
  const template = pdfTemplate(service.pdfTemplate)
  app.get('/report-pdf-templates/:kind', secure, template)
  app.put('/report-pdf-templates/:kind', secure, template)
  app.delete('/report-pdf-templates/:kind', secure, template)
  app.post('/reports/drafts/preview', preview, previewDraft(service.previewReport))
  app.get('/reports/:id/preview', preview, previewSavedReport(service.previewReport))
  app.post('/reports/drafts/import-pdf', secure, importReportPdf(service.importReportPdf))
  app.post(
    '/reports/:id/rectification-pdf',
    secure,
    replaceRectificationPdf(service.replaceRectificationPdf),
  )
  app.post('/reports/drafts', secure, createDraft(service.createDraft))
  app.patch('/reports/:id', secure, updateDraft(service.updateDraft))
  app.post('/reports/:id/submit', secure, submitReport(service.submitReport))
  app.patch('/reports/:id/validate', secure, validateReport(service.validateReport))
  app.post('/reports/:id/return', secure, returnReport(service.returnReport))
}
