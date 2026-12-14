import { createReadStream, createWriteStream } from 'node:fs'
import { mkdtemp, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { ZipFile } from 'yazl'

type Entry = { name: string; read: () => Promise<Buffer> }

// Finish the archive before sending any headers. Only one signed PDF is read at a time.
export async function reportZip(entries: Entry[], manifest: Buffer, signal: AbortSignal) {
  const directory = await mkdtemp(join(tmpdir(), 'iakilab-reports-'))
  const path = join(directory, 'reports.zip')
  const cleanup = () => rm(directory, { recursive: true, force: true })
  try {
    const zip = new ZipFile()
    const output = zip.outputStream as Readable
    zip.on('error', error => output.destroy(error))
    for (const entry of entries) {
      zip.addReadStreamLazy(entry.name, { compress: false, mode: 0o100600 }, callback => {
        if (signal.aborted || output.destroyed) return
        entry.read().then(
          bytes => { if (!output.destroyed) callback(null, Readable.from(bytes)) },
          error => output.destroy(error),
        )
      })
    }
    zip.addBuffer(manifest, 'manifesto.json', { mode: 0o100600 })
    zip.end()
    await pipeline(output, createWriteStream(path, { flags: 'wx', mode: 0o600 }), { signal })
    const { size } = await stat(path)
    signal.throwIfAborted()
    const stream = createReadStream(path, { signal })
    stream.once('close', () => { void cleanup().catch(() => console.error('REPORT_ZIP_CLEANUP_FAILED')) })
    return { stream, size }
  } catch (error) {
    await cleanup()
    throw error
  }
}
