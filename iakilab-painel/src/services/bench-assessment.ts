import type { Assay, Calculation } from './bench'

type Result = Calculation['results'][number]
const decimal = (value?: string | null) => {
  const parts = /^(-?)(\d{1,9})(?:[,.](\d{1,12}))?$/.exec(value?.trim() ?? '')
  return parts ? BigInt(parts[1] + parts[2] + (parts[3] ?? '').padEnd(12, '0')) : undefined
}

export function assessBenchResult(assay: Assay, row: Result) {
  const definition = assay.package?.definition
  const parameters = definition?.items
    .filter(item => item.methodId === assay.methodId)
    .flatMap(item => item.parameters.filter(p => p.key === row.key && !p.auxiliary)) ?? []
  const parameter = parameters.length === 1 ? parameters[0] : undefined
  const reference = parameter?.reference || row.reference || ''
  const criterion = parameter?.criterion
  if(row.evaluation){
    const status=row.evaluation.startsWith('Divergência')?'Fora do limite':
      /^(Dentro|Ausência registrada|Presença registrada)/.test(row.evaluation)?'Dentro do limite':'Inconclusivo'
    return {reference:row.reference||reference,status}
  }
  const pending = 'Critério a confirmar'
  if (!criterion) return { reference, status: parameters.length > 1 ||
    (reference && !/^sem compara(c|ç)(a|ã)o aplic(a|á)vel$/iu.test(reference))
      ? pending : 'Sem critério configurado' }
  if (!definition?.context?.trim() || !definition.source.trim() || parameter?.unit !== row.unit || !row.display ||
      /[<>≤≥]|\bLQ\b/i.test(row.display)) return {reference,status:pending}

  if (criterion.operator === 'Ausência exigida') {
    const value = row.display.trim()
    return {reference,status:/^(visualmente )?ausente$/i.test(value) ? 'Dentro do limite' :
      /^(visualmente )?presente$/i.test(value) ? 'Fora do limite' : pending}
  }
  const value = decimal(row.raw ?? row.display)
  const low = decimal(criterion.lower)
  const high = decimal(criterion.upper)
  const needsLow = ['Faixa','Mínimo'].includes(criterion.operator)
  const needsHigh = ['Faixa','Máximo'].includes(criterion.operator)
  if (value === undefined || (!needsLow && !needsHigh) || (needsLow && low === undefined) ||
      (needsHigh && high === undefined) || (low !== undefined && high !== undefined && low > high))
    return {reference,status:pending}
  return {reference,status:(needsLow && low !== undefined && value < low) ||
    (needsHigh && high !== undefined && value > high) ? 'Fora do limite' : 'Dentro do limite'}
}

export const reviewGroups = ['Fora do limite', 'Avaliação pendente', 'Sem critério configurado', 'Dentro do limite']

export function reviewResults<T extends { assay: Assay }>(items: T[]) {
  const counts = reviewGroups.map(() => 0)
  const rows = items.flatMap(item => {
    const record = item.assay.records[0]
    if (!record || !['IN_REVIEW','RETURNED','APPROVED'].includes(record.stage)) return []
    return record.snapshot.results.filter(row => row.display !== null).map(row => {
      const assessment = assessBenchResult(item.assay, row)
      const index = reviewGroups.indexOf(assessment.status)
      const priority = index < 0 ? 1 : index
      counts[priority]++
      return { item, row, assessment, priority }
    })
  })
  rows.sort((a,b) => a.priority - b.priority)
  return { rows, counts }
}
