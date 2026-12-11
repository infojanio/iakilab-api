import { useAuth } from '../context/AuthContext'
import { decimalInput, inventoryService, stockDate, type Inventory } from '../services/inventory'
import { ReversePreparation, StockPreparationForm } from './StockPreparationForm'
import { stockCost } from '../services/inventory'
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Modal, Panel } from './common'
import { conditions, preparationService, type Device, type DeviceEvent, type EventKind, type Material, type PrepLot, type Rule } from '../services/collection-preparation'
import { fieldDateTime } from '../services/field-operations'

export const eventNames: Record<EventKind,string> = { CALIBRATION: 'Calibração', ADJUSTMENT: 'Ajuste', VERIFICATION: 'Verificação de rotina', MAINTENANCE: 'Manutenção', DOCUMENT: 'Documento', RELEASE: 'Liberação técnica', AUDIT: 'Alteração cadastral' }
const errorText = (error: unknown) => error instanceof Error ? error.message : 'Não foi possível concluir a operação.'
const value = (form: FormData, key: string) => String(form.get(key) ?? '').trim()
const optional = (form: FormData, key: string) => value(form,key) || undefined
const timestamp = (form: FormData, key: string) => value(form,key) ? new Date(value(form,key)).toISOString() : undefined
const localInput = (time = new Date().toISOString(), seconds = false) => {
 const date = new Date(time)
 return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0,seconds?19:16)
}
function Input({ name, label, initial, type = 'text', required = false, min, step }: {
 name: string; label: string; initial?: string | number | null; type?: string; required?: boolean; min?: number; step?: number
}) {
 return <label className="field">{label}<input name={name} type={type} required={required} defaultValue={initial ?? ''} maxLength={500} min={min} step={step}/></label>
}

function Form({ children, save }: { children: ReactNode; save: (data: FormData) => Promise<void> }) {
 const [pending,setPending] = useState(false)
 const [error,setError] = useState('')
 async function submit(event: FormEvent<HTMLFormElement>) {
  event.preventDefault()
  if (pending) return
  const data = new FormData(event.currentTarget)
  setError('')
  setPending(true)
  try { await save(data) } catch (reason) { setError(errorText(reason)) } finally { setPending(false) }
 }
 return <form className="collection-form" onSubmit={submit}>
  {children}
  {error && <p role="alert" className="error">{error}</p>}
  <div><button className="button primary" disabled={pending}>{pending ? 'Salvando…' : 'Salvar'}</button></div>
 </form>
}

type Columns = { name: string; label: string; required?: boolean }[]
const materialColumns: Columns = [
 { name:'name', label:'Identificação', required:true }, { name:'lot', label:'Lote', required:true },
 { name:'quantity', label:'Quantidade' }, { name:'unit', label:'Unidade' },
]
const readingColumns: Columns = [
 { name:'name', label:'Parâmetro', required:true }, { name:'value', label:'Leitura', required:true },
 { name:'unit', label:'Unidade' }, { name:'reference', label:'Valor de referência' }, { name:'criterion', label:'Critério' },
]
function Rows({ prefix, legend, columns, initial, limit }: {
 prefix: string; legend: string; columns: Columns; initial: object[]; limit: number
}) {
 const [ids,setIds] = useState(() => initial.map((_,index) => index))
 const [next,setNext] = useState(initial.length)
 return <fieldset><legend>{legend}</legend>
  {ids.map(id => <div className="collection-fields preparation-row" key={id}>
   <input type="hidden" name={prefix} value={id}/>
   {columns.map(column => <Input key={column.name} {...column} name={prefix+id+column.name}
    initial={(initial[id] as Record<string,string> | undefined)?.[column.name]}/>)}
   <button type="button" className="button small" onClick={() => setIds(ids.filter(row => row !== id))}>Remover linha</button>
  </div>)}
  <button type="button" className="button small" disabled={ids.length >= limit} onClick={() => { setIds([...ids,next]); setNext(next+1) }}>Adicionar linha</button>
 </fieldset>
}
function readRows(form: FormData, prefix: string, columns: Columns) {
 return form.getAll(prefix).map(id => Object.fromEntries(columns.map(column => [column.name,optional(form,prefix+id+column.name)])))
}

