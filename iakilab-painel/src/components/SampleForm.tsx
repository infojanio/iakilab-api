import { useState, type FormEvent } from 'react'
import { Modal } from './common'
import { ApiError } from '../services/api'
import type { SampleFields } from '../services/resources'
import type { SampleDTO } from '../types/report'

type Props = {
  sample?: SampleDTO
  orderNumber?: string
  onClose: () => void
  onSave: (fields: SampleFields) => Promise<void>
}

export function SampleForm({ sample, orderNumber, onClose, onSave }: Props) {
  const [type, setType] = useState(sample?.type ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const orderDefined = orderNumber !== undefined
  const normalizedType = type.trim().toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '')
  const locationFields = ['agua', 'water'].includes(normalizedType)
    ? [{ name: 'collectionPoint', label: 'Ponto de coleta' }] as const
    : ['solo', 'soil'].includes(normalizedType)
      ? [
          { name: 'property', label: 'Propriedade' },
          { name: 'plot', label: 'Talhão' },
          { name: 'depth', label: 'Profundidade' },
        ] as const
      : []

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    const form = new FormData(event.currentTarget)
    const value = (name: string) => String(form.get(name) ?? '').trim()
    const analyses = value('analyses').split('\n').map((line) => line.trim()).filter(Boolean)
    if (analyses.length > 100 || analyses.some((line) => line.length > 200)) {
      setError('Informe até 100 análises, com até 200 caracteres por linha.')
      return
    }
    setSaving(true)
    setError('')
    try {
      await onSave({
        identification: value('identification'),
        type: value('type'),
        collectedAt: sample?.fieldCollection ? sample.collectedAt : value('collectedAt'),
        analyses,
        ...(!orderDefined && { origin: value('origin') }),
        ...Object.fromEntries(locationFields.map(({ name }) => [name, value(name) || null])),
      })
      onClose()
    } catch (error) {
      setError(error instanceof ApiError && error.status === 409
        ? 'Já existe uma amostra com esse código neste laboratório.'
        : error instanceof Error ? error.message : 'Não foi possível salvar a amostra.')
    } finally {
      setSaving(false)
    }
  }

  return <Modal title={sample ? 'Editar amostra' : 'Nova amostra'} onClose={() => { if (!saving) onClose() }}>
    {orderDefined && <p>Ordem de serviço {orderNumber}</p>}
    <form onSubmit={submit}>
      <fieldset disabled={saving}>
        <div className="form-grid">
          <label className="field">Identificação
            <input name="identification" readOnly={sample?.fieldCollection} required maxLength={200} defaultValue={sample?.identification}/>
          </label>
          <label className="field">Tipo
            <input name="type" list="sample-types" required maxLength={200}
              value={type} onChange={(event) => setType(event.target.value)}/>
            <datalist id="sample-types"><option value="Água"/><option value="Solo"/></datalist>
          </label>
          {!orderDefined && <label className="field">Origem
            <input name="origin" required maxLength={200} defaultValue={sample?.origin}/>
          </label>}
          <label className="field">Data da coleta
            <input name="collectedAt" type="date" readOnly={sample?.fieldCollection} required defaultValue={sample?.collectedAt.slice(0, 10)}/>
          </label>
          {locationFields.map(({ name, label }) => <label className="field" key={name}>{label}
            <input name={name} maxLength={200} defaultValue={sample?.[name] ?? ''}/>
          </label>)}
          <label className="field">Análises (uma por linha)
            <textarea name="analyses" defaultValue={sample?.analyses.join('\n')}/>
          </label>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="button primary" type="submit">{saving ? 'Salvando…' : 'Salvar'}</button>
      </fieldset>
    </form>
  </Modal>
}
