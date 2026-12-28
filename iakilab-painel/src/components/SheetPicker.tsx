import { useEffect, useState } from 'react'
import { benchService } from '../services/bench'
import { reportModels, type Composition } from '../services/report-composition'
import { applySheet } from '../services/sheet-report'
import type { StructuredReportDraftDTO as Draft } from '../types/report-draft'

export function SheetPicker({ lab, data, apply }: { lab: string; data: Draft; apply: (d: Draft) => void }) {
  const [models, set] = useState<Composition[]>([])
  const [message, status] = useState('Consultando fichas…')
  const [id, select] = useState('')
  const soil = data.reportKind === 'SOIL'
  useEffect(() => {
    let active = true
    benchService(lab)
      .versions()
      .then((view) => {
        if (!active) return
        const list = reportModels(soil, view).filter((m) => m.pack && m.lines.length <= 300)
        set(list)
        status(list.length ? '' : 'Nenhuma ficha compatível publicada para esta matriz.')
      })
      .catch(() => {
        if (active) status('Não foi possível carregar as fichas do laboratório.')
      })
    return () => {
      active = false
    }
  }, [lab, soil])
  const model = models.find((m) => m.pack?.id === id)
  const filled =
    data.waterResults.some((r) => r.result.trim() || r.assayDate) ||
    data.soilSamples.some((s) => Object.values(s.results).some((v) => v.trim()))
  return (
    <div className="setup-banner">
      {message || (
        <>
          <select aria-label="Ficha publicada" value={id} onChange={(e) => select(e.target.value)}>
            <option value="">Selecione a ficha e a versão</option>
            {models.map((m) => (
              <option key={m.pack!.id} value={m.pack!.id}>
                {m.name} · {m.lines.length} parâmetros
              </option>
            ))}
          </select>
          <button
            type="button"
            className="button"
            disabled={!model || filled}
            onClick={() => {
              if (
                model &&
                window.confirm('Substituir a tabela e as referências pela ficha ' + model.name + '?')
              )
                apply(applySheet(data, model))
            }}
          >
            Preencher com ficha do laboratório
          </button>
          {filled && <small>Há resultados ou datas preenchidos. A tabela foi preservada.</small>}
        </>
      )}
    </div>
  )
}
