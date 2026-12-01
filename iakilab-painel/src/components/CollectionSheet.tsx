import { useAuth } from '../context/AuthContext'
import { date } from '../data/demo'
import { formatBottleNumber, outcomeLabels, type Route, type Stop } from '../services/collection-routes'
import { conditionOptions, type FieldProfile } from '../services/field-operations'

const fieldParameters = ['Temperatura ambiente', 'Temperatura da amostra em campo', 'Cloro residual']
const parameterGroups = [
 [
  ['Análises físico-químicas · Inorgânicos', 'Alcalinidade total', 'Alcalinidade CO₃', 'Alcalinidade HCO₃',
   'Alcalinidade OH', 'Alumínio dissolvido', 'Cálcio', 'Condutividade', 'Cor verdadeira', 'D.B.O.', 'D.Q.O.',
   'Ferro dissolvido', 'Fluoreto', 'Fosfato total', 'Fósforo total', 'Fósforo total (amb. intermediário)',
   'Fósforo total (amb. lêntico)', 'Fósforo total (amb. lótico)', 'Gás carbônico livre', 'Magnésio',
   'Nitrato', 'Nitrito', 'Nitrogênio amoniacal', 'Nitrogênio total', 'Oxigênio dissolvido'],
  ['', 'Ortofosfato', 'Oxigênio consumido', 'Óleos e graxas'],
 ],
 [
  ['Análises microbiológicas', 'Índice de coliformes totais', 'Índice de Escherichia coli', 'Nº de esporos'],
  ['Análises físico-químicas · Orgânicos / padrão organoléptico', 'TOC', 'TOD', 'pH', 'Alumínio', 'Amônia (como NH₃)',
   'Cloretos', 'Cor aparente', 'Dureza total', 'Ferro', 'Manganês', 'Odor', 'Sabor', 'Sulfato',
   'Sulfeto de hidrogênio', 'Surfactantes (como LAS)', 'Sólidos totais dissolvidos', 'Turbidez'],
 ],
]

const normalize = (value: string) => value.trim().toLocaleLowerCase('pt-BR')
const standardParameters = new Set([...fieldParameters, ...parameterGroups.flatMap(groups => groups.flatMap(([, ...names]) => names))].map(normalize))
const localDate = (value: string | undefined | null) => value && new Date(value).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })
const localTime = (value: string | undefined | null) => value && new Date(value).toLocaleTimeString('pt-BR', {
 timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit',
})

function Rain({ value }: { value?: string }) {
 if (value && value !== 'YES' && value !== 'NO') return <>{conditionOptions[value as keyof typeof conditionOptions] || value}</>
 return <>{value === 'YES' ? '☒' : '☐'} Sim &nbsp; {value === 'NO' ? '☒' : '☐'} Não</>
}

