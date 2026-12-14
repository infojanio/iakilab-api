import { AppError, type Actor } from '../../domain.js'

export type BackupPackage = {
  name: string
  size: number
  sha256: string
  stream: NodeJS.ReadableStream
  discard: () => void
}

export class PlatformBackupUseCase {
  private active = 0
  private background = 0
  private exporting = false
  private delivering = false
  private drained?: () => void

  constructor(private generate?: () => Promise<BackupPackage>) {}

  enter() {
    if (this.exporting) throw new AppError(503, 'BACKUP_MAINTENANCE')
    this.active++
    return () => {
      if (--this.active === 0) this.drained?.()
    }
  }

  async runBackground(task: () => Promise<void>) {
    if (this.exporting) return
    const release = this.enter()
    this.background++
    try { await task() }
    finally { this.background--; release() }
  }

  async execute(actor: Actor, action: 'status'): Promise<{ enabled: boolean; exporting: boolean }>
  async execute(actor: Actor, action: 'export'): Promise<BackupPackage>
  async execute(actor: Actor, action: 'status' | 'export') {
    if (actor.role !== 'SUPER_ADMIN') throw new AppError(403, 'ROLE_NOT_ALLOWED')
    if (action === 'status') return { enabled: Boolean(this.generate), exporting: this.exporting || this.delivering }
    if (!this.generate) throw new AppError(503, 'BACKUP_DISABLED')
    if (this.exporting || this.delivering) throw new AppError(409, 'BACKUP_IN_PROGRESS')
    this.exporting = true
    try {
      if (this.active) await new Promise<void>((resolve, reject) => {
        const started = performance.now()
        const timeout = setTimeout(() => {
          console.error(JSON.stringify({
            event: 'BACKUP_DRAIN_TIMEOUT', durationMs: Math.round(performance.now() - started),
            requests: this.active - this.background, background: this.background,
          }))
          reject(new AppError(503, 'BACKUP_DRAIN_TIMEOUT'))
        }, 30_000)
        this.drained = () => { clearTimeout(timeout); resolve() }
      })
      const file = await this.generate()
      this.delivering = true
      file.stream.once('close', () => { this.delivering = false })
      return file
    } finally {
      this.drained = undefined
      this.exporting = false
    }
  }
}
