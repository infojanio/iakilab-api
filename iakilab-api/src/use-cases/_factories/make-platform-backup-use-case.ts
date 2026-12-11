import type { Config } from '../../config.js'
import { localBackupPackage } from '../../lib/local-backup-package.js'
import { PlatformBackupUseCase } from '../backups/platform-backup.js'

export function makePlatformBackupUseCase(config: Config) {
  const databaseUrl = process.env.DATABASE_URL
  const backup = config.platformBackup
  return new PlatformBackupUseCase(backup && databaseUrl
    ? () => localBackupPackage(backup, config.storageRoot, databaseUrl)
    : undefined)
}
