import { it, expect } from 'vitest'
import { pilots, starterPackages } from '../../iakilab-painel/src/services/pilots'
import { library } from '../src/use-cases/bench/library.js'
import { calculateBench, definitionSchema } from '../src/use-cases/bench/calculation.js'

const method = (id: string) => definitionSchema.parse(library.find((d) => d.templateId === id))
it('resolve os modelos técnicos e os pacotes iniciais sem inferir a fração de cloro', () => {
  expect(pilots.map((p) => p.rows.length)).toEqual([8, 23, 2, 22, 26, 9, 36, 7, 1, 1])
  expect(starterPackages.map(p => p.rows.length)).toEqual([6, 23, 6, 5, 7, 7, 36, 3])
  for (const p of [...pilots, ...starterPackages]) {
    const d = method(p.matrix === 'WATER' ? 'well' : p === pilots[5] ? 'environment' : 'soilComplete')
    if (d.kind !== 'DIRECT') throw Error()
    expect(new Set(p.rows.map((r) => r.key)).size).toBe(p.rows.length)
    expect(p.rows.filter((r) => !d.parameters.some((f) => f.key === r.key)).map((r) => r.key)).toEqual(
      p === pilots[1] || p.name === 'Água de piscina' ? ['chlorine'] : [],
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
  expect(run(pilots[0].rows.map((r) => r.key))).toEqual(['Não realizado', '0,00', '< 1', 'Ausente'])
  expect(run(['ph'])).toEqual(['4,95'])
  const qualified=calculateBench(d,{cells:{nitrate:'< LQ'},date:'2026-12-16',notes:''},['nitrate'],true)
  expect(qualified.errors).toEqual({})
  expect(qualified.results[0].display).toBe('< LQ')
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
