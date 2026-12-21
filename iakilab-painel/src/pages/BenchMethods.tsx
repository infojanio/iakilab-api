import {isTrainingPackage} from '../services/analysis-setup'
import { useEffect, useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { Heading, Panel, usePaths } from '../components/common'
import { MethodCatalog } from '../components/MethodCatalog'
import { useAuth } from '../context/AuthContext'
import { ApiError } from '../services/api'
import { benchMatrix, benchMatrixLabels, benchService, type BenchView } from '../services/bench'
import { orderSampleKind } from '../services/order-report-draft'

const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i

export default function BenchMethods() {
 const {user}=useAuth()
 const [params,setParams]=useSearchParams()
 const matrix=params.get('matriz')==='SOIL'?'SOIL':'WATER'
 const requestedOrder=params.get('os')??''
 const lab=user?.laboratoryId
 const orderId=uuid.test(requestedOrder)&&params.get('laboratorio')===lab?requestedOrder:undefined
 return <CatalogWorkspace key={JSON.stringify([lab,orderId])} lab={lab} orderId={orderId}
  laboratoryName={user?.laboratoryName} sampleId={params.get('amostra')}
  matrix={matrix} originMatrix={params.get('origem')==='SOIL'?'SOIL':'WATER'}
  selectMatrix={value=>setParams(previous=>{
   const next=new URLSearchParams(previous)
   next.set('matriz',value)
   return next
  },{replace:true})}/>
}

function CatalogWorkspace({lab,orderId,laboratoryName,sampleId,matrix,originMatrix,selectMatrix}:{
 lab?:string;orderId?:string;laboratoryName?:string;sampleId:string|null
 matrix:keyof typeof benchMatrixLabels;originMatrix:keyof typeof benchMatrixLabels
 selectMatrix:(matrix:keyof typeof benchMatrixLabels)=>void
}) {
 const {base}=usePaths()
 const [view,setView]=useState<BenchView>()
 const [error,setError]=useState('')
 const [retry,setRetry]=useState(0)
 const [busy,setBusy]=useState(false)

 useEffect(()=>{
  let active=true
  const api=benchService(lab)
  api.get(orderId).catch(error=>{
   if(orderId&&error instanceof ApiError&&error.status===404)return api.get()
   throw error
  }).then(value=>{if(active)setView(value)})
    .catch(error=>{if(active)setError(error instanceof Error?error.message:'Falha ao carregar os métodos.')})
  return ()=>{active=false}
 },[lab,orderId,retry])

 async function send(body:object,refresh=true) {
  setBusy(true);setError('')
  try {
   const api=benchService(lab)
   const result=await api.send(body)
   if(!refresh)return result
   const next=await api.get(view?.order?.id)
   setView(next)
   return next.methods.find(method=>result&&typeof result==='object'&&'id' in result&&method.id===result.id)??result
  } catch(error) {
   setError(error instanceof Error?error.message:'Falha ao atualizar o catálogo.')
  } finally {
   setBusy(false)
  }
 }

 const origin=view?.order?.samples.find(sample=>sample.id===sampleId&&orderSampleKind(sample.type)===originMatrix)
 const returnQuery=new URLSearchParams({matriz:originMatrix,etapa:'planejar',...(origin&&{amostra:origin.id})})
 return <>
  <Heading title="Configuração de análises, parâmetros e métodos" description={laboratoryName||'Laboratório ativo'} action={view?.order&&
   <Link className="button" to={base+'/service-orders/'+view.order.id+'/calculations?'+returnQuery}>
    <ArrowLeft size={17} aria-hidden="true"/>Voltar à bancada
   </Link>}/>
  <nav className="bench-matrix-nav" aria-label="Matriz do catálogo">
   {(['WATER','SOIL'] as const).map(kind=><button key={kind} type="button" disabled={busy}
    className={kind===matrix?'button primary':'button'} aria-pressed={kind===matrix}
    onClick={()=>{if(kind!==matrix){if(view)setError('');selectMatrix(kind)}}}>{benchMatrixLabels[kind]}</button>)}
  </nav>
  {!view&&(error?<p className="error" role="alert">{error}{' '}
   <button className="button small" onClick={()=>{setError('');setRetry(value=>value+1)}}>Tentar novamente</button>
  </p>:<p role="status">Carregando métodos…</p>)}
  {view&&<Panel title={benchMatrixLabels[matrix]}>
   {view.order&&<p className="bench-catalog-origin">OS {view.order.number}{origin&&<> · Amostra <strong>{origin.identification}</strong></>}</p>}
   {!view.canManage&&<p>O administrador do laboratório configura e aprova as versões.</p>}
   <MethodCatalog lab={lab} key={matrix} matrix={matrix} packages={view.packages.filter(p=>p.definition.matrix===matrix&&!isTrainingPackage(p))} methods={view.methods.filter(method=>benchMatrix(method.definition)===matrix)}
    templates={view.templates.filter(template=>benchMatrix(template.definition)===matrix&&template.definition.name!=='Leitura direta')}
    samples={view.order?.samples??[]} canManage={view.canManage} busy={busy} error={error}
    clearError={()=>setError('')} send={send}/>
  </Panel>}
 </>
}
