import { useState } from 'react'
import { analyticalLabel, matchesProcedure, suggestions } from '../services/analytical'
import type { BenchField, Method } from '../services/bench'

export function ProcedurePicker({
  field,
  approved,
  selected,
  others,
  pick,
  applyOthers,
  configure,
}: {
  field: BenchField
  approved: Method[]
  others: Method[]
  selected?: Method
  pick: (id: string) => void
  applyOthers?: () => void
  configure: (code: string, existing?: Method) => void
}) {
  const [query, search] = useState('')
  const { key, label } = field
  const matches = (code: string) => matchesProcedure(key, label, code, query)
  const candidates = approved.filter((m) => matches(analyticalLabel(m, key)))
  const drafts = others.filter((m) => m.stage === 'DRAFT' || m.stage === 'REVIEW')
  const historical = others.filter(
    (m) => m.stage === 'APPROVED' && m.definition.kind === 'DIRECT' && !approved.includes(m),
  )
  const status = selected
    ? 'Aprovado'
    : drafts.some((m) => m.stage === 'REVIEW')
      ? 'Aguardando aprovação'
      : drafts.length
        ? 'Existe um método em rascunho'
        : approved.length
          ? 'Escolha uma versão'
          : 'Nenhum método aprovado para ' + label + ' nesta matriz e expressão'
  return (
    <div className="procedure-picker">
      {approved.length > 4 && (
        <input
          type="search"
          aria-label={'Pesquisar método para ' + label}
          value={query}
          placeholder="Buscar método ou código"
          onChange={(e) => search(e.target.value)}
        />
      )}
      {approved.length > 0 ? (
        <label>
          Versão aprovada
          <select value={selected?.id || ''} onChange={(e) => pick(e.target.value)}>
            <option value="">Selecionar método</option>
            {approved
              .filter((m) => m === selected || candidates.includes(m))
              .map((m) => (
                <option key={m.id} value={m.id}>
                  {m.definition.name} · v{m.version} · {m.fields.find((f) => f.key === key)?.method}
                </option>
              ))}
          </select>
        </label>
      ) : (
        <small>{status}</small>
      )}
      {selected && (
        <>
          <strong className="setup-ready">{analyticalLabel(selected, key)}</strong>
          {applyOthers && (
            <button className="button" onClick={applyOthers}>
              Vincular aos demais parâmetros compatíveis
            </button>
          )}
        </>
      )}
      {approved.length > 0 && !candidates.length && <small>Nenhuma correspondência para a busca.</small>}
      {approved.length > 0 && !selected && (
        <small>Escolha a versão usada pelo laboratório para liberar a publicação.</small>
      )}
      <details open={!approved.length}>
        <summary>Configurar outro método</summary>
        {drafts.map((m) => (
          <button key={m.id} className="button small" onClick={() => configure('', m)}>
            {m.stage === 'DRAFT' ? 'Continuar configuração' : 'Ver teste para aprovação'} ·{' '}
            {analyticalLabel(m, key)}
          </button>
        ))}
        {historical.map((m) => (
          <div key={m.id}>
            <small>
              {m.definition.name} · v{m.version} · Sem método analítico explícito
            </small>
            <button className="button small" onClick={() => configure('', m)}>
              Configurar nova versão
            </button>
          </div>
        ))}
        <strong>Sugestão a confirmar</strong>
        {suggestions(key, field.unit)
          .filter((s) => matches(s.code))
          .map((s) => (
            <div key={s.code}>
              <b>{s.code}</b>
              <small>
                {s.source}
                {!s.prefill ? ' · Identificação pendente' : ''}
              </small>
              <button className="button small" onClick={() => configure(s.prefill ? s.code : '')}>
                Configurar para este laboratório
              </button>
            </div>
          ))}
        <button className="button small" onClick={() => configure('')}>
          Cadastrar procedimento próprio
        </button>
      </details>
    </div>
  )
}
