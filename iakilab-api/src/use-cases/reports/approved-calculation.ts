import type { SoilAnalysis } from '@prisma/client'
import type { PigmentCalculation } from '../pigment-analysis/calculate.js'
import { chargeUnit, soilFields, type SoilCalculation } from '../soil-analysis/calculate.js'

export type ApprovedCalculationRow = { id: string; parameter: string; unit: string; result: string }
type ApprovedSheet = Pick<SoilAnalysis, 'kind' | 'version' | 'stage' | 'calculation'>

export function approvedCalculation(sheet?: ApprovedSheet) {
  if (!sheet || sheet.stage !== 'APPROVED') return
  const rows: ApprovedCalculationRow[] = []
  if (sheet.kind === 'PIGMENTS') {
    const calculation = sheet.calculation as unknown as PigmentCalculation
    if (calculation.mode !== 'operational' || calculation.missing.length) return
    // A spreadsheet dilution suggestion does not establish that the sample was diluted.
    const originalHigh = calculation.alerts.some(alert => alert.source === 'original' && alert.range === 'HIGH')
    if ((originalHigh && !calculation.entries.dilution) ||
        calculation.alerts.some(alert => alert.source === 'dilution' && alert.range === 'HIGH')) return
    for (const [key, parameter, reading] of [
      ['chlorophyll', 'Clorofila a', calculation.chlorophyll],
      ['pheophytin', 'Feofitina a', calculation.pheophytin],
    ] as const) {
      if (reading.display === null) return
      rows.push({ id: 'os-calculo-' + key, parameter, unit: reading.unit, result: reading.display })
    }
    return { kind: sheet.kind, version: sheet.version, method: calculation.method.version, rows }
  }
  if (sheet.kind !== 'SOIL') return
  const calculation = sheet.calculation as unknown as SoilCalculation
  if (calculation.missing.length || calculation.qualified?.length) return
  for (const [index, field] of soilFields.entries()) {
    const value = calculation.normalized[field]
    if (value === undefined) {
      if (field === 'Na' && calculation.method?.includeSodium === false) continue
      return
    }
    rows.push({ id: 'os-calculo-solo-entrada-' + index, parameter: field,
      unit: chargeUnit, result: value.replace('.', ',') })
  }
  for (const [index, row] of calculation.results.entries()) {
    const result = row.display ?? (row.reason === 'ZERO_DENOMINATOR' ? 'Não calculável' : null)
    if (result !== null) rows.push({ id: 'os-calculo-solo-indice-' + index,
      parameter: row.label, unit: row.unit, result })
  }
  return { kind: sheet.kind, version: sheet.version, method: calculation.version, rows }
}
