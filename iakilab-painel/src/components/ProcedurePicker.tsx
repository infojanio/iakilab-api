import { useState } from 'react'
import { analyticalLabel, matchesProcedure, suggestions } from '../services/analytical'
import type { BenchField, Method } from '../services/bench'

export function ProcedurePicker({
  field,
  approved,
  selected,
  others,
  pick,
  configure,
}: {
  field: BenchField
  approved: Method[]
  others: Method[]
  selected?: Method
  pick: (id: string) => void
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
      <details
        onToggle={(e) => {
          if (!e.currentTarget.open) search('')
        }}
      >
        <summary>{selected ? analyticalLabel(selected, key) : 'Pesquisar método analítico'}</summary>
        <input
          type="search"
          aria-label={'Pesquisar método para ' + label}
          value={query}
          placeholder="Código, procedimento ou analito"
          onChange={(e) => search(e.target.value)}
        />
        <strong>Métodos aprovados do laboratório</strong>
        {!candidates.length && (
          <small>{approved.length ? 'Nenhuma correspondência para a busca.' : status}</small>
        )}
        {candidates.map((m) => (
          <button
            className="button small"
            key={m.id}
            onClick={(e) => {
              pick(m.id)
              e.currentTarget.closest('details')?.removeAttribute('open')
            }}
          >
            {analyticalLabel(m, key)}
          </button>
        ))}
        {selected && (
          <button className="button small" onClick={() => pick('')}>
            Desvincular
          </button>
        )}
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
        <strong>Sugestões da biblioteca</strong>
        {suggestions(key)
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
      <small role="status">
        {status}
        {selected && approved.length === 1 ? ' · Única versão elegível' : ''}
      </small>
    </div>
  )
}
