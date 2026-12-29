import { useEffect, useState } from 'react'
import { benchService } from '../services/bench'
import type { Draft } from './GuidedPackage'

const localId = () =>
  crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')

type Ref = { id: string; revision: number }
type Sheet = Ref & { savedAt: string; content: Draft; author: string; editor: string }
type Backup = { key: string; content: Draft }
export function useSheetDraft(lab: string, matrix: string, draft?: Draft) {
  const prefix = 'pending-sheet:' + lab + ':' + matrix + ':'
  const [key, select] = useState(() => prefix + localId())
  const [base, link] = useState<Ref>()
  const [saved, mark] = useState<Draft>()
  const [list, show] = useState<Sheet[]>([])
  const [copies, setCopies] = useState<Backup[]>([])
  const [loadError, warn] = useState(false)
  const [saving, writing] = useState(false)
  const [failed, error] = useState('')
  const [storageError, alert] = useState(false)
  const [generation, reload] = useState(0)
  const dirty = !!draft && draft !== saved
  useEffect(() => {
    let active = true
    benchService(lab)
      .send<Sheet[]>({ action: 'sheet-drafts', matrix })
      .then((rows) => {
        if (active) {
          show(rows)
          warn(false)
        }
      })
      .catch(() => {
        if (active) warn(true)
      })
    try {
      setCopies(
        Object.keys(localStorage)
          .filter((k) => k.startsWith(prefix) && k !== key)
          .map((k) => ({ key: k, content: JSON.parse(localStorage.getItem(k)!) })),
      )
    } catch {
      alert(true)
    }
    return () => {
      active = false
    }
  }, [generation, key, lab, matrix, prefix])
  useEffect(() => {
    if (!dirty) return
    try {
      localStorage.setItem(key, JSON.stringify(draft))
      alert(false)
    } catch {
      alert(true)
    }
    function leave(e: BeforeUnloadEvent) {
      e.preventDefault()
      e.returnValue = true
    }
    window.addEventListener('beforeunload', leave)
    return () => window.removeEventListener('beforeunload', leave)
  }, [key, draft, dirty])
  useEffect(() => {
    if (!dirty || saving || failed) return
    const timer = setTimeout(async () => {
      writing(true)
      try {
        const result = await benchService(lab).send<Sheet>({
          action: 'save-sheet',
          matrix,
          base,
          content: draft,
        })
        link({ id: result.id, revision: result.revision })
        mark(draft)
        show((rows) => [result, ...rows.filter((row) => row.id !== result.id)])
        try {
          if (localStorage.getItem(key) === JSON.stringify(draft)) localStorage.removeItem(key)
        } catch {
          alert(true)
        }
      } catch (e) {
        error(
          (e as { status?: number }).status === 409
            ? 'Outra pessoa alterou ou publicou esta ficha. Salve uma cópia para comparar as versões.'
            : 'Falha ao sincronizar. Confira a conexão e os campos.',
        )
      } finally {
        writing(false)
      }
    }, 650)
    return () => clearTimeout(timer)
  }, [base, draft, dirty, saving, failed, key, lab, matrix])
  function start(row?: Sheet) {
    select(prefix + localId())
    link(row && { id: row.id, revision: row.revision })
    mark(row?.content)
    error('')
  }
  return {
    base,
    dirty,
    list,
    copies,
    loadError,
    storageError,
    failed,
    saving,
    start,
    retry: () => error(''),
    refresh: () => reload((n) => n + 1),
  }
}
