import { loadConfig } from './config.js'
import { buildApp } from './app.js'
import { makeServices } from './use-cases/_factories/make-services.js'
import { prisma } from './lib/prisma.js'

const config = loadConfig({ tolerateInvalidA1: true })
const services = await makeServices(config)
const app = await buildApp(config, services, true)
if (config.documentArchive && !services.processDocumentArchive)
  app.log.warn('DOCUMENT_ARCHIVE_CONFIGURATION_INVALID')

if (process.env.PLATFORM_BACKUP_ENABLED === 'true' && !config.platformBackup)
  app.log.warn('PLATFORM_BACKUP_CONFIGURATION_INVALID')

let timer: NodeJS.Timeout | undefined
let running: Promise<void> | undefined
let stopping = false
function scheduleArchive() {
  if (!services.processDocumentArchive || stopping) return
  timer = setTimeout(() => {
    running = services.platformBackup.runBackground(services.processDocumentArchive!)
      .catch(() => { app.log.error('DOCUMENT_ARCHIVE_WORKER_ERROR') })
      .finally(() => { running = undefined; scheduleArchive() })
  }, 5000).unref()
}

app.addHook('onClose', async () => {
  stopping = true
  clearTimeout(timer)
  await running
  await prisma.$disconnect()
})
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { void app.close() })
await app.listen({ host: process.env.HOST ?? '0.0.0.0', port: Number(process.env.PORT ?? 3333) })
scheduleArchive()
