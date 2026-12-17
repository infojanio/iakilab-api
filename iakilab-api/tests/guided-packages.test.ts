import { it, expect } from 'vitest'
import { pilots } from '../../iakilab-painel/src/services/pilots'
import { library } from '../src/use-cases/bench/library.js'
import { calculateBench, definitionSchema } from '../src/use-cases/bench/calculation.js'

const method = (id: string) => definitionSchema.parse(library.find((d) => d.templateId === id))
it('resolve os sete inventários e a saída sem inferir a fração de cloro', () => {
  expect(pilots.map((p) => p.rows.length)).toEqual([4, 23, 2, 22, 26, 9, 36, 7])
  for (const [i, p] of pilots.entries()) {
    const d = method(i === 5 ? 'environment' : i === 6 ? 'soilComplete' : 'well')
    if (d.kind !== 'DIRECT') throw Error()
    expect(new Set(p.rows.map((r) => r.key)).size).toBe(p.rows.length)
    expect(p.rows.filter((r) => !d.parameters.some((f) => f.key === r.key)).map((r) => r.key)).toEqual(
      i === 1 ? ['chlorine'] : [],
    )
  }
})
it('mantém o escopo e a expressão dos resultados em uma ficha compartilhada', () => {
  const d = method('well')
  const cells = {
    ph: '4,95',
    apparentColor: '0,00',
    fluoride: 'Não realizado',
    ecoli: 'Ausente',
    nitrate: '< 1',
    visualOil: 'Visualmente ausente',
  }
  const run = (keys: string[]) =>
    calculateBench(d, { cells, date: '2026-12-16', notes: '' }, keys, true).results.map((r) => r.display)
  expect(run(pilots[0].rows.map((r) => r.key))).toEqual(['Não realizado', '0,00', '4,95', 'Ausente'])
  expect(run(pilots[2].rows.map((r) => r.key))).toEqual(['< 1', 'Ausente'])
  expect(run(['visualOil'])).toEqual(['Visualmente ausente'])
  expect(run(['visualOil', 'ph'])).toHaveLength(2)
})

import { assess, criterionSchema } from '../src/use-cases/bench/criteria.js'
it('sinaliza desvios de faixas fictícias e reserva condições e limites censurados para revisão', () => {
  for (const [value, lower, upper] of [
    ['4,95', '6', '9,50'],
    ['0,53', '1', '2'],
    ['76', '80', '90'],
  ]) {
    const rule = criterionSchema.parse({ operator: 'Faixa', item: 'Exemplo fictício', lower, upper })
    expect(assess(rule, value)).toContain('Divergência')
    expect(assess(rule, lower)).toContain('Dentro')
    expect(assess(rule, '< 1')).toContain('Revisão')
  }
  expect(assess({ operator: 'Condicionado', item: 'pH da amostra' }, '0')).toContain('Revisar')
})
