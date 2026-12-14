import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { PDFDocument } from 'pdf-lib'
import { expect, it } from 'vitest'
import { buildApp } from '../src/app.js'
import { digest } from '../src/lib/crypto.js'
import { PdfA1 } from '../src/lib/pdf-a1.js'
import { LocalPdfStorage } from '../src/lib/pdf-storage.js'
import { prisma as db } from '../src/lib/prisma.js'
import { makeServices } from '../src/use-cases/_factories/make-services.js'

it.runIf(process.env.RUN_POSTGRES_TESTS === 'true')('exporta somente o histórico assinado do laboratório suspenso', async () => {
  const url = new URL(process.env.DATABASE_URL ?? '')
  if (url.hostname !== '127.0.0.1' || url.pathname !== '/iakilab_test') throw new Error('Use iakilab_test em loopback')
  const storageRoot = await mkdtemp(join(tmpdir(), 'zip-fixture-'))
  const storage = new LocalPdfStorage(storageRoot)
  const config = { storageRoot, cookieSecure:false, origins:['http://localhost:5173'], jwtSecret:'x'.repeat(64) }
  const app = await buildApp(config, await makeServices(config))
  const [lab, other] = [randomUUID(), randomUUID()]
  const users: string[] = []
  const a1 = process.env.TEST_A1_DIRECTORY
  const python = process.env.TEST_A1_PYTHON || 'python3'
  const signer = a1 && new PdfA1({ python, certificate:join(a1,'signer.p12'),
    passwordFile:join(a1,'password'), trustRoot:join(a1,'root.pem') })

  async function session(platform: boolean) {
    const id = randomUUID()
    users.push(id)
    await db.user.create({ data: { id, name:'Fixture', email:id+'@example.test', passwordHash:'unused',
      globalRole: platform ? 'SUPER_ADMIN' : 'USER',
      memberships: platform ? undefined : { create: { laboratoryId:lab, role:'ANALISTA' } },
    } })
    const session = await db.session.create({ data: { userId:id, laboratoryId:platform ? null : lab,
      expiresAt:new Date(Date.now()+180_000), currentRefreshHash:randomUUID() } })
    return { authorization:'Bearer '+app.jwt.sign({ sub:id, sid:session.id, type:'access' }) }
  }

  async function issue(laboratoryId:string, identification:string, timestamp:string, previous?:string) {
    const pdf = await PDFDocument.create()
    pdf.addPage().drawText(identification)
    const input = Buffer.from(await pdf.save())
    const bytes = signer ? await signer.signAndVerify(input) : input
    const file = await storage.savePdf(laboratoryId, bytes)
    const issuedAt = new Date(timestamp)
    const report = await db.report.create({ data: {
      laboratoryId, identification, customerName:'Cliente fictício', kind:'WATER', draftData:{}, stage:'ISSUED',
      rectifiesId:previous, rectificationRootId:previous, rectificationNumber:previous ? 1 : 0,
      ...(previous ? {rectificationReason:'Correção fictícia',rectificationActorId:randomUUID(),rectificationActorName:'Teste'} : {}),
      versions:{ create:{ number:1, snapshot:{}, issuedAt, signatureVerifiedAt:issuedAt, signatureStatus:'VERIFIED',
        signedSha256:file.sha256, files:{ create:{ kind:'SIGNED', storageKey:file.storageKey,
          byteLength:file.byteLength, sha256:file.sha256 } } } },
    } })
    return { id:report.id, file, bytes }
  }

  try {
    await db.laboratory.createMany({ data:[lab,other].map(id=>({ id, name:id, slug:id })) })
    const first = await issue(lab, '../L/01', '2026-03-02T02:59:59.999Z')
    const revised = await issue(lab, 'L/01-R', '2026-03-02T03:00:00Z', first.id)
    await issue(other, 'EXTERNO', '2026-03-02T04:00:00Z')
    await db.report.create({ data:{ laboratoryId:lab, identification:'RASCUNHO', customerName:'Fixture',
      kind:'PDF_UPLOAD', draftData:{}, stage:'DRAFT' } })
    const headers = await session(true)
    const analyst = await session(false)
    const path = '/laboratories/'+lab+'/reports.zip'
    const download = (query='') => app.inject({url:path+query, headers})
    expect((await app.inject({url:path})).statusCode).toBe(401)
    expect((await app.inject({url:path,headers:analyst})).statusCode).toBe(403)
    expect((await download('?from=2026-02-30')).statusCode).toBe(400)
    expect((await app.inject({url:'/laboratories/invalid/reports.zip',headers})).statusCode).toBe(400)
    await db.laboratory.update({where:{id:lab},data:{active:false}})
    expect((await app.inject({url:'/users/me',headers:analyst})).statusCode).toBe(403)
    expect((await download('?from=2026-03-03')).json().code).toBe('REPORT_ZIP_EMPTY')
    for (const [query, expected] of [['',[first,revised]],['?from=2026-03-02',[revised]]] as const) {
      const response = await download(query)
      expect(response.statusCode, response.statusCode===200 ? '' : response.body).toBe(200)
      expect(response.headers['cache-control']).toBe('private, no-store')
      expect(response.headers['content-type']).toBe('application/zip')
      const path = join(storageRoot,'package.zip')
      await writeFile(path,response.rawPayload)
      const {stdout} = await promisify(execFile)(python,['-c',`
import json, zipfile, sys, hashlib, base64
with zipfile.ZipFile(sys.argv[1]) as z:
    rows = json.loads(z.read('manifesto.json'))
    assert sorted(z.namelist()) == sorted(['manifesto.json']+[r['filename'] for r in rows])
    for row in rows:
        assert '/' not in row['filename'] and '..' not in row['filename']
        pdf = z.read(row['filename'])
        assert hashlib.sha256(pdf).hexdigest() == row['sha256']
        row['bytes'] = base64.b64encode(pdf).decode()
    print(json.dumps(rows))
`,path])
      const rows = JSON.parse(stdout)
      expect(rows).toHaveLength(expected.length)
      for (const [index, original] of expected.entries()) {
        expect(rows[index].version).toBe(original===first ? 1 : 2)
        const bytes = Buffer.from(rows[index].bytes,'base64')
        expect(digest(bytes)).toBe(digest(original.bytes))
        if (signer) await signer.verify(bytes)
      }
    }
    await writeFile(join(storageRoot,revised.file.storageKey),Buffer.alloc(revised.bytes.length))
    expect((await download()).json().code).toBe('REPORT_ZIP_FILE_UNAVAILABLE')
    await revised.file.discard()
    const missing = await download()
    expect(missing.statusCode).toBe(409)
    expect(missing.json().code).toBe('REPORT_ZIP_FILE_UNAVAILABLE')
  } finally {
    await app.close()
    const laboratoryId = { in:[lab,other] }
    await db.reportFile.deleteMany({where:{laboratoryId}})
    await db.reportVersion.deleteMany({where:{laboratoryId}})
    await db.report.deleteMany({where:{laboratoryId,rectifiesId:{not:null}}})
    await db.report.deleteMany({where:{laboratoryId}})
    await db.session.deleteMany({where:{userId:{in:users}}})
    await db.laboratoryMembership.deleteMany({where:{laboratoryId}})
    await db.user.deleteMany({where:{id:{in:users}}})
    await db.laboratory.deleteMany({where:{id:laboratoryId}})
    await db.$disconnect()
    await rm(storageRoot,{recursive:true,force:true})
  }
}, 180_000)
