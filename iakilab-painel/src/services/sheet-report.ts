import type { StructuredReportDraftDTO as Draft } from '../types/report-draft'
import type { Composition } from './report-composition'
import { newWaterResult } from '../data/report-templates'

const potabilityReference =
  'Anexo XX da Portaria de Consolidação GM/MS nº 5/2017, na redação aplicável, dada pela Portaria GM/MS nº 888/2021 e alterações aplicáveis'
const potabilityNote =
  'A avaliação da potabilidade deve considerar os requisitos aplicáveis do Anexo XX da Portaria de Consolidação GM/MS nº 5/2017, na redação vigente para o serviço, e o plano de amostragem pertinente. A avaliação apresentada neste relatório limita-se aos parâmetros ensaiados e às condições registradas.'
const scope =
  'Os resultados referem-se exclusivamente aos itens ensaiados e à amostra identificada neste relatório, nas condições e datas de ensaio registradas.'
const methods = 'Os métodos analíticos empregados estão identificados na tabela de resultados.'
const standard = 'Standard Methods for the Examination of Water and Wastewater (SMEWW).'
const epa = 'United States Environmental Protection Agency (USEPA).'
export function withSheet(
  draft: Draft,
  sheet: Draft['sheet'],
  potability: boolean,
  sources: string[],
): Draft {
  const rows = draft.reportKind === 'WATER' ? draft.waterResults : draft.soilParameters
  const codes = rows.map((r) => r.method).join(' ')
  const extras = (draft.notes || '')
    .split('\n')
    .filter((v) => ![scope, potabilityNote, methods, standard, epa].includes(v))
  const notes = [
    potability && potabilityNote,
    scope,
    rows.length && rows.every((r) => r.method) && methods,
    /\bSME?WW\b|Standard Methods/i.test(codes) && standard,
    /\b(?:US)?EPA\b/i.test(codes) && epa,
    ...extras,
  ]
    .filter(Boolean)
    .join('\n')
  const normativeReference = [
    ...new Set(
      [
        potability && potabilityReference,
        ...sources.filter(
          (s) =>
            s &&
            !(
              potability &&
              /^(Portaria GM\/MS 888\/2021 · Anexo XX|Anexo XX da Portaria de Consolidação GM\/MS nº 5\/2017.*)$/.test(
                s,
              )
            ),
        ),
      ].filter(Boolean),
    ),
  ].join('\n')
  return { ...draft, sheet, notes, normativeReference }
}

export function applySheet(draft: Draft, { pack, lines }: Composition) {
  if (!pack || draft.orderSource || draft.reportKind !== pack.definition.matrix)
    throw Error('Ficha incompatível com o laudo.')
  const { name, items, potability, source } = pack.definition
  const sources = items.flatMap((i) =>
    i.parameters.flatMap((p) => (p.criterion && !p.auxiliary ? [p.criterion.basis?.source || source] : [])),
  )
  const updated =
    draft.reportKind === 'WATER'
      ? { ...draft, waterResults: lines.map(newWaterResult) }
      : {
          ...draft,
          soilParameters: lines,
          soilSamples: draft.soilSamples.map((s) => ({ ...s, results: {} })),
        }
  return withSheet(updated, { id: pack.id, name, version: pack.version }, !!potability, sources)
}
