import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { mkdtemp, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { promisify } from 'node:util'
import { AppError } from '../domain.js'
import type { BackupPackage } from '../use-cases/backups/platform-backup.js'

const execute = promisify(execFile)
const stages = new Set([
  'PSQL_MISSING', 'PG_DUMP_MISSING', 'PG_RESTORE_MISSING', 'AGE_MISSING',
  'PRECHECK', 'FULL_DUMP', 'DUMP_CATALOG', 'VOLUME_COPY', 'INVENTORY', 'REFERENCES',
  'PDF_MISSING', 'HASH_MISMATCH', 'SIZE_MISMATCH', 'MANIFEST', 'ENCRYPTION', 'PUBLISH',
])

export type BackupConfig = { recipients: string; environment: string; commit: string }

export async function localBackupPackage(config: BackupConfig, storageRoot: string, databaseUrl: string): Promise<BackupPackage> {
  const started = performance.now()
  let stage = 'SETUP'
  let timedOut = false
  let cleanup: (() => Promise<void>) | undefined
  try {
    const database = new URL(databaseUrl)
    const env: NodeJS.ProcessEnv = {
      PATH: process.env.PATH,
      TMPDIR: process.env.TMPDIR,
      LANG: process.env.LANG,
    }
    Object.assign(env, {
      PGHOST: database.hostname.replace(/^\[|\]$/g, ''),
      PGPORT: database.port || '5432',
      PGDATABASE: decodeURIComponent(database.pathname.slice(1)),
      PGUSER: decodeURIComponent(database.username),
      PGPASSWORD: decodeURIComponent(database.password),
      PGSSLMODE: database.searchParams.get('sslmode') ?? 'prefer',
      PGCONNECT_TIMEOUT: '10',
    })
    const directory = await mkdtemp(join(tmpdir(), 'iakilab-panel-backup-'))
    const name = 'iakilab-' + new Date().toISOString().replace(/[:.]/g, '-') + '.age'
    const path = join(directory, name)
    cleanup = () => rm(directory, { recursive: true, force: true }).catch(() => undefined)
    stage = 'SCRIPT'
    const task = execute('python3', [resolve('scripts/backup-local.py'), 'create', '--diagnostics', '--volume', resolve(storageRoot),
      '--environment', config.environment, '--commit', config.commit, '--writes-paused',
      '--recipients', resolve(config.recipients), '--output', path], { env, maxBuffer: 16_384 })
    const timer = setTimeout(() => { timedOut = task.child.kill('SIGTERM') }, 480_000)
    try {
      await task
    } catch (error) {
      const output = (error as { stdout?: unknown }).stdout
      if (typeof output === 'string') {
        const last = output.trim().split('\n').at(-1)
        if (last && stages.has(last)) stage = last
      }
      throw error
    } finally {
      clearTimeout(timer)
    }
    stage = 'PACKAGE_READ'
    const hash = createHash('sha256')
    for await (const chunk of createReadStream(path)) hash.update(chunk)
    const { size } = await stat(path)
    const stream = createReadStream(path)
    stream.once('close', () => { void cleanup?.() })
    return { name, size, sha256: hash.digest('hex'), stream, discard: () => stream.destroy() }
  } catch {
    const durationMs = Math.round(performance.now() - started)
    await cleanup?.()
    console.error(JSON.stringify({ event: 'BACKUP_EXPORT_FAILED', code: timedOut ? 'TIMEOUT' : stage, stage, durationMs }))
    throw new AppError(502, 'BACKUP_EXPORT_FAILED')
  }
}
