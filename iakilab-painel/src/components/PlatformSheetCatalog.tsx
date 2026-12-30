import {useState} from 'react'
import {pilots,starterPackages} from '../services/pilots'
import {modelProfile} from '../services/analysis-setup'
import {serviceSource} from '../services/technical-catalog'
import {searchTerm} from '../services/analytical'
import {benchMatrixLabels} from '../services/bench'

const catalog=[...starterPackages,...pilots].map(p=>({
  ...modelProfile(p.name,p.matrix),name:p.name,matrix:benchMatrixLabels[p.matrix],
  count:p.rows.length,source:serviceSource(p.name)||p.source,context:p.context
}))

export function PlatformSheetCatalog(){
  const [query,search]=useState('')
  const [segment,select]=useState('')
  const rows=catalog.filter(row=>(!segment||segment===row.segment)&&
    searchTerm([row.family,row.source,row.matrix,row.name].join(' ')).includes(searchTerm(query)))
  return <details className="platform-sheet-index">
    <summary>Catálogo da plataforma · {catalog.length} modelos de análise</summary>
    <p>Modelos de partida disponíveis aos assinantes. As adaptações e aprovações pertencem a cada laboratório.</p>
    <div className="sheet-search">
      <label className="field">Segmento
        <select value={segment} onChange={e=>select(e.target.value)}>
          <option value="">Todos</option>
          {[...new Set(catalog.map(r=>r.segment))].map(s=><option key={s}>{s}</option>)}
        </select>
      </label>
      <label className="field">Procurar no catálogo
        <input type="search" value={query} placeholder="Modelo, família, matriz ou fonte" onChange={e=>search(e.target.value)}/>
      </label>
    </div>
    <p role="status">{rows.length} de {catalog.length} modelos</p>
    {!!rows.length&&<div className="table-wrap"><table>
      <thead><tr><th>Serviço</th><th>Segmento</th><th>Matriz</th><th>Parâmetros</th><th>Referência sugerida</th><th>Conferir</th></tr></thead>
      <tbody>{rows.map(r=><tr key={r.name}><th scope="row">{r.name}</th><td>{r.segment}</td>
        <td>{r.matrix}</td><td>{r.count}</td><td>{r.source||'A definir'}</td><td>{r.context}</td></tr>)}</tbody>
    </table></div>}
  </details>
}
