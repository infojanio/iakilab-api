import { mkdir, mkdtemp, readdir, rm, symlink, unlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, vi } from 'vitest'
import { localBackupPackage } from '../src/lib/local-backup-package.js'

it.each([
  'PSQL_MISSING', 'PG_DUMP_MISSING', 'PG_RESTORE_MISSING', 'AGE_MISSING',
  'FULL_DUMP', 'DUMP_CATALOG', 'VOLUME_COPY', 'PDF_MISSING', 'HASH_MISMATCH', 'ENCRYPTION', 'TIMEOUT'])(
  'sanitiza a falha %s e remove os temporários', async code => {
    const root = await mkdtemp(join(tmpdir(), 'backup-fixture-'))
    const volume = join(root, 'volume')
    const temp = join(root, 'temp')
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const program = (name: string, script: string) =>
      writeFile(join(root, name), '#!/bin/sh\necho secret-fixture >&2\n' + script, { mode: 0o700 })
    try {
      await mkdir(temp)
      if (code !== 'VOLUME_COPY') await mkdir(volume)
      if (code === 'HASH_MISMATCH') await writeFile(join(volume, 'secret.pdf'), 'fake')
      await program('psql', `case "$*" in
        *SHOW*) echo 180007 ;;
        *to_regclass*) echo t ;;
        *) ${['PDF_MISSING', 'HASH_MISMATCH'].includes(code) ? `echo '["secret-id","secret.pdf","wrong","4"]'` : 'exit 0'} ;;
      esac`)
      await program('pg_dump', `if [ "$1" = "--version" ]; then echo 'pg_dump (PostgreSQL) 18.7'; exit 0; fi
        ${code === 'FULL_DUMP' ? 'exit 1' : 'echo fixture > "$4"'}`)
      await program('pg_restore', code === 'DUMP_CATALOG' ? 'exit 1' : 'exit 0')
      await program('age', 'cat >/dev/null; exit 1')
      if (code === 'TIMEOUT') {
        await program('python3', 'echo FULL_DUMP; exec sleep 10')
        const schedule = globalThis.setTimeout
        vi.spyOn(globalThis, 'setTimeout').mockImplementation(((fn: () => void, ms: number, ...args: unknown[]) =>
          schedule(fn, ms === 480_000 ? 150 : ms, ...args)) as typeof setTimeout)
      }
      const missing = new Map([['PSQL_MISSING', 'psql'], ['PG_DUMP_MISSING', 'pg_dump'],
        ['PG_RESTORE_MISSING', 'pg_restore'], ['AGE_MISSING', 'age']]).get(code)
      if (missing) {
        await unlink(join(root, missing))
        await symlink('/usr/bin/python3', join(root, 'python3'))
      }
      vi.stubEnv('PATH', missing ? root : root + ':' + process.env.PATH)
      vi.stubEnv('TMPDIR', temp)
      await expect(localBackupPackage({ environment: 'test', commit: 'a'.repeat(40), recipients: 'secret-key' },
        volume, 'postgresql://fake:secret-password@localhost/fixture'))
        .rejects.toMatchObject({ status: 502, code: 'BACKUP_EXPORT_FAILED' })
      expect(log).toHaveBeenCalledTimes(1)
      expect(JSON.parse(log.mock.calls[0][0])).toEqual({
        event: 'BACKUP_EXPORT_FAILED', code, stage: code === 'TIMEOUT' ? 'FULL_DUMP' : code,
        durationMs: expect.any(Number),
      })
      expect(await readdir(temp)).toEqual([])
    } finally {
      vi.restoreAllMocks()
      vi.unstubAllEnvs()
      await rm(root, { recursive: true, force: true })
    }
  })
