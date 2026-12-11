import { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { ordersService, type OfficialOrderVersion } from '../services/service-orders'
import { DocumentArchiveStatus } from './DocumentArchiveStatus'
import { Modal, Panel } from './common'

export function OfficialOrderPdfs({id,number,lab}:{id:string;number:string;lab?:string}) {
 const {user}=useAuth()
 const [versions,setVersions]=useState<OfficialOrderVersion[]>()
 const [error,setError]=useState('')
 const [confirm,setConfirm]=useState(false)
 const [busy,setBusy]=useState(false)
 const [reload,setReload]=useState(0)
 const latest=versions?.[0]?.version??0
 const message=(error:unknown)=>error instanceof Error?error.message:'Não foi possível acessar a via oficial.'
 useEffect(()=>{
  let active=true
  ordersService.officialVersions(id,lab).then(data=>{
   if(active){setVersions(data);setError('')}
  }).catch(error=>{if(active)setError(message(error))})
  return ()=>{active=false}
 },[id,lab,reload])

 async function publish() {
  setBusy(true);setError('')
  try {
   await ordersService.publishOfficial(id,latest,lab)
   setConfirm(false)
   setReload(value=>value+1)
  } catch(error) {
   setError(message(error))
   setConfirm(false)
  } finally {setBusy(false)}
 }

 async function download(version:number,print=false) {
  const tab=print?window.open('','_blank'):null
  if(tab)tab.opener=null
  setBusy(true);setError('')
  try {
   const bytes=await ordersService.downloadOfficial(id,version,lab)
   const url=URL.createObjectURL(bytes)
   if(tab&&!tab.closed)tab.location.replace(url)
   else {
    const link=document.createElement('a')
    link.href=url
    link.download='OS-'+number.replace(/[^a-zA-Z0-9_-]/g,'-')+'-v'+version+'.pdf'
    link.click()
   }
   window.setTimeout(()=>URL.revokeObjectURL(url),60_000)
  } catch(error) {tab?.close();setError(message(error))}
  finally {setBusy(false)}
 }

 return <Panel title="Via oficial da OS" action={<div className="order-row-actions">
  {versions&&user?.role==='ADMIN'&&<button className="button primary" disabled={busy} onClick={()=>setConfirm(true)}>
   {latest?'Gerar nova versão':'Gerar via oficial da OS'}
  </button>}
  <button className="button" disabled={busy} onClick={()=>setReload(value=>value+1)}>Atualizar situação</button>
 </div>}>
  {error&&<p className="error" role="alert">{error}</p>}
  {!versions&&!error&&<p role="status">Consultando vias oficiais…</p>}
  {versions?.length===0&&<p>Nenhuma via oficial gerada.</p>}
  {!!versions?.length&&<ul className="order-linked-routes">{versions.map(row=><li key={row.version}>
   <div><strong>Versão {row.version}</strong> · {new Date(row.createdAt).toLocaleString('pt-BR')}</div>
   <div className="order-row-actions"><DocumentArchiveStatus archive={row.archive}/></div>
   <div className="order-row-actions">
    <button className="button" disabled={busy} onClick={()=>void download(row.version,true)}>Abrir para reimprimir</button>
    <button className="button" disabled={busy} onClick={()=>void download(row.version)}>Baixar PDF</button>
   </div>
  </li>)}</ul>}
  {confirm&&<Modal title={latest?'Gerar nova versão da via oficial?':'Gerar via oficial da OS?'} onClose={()=>{if(!busy)setConfirm(false)}}>
   <p>{latest?'Uma nova versão será registrada. As vias anteriores continuarão disponíveis.':'O PDF será registrado como versão 1 da via oficial.'}</p>
   <div className="modal-actions">
    <button className="button" disabled={busy} onClick={()=>setConfirm(false)}>Cancelar</button>
    <button className="button primary" disabled={busy} onClick={()=>void publish()}>Confirmar geração</button>
   </div>
  </Modal>}
 </Panel>
}
