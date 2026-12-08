import type { ReactNode } from 'react'
import { date } from '../data/demo'
import { formatBottleNumber, outcomeLabels, type Route, type Stop } from '../services/collection-routes'
import { sampleOriginLabels, type ServiceOrderDetail } from '../services/service-orders'
import { inspectionLabels } from './SampleInspection'

const localDateTime = new Intl.DateTimeFormat('pt-BR', {
 timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short',
})
const timestamp = (value?: string | null) => value ? localDateTime.format(new Date(value)) : '—'
const display = (values: (string | null | undefined)[]) => values.filter(Boolean).join(' · ')

export function serviceOrderLogo(order: ServiceOrderDetail) {
 const lab = order.laboratory
 if (lab?.avatarUrl) return lab.avatarUrl
 const id = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '')
 if (lab && [lab.slug, lab.name].some(value => id(value) === 'labmoura')) return '/brands/labmoura.jpeg'
}

export function orderStops(route: Route, orderId: string) {
 return route.stops.filter(stop => stop.serviceOrderId === orderId ||
  stop.plannedBottles.some(bottle => bottle.sample.serviceOrderId === orderId && bottle.sample.active !== false))
}

function Fields({ title, rows }: { title: string; rows: [string, ReactNode][] }) {
 return <table className="order-document-fields">
  <colgroup><col className="order-document-label"/><col/></colgroup>
  <thead><tr><th colSpan={2}>{title}</th></tr></thead>
  <tbody>{rows.map(([label, value]) => <tr key={label}><th scope="row">{label}</th><td>{value || '—'}</td></tr>)}</tbody>
 </table>
}

function pointSamples(stop: Stop, orderId: string) {
 const grouped = new Map<string, string[]>()
 for (const bottle of stop.plannedBottles) {
  if (bottle.sample.serviceOrderId !== orderId || bottle.sample.active === false) continue
  const code = bottle.sample.identification
  grouped.set(code, [...(grouped.get(code) ?? []), formatBottleNumber(bottle.number)])
 }
 return grouped.size ? [...grouped].map(([code, numbers]) =>
  <div key={code}><strong>{code}</strong> · {numbers.join(', ')}</div>)
  : stop.serviceOrderId === orderId && !stop.plannedBottles.length && stop.sampleCode
   ? <div><strong>{stop.sampleCode}</strong>{stop.bottles > 0 && ' · ' + stop.bottles + ' frasco(s)'}</div>
   : '—'
}

export function ServiceOrderDocument({ order, routes, logo, onLogoReady }: {
 order: ServiceOrderDetail; routes: Route[]; logo?: string; onLogoReady: () => void
}) {
 const laboratory = order.laboratory
 const samples = order.samples.filter(sample => sample.active !== false)
 return <article className="order-print-document" aria-label={'Ordem de serviço ' + order.number}>
  <header className="order-document-header">
   <div className="order-document-brand">
    {logo && <img src={logo} alt={'Logomarca de ' + (laboratory?.name || 'laboratório')} onLoad={onLogoReady}
     onError={event => { event.currentTarget.hidden = true; onLogoReady() }}/>}
    <div>
     <strong>{laboratory?.name || 'Laboratório'}</strong>
     {display([laboratory?.street, laboratory?.city, laboratory?.postalCode]) &&
      <p>{display([laboratory?.street, laboratory?.city, laboratory?.postalCode])}</p>}
     {display([laboratory?.document, laboratory?.phone]) &&
      <p>{display([laboratory?.document && 'CNPJ ' + laboratory.document, laboratory?.phone])}</p>}
    </div>
   </div>
   <div className="order-document-number"><h2>Ordem de serviço</h2><b>{order.number}</b></div>
  </header>
  <Fields title="Dados do atendimento" rows={[
   ['Serviço solicitado', order.requestedService], ['Origem das amostras', order.sampleOrigin && sampleOriginLabels[order.sampleOrigin]],
   ['Abertura', timestamp(order.createdAt)], ['Prazo de entrega', order.deliveryDueDate ? date(order.deliveryDueDate) : 'Sem prazo informado'],
   ['Situação', order.nextStep === 'COMPLETED' ? 'Encerrada' : 'Em andamento'],
   ...(order.operationalClosedAt ? [['Encerramento', timestamp(order.operationalClosedAt)] as [string, ReactNode]] : []),
  ]}/>
  <Fields title={order.client ? 'Identificação do cliente' : 'Identificação do solicitante'} rows={order.client ? [
   ['Nome / razão social', order.client.name], ['CPF / CNPJ', order.client.document],
   ['Contato', display([order.client.phone, order.client.email])], ['Endereço', order.client.address],
   ...(order.internalUnit ? [['Unidade interna', order.internalUnit] as [string, ReactNode]] : []),
  ] : [['Unidade interna', order.internalUnit]]}/>
  <table className="order-document-samples">
   <thead><tr><th colSpan={4}>Amostras da OS ({samples.length})</th></tr>
    <tr>{['Identificação', 'Matriz e origem', 'Coleta / recebimento', 'Análises solicitadas'].map(label =>
     <th key={label} scope="col">{label}</th>)}</tr></thead>
   <tbody>{samples.length ? samples.map(sample => <tr key={sample.id}>
    <th scope="row">{sample.identification}{sample.externalIdentification && <small>Ref. externa {sample.externalIdentification}</small>}</th>
    <td>{sample.type || '—'}<small>{display([sample.collectionOrigin?.location || sample.collectionPoint || sample.origin,
     sample.collectionOrigin?.locality])}</small></td>
    <td>{timestamp(sample.collectedAt)}{sample.receivedAt && <small>Recebida em {timestamp(sample.receivedAt)}</small>}
     {sample.inspectionDecision && <small>{inspectionLabels[sample.inspectionDecision]}</small>}</td>
    <td>{sample.analyses?.join(', ') || '—'}</td>
   </tr>) : <tr><td colSpan={4}>Nenhuma amostra cadastrada.</td></tr>}</tbody>
  </table>
  {routes.map(route => {
   const stops = orderStops(route, order.id)
   if (!stops.length) return null
   return <table className="order-document-routes" key={route.id}>
    <thead><tr><th colSpan={3}>{route.name || 'Rota de coleta'} · {date(route.plannedDate)}</th></tr>
     <tr><td colSpan={3}><strong>Coletor</strong> {route.collector || '—'} · <strong>Saída</strong> {timestamp(route.dispatchedAt)}</td></tr>
     <tr>{['Ponto e município', 'Amostras e frascos', 'Situação'].map(label => <th key={label} scope="col">{label}</th>)}</tr>
    </thead>
    <tbody>{stops.map(stop => <tr key={stop.id}>
     <th scope="row">{stop.location}<small>{display([stop.locality, stop.collectionType])}</small>
      {stop.protocol && <small>Protocolo {stop.protocol}</small>}</th>
     <td>{pointSamples(stop, order.id)}</td>
     <td>{stop.outcome ? outcomeLabels[stop.outcome] : 'Prevista'}{stop.collectedAt && <small>{timestamp(stop.collectedAt)}</small>}</td>
    </tr>)}</tbody>
   </table>
  })}
 </article>
}
