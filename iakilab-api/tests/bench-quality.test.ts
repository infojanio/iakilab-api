import { expect, test } from 'vitest'
import { definitionSchema } from '../src/use-cases/bench/calculation.js'

const field = { key: 'x', label: 'X', unit: 'mg/L', required: true }
const method = { kind: 'DIRECT', name: 'Teste', reference: 'POP', criteria: 'Conferir', decimals: 2 }
test('preserva fichas antigas e documentação da versão', () => {
  const original = { ...method, parameters: [field] }
  expect(definitionSchema.parse(original)).toEqual(original)
  const updated = { ...method, formulaNote: 'Leitura direta', qualityControl: 'Duplicata',
    parameters: [{ ...field, detectionLimit: '0.01', quantificationLimit: '0.02' }] }
  expect(definitionSchema.parse(updated)).toEqual(updated)
})
test.each([
  { detectionLimit: '-1' }, { quantificationLimit: 'abc' },
  { detectionLimit: '0.02', quantificationLimit: '0.01' },
  { expression: 'VISUAL', detectionLimit: '1' },
])('recusa limites incompatíveis %j', patch => {
  expect(definitionSchema.safeParse({ ...method, parameters: [{ ...field, ...patch }] }).success).toBe(false)
})
