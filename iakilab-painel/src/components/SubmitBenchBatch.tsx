import { useState } from 'react'
import type { Assay, BenchSample } from '../services/bench'
import { assessBenchResult } from '../services/bench-assessment'
import { submissionIssue, type ReviewTarget } from '../services/bench-submission'

type Column = { assay: Assay; sample: BenchSample }
type Props = {
  columns: Column[]
  busy: boolean
  unsaved: (id: string) => boolean
  submit: (rows: ReviewTarget[], note?: string) => Promise<void>
}

export function SubmitBenchBatch({ columns, unsaved, busy, submit }: Props) {
  const [selected, select] = useState<Record<string, number>>({})
  const [note, setNote] = useState('')
  const rows = columns.map(({ assay, sample }) => {
    const issue = submissionIssue(assay, unsaved(assay.id))
    const target = { assayId: assay.id, sampleId: sample.id, revision: assay.revision }
    return {
      assay, sample, target, issue,
      checked: !issue && selected[assay.id] === assay.revision,
    }
  })
  const ready = rows.filter(row => !row.issue)
  const chosen = ready.filter(row => row.checked)
  return (
    <details className="bench-method-group">
      <summary>Enviar em lote para revisão · {ready.length} de {rows.length} fichas prontas</summary>
      <p>Confira as revisões salvas. A aprovação técnica será feita separadamente.</p>
      <div className="order-row-actions">
        <button className="button" disabled={busy || !ready.length} onClick={() =>
          select(Object.fromEntries(ready.map(({ assay }) => [assay.id, assay.revision])))}>
          Selecionar prontas
        </button>
        <button className="button" disabled={busy || !chosen.length} onClick={() => select({})}>
          Limpar seleção
        </button>
      </div>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Amostra</th><th>Revisão</th><th>Resultados salvos</th><th>Envio</th></tr></thead>
          <tbody>{rows.map(({ assay, sample, issue, checked }) => (
            <tr key={assay.id}>
              <th scope="row"><label><input type="checkbox" checked={checked} disabled={busy || !!issue}
                onChange={() => select({ ...selected, [assay.id]: checked ? -1 : assay.revision })} />
                {sample.identification}</label></th>
              <td>{assay.revision || '—'}</td>
              <td>{assay.records[0]?.snapshot.results.map(result => {
                const { status, reference } = assessBenchResult(assay, result)
                return <details key={result.key}>
                  <summary>{result.label} · {result.display ?? '—'} {result.unit} · {status}</summary>
                  {reference || 'Sem referência informada'}
                </details>
              })}</td>
              <td>{issue || 'Pronta'}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      <label className="field">Comentário para a revisão (opcional)
        <input value={note} disabled={busy} maxLength={2000} onChange={e => setNote(e.target.value)} />
      </label>
      <button className="button primary" disabled={busy || !chosen.length}
        onClick={() => {
          const names = chosen.map(({sample,assay}) => sample.identification + ' · rev. ' + assay.revision)
          if (window.confirm('Enviar para revisão?\n' + names.join('\n')))
            void submit(chosen.map(row => row.target), note.trim() || undefined)
        }}>
        Enviar selecionadas ({chosen.length})
      </button>
    </details>
  )
}
