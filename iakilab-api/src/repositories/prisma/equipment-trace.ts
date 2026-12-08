import type { Prisma } from '@prisma/client'
import { AppError } from '../../domain.js'
import { equipmentStatus } from '../../lib/equipment.js'

export async function equipmentTrace(tx: Prisma.TransactionClient, lab: string, input: {
 deviceId: string; parameter?: string; at: Date; routeId?: string
}) {
 const { deviceId, parameter, at, routeId } = input
 if (at > new Date()) throw new AppError(422, 'PREPARATION_FUTURE_EVENT')
 const device = await tx.fieldDevice.findFirst({
  where: { laboratoryId: lab, id: deviceId },
  include: {
   parameters: true, events: { where: { occurredAt: { lte: at }, recordedAt: { lte: at } }, orderBy: { recordedAt: 'desc' } },
   allocations: { where: { deliveredAt: { lte: at }, OR: [{ returnedAt: null }, { returnedAt: { gt: at } }] } },
  },
 })
 if (!device) throw new AppError(404, 'RECORD_NOT_FOUND')
 const allowed = routeId ? device.allocations.some(row => row.routeId === routeId) : !device.allocations.length
 const usage = (device.profile as { usage?: string } | null)?.usage
 const compatible = !parameter || device.parameters.some(row => row.parameter.toLowerCase() === parameter.toLowerCase())
 const earlier = !routeId && await tx.fieldDeviceAllocation.findFirst({
  where: { laboratoryId: lab, deviceId, deliveredAt: { lte: at } }, orderBy: { deliveredAt: 'desc' },
 })
 const state = equipmentStatus(device, device.events, false, at, earlier ? earlier.deliveredAt : undefined)
 if (!allowed || !compatible || state.blocking || usage === (routeId ? 'LABORATORY' : 'FIELD'))
  throw new AppError(409, 'EQUIPMENT_UNAVAILABLE')
 return { id: device.id, code: device.code, name: device.name, parameter, at: at.toISOString(), state,
  eventIds: device.events.filter(row => ['CALIBRATION','VERIFICATION','ADJUSTMENT','MAINTENANCE','RELEASE'].includes(row.kind)).map(row => row.id),
 }
}
