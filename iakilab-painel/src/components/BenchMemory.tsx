import type { Calculation } from '../services/bench'

const originLabels:Record<string,string>={BENCH:'Bancada',FIELD:'Campo',INSTRUMENT:'Instrumento',WORKSHEET:'Planilha'}

export function BenchMemory({data}:{data:Calculation}) {
 const memory=data.memory as {corrected?:{v2?:string};conversions?:{field:string;divisor:number}[];normalized?:Record<string,string>;original?:Record<string,{value:string;unit:string}>}
 return <>
  <div className="table-wrap"><table><thead><tr><th>Resultado calculado</th><th>Valor</th><th>Unidade</th></tr></thead>
   <tbody>{data.results.map(row=><tr key={row.key}><th scope="row">{row.label}</th><td>{row.display??row.reason??'Pendente'}</td><td>{row.unit}{row.method!==undefined&&<small className="cell-sub">{[row.method,row.assayDate,row.origin&&originLabels[row.origin],
     row.reference||'Referência não configurada',row.disposition].filter(Boolean).join(' · ')}</small>}</td></tr>)}</tbody>
  </table></div>
  {Object.entries(data.errors).map(([key,error])=><p className="error" key={key}>{key} · {error}</p>)}
  {data.alerts.map(alert=><p key={alert}>{alert}</p>)}
  {data.missing.length>0&&<p>Entradas pendentes · {data.missing.join(', ')}</p>}
  {memory.corrected?.v2&&<p>{data.original.cells.volume} mL → {memory.corrected.v2.replace('.',',')} L</p>}
  {memory.conversions?.map(({field,divisor})=><p key={field}>{field} · {memory.original?.[field]?.value} mg/dm³ ÷ {divisor} → {memory.normalized?.[field]?.replace('.',',')} cmolc/dm³</p>)}
  <details><summary>Memória de cálculo e valores normalizados</summary><pre style={{whiteSpace:'pre-wrap'}}>
   {JSON.stringify({entradas:data.cells,memoria:data.memory},null,2)}</pre></details>
 </>
}