export function Materials({ rows }: { rows: Material[] }) {
 return rows.length ? <ul>{rows.map((row,index) => <li key={index}>
  {row.name} · Lote {row.lot}{row.quantity && ' · '+row.quantity}{row.unit && ' '+row.unit}
 </li>)}</ul> : <p>Não registrado</p>
}

export function EventDetails({ event, lab }: { event: DeviceEvent; lab?: string }) {
 const [error,setError] = useState('')
 async function download() {
  setError('')
  try {
   const url = URL.createObjectURL(await preparationService.evidence(event.id,lab))
   const link = document.createElement('a')
   link.href = url
   link.download = 'evidencia-'+event.id+'.pdf'
   link.click()
   setTimeout(() => URL.revokeObjectURL(url),60000)
  } catch (reason) { setError(errorText(reason)) }
 }
 const record = event.record
 return <div className="preparation-record">
  <p>{fieldDateTime(event.occurredAt)} · {record.responsible} · {record.procedure}</p>
  {record.certificate && <p>Certificado {record.certificate}</p>}
  {record.nextAt && <p>{event.kind==='MAINTENANCE'?'Próxima manutenção':'Próxima calibração'} {fieldDateTime(record.nextAt)}</p>}
  {record.functionalCheck && <p>Conferência funcional aprovada pelo responsável técnico.</p>}
  {record.adjustment && <p>Ajuste realizado {record.adjustment}</p>}
  {record.result && <p>Resultado {record.result === 'APPROVED' ? 'Aprovado' : 'Reprovado'}</p>}
  {record.adjustmentId && <p>Ajuste vinculado <a href={'#evento-'+record.adjustmentId}>{record.adjustmentId}</a></p>}
  {record.readings?.length ? <ul>{record.readings.map((row,index) => <li key={index}>
   {row.name} · {row.value} {row.unit}{row.reference && ' · Referência '+row.reference}{row.criterion && ' · Critério: '+row.criterion}
  </li>)}</ul> : null}
  {record.notes && <p>{record.notes}</p>}
  {['CALIBRATION','VERIFICATION','ADJUSTMENT'].includes(event.kind) && <>
   <strong>Padrões utilizados</strong><Materials rows={record.standards ?? []}/>
   {!!record.stock?.length && <><strong>Consumo registrado no estoque</strong><Materials rows={record.stock}/></>}
  </>}
  {([
   ['Prestador', record.provider], ['Incerteza', record.uncertainty], ['Critério', record.criterion],
   ['Resultado', record.outcome], ['Conformidade', record.conformity === 'APPROVED' ? 'Aprovado' : record.conformity === 'FAILED' ? 'Reprovado' : undefined],
   ['Motivo', record.reason], ['Condição anterior', record.before], ['Condição posterior', record.after],
   ['Próximo controle', record.followUp], ['Peças substituídas', record.parts], ['Custo', record.cost],
   ['Conclusão', record.completedAt && fieldDateTime(record.completedAt)],
  ]).map(([label, text]) => text && <p key={label}>{label} · {text}</p>)}
  {record.correctionReason && <p>Correção de <a href={'#evento-'+event.supersedesId}>{event.supersedesId}</a> · {record.correctionReason}</p>}
  <p>Registrado por {record.author.name} em {fieldDateTime(event.recordedAt)}</p>
  {event.hasEvidence && <button type="button" className="button small" onClick={() => void download()}>Baixar evidência em PDF</button>}
  {error && <p role="alert" className="error">{error}</p>}
 </div>
}

