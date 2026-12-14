import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { finished } from 'node:stream/promises'
import { expect, it, vi } from 'vitest'
import { reportZip } from '../src/lib/report-zip.js'

it('remove temporários na conclusão, falha e desconexão durante a geração ou a entrega', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'zip-cleanup-'))
  vi.stubEnv('TMPDIR', folder)
  const entry = { name:'1-a.pdf', read: async () => Buffer.from('%PDF-fixture') }
  const manifest = Buffer.from('[]')
  const clean = () => vi.waitFor(async () => expect(await readdir(folder)).toEqual([]))
  try {
    const generation = new AbortController()
    const start = Promise.withResolvers<void>()
    const pending = Promise.withResolvers<Buffer>()
    const next = vi.fn(entry.read)
    const aborting = reportZip([
      { name:entry.name, read:() => { start.resolve(); return pending.promise } },
      { name:'2-b.pdf', read:next },
    ], manifest, generation.signal)
    await start.promise
    generation.abort()
    await expect(aborting).rejects.toMatchObject({name:'AbortError'})
    pending.resolve(await entry.read())
    await clean()
    expect(next).not.toHaveBeenCalled()

    await expect(reportZip([{ name:entry.name, read:async () => { throw new Error('missing') } }],
      manifest, new AbortController().signal)).rejects.toThrow('missing')
    await clean()

    for (const abort of [true,false]) {
      const transfer = new AbortController()
      const {stream} = await reportZip([entry], manifest, transfer.signal)
      const done = finished(stream)
      if (abort) {
        transfer.abort()
        await expect(done).rejects.toMatchObject({name:'AbortError'})
      } else {
        stream.resume()
        await done
      }
      await clean()
    }
  } finally {
    vi.unstubAllEnvs()
    await rm(folder,{recursive:true,force:true})
  }
})
