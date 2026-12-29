import type { BenchField } from './bench'

// TSV: Parâmetro | Unidade | AM-001 | AM-002
export function mapWorksheet(text: string, fields: BenchField[], samples: string[]) {
  const [header, ...rows] = text
    .replace(/^\uFEFF/, '')
    .replace(/\r?\n$/, '')
    .split(/\r?\n/)
    .map((line) => line.split('\t').map((v) => v.trim()))
  if (!/^par[aâ]metro$/i.test(header[0]) || !/^unidade$/i.test(header[1]))
    throw Error('Use o cabeçalho Parâmetro, Unidade e os códigos das amostras, separados por tabulação.')
  const codes = header.slice(2)
  const ids = samples.map((s) => s.trim())
  if (
    codes.length !== ids.length ||
    new Set(codes).size !== codes.length ||
    new Set(ids).size !== ids.length ||
    ids.some((id) => !id || !codes.includes(id))
  )
    throw Error('Confira códigos ausentes, desconhecidos ou repetidos nas amostras visíveis.')
  if (rows.length !== fields.length || rows.some((row) => row.length !== header.length))
    throw Error('A tabela precisa conter uma linha por parâmetro e uma coluna por amostra visível.')
  const used = new Set<number>()
  return fields.map((field) => {
    const matches = rows.filter(([name]) => name === field.key || name === field.label)
    const row = matches[0]
    if (matches.length !== 1 || used.has(rows.indexOf(row)))
      throw Error('Parâmetro ausente ou duplicado · ' + field.label)
    used.add(rows.indexOf(row))
    if (row[1] !== field.unit)
      throw Error('Unidade incompatível · ' + field.label + ' · esperado ' + (field.unit || 'campo vazio'))
    return ids.map((id) => row[2 + codes.indexOf(id)])
  })
}
