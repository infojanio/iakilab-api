import { useState } from 'react'
import type { BenchField } from '../services/bench'
import { groupOf, matchesField } from '../services/analysis-setup'

export function ParameterSelection({fields, selected, change, groups}:{
  fields:BenchField[], selected:Set<string>, change:(keys:Set<string>)=>void, groups?:Map<string,string>
}){
  const [query,search]=useState('')
  const [filter,setFilter]=useState('')
  const group=(f:BenchField)=>groups?.get(f.key) || groupOf(f)
  const choices=[...new Set(fields.map(group))]
  const visible=fields.filter(f=>(!filter||filter===group(f))&&matchesField(f,query))
  function toggle(list:BenchField[],on:boolean){
    const next=new Set(selected)
    for(const f of list)if(on)next.add(f.key);else next.delete(f.key)
    change(next)
  }
  return <section className="parameter-select">
    <div className="setup-tools">
      <label className="field">Pesquisar parâmetros<input type="search" value={query} onChange={e=>search(e.target.value)} placeholder="Nome, unidade ou método"/></label>
      {choices.length>1&&<label className="field">Grupo<select value={filter} onChange={e=>setFilter(e.target.value)}>
        <option value="">Todos os grupos</option>{choices.map(g=><option key={g}>{g}</option>)}
      </select></label>}
      <strong role="status">{selected.size} de {fields.length} selecionados</strong>
    </div>
    <div className="setup-tools">
      <button type="button" className="button small" onClick={()=>toggle(fields,true)}>Selecionar lista completa</button>
      <button type="button" className="button small" onClick={()=>change(new Set())}>Limpar seleção</button>
      {(filter||query)&&<>
        <button type="button" className="button small" onClick={()=>toggle(visible,true)}>Incluir filtrados</button>
        <button type="button" className="button small" onClick={()=>toggle(visible,false)}>Desmarcar filtrados</button>
      </>}
    </div>
    <div className="parameter-list">
      {visible.map(f=><label key={f.key}><input type="checkbox" checked={selected.has(f.key)} onChange={e=>toggle([f],e.target.checked)}/>
        <span>{f.label}<small>{group(f)}</small></span><span>{f.unit||'—'}</span></label>)}
      {!visible.length&&<p>Nenhum parâmetro encontrado neste filtro.</p>}
    </div>
    <small>A busca não altera a seleção. Mantenha todos os itens se o relatório exigir o modelo completo.</small>
  </section>
}
