import {build} from 'esbuild'
import assert from 'node:assert/strict'
import {test} from 'node:test'
async function moduleOf(file, env = {}){const result=await build({entryPoints:[file],bundle:true,write:false,format:'esm',platform:'node',define:{'import.meta.env':JSON.stringify(env)}});return import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64'))}
const api=await moduleOf('src/services/api.ts')
const reports=await moduleOf('src/services/reports.ts')
const auth=await moduleOf('src/services/auth.ts')
const resources=await moduleOf('src/services/resources.ts')
let requests=0
globalThis.fetch=async()=>{requests++;throw new Error('Unexpected request')}
test('Legacy API is never called without verified secure backend configuration',async()=>{await assert.rejects(api.request('/reports'));await assert.rejects(auth.authService.login('test@example.com','not-a-real-password'));await assert.rejects(reports.reportsService.list({},'demo'));await assert.rejects(resources.publicReportsService.verify('any'));assert.equal(requests,0)})
test('Legacy emission, signature and upload cannot send mutations',async()=>{for(const operation of ['create','sign','uploadPdf'])await assert.rejects(reports.reportsService[operation]());assert.equal(requests,0)})
test('Report normalization handles arrays and common paginated wrappers',()=>{const row={id:'example',customerName:'Test'};for(const input of [[row],{reports:[row],totalPages:3},{data:[row],meta:{totalPages:3,total:24}},{data:{items:[row],totalPages:3}}])assert.equal(reports.normalizeReports(input).reports[0].id,'example');assert.equal(reports.normalizeReports({data:[row],meta:{totalPages:3,total:24}}).total,24)})
test('Malformed API responses fail explicitly rather than render made-up results',()=>{for(const input of [null,{}, {reports:[{customerName:'No id'}]}, {reports:'private'}])assert.throws(()=>reports.normalizeReports(input))})
test('PDF URLs stay unavailable while the secure API is disabled',()=>{for(const url of ['javascript:alert(1)','https://evil.example/pdf/a.pdf','/pdf/example.pdf'])assert.equal(api.authorizedPdfUrl(url),null)})
const validation=await moduleOf('src/services/validation.ts')
test('Document validation rejects repeated digits, invalid checksums and missing values',()=>{for(const input of ['', '00000000000','11111111111111','12345678901','12345678000199'])assert.equal(validation.validDocument(input),false)})
const templates=await moduleOf('src/data/report-templates.ts')
const pdfImport=await moduleOf('src/services/pdf-import.ts')
test('Water and soil drafts preserve distinct structures without sharing sample results',()=>{const water=templates.createStructuredDraft('WATER');const soil=templates.createStructuredDraft('SOIL');const other=templates.createStructuredDraft('SOIL');assert.equal(water.waterResults.length,3);assert.equal(water.soilSamples.length,0);assert.equal(soil.waterResults.length,0);assert.equal(soil.soilParameters.length,36);soil.soilSamples[0].results['soil-0']='6,00';assert.deepEqual(other.soilSamples[0].results,{});assert.equal(water.waterResults[0].reference,'');assert.ok(templates.waterCatalog.some(p=>p.group==='BACTERIOLOGICAL'));assert.equal(soil.templateVersion,'1')})
test('Soil previews group all samples in sets of three without dropping a sample',()=>{const list=[1,2,3,4,5,6,7];const groups=templates.sampleChunks(list);assert.deepEqual(groups,[[1,2,3],[4,5,6],[7]]);assert.deepEqual(groups.flat(),list)})
test('Local PDF checks reject empty, oversized, renamed and invalid files',async()=>{await assert.rejects(pdfImport.validateLocalPdf(new File([],'empty.pdf')));await assert.rejects(pdfImport.validateLocalPdf(new File(['%PDF-1.7'],'other.txt')));await assert.rejects(pdfImport.validateLocalPdf(new File(['not a PDF'],'invalid.pdf')));await assert.rejects(pdfImport.validateLocalPdf(new File([new Uint8Array(pdfImport.MAX_PDF_BYTES+1)],'oversized.pdf')));await pdfImport.validateLocalPdf(new File(['%PDF-1.7\n%%EOF'],'example.PDF'));assert.equal(requests,0)})
test('Structured draft and PDF import cannot call legacy emission routes',async()=>{await assert.rejects(reports.reportsService.saveDraft(templates.createStructuredDraft('WATER')));await assert.rejects(reports.reportsService.importPdfDraft({reportKind:'PDF_UPLOAD',identification:'DEMO',customerName:'Demo',notes:'',file:new File(['%PDF-1.7'],'demo.pdf')}));await assert.rejects(reports.reportsService.transition('report','lab',1,'validate'));assert.equal(requests,0)})
test('Temporary draft row identifiers also work when randomUUID is unavailable',()=>{const descriptor=Object.getOwnPropertyDescriptor(globalThis,'crypto');try{Object.defineProperty(globalThis,'crypto',{configurable:true,value:{}});const first=templates.newDraftId();const second=templates.newDraftId();assert.notEqual(first,second);assert.ok(first.startsWith('local-'));assert.ok(templates.createStructuredDraft('SOIL').soilSamples[0].id)}finally{if(descriptor)Object.defineProperty(globalThis,'crypto',descriptor)}})

test('Enabling the API requires an explicitly configured address', async () => {
  const missingApi = await moduleOf('src/services/api.ts', { VITE_SECURE_API_ENABLED: 'true' })
  assert.equal(missingApi.SECURE_API_ENABLED, false)
  await assert.rejects(missingApi.request('/reports'))
  assert.equal(requests, 0)
})
test('Private PDF requests reject other origins and non-PDF routes', async () => {
  const enabledApi = await moduleOf('src/services/api.ts', {
    VITE_SECURE_API_ENABLED: 'true', VITE_API_URL: 'https://api.example.test',
  })
  const id = '10000000-0000-4000-8000-00000000000a'
  assert.equal(enabledApi.authorizedPdfUrl('/pdf/' + id), 'https://api.example.test/pdf/' + id)
  enabledApi.setAccessToken('test-token')
  for (const value of ['https://other.example.test/pdf/' + id, '/reports/' + id]) {
    await assert.rejects(enabledApi.requestPdf(value), { status: 403 })
  }
  assert.equal(requests, 0)
})


test('Authenticated report writes use the pilot routes, revisions and multipart body', async () => {
  const {reportsService} = await moduleOf('src/services/reports.ts', {
    VITE_API_URL: 'https://api.example.test',
    VITE_SECURE_API_ENABLED: 'true',
  })
  const previousFetch = globalThis.fetch
  const calls = []
  globalThis.fetch = async (url, options) => {
    calls.push({url, ...options})
    return new Response(JSON.stringify({id:'report',revision:2}))
  }
  try {
    const draft = {...templates.createStructuredDraft('SOIL'), identification:'S-1', customerName:'Cliente'}
    await reportsService.saveDraft(draft, 'lab')
    await reportsService.saveDraft(draft, 'lab', {id:'report',revision:1})
    await reportsService.importPdfDraft({
      reportKind:'PDF_UPLOAD', identification:'PDF-1', customerName:'Cliente', notes:'',
      file:new File(['%PDF-1.7'], 'example.pdf'),
    }, 'lab')
    for (const action of ['submit','validate','return']) await reportsService.transition('report','lab',2,action)
    assert.deepEqual(calls.map(({url,method}) => [method,new URL(url).pathname]), [
      ['POST','/reports/drafts'], ['PATCH','/reports/report'], ['POST','/reports/drafts/import-pdf'],
      ['POST','/reports/report/submit'], ['PATCH','/reports/report/validate'], ['POST','/reports/report/return'],
    ])
    assert.ok(calls.every(({url}) => new URL(url).searchParams.get('laboratoryId') === 'lab'))
    assert.deepEqual(JSON.parse(calls[1].body), {revision:1,draft})
    assert.equal(calls[2].headers.has('Content-Type'), false)
    assert.equal(calls[2].body.get('file').name, 'example.pdf')
    for (const {body} of calls.slice(3)) assert.deepEqual(JSON.parse(body), {revision:2})
    globalThis.fetch = async () => new Response('{}', {status:409})
    await assert.rejects(reportsService.transition('report','lab',2,'validate'), {status:409})
  } finally {
    globalThis.fetch = previousFetch
  }
})

test('Public verification omits session credentials and builds a download URL on the API origin', async () => {
  const {publicReportsService} = await moduleOf('src/services/resources.ts', {
    VITE_API_URL: 'https://api.example.test',
    VITE_SECURE_API_ENABLED: 'true',
  })
  const previous = globalThis.fetch
  const code = 'k'.repeat(64)
  try {
    globalThis.fetch = async (url, options) => {
      assert.equal(url, 'https://api.example.test/public/reports/' + code)
      assert.equal(options.credentials, 'omit')
      assert.equal(options.headers.has('Authorization'), false)
      return new Response(JSON.stringify({
        identification:'I-01',signatureStatus:'VERIFIED',issuedAt:'2026-11-19T00:00:00.000Z',
        documentStatus:'SUPERSEDED',currentCode:'v'.repeat(64),
        downloadPath:'https://untrusted.example.test/file',
      }))
    }
    const report = await publicReportsService.verify(code)
    assert.equal(report.downloadUrl, 'https://api.example.test/public/reports/' + code + '/pdf')
    assert.equal(report.documentStatus, 'SUPERSEDED')
    assert.equal(report.currentCode, 'v'.repeat(64))
  } finally {
    globalThis.fetch = previous
  }
})

test('Rectification uses private report routes and sends the PDF with its draft revision', async () => {
  const { reportsService } = await moduleOf('src/services/reports.ts', {
    VITE_API_URL: 'https://api.example.test', VITE_SECURE_API_ENABLED: 'true',
  })
  const previous = globalThis.fetch
  const calls = []
  try {
    globalThis.fetch = async (url, options) => {
      calls.push({ url: new URL(url), ...options })
      return Response.json({ id:'child', canStart:false, versions:[] })
    }
    await reportsService.versions('original', 'lab')
    await reportsService.rectify('original', 'lab', 'Motivo interno')
    await reportsService.replaceRectificationPdf('child', 'lab', 2, new File(['%PDF-1.7'], 'correcao.pdf'))
    assert.deepEqual(calls.map(({url,method}) => [url.pathname, method]), [
      ['/reports/original/versions', undefined],
      ['/reports/original/rectifications', 'POST'],
      ['/reports/child/rectification-pdf', 'POST'],
    ])
    assert.ok(calls.every(({url,credentials}) => url.searchParams.get('laboratoryId') === 'lab' && credentials === 'include'))
    assert.deepEqual(JSON.parse(calls[1].body), {reason:'Motivo interno'})
    assert.equal(calls[2].body.get('revision'), '2')
    assert.equal(calls[2].body.get('file').name, 'correcao.pdf')
    globalThis.fetch = async () => Response.json({code:'RECTIFICATION_ALREADY_EXISTS'}, {status:409})
    await assert.rejects(reportsService.rectify('original', 'lab', 'Outra tentativa'), {status:409,message:/Já existe uma versão posterior/})
  } finally {
    globalThis.fetch = previous
  }
})

test('A1 status and issuance failures display actionable messages without raw worker output', async () => {
  const signing = await moduleOf('src/services/report-signing.ts')
  const validity = { validFrom: '2026-01-01T00:00:00Z', validUntil: '2026-12-01T00:00:00Z' }
  assert.match(signing.describeSigner({ ...validity, status: 'VALID', daysUntilExpiry: 60 }), /dentro do período/)
  assert.match(signing.describeSigner({ ...validity, status: 'EXPIRING_SOON', daysUntilExpiry: 30 }), /30 dias/)
  assert.match(signing.describeSigner({ ...validity, status: 'EXPIRED', daysUntilExpiry: -1 }), /venceu/)
  assert.match(signing.describeSigner({ ...validity, status: 'NOT_YET_VALID', daysUntilExpiry: 60 }), /fora do período/)
  assert.match(signing.describeSigner({ status: 'UNAVAILABLE' }), /ainda não foi configurado/)
  assert.match(signing.describeSigner({ status: 'INVALID_CONFIGURATION' }), /inválida/)
  const { reportsService } = await moduleOf('src/services/reports.ts', {
    VITE_API_URL: 'https://api.example.test',
    VITE_SECURE_API_ENABLED: 'true',
  })
  const previous = globalThis.fetch
  try {
    globalThis.fetch = async (url, options) => {
      assert.equal(url, 'https://api.example.test/reports/a1/status?laboratoryId=fixture-lab')
      assert.equal(options.credentials, 'include')
      return Response.json({ ...validity, status: 'EXPIRING_SOON', daysUntilExpiry: 30 })
    }
    assert.equal((await reportsService.signerStatus('fixture-lab')).status, 'EXPIRING_SOON')
    globalThis.fetch = async () => Response.json({
      code: 'A1_CERTIFICATE_EXPIRED',
      message: 'private-worker-output',
    }, { status: 422 })
    await assert.rejects(reportsService.transition('fixture-report', 'fixture-lab', 3, 'issue'), {
      message: signing.issuanceFailureMessage('A1_CERTIFICATE_EXPIRED'),
    })
    assert.match(signing.issuanceFailureMessage('REPORT_SIGNATURE_VERIFICATION_FAILED'), /cadeia de confiança.*continua privado/)
  } finally {
    globalThis.fetch = previous
  }
})

test('PDF import explains duplicate identification without replacing the conflict message', async () => {
  const { reportsService } = await moduleOf('src/services/reports.ts', {
    VITE_API_URL: 'https://api.example.test',
    VITE_SECURE_API_ENABLED: 'true',
  })
  const previousFetch = globalThis.fetch
  globalThis.fetch = async () => Response.json({ code: 'DUPLICATE_RECORD' }, { status: 409 })
  try {
    await assert.rejects(reportsService.importPdfDraft({
      reportKind: 'PDF_UPLOAD', identification: 'PDF-1', customerName: 'Cliente fictício', notes: '',
      file: new File(['%PDF-1.7'], 'example.pdf'),
    }, 'fixture-lab'), { status: 409, message: /Já existe um laudo com esse número/ })
  } finally {
    globalThis.fetch = previousFetch
  }
})

test('An expired access token is renewed once and a temporary renewal failure keeps the session', async () => {
  const enabled = await moduleOf('src/services/api.ts', {
    VITE_API_URL: 'https://api.example.test', VITE_SECURE_API_ENABLED: 'true',
  })
  const previous = globalThis.fetch
  const headers = []
  let renewals = 0
  try {
    enabled.setAccessToken('old')
    globalThis.fetch = async (_url, options) => {
      const bearer = options.headers.get('authorization')
      headers.push(bearer)
      return bearer === 'Bearer new' ? Response.json({ ok: true }) : new Response('{}', { status: 401 })
    }
    enabled.setSessionRenewal(async () => {
      renewals++
      throw new enabled.ApiError('Aguarde', 429)
    })
    await assert.rejects(enabled.request('/reports'), { status: 429 })
    enabled.setSessionRenewal(async () => { renewals++; enabled.setAccessToken('new') })
    assert.deepEqual(await enabled.request('/reports'), { ok: true })
    assert.deepEqual(headers, ['Bearer old', 'Bearer old', 'Bearer new'])
    assert.equal(renewals, 2)
  } finally {
    globalThis.fetch = previous
  }
})

test('A pending request is never replayed after the authenticated account changes', async () => {
  const enabled = await moduleOf('src/services/api.ts', {
    VITE_API_URL: 'https://api.example.test', VITE_SECURE_API_ENABLED: 'true',
  })
  const previous = globalThis.fetch
  let calls = 0
  try {
    enabled.setAccessToken('old', true)
    enabled.setSessionRenewal(async () => { enabled.setAccessToken('new-account', true) })
    globalThis.fetch = async () => { calls++; return new Response('{}', { status: 401 }) }
    await assert.rejects(enabled.request('/reports/drafts', { method: 'POST' }), { status: 401 })
    assert.equal(calls, 1)
  } finally {
    globalThis.fetch = previous
  }
})

test('Bottle preparations suggest local stock by catalog origin and exact bottle variant', async () => {
  const { bottleOptions, suggestedMaterials } = await moduleOf('src/data/bottle-preparation.ts')
  const items = [
    { id: 'imported', catalogKey: 'frasco-pe-500ml', name: 'PE 500 para coleta' },
    { id: 'manual-other-size', name: 'Frasco de polietileno, 250 mL' },
    { id: 'legacy', name: 'Frasco de vidro âmbar sem graduação' },
    { id: 'label', catalogKey: 'etiqueta', name: 'Rótulo de amostra' },
    { id: 'water', name: 'Água deionizada' },
  ]
  const options = bottleOptions(items)
  assert.equal(options.find(option => option.key === 'frasco-pe-500ml').item.id, 'imported')
  assert.equal(options.find(option => option.key === 'frasco-pe-250ml').item.id, 'manual-other-size')
  assert.equal(options.find(option => option.key === 'frasco-pe-1l').item, undefined)
  assert.equal(options.find(option => option.key === 'legacy').fromStock, true)
  const bottle = options.find(option => option.key === 'frasco-pe-500ml')
  assert.deepEqual(suggestedMaterials(items, bottle, 'identification').map(row => row.item?.id), ['imported', 'label'])
  assert.deepEqual(suggestedMaterials(items, bottle, 'rinsing').map(row => row.item?.id), ['imported', 'water', 'label'])
})

test('Water draft application keeps groups and proposes manual replacements without duplicating a revision',async()=>{
  const {prepareMethodDraft}=await moduleOf('src/services/order-report-draft.ts')
  const row=(id,parameter,result,group='PHYSICOCHEMICAL')=>({
    id,parameter,result,group,method:'Procedimento fictício',unit:'mg/L',assayDate:'2026-12-10',reference:'',
  })
  const current={...templates.createStructuredDraft('WATER'),sampleCode:'A001',
    waterResults:[row('manual-free','Cloro livre','0,23'),row('os-bancada-a-0','Registro de bancada','Aprovado')],
    orderSource:{orderId:'order',requestId:'request',sampleIds:['sample'],bench:{sample:'Aprovado'}},
  }
  const rows=[row('os-ensaio-free','Cloro residual livre','< 0,01'),row('os-ensaio-total','Cloro residual total','1,2'),
    {...row('os-ensaio-ecoli','Escherichia coli','Ausente','BACTERIOLOGICAL'),unit:'',reference:'Critério B: <1 NMP/100 mL'},
  ]
  const projection=[{assayId:'assay',sampleId:'sample',methodId:'method',methodVersion:1,revision:3,approved:true,rows}]
  const proposed=prepareMethodDraft(current,projection)
  assert.equal(current.waterResults[0].result,'0,23')
  assert.equal(proposed.differences[0].previous,'0,23')
  assert.deepEqual(proposed.draft.waterResults,rows)
  assert.deepEqual(prepareMethodDraft(proposed.draft,projection).draft,proposed.draft)
  assert.throws(()=>prepareMethodDraft(current,[{...projection[0],approved:false,sampleIdentification:'A001',
    pendingParameters:['Cloro residual total']}]),/A001 .* Cloro residual total/)
})

test('Soil application keeps K units, marks manual alternatives, and maps by sample ID',async()=>{
  const {prepareMethodDraft}=await moduleOf('src/services/order-report-draft.ts')
  const initial=templates.createStructuredDraft('SOIL')
  const source={orderId:'os',requestId:'req',sampleIds:['a','b'],bench:{}}
  const draft={...initial,orderSource:source,soilParameters:initial.soilParameters.filter(row=>row.id==='soil-9'),
    soilSamples:[{id:'b',analyticalCode:'B',depth:'20–40 cm',results:{}},{id:'a',analyticalCode:'A',depth:'0–20 cm',results:{'soil-9':'0,200'}}]}
  const row=(id,unit,result,parameter='K')=>({id,unit,result,parameter,method:'Método fictício',group:'SOIL',assayDate:'2026-12-10'})
  const a=row('os-ensaio-solo-soil-9','cmolc/dm³','0,100')
  const b=row('os-ensaio-solo-soil-10','mg/dm³','39,1')
  const index=row('os-ensaio-fertility-index0','cmolc/dm³','7,30','SB')
  const group=(sampleId,assayId,rows)=>({sampleId,assayId,rows,methodId:assayId,methodVersion:1,revision:3,approved:true})
  const groups=[group('a','primary-a',[a,b]),group('b','primary-b',[{...a,result:'0,400'}]),group('a','fertility-a',[index])]
  const proposed=prepareMethodDraft(draft,groups)
  assert.equal(proposed.differences[0].previous,'0,200')
  assert.deepEqual(proposed.draft.soilParameters.map(row=>row.id),[a.id,b.id,index.id])
  assert.deepEqual(proposed.draft.soilSamples.map(sample=>[sample.id,sample.results[a.id],sample.results[index.id]]),[
    ['b','0,400',undefined],['a','0,100','7,30'],
  ])
  assert.equal(draft.soilSamples[1].results['soil-9'],'0,200')
  assert.deepEqual(prepareMethodDraft(proposed.draft,groups).draft,proposed.draft)
  assert.throws(()=>prepareMethodDraft(draft,[...groups,group('a','extra',[{...a,result:'0,200'}])]),/Resultados concorrentes/)
})

test('ZIP de laudos usa a sessão, aceita período completo e distingue falhas de entrega', async () => {
  const client = await moduleOf('src/services/api.ts', {VITE_API_URL:'https://api.example.test', VITE_SECURE_API_ENABLED:'true'})
  const previous = globalThis.fetch
  const id = 'feee0eef-fb83-4ba5-a27a-49809efacdef'
  client.setAccessToken('fixture')
  try {
    for (const from of ['', '2026-03-02']) {
      let call
      globalThis.fetch = async (url, init) => {
        call = {url, authorization:init.headers.get('Authorization')}
        return new Response('fixture', {headers:{'Content-Type':'application/zip',
          'Content-Disposition':'attachment; filename="laudos-'+id+'.zip"'}})
      }
      const result = await client.downloadLaboratoryReports(id,from)
      assert.equal(result.filename,'laudos-'+id+'.zip')
      assert.equal(call.authorization,'Bearer fixture')
      assert.equal(call.url,'https://api.example.test/laboratories/'+id+'/reports.zip'+(from?'?from='+from:''))
    }
    for (const [status,code,message] of [[404,'REPORT_ZIP_EMPTY',/Nenhum laudo/],
      [409,'REPORT_ZIP_FILE_UNAVAILABLE',/indisponível/],[500,'REPORT_ZIP_FAILED',/gerar o ZIP/]]) {
      globalThis.fetch = async () => Response.json({code},{status})
      await assert.rejects(client.downloadLaboratoryReports(id,''),message)
    }
  } finally { globalThis.fetch = previous }
})

test('ações de laudos respeitam a etapa de emissão e o perfil de acesso', async () => {
  const {nextReportAction: action} = await moduleOf('src/services/dashboard.ts')
  assert.equal(action({status:'AGUARDANDO_VALIDACAO'},true),'Validar laudo')
  assert.equal(action({status:'AGUARDANDO_VALIDACAO'},false),'Aguardar validação')
  assert.equal(action({status:'VALIDADO'},true),'Emitir e assinar')
  assert.equal(action({status:'VALIDADO'},false),'Aguardar emissão e assinatura')
  assert.equal(action({status:'VALIDADO',signatureStatus:'FAILED'},true),'Tentar emissão novamente')
  assert.equal(action({status:'VALIDADO',signatureStatus:'PENDING'},true),'Emissão em andamento')
  assert.equal(action({status:'VALIDADO',emissionStatus:'ISSUED'},true),'Conferir assinatura')
  assert.equal(action({status:'ASSINADO'},true),'')
})

test('Pacotes exibem vínculos pendentes e respeitam família, aprovação, unidade e expressão',async()=>{
 const {starters,eligibleVersions}=await moduleOf('src/services/bench.ts')
 const m={familyId:'a',stage:'APPROVED',definition:{templateId:'well',reportPanel:'WATER'},fields:[{key:'ph',unit:'',expression:'LIMIT',required:true}]}
 const [well,micro,effluent]=starters('WATER',[m])
 assert.equal(well.items[1].familyId,undefined)
 assert.equal(micro.items[0].familyId,undefined)
 assert.equal(effluent.items[0].familyId,undefined)
 assert.equal(starters('SOIL',[])[0].items.length,2)
 const options=[m,{...m,stage:'DRAFT'},{...m,fields:[{...m.fields[0],unit:'Un'}]},{...m,fields:[{...m.fields[0],expression:'NUMERIC'}]}]
 assert.deepEqual(eligibleVersions(well.items[0],options),[m])
 assert.equal(starters('WATER',[m,{...m,familyId:'b'}])[0].items[0].familyId,undefined)
})

test('Rascunho anterior exige resolver SB por amostra e conserva os vínculos das duas fichas',async()=>{
 const {prepareMethodDraft,methodConflicts}=await moduleOf('src/services/order-report-draft.ts')
 const current={...templates.createStructuredDraft('SOIL'),soilParameters:[],soilSamples:[{id:'a',analyticalCode:'A',results:{}}],
  orderSource:{orderId:'o',requestId:'r',sampleIds:['a'],bench:{}}}
 const groups=['primary','derived'].map((assayId,i)=>{
  const id='os-ensaio-'+assayId
  return {assayId,methodId:assayId,methodVersion:1,sampleId:'a',revision:3,approved:true,resultKeys:{[id]:'a:soil-13:u'},
   rows:[{id,parameter:'SB',method:assayId,unit:'u',result:String(i),reference:'Fonte',group:'SOIL'}]}
 })
 assert.equal(methodConflicts(groups).length,1)
 assert.throws(()=>prepareMethodDraft(current,groups),/Resultados concorrentes/)
 const {draft}=prepareMethodDraft(current,groups,{'a:soil-13:u':'derived'})
 assert.deepEqual(draft.soilSamples[0].results,{'os-ensaio-derived':'1'})
 assert.equal(draft.soilParameters[0].reference,'Fonte')
 assert.equal(Object.keys(draft.orderSource.assays).length,2)
})

test('Cliente preserva letras e identifica documentos legados sem adivinhar tipos ambíguos',()=>{
 const {validDocument,documentMask,inferPersonType,normalizeDocument}=validation
 assert.equal(documentMask('52998','PF'),'529.98')
 assert.equal(documentMask('52998224725','PF'),'529.982.247-25')
 assert.equal(documentMask('04252011000110','PJ'),'04.252.011/0001-10')
 assert.equal(documentMask('12abc34501de35','PJ'),'12.ABC.345/01DE-35')
 assert.equal(normalizeDocument('12.abc.345/01de-35'),'12ABC34501DE35')
 assert.equal(validDocument('12.abc.345/01de-35','PJ'),true)
 assert.equal(validDocument('12abc34501de36','PJ'),false)
 assert.equal(validDocument('52998224725','PJ'),false)
 assert.equal(inferPersonType('529.982.247-25'),'PF')
 assert.equal(inferPersonType('12.ABC.345/01DE-35'),'PJ')
 for(const value of ['','antigo','12345'])assert.equal(inferPersonType(value),undefined)
})

test('Cliente valida contato opcional e formata telefones com DDD ou código de país',()=>{
 const {clientErrors,phoneMask}=validation
 const payload={name:'Cliente',document:'',personType:'PF',email:'',phone:''}
 assert.deepEqual(clientErrors(payload),{})
 assert.equal(phoneMask('11 3456-7890'),'(11) 3456-7890')
 assert.equal(phoneMask('11987654321'),'(11) 98765-4321')
 assert.equal(phoneMask('+55 11 98765-4321'),'+55 (11) 98765-4321')
 assert.equal(phoneMask('+1 (202) 555-0111'),'+12025550111')
 assert.deepEqual(clientErrors({...payload,email:' contato+1@sub.empresa.com.br ',phone:'+12025550111'}),{})
 assert.deepEqual(clientErrors({...payload,email:'nome@',phone:'123'}),{phone:'Informe o telefone com DDD',email:'Informe um e-mail válido'})
})

test('A mesma versão fornece grupos, seleções e obrigatoriedade independentes por serviço',async()=>{
 const {compose,packageItem,eligibleVersions,outputs,overlapLabels,starters}=await moduleOf('src/services/bench.ts')
 const fields=['ph','turbidity','apparentColor','conductivity','nitrate','totalIron','manganese','freeChlorine','ecoli']
  .map(key=>({key,label:key,unit:'u',required:true}))
 const m={id:'v1',familyId:'a',stage:'APPROVED',definition:{templateId:'well',reportPanel:'WATER'},fields}
 const basic=starters('WATER',[m])[0].items[0]
 const expanded=packageItem('Ampliado',m)
 assert.equal(basic.parameters.length,8)
 assert.equal(basic.parameters.filter(p=>p.required).length,7)
 assert.equal(expanded.parameters.length,9)
 basic.parameters[0].reference='A'
 assert.equal(expanded.parameters[0].reference,'')
 assert.equal(compose(outputs(m).slice(0,2),basic.parameters)[0].reference,'A')
 assert.deepEqual(eligibleVersions(basic,[m,{...m,id:'v2'}]),[m])
 assert.deepEqual(overlapLabels([{method:m,parameterKeys:['ph','ecoli']},{method:m,parameterKeys:['ecoli']}]),['ecoli'])
})

test('Grade de solo usa somente as entradas dos indicadores planejados por coluna',async()=>{
 const {planned}=await moduleOf('src/services/bench.ts')
 const method={definition:{kind:'SOIL'},serviceFields:[{key:'index9',inputs:[{key:'soil0'},{key:'soil1'}]},{key:'index0',inputs:[{key:'soil2'}]}]}
 assert.equal(planned(method,{parameterKeys:['index9']},'soil0'),true)
 assert.equal(planned(method,{parameterKeys:['index9']},'soil2'),false)
 assert.equal(planned(method,{parameterKeys:['index0']},'soil2'),true)
 assert.equal(planned(method,{parameterKeys:[]},'soil2'),true)
})

test('Configuração preserva as listas completas e a ordem mesmo ao filtrar ou editar cópias',async()=>{
 const {matchesField,selectedFields,parseCases}=await moduleOf('src/services/analysis-setup.ts')
 const fields=[{key:'ca',label:'Cálcio',unit:'cmolc/dm³'},{key:'mg',label:'Magnésio',unit:'cmolc/dm³'}]
 assert.ok(matchesField(fields[0],'calcio'))
 const all=selectedFields(fields,new Set(['mg','ca']))
 assert.deepEqual(all,fields)
 all[0].label='outro'
 assert.equal(fields[0].label,'Cálcio')
 assert.deepEqual(selectedFields(fields,new Set(['mg'])),[fields[1]])
 const testCase=parseCases('ca;1,00;1,01\nMagnésio\t2\t2',fields)
 assert.equal(testCase.expected.ca,'1,01')
 assert.equal(testCase.readings.ca,'1,00')
 assert.throws(()=>parseCases('ca;1;1\nca;2;2',fields))
 assert.throws(()=>parseCases('ca;2',fields))
})
test('Completar o relatório mantém resultados existentes, outras técnicas e a separação por matriz',async()=>{
 const {missingLines,reportModels}=await moduleOf('src/services/report-composition.ts')
 const fields=Array.from({length:45},(_,i)=>({key:'p'+i,label:'Linha '+i,unit:'mg/L',required:true}))
 const view={templates:[{definition:{reportPanel:'WATER'},fields},{definition:{reportPanel:'SOIL_PRIMARY'},fields:fields.slice(0,37)}],packages:[],methods:[]}
 const water=reportModels(false,view)[1].lines,soil=reportModels(true,view)[1].lines
 assert.equal(water.length,45)
 assert.equal(soil.length,37)
 const existing=[{...water[0],result:'7',method:'A'}]
 const add=missingLines(existing,water)
 assert.equal(add.length,44)
 assert.equal(existing[0].result,'7')
 assert.equal(missingLines([...existing,...add],water).length,0)
 assert.equal(missingLines(existing,[{...water[0],method:'B'}]).length,1)
 assert.equal(missingLines(existing,soil).length,37)
 assert.ok(add.every(f=>!('result' in f)))
})
test('Pacote de laudo usa a versão compatível, mantém opcionais e exclui entradas auxiliares',async()=>{
 const {reportModels}=await moduleOf('src/services/report-composition.ts')
 const {serviceStatus}=await moduleOf('src/services/analysis-setup.ts')
 const fields=['a','b','c'].map(key=>({key,label:key,unit:'mg/L',method:'POP',expression:'LIMIT'}))
 const method={id:'m',familyId:'f',stage:'APPROVED',definition:{reportPanel:'WATER'},fields}
 const parameters=fields.map((f,i)=>({...f,required:i===0,reference:i?'Critério ainda não confirmado':'Máximo 3',auxiliary:i===2}))
 const pack={version:1,definition:{name:'Teste',matrix:'WATER',items:[{methodId:'m',familyId:'f',name:'Ficha',parameters}]}}
 const view={templates:[],methods:[method],packages:[pack]}
 const lines=reportModels(false,view)[1].lines
 assert.deepEqual(lines.map(l=>l.parameter),['a','b'])
 assert.equal(lines[1].reference,'')
 assert.equal(serviceStatus(pack,[method],'2026-01-01').status,'Revisar referências')
 method.stage='ARCHIVED'
 assert.equal(reportModels(false,view).length,1)
 assert.equal(serviceStatus(pack,[method],'2026-01-01').status,'Revisar métodos')
})
test('Modelo completo de solo ajusta somente linhas legadas vazias e preserva os valores de todas as amostras',async()=>{
 const {composeReport,reportModels}=await moduleOf('src/services/report-composition.ts')
 const rows=templates.createStructuredDraft('SOIL').soilParameters
 const fields=rows.map(f=>({key:f.id,label:f.id==='soil-7'?'CTC a pH 7 (T)':f.parameter,unit:['soil-0','soil-18'].includes(f.id)?'':f.unit}))
 fields.push({key:'soil-36',label:'CTC efetiva',unit:'cmolc/dm³'})
 const view={templates:[{definition:{reportPanel:'SOIL_PRIMARY'},fields}],packages:[],methods:[]}
 const model=reportModels(true,view)[1]
 const {missing,updates}=composeReport(rows,model,new Set())
 assert.equal(updates.size,3)
 assert.equal(missing.length,1)
 const after=[...rows.map(r=>updates.get(r.id)??r),...missing]
 assert.equal(after.length,37)
 assert.equal(composeReport(after,reportModels(true,view)[1],new Set()).missing.length,0)
 const kept=composeReport(rows,model,new Set(['soil-18']))
 assert.ok(!kept.updates.has('soil-18'))
 assert.equal(kept.missing.length,2)
 assert.equal(rows[18].unit,'%')
})

test('Bench assessment uses the pinned criterion, context, unit and unqualified result', async()=>{
  const {assessBenchResult}=await moduleOf('src/services/bench-assessment.ts')
  const parameter={key:'ph',unit:'',reference:'Faixa 6 9 · Regra de teste',criterion:{operator:'Faixa',lower:'6',upper:'9'}}
  const definition={context:'Água fictícia',source:'Referência de teste',items:[{methodId:'m',parameters:[parameter]}]}
  const assay={methodId:'m',package:{definition}}
  const row={key:'ph',unit:'',raw:'9.000000000001',display:'9,00'}
  assert.equal(assessBenchResult(assay,row).status,'Fora do limite')
  assert.equal(assessBenchResult(assay,{...row,raw:'9',display:'9'}).status,'Dentro do limite')
  assert.equal(assessBenchResult(assay,{...row,display:'< LQ'}).status,'Critério a confirmar')
  assert.equal(assessBenchResult(assay,{...row,unit:'mg/L'}).status,'Critério a confirmar')
  assert.equal(assessBenchResult({...assay,package:{definition:{...definition,context:''}}},row).status,'Critério a confirmar')
  assert.equal(assessBenchResult({methodId:'m'},row).status,'Sem critério configurado')
})

test('Report draft rejects an unapproved correction and pins the approved revision to its sample',async()=>{
  const {prepareMethodDraft}=await moduleOf('src/services/order-report-draft.ts')
  const draft={...templates.createStructuredDraft('SOIL'),soilParameters:[],
    soilSamples:[{id:'b',results:{}},{id:'a',results:{}}],
    orderSource:{orderId:'os',requestId:'request',sampleIds:['a','b'],bench:{}}}
  const row={id:'os-ensaio-ph',parameter:'pH',unit:'',method:'Método local',reference:'',result:'6,2',group:'SOIL'}
  const a={assayId:'ensaio-a',sampleId:'a',methodId:'m',methodVersion:1,revision:5,approved:true,rows:[row]}
  const b={...a,assayId:'ensaio-b',sampleId:'b',revision:3,rows:[{...row,result:'5,1'}]}
  assert.throws(()=>prepareMethodDraft(draft,[{...a,approved:false},b]),/aguardando aprovação/)
  assert.throws(()=>prepareMethodDraft(draft,[a,{...b,sampleId:'outro'}]),/fora deste laudo/)
  const {draft:updated}=prepareMethodDraft(draft,[a,b])
  assert.deepEqual(updated.soilSamples.map(sample=>sample.results[row.id]),['5,1','6,2'])
  assert.equal(updated.orderSource.assays['ensaio-a'].revision,5)
})

test('catálogo inicial separa as matrizes e mantém os modelos técnicos', async () => {
  const { starterPackages, pilots } = await moduleOf('src/services/pilots.ts')
  assert.equal(starterPackages.length, 8)
  assert.equal(starterPackages.filter(p => p.matrix === 'SOIL').length, 2)
  assert.equal(new Set([...pilots, ...starterPackages].map(p => p.name)).size, pilots.length + 8)
  for (const p of starterPackages) {
    assert.ok(p.rows.length)
    assert.equal(new Set(p.rows.map(row => row.key)).size, p.rows.length)
    assert.equal(p.source, '')
    assert.ok(p.rows.every(row => row.key.startsWith('soil-') === (p.matrix === 'SOIL')))
  }
})

test('Ficha publicada mantém a versão e os critérios no laudo manual e na OS por amostra',async()=>{
 const {applySheet}=await moduleOf('src/services/sheet-report.ts')
 const {reportModels}=await moduleOf('src/services/report-composition.ts')
 const {prepareMethodDraft}=await moduleOf('src/services/order-report-draft.ts')
 for(const [name,potability,points] of [['Água tratada',true,['Rede A','Rede B']],['Água subterrânea',false,['Entrega']],['Efluentes',false,['Saída']]]){
  const effluent=name==='Efluentes'
  const source=effluent?'Licença fictícia 17':potability?'Portaria GM/MS 888/2021 · Anexo XX':'CONAMA 396/2008'
  const fields=[
   {key:'ph',label:'pH',unit:'',method:'SMWW 4500-H⁺ B',expression:'NUMERIC'},
   effluent?{key:'waterTemperature',label:'Temperatura',unit:'°C',method:'POP T',expression:'NUMERIC'}:
   {key:'ecoli',label:'E. coli',group:'BACTERIOLOGICAL',unit:'100 mL',method:'SMEWW 9221 F',expression:'PRESENCE'},
   {key:'nitrate',label:'Nitrato',unit:'mg/L',method:'EPA 300.0',expression:'LIMIT',quantificationLimit:'0,1'}
  ]
  const method={id:'m',familyId:'f',stage:'APPROVED',definition:{reportPanel:'WATER'},fields}
  const parameters=fields.map((f,i)=>({...f,required:true,position:i,reference:'Condicionado Art. '+i,
   criterion:{operator:'Condicionado',item:'Art. '+i,basis:{source,edition:'Teste',condition:name,expression:f.label,unit:f.unit}}}))
  const pack={id:'p',version:2,definition:{name,matrix:'WATER',potability,source,items:[{methodId:'m',familyId:'f',parameters}]}}
  const model=reportModels(false,{templates:[],methods:[method],packages:[pack]})[1]
  const manual=applySheet(templates.createStructuredDraft('WATER'),model)
  assert.equal(manual.sheet.version,2)
  assert.equal(manual.notes.includes('potabilidade'),potability)
  assert.match(manual.notes,/United States Environmental Protection Agency/)
  assert.equal(manual.waterResults[0].method,'SMWW 4500-H⁺ B')
  assert.ok(manual.waterResults[0].reference.includes(source))
  assert.equal(manual.waterResults[2].quantificationLimit,'0,1')
  for(const [index,sampleId] of points.entries()){
   const original={...templates.createStructuredDraft('WATER'),waterResults:[],sampleOrigin:sampleId,orderSource:{sampleIds:[sampleId]}}
   const rows=manual.waterResults.map((row,i)=>({...row,id:'os-ensaio-'+i,parameterKey:fields[i].key,assayDate:'2026-12-1'+i,result:['7',effluent?'22':index?'Presente':'Ausente','< LQ'][i]}))
   const group={sampleId,assayId:'a',approved:true,packageName:name,packageId:'p',packageVersion:2,packageSource:source,potability,rows}
   const {draft}=prepareMethodDraft(original,[group])
   assert.deepEqual(draft.sheet,manual.sheet)
   assert.equal(draft.notes,manual.notes)
   assert.equal(draft.normativeReference,manual.normativeReference)
   assert.equal(draft.orderSource.assays.a.sampleId,sampleId)
   assert.deepEqual(draft.waterResults,rows)
   assert.throws(()=>prepareMethodDraft(original,[{...group,approved:false}]),/aprovação/)
  }
 }
})

test('Catálogo técnico cobre os modelos e restringe sugestões por contexto e expressão', async()=>{
 const {comparison,distribution,sources,human,releaseStages,freshwater,permittedMethod}=await moduleOf('src/services/technical-catalog.ts')
 const {suggestions}=await moduleOf('src/services/analytical.ts')
 const {pilots,starterPackages}=await moduleOf('src/services/pilots.ts')
 const keys=new Set([...pilots,...starterPackages].flatMap(m=>m.rows.map(r=>r.key)))
 for(const key of keys)assert.ok(suggestions(key,key==='trueColor'?'uH':undefined)[0]?.source,key)
 for(const key of ['freeChlorine','totalChlorine','conductivity','soil-7'])assert.ok(suggestions(key)[0]?.code,key)
 assert.match(suggestions('ph')[0].code,/4500-H/)
 assert.equal(permittedMethod('Efluentes 007 Demo','DEMO-EF-01',true),false)
 assert.equal(permittedMethod('Efluentes 007','POP',true),false)
 assert.equal(permittedMethod('Água','POP',true),true)
 const ctx={source:sources.drinking,stage:distribution,potability:true,context:'Plano local'}
 const ph={key:'ph',unit:''}
 const chlor={key:'freeChlorine',unit:'mg/L'}
 assert.equal(comparison(ctx,ph).operator,'Condicionado')
 assert.equal(comparison(ctx,chlor).lower,'0,2')
 assert.equal(comparison(ctx,chlor).upper,'5')
 assert.equal(comparison(ctx,{...chlor,unit:'µg/L'}),undefined)
 assert.equal(comparison({...ctx,stage:''},chlor),undefined)
 const micro={key:'ecoli',volume:'100 mL',unit:'100 mL',expression:'PRESENCE'}
 assert.equal(comparison(ctx,micro).operator,'Ausência exigida')
 assert.equal(comparison(ctx,{...micro,key:'totalColiforms'}).operator,'Condicionado')
 assert.equal(comparison(ctx,{...micro,expression:'NMP'}),undefined)
 const rule=(source,stage,f)=>comparison({source,stage,context:'Teste'},f)
 assert.equal(rule(sources.ground,human,{key:'nitrate',unit:'mg/L N-NO₃'}).upper,'10')
 assert.equal(rule(sources.river,freshwater,ph).lower,'6')
 assert.equal(rule(sources.release,releaseStages[0],ph).lower,'5')
 assert.equal(rule(sources.release,releaseStages[0],ph).review,true)
 assert.equal(rule(sources.release,releaseStages[0],{key:'waterTemperature',unit:'°C'}).operator,'Condicionado')
 assert.equal(rule('ABNT NBR 10818:2026','',ph),undefined)
})

test('Água envasada exige 250 mL e investigação de solo considera o uso e a base seca',async()=>{
 const {comparison,bottled,soilUses}=await moduleOf('src/services/technical-catalog.ts')
 const model={source:'RDC ANVISA 717/2022',context:'Plano do lote',stage:bottled}
 const field={key:'ecoli',expression:'PRESENCE',volume:'250 mL',unit:'250 mL'}
 assert.equal(comparison(model,field).operator,'Ausência exigida')
 assert.equal(comparison(model,{...field,volume:'100 mL',unit:'100 mL'}),undefined)
 const soil={source:'CONAMA 420/2009',context:'Área de teste',stage:soilUses[0]}
 assert.match(comparison(soil,{key:'benzene',unit:'µg/kg'}).condition,/60 µg\/kg/)
 assert.equal(comparison(soil,{key:'benzene',unit:'mg/kg'}),undefined)
})

test('Laboratório sem fichas abre no catálogo sem exigir o cadastro de métodos',async()=>{
 const {createRequire}=await import('node:module')
 const result=await build({
   stdin:{resolveDir:process.cwd(),loader:'tsx',contents:`
     import {renderToStaticMarkup} from 'react-dom/server'
     import {MethodCatalog} from './src/components/MethodCatalog'
     const fields=[{key:'ph',label:'pH',unit:'',method:'POP 1',expression:'LIMIT',required:true}]
     const definition={name:'Controle interno',kind:'DIRECT',reportPanel:'WATER',reference:'POP 1',parameters:fields}
     const method={id:'m',familyId:'family',stage:'APPROVED',version:2,fields,definition}
     export const render=canManage=>renderToStaticMarkup(<MethodCatalog matrix="WATER" lab="teste" packages={[]}
       methods={[method,{...method,id:'previous',version:1}]} templates={[{fields,definition}]}
       samples={[]} canManage={canManage} busy={false} error="" clearError={()=>{}} send={async()=>true}/>)
   `},bundle:true,write:false,jsx:'automatic',platform:'node',format:'cjs',packages:'external',loader:{'.css':'empty'},define:{'import.meta.env':'{}'}
 })
 const module={exports:{}}
 new Function('module','require','localStorage',result.outputFiles[0].text)(module,createRequire(import.meta.url),{getItem:()=>null})
 const html=module.exports.render(true)
 assert.match(html,/1 de 3 · Escolher modelo/)
 assert.match(html,/Segmento do catálogo/)
 assert.match(html,/Água de poço/)
 assert.match(html,/Cálculos de bancada/)
 assert.doesNotMatch(html,/Procedimento de referência|Testar caso conhecido|Etapa 4 de 4/)
 assert.doesNotMatch(module.exports.render(false),/Editar método|Cadastrar método|Publicar ficha/)
})

test('água superficial exige enquadramento e ambiente para fósforo total',async()=>{
 const {comparison,sources,environments}=await moduleOf('src/services/technical-catalog.ts')
 const rule=(stage,key,unit)=>comparison({source:sources.river,stage,context:'Rio'}, {key,unit})
 for(const [i,limits] of [['0,020','0,025','0,100'],['0,030','0,050','0,100'],['0,050','0,075','0,150']].entries()){
   const grade='Água doce · classe '+(i+1)
   assert.equal(rule(grade,'phosphorus','mg/L').operator,'Máximo por ambiente')
   environments.forEach((e,j)=>assert.equal(rule(grade+' · '+e,'phosphorus','mg/L').upper,limits[j]))
   assert.equal(rule(grade,'ammoniacal','mg/L N').operator,'Máximo por pH')
   assert.equal(rule(grade,'ammoniacal','mg/L'),undefined)
 }
 assert.equal(rule('Água doce · classe 4','dissolvedOxygen','mg/L O₂').operator,'Superior a')
 assert.equal(rule('','ph',''),undefined)
})

test('colagem concilia amostras e parâmetros em ordem diferente e recusa duplicatas e unidades erradas',async()=>{
 const {mapWorksheet}=await moduleOf('src/services/worksheet.ts')
 const parse=text=>mapWorksheet(text,[{label:'pH',key:'ph',unit:''},{label:'OD',key:'od',unit:'mg/L'}],['A','B'])
 const sheet='Parâmetro\tUnidade\tB\tA\nOD\tmg/L\t3\t<2\npH\t\t7\t8'
 assert.deepEqual(parse(sheet),[['8','7'],['<2','3']])
 for(const [a,b] of [['mg/L','g/L'],['B','A'],['pH','OD'],['Parâmetro','']])assert.throws(()=>parse(sheet.replace(a,b)))
})

test('envio em lote exige revisão salva e completa, sem confundir divergência com erro de execução',async()=>{
 const {submissionIssue}=await moduleOf('src/services/bench-submission.ts')
 const snapshot={blocked:false,errors:{},missing:[],results:[{evaluation:'Divergência · revisão técnica'}]}
 const saved={stage:'DRAFT',revision:3,snapshot}
 const issue=(patch={},pending=false)=>submissionIssue({revision:3,records:[{...saved,...patch}]},pending)
 assert.equal(issue(),'')
 assert.equal(issue({stage:'RETURNED'}),'')
 assert.ok(issue({},true))
 assert.ok(issue({revision:2}))
 for(const stage of ['IN_REVIEW','APPROVED'])assert.ok(issue({stage}))
 for(const patch of [{errors:{ph:'erro'}},{missing:['ph']},{blocked:true}])assert.ok(issue({snapshot:{...snapshot,...patch}}))
})

test('OS sugere apenas fichas disponíveis e preserva as alternativas',async()=>{
 const {orderSheetOptions}=await moduleOf('src/services/analysis-setup.ts')
 const method={id:'m',familyId:'f',stage:'APPROVED',definition:{},fields:[]}
 const pack=(id,name,extra={})=>({id,definition:{name,matrix:'WATER',purpose:'Rotina',items:[{methodId:'m',familyId:'f',required:true,parameters:[]}],...extra}})
 const options=orderSheetOptions([
  pack('1','Água de poço'),pack('2','Água para consumo humano'),
  pack('3','Água para consumo humano 2020',{validUntil:'2020-12-31'}),
  pack('4','Água para consumo humano',{matrix:'SOIL'}),pack('5','Água 007 Demo')
 ],[method],'Análise de agua para consumo humano','2026-12-29')
 assert.equal(options.length,4)
 assert.equal(options[0].pack.id,'2')
 assert.equal(options.filter(row=>row.suggested).length,1)
 assert.equal(options.find(row=>row.pack.id==='3').ready,false)
})

test('Resumo de revisão prioriza exceções e separa pendências de resultados sem critério', async()=>{
  const {reviewResults}=await moduleOf('src/services/bench-assessment.ts')
  const entry=(stage,results)=>({assay:{records:[{stage,snapshot:{results}}]}})
  const good={key:'a',display:'7',evaluation:'Dentro do intervalo configurado'}
  const warning={key:'b',display:'12',evaluation:'Divergência · revisão técnica'}
  const items=[entry('IN_REVIEW',[good,{display:null}, {key:'c',display:'0'}]),
    entry('RETURNED',[{key:'d',display:'< LQ',evaluation:'Inconclusivo · revisão técnica'}]),
    entry('APPROVED',[warning]), entry('DRAFT',[warning]),
    entry('IN_REVIEW',[{key:'e',display:'5',reference:'Confirmar fonte'}])]
  const {rows,counts}=reviewResults(items)
  assert.deepEqual(counts,[1,2,1,1])
  assert.deepEqual(rows.map(r=>r.row.key),['b','d','e','c','a'])
  assert.equal(rows[0].item.assay.records[0].stage,'APPROVED')
  assert.equal(items[0].assay.records[0].snapshot.results[0],good)
})

test('Revisão documental evita simulação somente no registro direto sem transformação',async()=>{
  const {documentaryReview,modelProfile}=await moduleOf('src/services/analysis-setup.ts')
  const direct={kind:'DIRECT',reportPanel:'WATER',parameters:[{key:'ph'}]}
  assert.ok(documentaryReview(direct))
  for(const patch of [{kind:'SOIL'},{kind:'PIGMENTS'},{formulaNote:'Conversão'},
    {parameters:[{precision:0}]},{parameters:[{dualUnit:true}]},{parameters:[]},{reportPanel:undefined}])
    assert.equal(documentaryReview({...direct,...patch}),false)
  assert.equal(modelProfile('Solo ambiental — hidrocarbonetos','SOIL').segment,'Ambiental')
  assert.equal(modelProfile('Fertilidade completa de solo','SOIL').segment,'Agrícola')
  assert.equal(modelProfile('Água para irrigação','WATER').segment,'Agrícola')
  assert.equal(modelProfile('Água de poço','WATER').family,'Água subterrânea')
})

test('Comparação mantém os históricos separados e detecta troca de versão do método',async()=>{
 const {sheetChanges}=await moduleOf('src/services/analysis-setup.ts')
 const a={familyId:'f',definition:{matrix:'WATER',source:'A',items:[{methodId:'1',parameters:[{key:'ph'}]}]}}
 const b=structuredClone(a)
 b.definition.items[0].methodId='2'
 b.definition.source='B'
 assert.deepEqual(sheetChanges(a,b),['Fonte · A → B','Configuração alterada · ph'])
 assert.deepEqual(sheetChanges(a,{...b,familyId:'g'}),[])
 assert.equal(a.definition.items[0].methodId,'1')
})

test('Catálogo de prospecção mostra modelos das duas matrizes sem dados de assinantes',async()=>{
 const {createRequire}=await import('node:module')
 const result=await build({
   stdin:{resolveDir:process.cwd(),loader:'tsx',contents:`
     import {renderToStaticMarkup} from 'react-dom/server'
     import {PlatformSheetCatalog} from './src/components/PlatformSheetCatalog'
     export const html=renderToStaticMarkup(<PlatformSheetCatalog/>)
   `},bundle:true,write:false,jsx:'automatic',platform:'node',format:'cjs',packages:'external',define:{'import.meta.env':'{}'}
 })
 const module={exports:{}}
 new Function('module','require',result.outputFiles[0].text)(module,createRequire(import.meta.url))
 assert.match(module.exports.html,/Água de poço/)
 assert.match(module.exports.html,/Fertilidade completa de solo/)
 assert.match(module.exports.html,/Ambiental/)
 assert.match(module.exports.html,/Agrícola/)
})
