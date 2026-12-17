import { it, expect } from 'vitest'
import {
  compatibleProcedure,
  matchesProcedure,
  suggestions,
} from '../../iakilab-painel/src/services/analytical'
import { procedure } from '../src/use-cases/bench/analytical.js'
import { library } from '../src/use-cases/bench/library.js'

it('encontra grafias equivalentes sem substituir a identificação do procedimento', () => {
  const code = suggestions('nitrate')[0].code
  expect(code).toBe('SMEWW 4500 NO₃⁻ D')
  expect(matchesProcedure('nitrate', 'Nitrato', code, 'smww 4500 no3 d')).toBe(true)
  expect(matchesProcedure('ecoli', 'Escherichia coli', 'SMEWW 9221 F', 'E. coli')).toBe(true)
  expect(suggestions('trueColor')).toEqual([])
  expect(suggestions('soilOil')[0].code).toBe('EPA 9071B')
  expect(suggestions('fluoride')[0].prefill).toBe(false)
})
it('distingue frações, unidades, expressão, volume e base de nitrogênio', () => {
  const field = {
    label: 'Nitrato',
    key: 'nitrate',
    required: true,
    unit: 'mg/L N-NO₃',
    expression: 'LIMIT' as const,
  }
  expect(compatibleProcedure(field, { ...field, unit: 'mg/L como N' })).toBe(true)
  expect(compatibleProcedure(field, { ...field, unit: 'mg/L como NO₃' })).toBe(false)
  for (const [a, b] of [
    ['trueColor', 'apparentColor'],
    ['visualOil', 'oilGrease'],
    ['plantOil', 'mineralOil'],
  ])
    expect(compatibleProcedure({ ...field, key: a }, { ...field, key: b })).toBe(false)
  const micro = {
    ...field,
    key: 'ecoli',
    expression: 'PRESENCE' as const,
    unit: '100 mL',
    volume: '100 mL',
  }
  expect(compatibleProcedure(micro, { ...micro, volume: '10 mL' })).toBe(false)
  expect(compatibleProcedure(micro, { ...micro, expression: 'NMP' })).toBe(false)
})
it('não infere código da referência, do nome da ficha ou de uma base incompatível', () => {
  const d = structuredClone(library[0])
  if (d.kind !== 'DIRECT') throw Error()
  const f = d.parameters.find((f) => f.key === 'nitrate')!
  const p = {
    key: f.key,
    unit: f.unit,
    required: true,
    expression: 'LIMIT',
    reference: 'CONAMA 396/2008',
  }
  expect(procedure(d, p)).toBeUndefined()
  f.method = 'SMEWW 4500 NO₃⁻ D'
  expect(procedure(d, p)).toBe(f.method)
  f.unit = p.unit = 'mg/L NO₃'
  expect(procedure(d, p)).toBeUndefined()
})
