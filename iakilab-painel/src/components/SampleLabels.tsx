import { formatBottleNumber } from '../services/collection-routes'
import { useEffect, useState, type FormEvent } from 'react'
import { Printer } from 'lucide-react'
import { Modal } from './common'
import { ApiError } from '../services/api'
import { samplesService, type BottleReference, type BottleLabel, type LabelDetails, type SampleLabel } from '../services/resources'
import './sample-labels.css'

export type PrintableLabel = LabelDetails & Pick<SampleLabel,'id'|'identification'|'origin'|'serviceOrderNumber'> &
 Partial<Pick<BottleLabel,'bottleNumber'|'code'|'qr'|'purpose'|'preservation'>> & { bottleRef?:BottleReference }

export function printLabels(selector:string) {
 return Promise.all([...document.querySelectorAll<HTMLImageElement>(selector+' img')].map(image=>image.decode()))
  .then(()=>window.print())
}

export function useBottleLabels(labels:PrintableLabel[]|undefined,laboratoryId?:string,refresh=0) {
 const key=JSON.stringify(labels?.flatMap(label=>label.bottleRef?[label.bottleRef]:[])??[])
 const [loaded,setLoaded]=useState<{key:string;result?:BottleLabel[];error?:string}>()
 const requestKey=JSON.stringify([key,laboratoryId,refresh])
 useEffect(()=>{
  const refs=JSON.parse(key) as BottleReference[]
  if(!refs.length)return
  let active=true
  samplesService.bottleLabels(refs,laboratoryId)
   .then(result=>{if(active)setLoaded({key:requestKey,result})})
   .catch(()=>{if(active)setLoaded({key:requestKey,error:'Um ou mais frascos estão indisponíveis. Atualize a seleção antes de imprimir.'})})
  return()=>{active=false}
 },[key,laboratoryId,requestKey])
 if(key==='[]')return { ready:labels!==undefined, labels }
 const response=loaded?.key===requestKey?loaded:undefined
 const byId=new Map(response?.result?.map(row=>[row.id,row]))
 return {ready:!!response?.result,error:response?.error,
  labels:response?.result&&labels?.map(label=>label.bottleRef?byId.get(label.id)??label:label)}
}

export function SampleLabels({ ids, laboratoryId, onClose }: {
 ids: string[]
 laboratoryId?: string
 onClose: () => void
}) {
 const [labels,setLabels]=useState<PrintableLabel[]>()
 const [error,setError]=useState('')
 useEffect(()=>{
  let active=true
  samplesService.labels(ids,laboratoryId).then(rows=>{
   if(active)setLabels(rows.flatMap<PrintableLabel>(label=>{
    if(label.containers?.length)return label.containers
    const base={...label,...label.details}
    return label.bottles?.length?label.bottles.map(({number,location})=>({...base,id:label.id+':'+number,bottleNumber:number,location})):[base]
   }))
  }).catch(error=>{
   if(active)setError(error instanceof ApiError&&error.status===404?'Uma ou mais amostras da seleção estão indisponíveis.':
    'Não foi possível preparar as etiquetas. Feche a janela e tente novamente.')
  })
  return()=>{active=false}
 },[ids,laboratoryId])
 return <LabelPrint title="Etiquetas das amostras" labels={labels} error={error} laboratoryId={laboratoryId} onClose={onClose}/>
}

export function LabelPrint({title,labels,error,laboratoryId,onClose}:{
 title:string;labels?:PrintableLabel[];error?:string;laboratoryId?:string;onClose:()=>void
}) {
 const [excluded,setExcluded]=useState<string[]>([])
 const [edits,setEdits]=useState<Record<string,BottleLabel>>({})
 const [printError,setPrintError]=useState('')
 const [printing,setPrinting]=useState(false)
 const batch=useBottleLabels(labels,laboratoryId)
 const available=batch.labels?.map(label=>edits[label.id]??label)
 const selected=available?.filter(label=>!excluded.includes(label.id))??[]
 return <Modal title={title} onClose={onClose}>
  {(error||batch.error||printError)&&<p role="alert" className="error">{error||batch.error||printError}</p>}
  {!available&&!error&&!batch.error&&<p role="status">Carregando etiquetas…</p>}
  {available&&<>
   <p role="status">{selected.length} {selected.length===1?'etiqueta selecionada':'etiquetas selecionadas'} · 90 × 60 mm</p>
   <div className="label-selection">
    {available.map(label=><div key={label.id}>
     <label><input type="checkbox" checked={!excluded.includes(label.id)} onChange={event=>{
      setPrintError('')
      setExcluded(current=>event.target.checked?current.filter(id=>id!==label.id):[...current,label.id])
     }}/> {label.identification}{label.bottleNumber!==undefined?' · Frasco '+formatBottleNumber(label.bottleNumber):''}
      {label.code?' · '+label.code:''}{label.purpose?' · '+label.purpose:''}</label>
     {label.bottleNumber!==undefined&&!label.code&&<small className="cell-sub">Registro anterior identificado pelo código da amostra.</small>}
     {label.code&&<BottleMetadata label={label} laboratoryId={laboratoryId} onSaved={value=>setEdits(current=>({...current,[value.id]:value}))}/>}
    </div>)}
   </div>
   <SampleLabelCards labels={selected}/>
   <div className="modal-actions">
    <button className="button primary" disabled={!!error||!!batch.error||!selected.length||printing} onClick={async()=>{
     setPrinting(true);setPrintError('')
     try{await printLabels('.sample-label-grid')}catch{setPrintError('Não foi possível carregar todos os códigos QR para impressão.')}
     finally{setPrinting(false)}
    }}><Printer size={16}/>{selected.length===1?'Imprimir etiqueta':'Imprimir etiquetas'}</button>
   </div>
  </>}
 </Modal>
}