export function LotDetails({ lot }: { lot: PrepLot }) {
 return <div className="preparation-record">
  <p>{lot.bottleType} · {lot.quantity} preparado(s) · {lot.used} utilizado(s) · {lot.available ? 'Disponível' : 'Indisponível'}</p>
  <p>{fieldDateTime(lot.preparedAt)} · {lot.record.responsible}</p>
  {lot.expiresAt && <p>Validade {fieldDateTime(lot.expiresAt)}</p>}
  {lot.record.condition && <p>{lot.record.condition}</p>}
  {lot.stage === 'DRAFT' ? <p>{lot.record.inputs.length} insumo(s) no rascunho.</p> : <>
   <strong>Insumos consumidos no preparo</strong><Materials rows={lot.record.inputs}/>
   {lot.record.cost && <div>
    {lot.record.inputs.map((line, index) => <p key={index}>{line.name} · {line.lot} · {line.cost == null ? 'Custo pendente' : stockCost(line.cost)}</p>)}
    <p>{lot.record.cost.total === null ? 'Custo total pendente · subtotal conhecido ' + stockCost(lot.record.cost.known)
     : 'Custo dos insumos ' + stockCost(lot.record.cost.total)}</p>
    {lot.record.cost.perBottle !== null && <p>Custo por frasco apto {stockCost(lot.record.cost.perBottle)}</p>}
   </div>}
  </>}
  {lot.record.reversal && <p>Estornado por {lot.record.reversal.actor.name} em {fieldDateTime(lot.record.reversal.at)} · {lot.record.reversal.reason}</p>}
 </div>
}

