import { AppError } from '../../../domain.js'
import { readPdfUpload } from '../report-drafts/report-pdf-upload.js'
import type { FastifyReply, FastifyRequest } from 'fastify'
import { deviceEventInput, deviceInput, lotInput, preparationInput, rulesInput } from '../../../lib/collection-preparation-input.js'
import type { ManageCollectionPreparationUseCase } from '../../../use-cases/collection-routes/manage-collection-preparation.js'
import { identifier, scope } from '../request-scope.js'

export function preparationController(useCase: ManageCollectionPreparationUseCase) {
 return {
  catalog: (request: FastifyRequest) => useCase.execute(scope(request), { action: 'catalog' }),
  createDevice: (request: FastifyRequest) => useCase.execute(scope(request), { action: 'device', data: deviceInput.parse(request.body) }),
  updateDevice: (request: FastifyRequest) => useCase.execute(scope(request), { action: 'device', id: identifier(request), data: deviceInput.parse(request.body) }),
  async event(request: FastifyRequest) {
   const id = identifier(request)
   const requestScope = scope(request)
   if (!request.isMultipart()) return useCase.execute(requestScope, { action: 'event', id, data: deviceEventInput.parse(request.body) })
   const { values, bytes } = await readPdfUpload(request, 256 * 1024)
   if (Object.keys(values).length !== 1 || typeof values.event !== 'string') throw new AppError(400, 'INVALID_REQUEST')
   let data: unknown
   try { data = JSON.parse(values.event) } catch { throw new AppError(400, 'INVALID_REQUEST') }
   return useCase.execute(requestScope, { action: 'event', id, data: deviceEventInput.parse(data), attachment: bytes })
  },
  async evidence(request: FastifyRequest, reply: FastifyReply) {
   const pdf = await useCase.execute(scope(request), { action: 'evidence', id: identifier(request) })
   return reply.type('application/pdf').header('Content-Disposition', 'attachment; filename="evidencia.pdf"').send(pdf)
  },
  createLot: (request: FastifyRequest) => useCase.execute(scope(request), { action: 'lot', data: lotInput.parse(request.body) }),
  updateLot: (request: FastifyRequest) => useCase.execute(scope(request), { action: 'lot', id: identifier(request), data: lotInput.parse(request.body) }),
  rules: (request: FastifyRequest) => useCase.execute(scope(request), { action: 'rules', data: rulesInput.parse(request.body) }),
  preview: (request: FastifyRequest) => useCase.execute(scope(request), { action: 'preview', id: identifier(request), data: preparationInput.parse(request.body) }),
  prepare: (request: FastifyRequest) => useCase.execute(scope(request), { action: 'prepare', id: identifier(request), data: preparationInput.parse(request.body) }),
 }
}