export function CollectionSheet({ route, stop, profile }: { route: Route; stop: Stop; profile?: FieldProfile }) {
 const { user } = useAuth()
 const laboratory = user?.laboratoryName || 'Laboratório'
 const samples = [...new Map(stop.plannedBottles.map(({ sample }) => [sample.id, sample])).values()]
  .sort((a, b) => a.identification.localeCompare(b.identification))
 const receipt = route.boxReceipt
 const record = stop.fieldRecord

 return (samples.length ? samples : [undefined]).map(sample => {
  const identification = sample?.identification || stop.sampleCode
  const bottles = stop.plannedBottles.filter(bottle => bottle.sample.id === sample?.id)
  const bottleNumbers = bottles.length ? bottles.map(bottle => bottle.number) : Array.from({ length: stop.bottles }, (_, index) => index + 1)
  const measurements = record?.measurements.filter(row => !row.sampleId || row.sampleId === sample?.id) ?? []
  const measurement = (name: string) => measurements.find(row => normalize(row.parameter) === normalize(name))
  const result = (name: string) => {
   const row = measurement(name)
   return row?.notApplicable ? 'Não se aplica' : [row?.value, row?.unit].filter(Boolean).join(' ')
  }
  const extraParameters = [...new Set([...(profile?.parameters.map(row => row.name) ?? []), ...measurements.map(row => row.parameter)])]
   .filter(name => !standardParameters.has(normalize(name)))
  const pageCount = extraParameters.length ? 3 : 2
  const pointRows = [
   ['Material', sample?.type || stop.collectionType], ['Local', stop.location], ['Município', stop.locality],
   ['Ponto de referência', stop.referencePoint], ['Tipo de coleta', stop.collectionType],
  ]

  return <div key={sample?.id || stop.id}>
   <article className="collection-sheet">
    <header><strong>{laboratory}</strong><h2>Ficha de coleta para análises em laboratório</h2></header>
    <table>
     <tbody>
      <tr><th colSpan={2}>Dados do ponto de coleta</th><th>Programação</th></tr>
      {pointRows.map(([label, value], index) => <tr key={label}>
       <th scope="row">{label}</th><td>{value}</td>
       {index === 0 && <td rowSpan={pointRows.length}>
        <div>{[route.name, date(route.plannedDate)].filter(Boolean).join(' · ')}</div>
        <div><strong>Nº da amostra</strong> {identification}</div>
        <div><strong>Nº de protocolo</strong> {stop.protocol}</div>
        {stop.orderNumber && <div><strong>Ordem de serviço</strong> {stop.orderNumber}</div>}
       </td>}
      </tr>)}
     </tbody>
    </table>
    <table className="collection-sheet-values">
     <thead>
      <tr><th colSpan={7}>Dados da coleta</th></tr>
      <tr>{['Data', 'Hora', 'Temperatura ambiente (°C)', 'Temperatura da amostra (°C)', 'Choveu no dia?',
       'Choveu no dia anterior?', 'Cloro residual (mg/L)'].map(label => <th key={label} scope="col">{label}</th>)}</tr>
     </thead>
     <tbody><tr>
      <td>{localDate(stop.collectedAt)}</td><td>{localTime(stop.collectedAt)}</td>
      <td>{result(fieldParameters[0])}</td><td>{result(fieldParameters[1])}</td>
      <td><Rain value={record?.rainToday}/></td><td><Rain value={record?.rainYesterday}/></td>
      <td>{result(fieldParameters[2])}</td>
     </tr></tbody>
    </table>
    <table>
     <tbody>
      <tr><th scope="row">Interessado</th><td>{stop.interestedParty}</td></tr>
      <tr><th scope="row">Coletor</th><td>{record?.collectorName || (route.collector && `Designado: ${route.collector}`)}</td></tr>
      <tr><th scope="row">Frascos</th><td>{bottleNumbers.map(formatBottleNumber).join(', ')}</td></tr>
      {stop.outcome && <tr><th scope="row">Execução</th><td>{outcomeLabels[stop.outcome]}
       {bottles.some(bottle => bottle.collected) && ' · Frascos coletados: ' + bottles.filter(bottle => bottle.collected).map(bottle => formatBottleNumber(bottle.number)).join(', ')}
      </td></tr>}
      <tr><th colSpan={2}>Observação</th></tr>
      <tr><td colSpan={2} className="collection-sheet-notes">
       {stop.pointCode && <div><strong>Código do ponto</strong> {stop.pointCode}</div>}
       {sample?.externalIdentification && <div><strong>Identificação externa</strong> {sample.externalIdentification}</div>}
       <div>{[stop.reason, stop.observations, record?.conditions].filter(Boolean).join(' · ')}</div>
      </td></tr>
     </tbody>
    </table>
    <table>
     <thead><tr><th colSpan={3}>Chegada no laboratório</th></tr></thead>
     <tbody><tr>
      <td><strong>Data</strong> {localDate(receipt?.arrivedAt)}</td>
      <td><strong>Hora</strong> {localTime(receipt?.arrivedAt)}</td>
      <td><strong>Recebida por</strong> {receipt?.author?.name}</td>
     </tr></tbody>
    </table>
    <footer>Página 1 de {pageCount}</footer>
   </article>
   <article className="collection-sheet">
    <header><strong>{laboratory}</strong><h2>Resultados das análises · Amostra {identification}</h2></header>
    <div className="collection-sheet-analyses">
     {parameterGroups.map((groups, index) => <table key={index}>
      <thead><tr>{['Parâmetro', 'Resultado', 'Data da análise', 'Analista'].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
      {groups.map(([group, ...names]) => <tbody key={group}>
       {group && <tr><th colSpan={4}>{group}</th></tr>}
       {names.map(name => <tr key={name}>
        <td>{name}</td><td>{result(name)}</td><td>{localDate(measurement(name)?.measuredAt)}</td><td>{measurement(name)?.author?.name}</td>
       </tr>)}
      </tbody>)}
     </table>)}
    </div>
    <footer>Página 2 de {pageCount}</footer>
   </article>
   {extraParameters.length > 0 && <article className="collection-sheet">
    <header><strong>{laboratory}</strong><h2>Medições complementares · Amostra {identification}</h2></header>
    <table>
     <thead>
      <tr>{['Parâmetro', 'Resultado', 'Data da medição', 'Responsável'].map(label => <th key={label} scope="col">{label}</th>)}</tr>
     </thead>
     <tbody>{extraParameters.map(name => <tr key={name}>
      <td>{name}</td><td>{result(name)}</td><td>{localDate(measurement(name)?.measuredAt)}</td><td>{measurement(name)?.author?.name}</td>
     </tr>)}</tbody>
    </table>
    <footer>Página 3 de {pageCount}</footer>
   </article>}
  </div>
 })
}
