import { pigmentAnalysis } from './pigment-analysis.js'
import { soilAnalysis } from './soil-analysis.js'
import type { FastifyInstance } from 'fastify'
import type { AuthService } from '../../../use-cases/auth/auth-service.js'
import type { makeLaboratoryUseCases } from '../../../use-cases/_factories/make-laboratory-use-cases.js'
import { verifyJWT } from '../../middlewares/verify-jwt.js'
import { listSamples } from './list-samples.js'
import { getSample } from './get-sample.js'
import { createSample } from './create-sample.js'
import { updateSample } from './update-sample.js'
import { archiveSample } from './archive-sample.js'
import { inspectSample } from './inspect-sample.js'
import { saveSampleAnalysis } from './save-sample-analysis.js'
import { startSampleAnalysis } from './start-sample-analysis.js'
import { bottleLabel, printLabels } from './print-labels.js'

export async function samplesRoutes(
  app: FastifyInstance,
  auth: AuthService,
  service: ReturnType<typeof makeLaboratoryUseCases>['samples'],
) {
  const secure = { preHandler: verifyJWT(auth) }
  app.get('/samples', secure, listSamples(service.listSamples))
  app.get('/samples/:id', secure, getSample(service.getSample))
  app.post('/samples', secure, createSample(service.createSample))
  app.post('/samples/labels', secure, printLabels(service.printLabels))
  app.get('/samples/bottles/:code', secure, bottleLabel(service.printLabels))
  app.patch('/samples/bottles/:code', secure, bottleLabel(service.printLabels,true))
  app.post('/samples/:id/inspection', secure, inspectSample(service.inspectSample))
  app.post('/samples/:id/analysis/start', secure, startSampleAnalysis(service.startSampleAnalysis))
  app.post('/samples/:id/analysis/result', secure, saveSampleAnalysis(service.saveSampleAnalysis))
  app.patch('/samples/:id/analysis/result', secure, saveSampleAnalysis(service.saveSampleAnalysis, 'correct'))
  if (service.pigmentAnalysis) {
    const path = '/samples/:id/pigment-analysis'
    app.get(path, secure, pigmentAnalysis(service.pigmentAnalysis, 'get'))
    app.post(path, secure, pigmentAnalysis(service.pigmentAnalysis, 'change'))
    app.post(path + '/preview', secure, pigmentAnalysis(service.pigmentAnalysis, 'preview'))
    app.get(path + '/versions/:version/pdf', secure, pigmentAnalysis(service.pigmentAnalysis, 'pdf'))
  }
  if (service.soilAnalysis) {
    const path = '/samples/:id/soil-analysis'
    app.get(path, secure, soilAnalysis(service.soilAnalysis, 'get'))
    app.post(path, secure, soilAnalysis(service.soilAnalysis, 'change'))
    app.post(path + '/preview', secure, soilAnalysis(service.soilAnalysis, 'preview'))
    app.get(path + '/versions/:version/pdf', secure, soilAnalysis(service.soilAnalysis, 'pdf'))
  }
  app.patch('/samples/:id', secure, updateSample(service.updateSample))
  app.delete('/samples/:id', secure, archiveSample(service.archiveSample))
}
