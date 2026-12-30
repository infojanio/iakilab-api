import type { Assay } from './bench'

export type ReviewTarget = { assayId: string; sampleId: string; revision: number }

export function submissionIssue(assay: Assay, unsaved: boolean) {
  if (unsaved) return 'Alterações locais'
  const record = assay.records[0]
  if (!record) return 'Sem leitura salva'
  if (record.revision !== assay.revision) return 'Atualize a revisão'
  if (!['DRAFT', 'RETURNED'].includes(record.stage)) return 'Já encaminhada'
  const { blocked, errors, missing } = record.snapshot
  if (blocked || Object.keys(errors).length) return 'Conferir erros'
  if (missing.length) return 'Dados incompletos'
  return ''
}
