import { FileArchive } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { downloadLaboratoryReports } from '../services/api'
import { Notice, Panel } from './common'
import './laboratory-report-export.css'

export function LaboratoryReportExport({ id, name }: { id: string; name: string }) {
  const active = useRef<AbortController | null>(null)
  const [from, setFrom] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [downloaded, setDownloaded] = useState('')
  useEffect(() => () => active.current?.abort(), [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (active.current) return
    const controller = new AbortController()
    active.current = controller
    setBusy(true)
    setError('')
    setDownloaded('')
    try {
      const { blob, filename } = await downloadLaboratoryReports(id, from, controller.signal)
      if (controller.signal.aborted) return
      const link = document.createElement('a')
      const url = URL.createObjectURL(blob)
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
      link.href = url
      link.download = filename
      link.click()
      setDownloaded(filename)
    } catch (reason) {
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : 'Não foi possível gerar o ZIP.')
    } finally {
      active.current = null
      setBusy(false)
    }
  }

  return <Panel title="Exportar laudos em ZIP" className="laboratory-export"
    subtitle={name + ' · PDFs assinados, versões anteriores e manifesto com SHA-256'}>
    <p id="export-period">Deixe a data em branco para exportar todo o período disponível. A data inicial inclui emissões desde 00h (UTC−03:00).</p>
    <form onSubmit={submit}>
      <label className="field">Emitidos a partir de
        <input type="date" value={from} disabled={busy} aria-describedby="export-period"
          onChange={event => { setFrom(event.target.value); setError(''); setDownloaded('') }}/>
      </label>
      <button className="button primary" disabled={busy}>
        <FileArchive size={16} aria-hidden="true"/>{busy ? 'Preparando ZIP…' : 'Baixar laudos em ZIP'}
      </button>
    </form>
    {error && <p className="error" role="alert">{error}</p>}
    {downloaded && <div role="status"><Notice tone="success">ZIP gerado com sucesso. Download iniciado de {downloaded}.</Notice></div>}
  </Panel>
}
