import type { FastifyReply, FastifyRequest } from 'fastify'
import { z } from 'zod'
import type { ExportLaboratoryReports } from '../../../use-cases/laboratories/export-laboratory-reports.js'

const params = z.object({ id: z.uuid() })
const query = z.strictObject({ from: z.iso.date().optional() })

export const exportLaboratoryReports = (service: ExportLaboratoryReports) =>
  async (request: FastifyRequest, reply: FastifyReply) => {
    const laboratoryId = params.parse(request.params).id.toLowerCase()
    const { from } = query.parse(request.query)
    const start = from ? new Date(from + 'T00:00:00-03:00') : undefined
    const controller = new AbortController()
    reply.raw.once('close', () => controller.abort())
    if (reply.raw.destroyed) return reply
    const file = await service.execute(request.actor, laboratoryId, start, controller.signal)
    if (reply.raw.destroyed) { file.stream.destroy(); return reply }
    return reply.type('application/zip')
      .header('Content-Disposition', 'attachment; filename="laudos-' + laboratoryId + '.zip"')
      .header('Content-Length', file.size)
      .send(file.stream)
  }
