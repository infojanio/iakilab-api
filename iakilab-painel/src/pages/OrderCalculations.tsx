import { useEffect, useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Link, useOutletContext, useParams } from 'react-router-dom'
import { Heading, Panel, usePaths } from '../components/common'
import { OrderReportSamples } from '../components/OrderReportSamples'
import { PigmentAnalysis } from '../components/PigmentAnalysis'
import { SoilAnalysis } from '../components/SoilAnalysis'
import { useAuth } from '../context/AuthContext'
import { orderSampleKind, orderSampleRestriction } from '../services/order-report-draft'
import { ordersService, type ServiceOrderDetail } from '../services/service-orders'
import type { AnalysisAccess } from './AnalysisWorklists'

export default function OrderCalculations() {
 const { id } = useParams()
 const { user } = useAuth()
 return id && <CalculationWorkspace key={JSON.stringify([id,user?.laboratoryId])} id={id} lab={user?.laboratoryId}/>
}

function CalculationWorkspace({ id, lab }: { id: string; lab?: string }) {
 const { base } = usePaths()
 const access = useOutletContext<AnalysisAccess>()
 const [order, setOrder] = useState<ServiceOrderDetail>()
 const [retry, setRetry] = useState(0)
 const [error, setError] = useState('')
 const [editor, setEditor] = useState<string>()
 const [batch, setBatch] = useState(false)
 const [selection, setSelection] = useState<'calculation' | 'bench'>()
 const refresh = () => setRetry(current => current + 1)
 useEffect(() => {
  let active = true
  setError('')
  ordersService.detail(id, lab).then(value => { if (active) setOrder(value) })
   .catch(error => { if (active) setError(error instanceof Error ? error.message : 'Falha ao consultar a OS.') })
  return () => { active = false }
 }, [id, lab, retry])

 const back = base + '/service-orders/' + id + '#proxima-acao'
 const linked = new Set(order?.reports.flatMap(report => report.sampleIds ?? []))
 const samples = order?.samples.filter(sample => !linked.has(sample.id) && !orderSampleRestriction(sample)) ?? []
 const approved = samples.filter(sample => sample.approvedCalculation)
 const selected = samples.find(sample => sample.id === editor)
 const waterIds = samples.filter(sample => orderSampleKind(sample.type) === 'WATER').map(sample => sample.id)
 const [batchSelection, setBatchSelection] = useState<string[]>([])
 const samplePath = (sampleId: string) => base + '/pigment-analysis/' + sampleId
 const canEdit = (type: string) => {
  const kind = orderSampleKind(type)
  return kind === 'SOIL' ? access?.values?.soil : access?.values?.pigments
 }
 const closed = Boolean(order?.operationalClosedAt)
 return <>
  <Link className="button order-back-button" to={back}><ArrowLeft size={17} aria-hidden="true"/>Voltar à ordem de serviço</Link>
  <Heading title={order ? 'Cálculos da OS ' + order.number : 'Cálculos da OS'}
   description="Registre as leituras, confira os cálculos e use as fichas aprovadas no laudo."/>
  {(error || access?.error) && <p role="alert" className="error">{error || access?.error}{' '}
   <button className="button small" onClick={refresh}>Tentar novamente</button></p>}
  {!order&&!error&&<p role="status">Carregando as amostras da OS…</p>}
  {order&&!closed&&<p>Encerre o recebimento da OS para preparar o laudo com os cálculos dessa etapa.</p>}
  {order&&closed&&<>
   <Panel title="Amostras disponíveis para laudo" action={<button className="button" onClick={refresh}>Atualizar fichas aprovadas</button>}>
    {!samples.length?<p>Nenhuma amostra elegível para um novo laudo nesta OS.</p>:<div className="table-wrap"><table>
     <thead><tr><th>Amostra</th><th>Rotina de cálculo</th><th>Ficha para o laudo</th><th>Ação</th></tr></thead>
     <tbody>{samples.map(sample=>{
      const calculation = sample.approvedCalculation
      const soil = orderSampleKind(sample.type) === 'SOIL'
      return <tr key={sample.id}>
       <th scope="row">{sample.identification}<small className="cell-sub">{sample.collectionOrigin?.location||sample.collectionPoint||sample.origin}</small></th>
       <td>{soil?'Química do solo':'Clorofila a e feofitina a'}</td>
       <td>{calculation?<>
        Ficha aprovada · v{calculation.version}
        <details><summary>Ver resultados</summary>
         <ul>{calculation.rows.map(row=><li key={row.id}>{row.parameter} · {row.result} {row.unit}</li>)}</ul>
        </details>
       </>:canEdit(sample.type)?'Aguardando ficha aprovada e apta':'Rotina indisponível para lançamento'}</td>
       <td>{canEdit(sample.type)&&<button className="button small" aria-pressed={editor===sample.id}
        onClick={()=>{setBatch(false);setEditor(sample.id)}}>Abrir cálculos</button>}</td>
      </tr>
     })}</tbody>
    </table></div>}
    {!access?.values&&!access?.error&&<p role="status">Consultando as rotinas habilitadas…</p>}
    <div className="order-row-actions">
     {access?.values?.pigments&&waterIds.length>1&&<button className="button" onClick={()=>{
      setEditor(undefined);setBatchSelection(waterIds);setBatch(true)
     }}>Lançar clorofila e feofitina em lote</button>}
     <button className="button primary" disabled={!approved.length} onClick={()=>setSelection('calculation')}>Usar cálculos aprovados no laudo</button>
     <button className="button" disabled={!samples.length} onClick={()=>setSelection('bench')}>Continuar com resultados de bancada</button>
    </div>
   </Panel>
   {batch&&<PigmentAnalysis orderId={order.id} sampleIds={batchSelection} laboratoryId={lab} samplePath={samplePath}/>}
   {selected&&canEdit(selected.type)&&<section aria-label={'Cálculos da amostra '+selected.identification}>
    <h2>Amostra {selected.identification}</h2>
    {orderSampleKind(selected.type)==='SOIL'?<>
     <p>A planilha indica mg/cm³ para as entradas. Informe os valores na unidade conferida pelo laboratório. SB e CTC são expressas em cmolc/dm³. As saturações são expressas em porcentagem.</p>
     <SoilAnalysis key={selected.id} sampleId={selected.id} laboratoryId={lab} onApproved={refresh}/>
    </>:<>
     <p>A regra de diluição automática da planilha serve de referência. Registre as leituras e o fator da diluição efetivamente executada quando aplicável.</p>
     <PigmentAnalysis key={selected.id} laboratoryId={lab} sample={selected} onApproved={refresh}/>
    </>}
   </section>}
   {selection&&<OrderReportSamples order={order} base={base} useCalculations={selection==='calculation'}
    initialSampleId={selection==='calculation'&&approved.length===1?approved[0].id:undefined} onClose={()=>setSelection(undefined)}/>}
  </>}
 </>
}