export function EventForm({ device, original, lab, initialKind, adjustmentId, saved, fixedKind = false, stockEnabled = false }: { device: Device; original?: DeviceEvent; lab?: string; initialKind?: EventKind; adjustmentId?:string; saved: () => Promise<void>; fixedKind?: boolean; stockEnabled?: boolean }) {
 const [kind,setKind] = useState<EventKind>(original?.kind ?? initialKind ?? 'CALIBRATION')
 const record = original?.record
 const [requestId] = useState(() => crypto.randomUUID())
 const [stock, setStock] = useState<Inventory>()
 const [stockError, setStockError] = useState('')
 const [rows, setRows] = useState<number[]>([])
 const [nextRow, setNextRow] = useState(0)
 const usesStock = stockEnabled && ['CALIBRATION','VERIFICATION','ADJUSTMENT'].includes(kind)
 useEffect(() => {
  if (!usesStock) return
  let active = true
  inventoryService(lab).overview().then(value => { if (active) setStock(value) })
   .catch(reason => { if (active) setStockError(errorText(reason)) })
  return () => { active = false }
 }, [lab, usesStock])
 const edits = new Set(device.events.map(event => event.supersedesId))
 const adjustments = device.events.filter(event => event.kind === 'ADJUSTMENT' && (!edits.has(event.id) || record?.adjustmentId === event.id))
 return <Form save={async data => {
  const file = data.get('evidence')
  const fields = {
   kind, occurredAt: timestamp(data,'occurredAt'), responsible: value(data,'responsible'), procedure: value(data,'procedure'),
   notes: optional(data,'notes'), standards: readRows(data,'standards',materialColumns),
   supersedesId: original?.id, correctionReason: optional(data,'correctionReason'),
  }
  const fieldsByKind: Partial<Record<EventKind, object>> = {
   CALIBRATION: { certificate: optional(data,'certificate'), nextAt: timestamp(data,'nextAt'),
    calibrationType: optional(data,'calibrationType'), provider: optional(data,'provider'), uncertainty: optional(data,'uncertainty'),
    criterion: optional(data,'criterion'), outcome: optional(data,'outcome'), conformity: optional(data,'conformity') },
   ADJUSTMENT: { adjustment: value(data,'adjustment'), reason: optional(data,'reason'), before: optional(data,'before'),
    after: optional(data,'after'), followUp: optional(data,'followUp') },
   VERIFICATION: { result: value(data,'result'), adjustmentId: optional(data,'adjustmentId'), readings: readRows(data,'readings',readingColumns) },
   MAINTENANCE: { maintenanceType: value(data,'maintenanceType'), completedAt: timestamp(data,'completedAt'),
    nextAt: timestamp(data,'nextAt'), provider: optional(data,'provider'), parts: optional(data,'parts'),
    cost: decimalInput(data.get('cost')) || undefined, outcome: optional(data,'outcome') },
   DOCUMENT: { documentType: value(data,'documentType') },
   RELEASE: { reason: value(data,'reason') },
  }
  await preparationService.event(device.id, { ...fields, ...fieldsByKind[kind], requestId,
   stock: usesStock ? rows.map(id => ({ lotId: value(data,'stockLot'+id), quantity: decimalInput(data.get('stockQty'+id)) })) : undefined,
  }, lab, file instanceof File && file.size ? file : undefined)
  await saved()
 }}>
  <div className="collection-fields">
   <label className="field">Tipo de evento<select value={kind} disabled={fixedKind || Boolean(original)} onChange={event => setKind(event.target.value as EventKind)}>
    {Object.entries(eventNames).filter(([key]) => fixedKind ? key === kind : ['CALIBRATION','ADJUSTMENT','VERIFICATION','MAINTENANCE'].includes(key)).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
   </select></label>
   <Input name="occurredAt" label="Data e hora" type="datetime-local" step={1} initial={localInput(original?.occurredAt,true)} required/>
   <Input name="responsible" label="Responsável" initial={record?.responsible} required/>
   <Input name="procedure" label="Procedimento ou referência" initial={record?.procedure} required/>
   <Input name="notes" label="Observações" initial={record?.notes}/>
   <label className="field">Evidência em PDF<input name="evidence" required={kind === 'DOCUMENT'} type="file" accept="application/pdf,.pdf"/></label>
   {original && <Input name="correctionReason" label="Motivo da correção" required/>}
   {kind === 'CALIBRATION' && <>
    <label className="field">Tipo de calibração<select name="calibrationType" defaultValue={record?.calibrationType ?? ''}>
     <option value="">Selecione</option><option value="INTERNAL">Interna</option><option value="EXTERNAL">Externa</option>
    </select></label>
    <Input name="provider" label="Prestador de serviço" initial={record?.provider}/>
    <Input name="uncertainty" label="Incerteza de medição" initial={record?.uncertainty}/>
    <Input name="criterion" label="Critérios de aceitação" initial={record?.criterion}/>
    <Input name="outcome" label="Resultados" initial={record?.outcome}/>
    <label className="field">Conformidade<select name="conformity" defaultValue={record?.conformity ?? ''}>
     <option value="">Selecione</option><option value="APPROVED">Aprovado</option><option value="FAILED">Reprovado</option>
    </select></label>
    <Input name="certificate" label="Certificado ou referência" initial={record?.certificate}/>
    <Input name="nextAt" label="Próxima calibração" type="datetime-local" initial={record?.nextAt ? localInput(record.nextAt) : undefined}/>
   </>}
   {kind === 'ADJUSTMENT' && <>
    <Input name="adjustment" label="O que foi ajustado" initial={record?.adjustment} required/>
    <Input name="reason" label="Motivo" initial={record?.reason}/>
    <Input name="before" label="Condição anterior" initial={record?.before}/>
    <Input name="after" label="Resultado posterior" initial={record?.after}/>
    <Input name="followUp" label="Necessidade de calibração ou verificação" initial={record?.followUp}/>
   </>}
   {kind === 'MAINTENANCE' && <>
    <label className="field">Tipo<select name="maintenanceType" defaultValue={record?.maintenanceType ?? 'PREVENTIVE'}>
     <option value="PREVENTIVE">Preventiva</option><option value="CORRECTIVE">Corretiva</option>
    </select></label>
    <Input name="completedAt" type="datetime-local" step={1} label="Data e hora da conclusão" initial={record?.completedAt ? localInput(record.completedAt,true) : undefined}/>
    <Input name="nextAt" type="datetime-local" label="Data prevista da próxima manutenção" initial={record?.nextAt ? localInput(record.nextAt) : undefined}/>
    <p>Informe a conclusão quando o serviço terminar. A próxima data serve para o controle preventivo. O retorno ao uso depende da evidência e da liberação técnica.</p>
    <Input name="provider" label="Prestador de serviço" initial={record?.provider}/>
    <Input name="parts" label="Peças substituídas" initial={record?.parts}/>
    <Input name="cost" label="Custo" initial={record?.cost}/>
    <Input name="outcome" label="Avaliação para retorno à operação" initial={record?.outcome}/>
   </>}
   {kind === 'DOCUMENT' && <label className="field">Categoria do documento<select name="documentType">
    {Object.entries({MANUAL:'Manual',CERTIFICATE:'Certificado de calibração',INVOICE:'Nota fiscal',SOP:'POP',
     MAINTENANCE:'Certificado de manutenção',REPORT:'Relatório',OTHER:'Outro'}).map(([key,label])=><option key={key} value={key}>{label}</option>)}
   </select></label>}
   {kind === 'RELEASE' && <Input name="reason" label="Justificativa técnica" required/>}
   {kind === 'VERIFICATION' && <>
    <label className="field">Resultado<select name="result" defaultValue={record?.result ?? ''} required>
     <option value="">Selecione</option><option value="APPROVED">Aprovado</option><option value="FAILED">Reprovado</option>
    </select></label>
    <label className="field">Ajuste anterior<select name="adjustmentId" defaultValue={record?.adjustmentId ?? adjustmentId ?? ''}>
     <option value="">Sem vínculo</option>
     {adjustments.map(event => <option key={event.id} value={event.id}>{fieldDateTime(event.occurredAt)} · {event.record.adjustment}</option>)}
    </select></label>
   </>}
  </div>
  {['CALIBRATION','VERIFICATION','ADJUSTMENT'].includes(kind) && <Rows prefix="standards" legend="Padrões utilizados" columns={materialColumns} initial={record?.standards ?? []} limit={30}/>}
  {usesStock && <fieldset><legend>Padrões e insumos do estoque</legend>
   {stockError && <p role="alert">{stockError}</p>}
   {rows.map(id => <div className="collection-fields" key={id}>
    <label className="field">Lote<select name={'stockLot'+id} defaultValue="" required>
     <option value="">Selecione</option>
     {stock?.items.flatMap(item => item.lots.filter(lot => ['AVAILABLE','EXPIRING'].includes(lot.status)).map(lot =>
      <option key={lot.id} value={lot.id}>{item.name} · {lot.code} · {lot.balance} {item.unit} · validade {stockDate(lot.expiresOn)}</option>))}
    </select></label>
    <Input name={'stockQty'+id} label="Quantidade na unidade do lote" required/>
    <button className="button small" type="button" onClick={()=>setRows(rows.filter(row=>row!==id))}>Remover</button>
   </div>)}
   <button className="button" type="button" disabled={!stock || rows.length === 30} onClick={()=>{
    setRows([...rows,nextRow]); setNextRow(nextRow+1)
   }}>Adicionar lote do estoque</button>
  </fieldset>}
  {kind === 'VERIFICATION' && <Rows prefix="readings" legend="Leituras" columns={readingColumns} initial={record?.readings ?? []} limit={40}/>}
 </Form>
}

export function LotForm({ lot, lab, saved }: { lot?: PrepLot; lab?: string; saved: () => Promise<void> }) {
 return <Form save={async data => {
   await preparationService.saveLot({code:value(data,'code'),bottleType:value(data,'bottleType'),quantity:Number(value(data,'quantity')),
    preparedAt:timestamp(data,'preparedAt'),expiresAt:timestamp(data,'expiresAt'),available:data.has('available'),
    responsible:value(data,'responsible'),condition:optional(data,'condition'),inputs:readRows(data,'inputs',materialColumns)},lab,lot?.id)
   await saved()
  }}>
   <h3>{lot ? 'Editar lote de preparo' : 'Novo lote de preparo'}</h3>
   <div className="collection-fields">
    <Input name="code" label="Código do lote" initial={lot?.code} required/>
    <Input name="bottleType" label="Tipo de frasco" initial={lot?.bottleType} required/>
    <Input name="quantity" label="Quantidade preparada" type="number" min={1} initial={lot?.quantity} required/>
    <Input name="preparedAt" label="Data e hora do preparo" type="datetime-local" initial={localInput(lot?.preparedAt)} required/>
    <Input name="expiresAt" label="Validade" type="datetime-local" initial={lot?.expiresAt ? localInput(lot.expiresAt) : undefined}/>
    <Input name="responsible" label="Responsável" initial={lot?.record.responsible} required/>
    <Input name="condition" label="Condição de uso" initial={lot?.record.condition}/>
   </div>
   <label><input type="checkbox" name="available" defaultChecked={lot?.available ?? true}/> Disponível</label>
   <Rows prefix="inputs" legend="Insumos consumidos no preparo" columns={materialColumns} initial={lot?.record.inputs ?? []} limit={50}/>
  </Form>
}

function RulesForm({ initial, lab, saved }: { initial: Rule[]; lab?: string; saved: () => Promise<void> }) {
 const [rules,setRules] = useState<Rule[]>(initial.map(({ condition, action, deviceType, collectionType, intervalHours }) =>
  ({ condition,action,deviceType:deviceType || undefined,collectionType:collectionType || undefined,intervalHours:intervalHours || undefined })))
 const update = (index: number, fields: Partial<Rule>) => setRules(current => current.map((rule,position) => position === index ? { ...rule,...fields } : rule))
 return <Form save={async () => { await preparationService.saveRules(rules,lab); await saved() }}>
  {rules.map((rule,index) => <fieldset key={index} className="collection-fields">
   <label className="field">Condição<select value={rule.condition} onChange={event => update(index,{condition:event.target.value as Rule['condition'],deviceType:undefined,intervalHours:undefined})}>
    {Object.entries(conditions).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
   </select></label>
   <label className="field">Ação<select value={rule.action} onChange={event => update(index,{action:event.target.value as Rule['action']})}>
    <option value="WARN">Alertar</option><option value="BLOCK">Bloquear</option>
   </select></label>
   {!rule.condition.startsWith('LOT_') && <label className="field">Tipo de equipamento<input value={rule.deviceType ?? ''} maxLength={500}
    onChange={event => update(index,{deviceType:event.target.value || undefined})}/></label>}
   <label className="field">Procedimento ou tipo de coleta<input value={rule.collectionType ?? ''} maxLength={500}
    onChange={event => update(index,{collectionType:event.target.value || undefined})}/></label>
   {['CALIBRATION_EXPIRED','VERIFICATION_EXPIRED','POST_ADJUSTMENT'].includes(rule.condition) &&
    <label className="field">Intervalo em horas<input type="number" min={1} max={87600} value={rule.intervalHours ?? ''}
     required={rule.condition === 'VERIFICATION_EXPIRED'} onChange={event => update(index,{intervalHours:Number(event.target.value) || undefined})}/></label>}
   <button type="button" className="button small" onClick={() => setRules(rules.filter((_,position) => position !== index))}>Remover regra</button>
  </fieldset>)}
  <button type="button" className="button" disabled={rules.length>=100} onClick={() => setRules([...rules,{condition:'VERIFICATION_MISSING',action:'WARN'}])}>Adicionar regra</button>
 </Form>
}

export type PreparationEditor = { kind:'device'; device?:Device } | { kind:'lot'; lot?:PrepLot } | { kind:'event'; device:Device; original?:DeviceEvent; eventKind?:EventKind; adjustmentId?:string } | { kind:'rules' }
export function PreparationCatalog({ lab, canConfigure, onClose, inline, initialEditor, equipmentOnly }: {
 lab?: string; canConfigure: boolean; inline?: boolean; initialEditor?: PreparationEditor
} & ({ equipmentOnly: true; onClose?: never } | { equipmentOnly?: false; onClose: () => void })) {
 const { user } = useAuth()
 const [catalog,setCatalog] = useState<Awaited<ReturnType<typeof preparationService.catalog>>>()
 const [editor,setEditor] = useState<PreparationEditor | undefined>(initialEditor)
 const [error,setError] = useState('')
 const load = useCallback(async () => setCatalog(await preparationService.catalog(lab)),[lab])
 useEffect(() => { load().catch(reason => setError(errorText(reason))) },[load])
 const saved = async () => { await load(); setEditor(undefined) }
 const device = editor?.kind === 'device' ? editor.device : undefined
 const lot = editor?.kind === 'lot' ? editor.lot : undefined
 const content = <>
  {error && <p role="alert" className="error">{error}</p>}
  {!catalog && !error && <p role="status">Carregando cadastro…</p>}
  {editor && <button className="button small" onClick={() => setEditor(undefined)}>Voltar ao cadastro</button>}
  {editor?.kind === 'device' && <Form save={async data => {
   await preparationService.saveDevice({code:value(data,'code'),name:value(data,'name'),type:value(data,'type'),serial:optional(data,'serial'),active:data.has('active')},lab,device?.id)
   await saved()
  }}>
   <h3>{device ? 'Editar equipamento' : 'Novo equipamento'}</h3>
   <div className="collection-fields">
    <Input name="code" label="Código interno" initial={device?.code} required/>
    <Input name="name" label="Nome" initial={device?.name} required/>
    <Input name="type" label="Tipo" initial={device?.type} required/>
    <Input name="serial" label="Número de série" initial={device?.serial}/>
   </div>
   <label><input type="checkbox" name="active" defaultChecked={device?.active ?? true}/> Ativo</label>
  </Form>}
  {editor?.kind === 'event' && <><h3>{editor.original ? 'Corrigir evento' : 'Registrar evento'} · {editor.device.code}</h3>
   <EventForm device={editor.device} original={editor.original} lab={lab} initialKind={editor.eventKind} adjustmentId={editor.adjustmentId} stockEnabled={catalog?.stockEnabled} saved={saved}/></>}
  {editor?.kind === 'lot' && catalog && (catalog.stockEnabled
   ? <StockPreparationForm key={lot?.id} lot={lot} lab={lab} saved={saved}/>
   : <LotForm lot={lot} lab={lab} saved={saved}/>)}
  {editor?.kind === 'rules' && catalog && <RulesForm initial={catalog.rules} lab={lab} saved={saved}/>}
  {!editor && catalog && <>
   <div className="collection-actions">
    {user?.role==='ADMIN'&&<button className="button" onClick={() => setEditor({kind:'device'})}>Novo equipamento</button>}
    {!equipmentOnly && <button className="button" onClick={() => setEditor({kind:'lot'})}>Novo lote de preparo</button>}
    {canConfigure && <button className="button" onClick={() => setEditor({kind:'rules'})}>Configurar regras de despacho</button>}
   </div>
   <h3>Equipamentos</h3>
   {!catalog.devices.length && <p>Nenhum equipamento cadastrado.</p>}
   {catalog.devices.map(device => <details className="preparation-record" key={device.id}>
    <summary>{device.code} · {device.name} · {device.type} · {device.active ? 'Ativo' : 'Inativo'}</summary>
    {device.serial && <p>Nº de série {device.serial}</p>}
    <div className="collection-actions">
     {user?.role==='ADMIN'&&<button className="button small" onClick={() => setEditor({kind:'device',device})}>Editar equipamento</button>}
     <button className="button small" onClick={() => setEditor({kind:'event',device})}>Registrar evento</button>
    </div>
    {device.events.map(event => {
     const corrected = device.events.some(row => row.supersedesId === event.id)
     return <details key={event.id} id={'evento-'+event.id} className="preparation-record">
      <summary>{eventNames[event.kind]} · {fieldDateTime(event.occurredAt)}{corrected && ' · Corrigido'}</summary>
      <EventDetails event={event} lab={lab}/>
      {!corrected && ['CALIBRATION','VERIFICATION','ADJUSTMENT','MAINTENANCE'].includes(event.kind) && <button className="button small" onClick={() => setEditor({kind:'event',device,original:event})}>Corrigir evento</button>}
     </details>
    })}
   </details>)}
   {!equipmentOnly && <>
   <h3>Lotes de preparo</h3>
   {!catalog.lots.length && <p>Nenhum lote cadastrado.</p>}
   {catalog.lots.map(lot => <details className="preparation-record" key={lot.id}>
    <summary>{lot.code} · {lot.bottleType}</summary>
    <LotDetails lot={lot}/>
    {(lot.stage === 'DRAFT' && catalog.stockEnabled || !catalog.stockEnabled && (!lot.stage || lot.stage === 'LEGACY')) &&
     <button className="button small" onClick={() => setEditor({kind:'lot',lot})}>Editar lote</button>}
    {canConfigure && catalog.stockEnabled && <ReversePreparation lot={lot} lab={lab} saved={saved}/>}
   </details>)}
   </>}
  </>}
 </>
 if (equipmentOnly) return <Panel title="Cadastro de equipamentos">{content}</Panel>
 return inline ? <section>
  <button className="button" type="button" autoFocus onClick={onClose}>Voltar ao despacho</button>
  {content}
 </section> : <Modal title="Equipamentos, calibração e preparo de frascos" onClose={onClose}>{content}</Modal>
}