function BottleMetadata({label,laboratoryId,onSaved}:{label:PrintableLabel;laboratoryId?:string;onSaved:(value:BottleLabel)=>void}) {
 const [error,setError]=useState('')
 const [pending,setPending]=useState(false)
 const [saved,setSaved]=useState(false)
 async function save(event:FormEvent<HTMLFormElement>) {
  event.preventDefault()
  if(!label.code||pending)return
  const form=new FormData(event.currentTarget)
  setPending(true);setError('');setSaved(false)
  try {
   onSaved(await samplesService.updateBottleLabel(label.code,{
    purpose:String(form.get('purpose')??'').trim()||null,
    preservation:String(form.get('preservation')??'').trim()||null,
   },laboratoryId))
   setSaved(true)
  }catch{setError('Não foi possível atualizar os dados deste frasco.')}
  finally{setPending(false)}
 }
 return <details><summary>Finalidade e preservação</summary>
  <form className="form-grid" onSubmit={save}>
   <label className="field">Finalidade<input name="purpose" maxLength={60} defaultValue={label.purpose??''}/></label>
   <label className="field">Preservação<input name="preservation" maxLength={80} defaultValue={label.preservation??''}/></label>
   <button className="button small" disabled={pending}>Salvar dados do frasco</button>
   {error&&<p role="alert">{error}</p>}{saved&&<p role="status">Dados do frasco atualizados.</p>}
  </form>
 </details>
}

const collectDate=new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'short'})
const collectTime=new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',timeStyle:'short'})

function shortName(value:string) {
 return value.trim().split(/\s+/).filter(Boolean).map(part=>part[0]).slice(0,4).join('').toUpperCase()
}

export function SampleLabelCards({labels,className='sample-label-grid'}:{labels:PrintableLabel[];className?:string}) {
 return <div className={className}>
  {labels.map(label=>{
   const when=label.collectedAt?new Date(label.collectedAt):null
   const point=[label.pointCode&&'Ponto '+label.pointCode,label.location||label.locality].filter(Boolean).join(' · ')
   const site=[label.property,label.plot,label.depth&&'Prof. '+label.depth].filter(Boolean).join(' · ')
   return <article className="sample-label" key={label.id}>
    <div className="sample-label-header">
     <strong>{label.laboratory}</strong><strong>{label.type}</strong>
    </div>
    <div className="sample-label-identifiers">
     <div><small>Amostra</small><strong>{label.identification}</strong>
      {label.serviceOrderNumber&&<p>OS {label.serviceOrderNumber}</p>}</div>
     {label.bottleNumber!==undefined&&<div><small>Frasco</small><strong>{formatBottleNumber(label.bottleNumber)}</strong>
      {label.purpose&&<p>{label.purpose}</p>}</div>}
    </div>
    {point&&<p className="sample-label-location" title={point}>{point}</p>}
    {site&&<p className="sample-label-location" title={site}>{site}</p>}
    {(label.origin||when)&&<p>{[label.origin,when&&'Coleta '+collectDate.format(when)+' às '+collectTime.format(when)].filter(Boolean).join(' · ')}</p>}
    {label.collector&&<p>Coletor: {shortName(label.collector)}</p>}
    {label.preservation&&<p>Preservação: {label.preservation}</p>}
    {label.qr&&label.code&&<div className="sample-label-code">
     <img src={label.qr} alt={'QR para recepção '+label.code}/><strong>ID: {label.code}</strong>
    </div>}
   </article>
  })}
 </div>
}
