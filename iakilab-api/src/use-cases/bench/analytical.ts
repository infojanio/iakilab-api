import { AppError } from '../../domain.js'
import { library } from './library.js'
import { matrix, type Definition } from './calculation.js'
import type { PackageDefinition } from './packages.js'

type Parameter = PackageDefinition['items'][number]['parameters'][number]

export class MissingProcedure extends AppError {
  constructor(public parameter: string) {
    super(422, 'BENCH_PROCEDURE_REQUIRED')
  }
}

// A code is part of the approved field, never inferred from a form name or a VMP.
export function procedure(definition: Definition, p: Parameter) {
  if (definition.kind !== 'DIRECT' || !definition.reportPanel) return
  const field = definition.parameters.find((f) => f.key === p.key)
  if (!field?.method?.trim() || field.unit !== p.unit || (field.expression ?? '') !== p.expression)
    return
  const standard = library
    .flatMap((t) =>
      t.kind === 'DIRECT' && t.reportPanel && matrix(t) === matrix(definition) ? t.parameters : [],
    )
    .find((f) => f.key === p.key)
  if (
    !standard &&
    library.some(
      (t) => t.kind === 'DIRECT' && t.reportPanel && t.parameters.some((f) => f.key === p.key),
    )
  )
    return
  if (standard) {
    if (standard.group === 'BACTERIOLOGICAL') {
      if (!['PRESENCE', 'NMP', 'UFC'].includes(p.expression) || field.group !== 'BACTERIOLOGICAL') return
    } else if (standard.expression === 'VISUAL') {
      if (field.expression !== 'VISUAL') return
    } else if (field.expression && !['LIMIT', 'NUMERIC'].includes(field.expression)) return
    if (
      p.key === 'nitrate' &&
      !/^mg\/l(?:como)?(?:n|n-no3)$/i.test(field.unit.normalize('NFKC').replace(/\s/g, ''))
    )
      return
  }
  return field.method.trim()
}
