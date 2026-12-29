import type { BenchField } from './bench'

export const bottled = 'Água envasada · produto pronto'
export const soilUses = ['Investigação · agrícola', 'Investigação · residencial', 'Investigação · industrial']
const soilValues: Record<string, number[]> = {
  benzene: [60, 80, 150],
  ethylbenzene: [35000, 40000, 95000],
  toluene: [30000, 30000, 75000],
  xylene: [25000, 30000, 70000],
}
export const sources = {
  drinking: 'Portaria GM/MS 888/2021 · Anexo XX',
  ground: 'CONAMA 396/2008 · Anexo I',
  river: 'CONAMA 357/2005',
  irrigation: 'FAO Irrigation and Drainage Paper 29 Rev. 1',
  release: 'CONAMA 520/2026 · conferir vigência, transição e licença',
  soil: 'Embrapa · Manual de Métodos de Análise de Solo (2017)',
}
const soilMethods = [
  'Potenciometria em CaCl₂',
  'Condutividade elétrica do extrato',
  'Ca trocável · KCl e absorção atômica',
  'Mg trocável · KCl e absorção atômica',
  'Soma Ca + Mg',
  'Al trocável · KCl e titulação',
  'Acidez potencial · acetato de cálcio',
  'CTC a pH 7 · cálculo',
  'Mehlich I · colorimetria',
  'Mehlich I · fotometria de chama e conversão',
  'Mehlich I · fotometria de chama',
  'Matéria orgânica · confirmar fator de conversão',
  'Matéria orgânica · confirmar fator de conversão',
  'Soma de bases · cálculo',
  'Carbono orgânico · combustão seca, verificar carbonatos',
  'Carbono orgânico · combustão seca, verificar carbonatos',
  'Saturação por Al · cálculo',
  'Saturação por bases · cálculo',
  'Relação Ca/Mg · conferir unidade',
  'Ca/CTC · cálculo',
  'Mg/CTC · cálculo',
  '(H + Al)/CTC · cálculo',
  'K/CTC · cálculo',
  'Argila · pipeta',
  'Argila · pipeta',
  'Silte · diferença',
  'Silte · diferença',
  'Areia · peneiramento',
  'Areia · peneiramento',
  'Sulfato · turbidimetria',
  'Boro · água quente e azometina-H',
  ...['Cu', 'Fe', 'Mn', 'Zn'].map((element) => element + ' · absorção atômica, confirmar extrator'),
  'Na · fotometria de chama',
  'CTC efetiva · cálculo',
]
const techniques: Record<string, string> = {
  ph: 'SMWW 4500-H⁺ B-2021',
  freeChlorine: 'SMWW 4500-Cl G',
  totalChlorine: 'SMWW 4500-Cl G',
  turbidity: 'SMWW 2130 B',
  totalColiforms: 'SMWW 9223 B',
  ecoli: 'SMWW 9223 B',
  thermotolerantColiforms: 'SMWW 9221 E',
  tds: 'SMWW 2540 C-2020',
  solids: 'SMWW 2540 B-2020',
  tss: 'SMWW 2540 D-2020',
  volatile: 'SMWW 2540 E-2020',
  fixed: 'SMWW 2540 E-2020',
  settleable: 'SMWW 2540 F-2020 · volume',
  settledMass: 'SMWW 2540 F-2020 · massa',
  bod: 'SMWW 5210 B-2016',
  cod: 'SMWW 5220 D-2011',
  oilGrease: 'USEPA 1664 B · HEM',
  phosphorus: 'SMWW 4500-P B(5) e E-2021',
  surfactants: 'SMWW 5540 C-2021 · aniônicos',
  trueColor: 'SMWW 2120 · confirmar remoção da turbidez',
  ammonia: 'SMWW 4500-NH₃ · conferir fração e pH',
  oxygenConsumed: 'Oxidabilidade ao permanganato · conferir POP',
  chloride: 'SMWW 4110 B',
  fluoride: 'SMWW 4110 B',
  nitrite: 'SMWW 4110 B',
  sulfate: 'SMWW 4110 B',
  soilPh: 'USEPA SW-846 9045D',
  soilOil: 'USEPA SW-846 9071B · HEM',
  soilSurf: 'Confirmar extração no solo e classe do surfactante',
  mineralOil: 'Confirmar fracionamento e POP para óleos minerais',
  plantOil: 'Confirmar fracionamento e POP para gorduras e óleos vegetais',
  chlorine: 'Definir cloro livre ou total',
}
for (const k of ['benzene', 'toluene', 'ethylbenzene', 'xylene'])
  techniques[k] = 'USEPA SW-846 8260D · confirmar preparo de sólidos'
for (const k of ['floating', 'visualOil', 'waste', 'dyes', 'taste'])
  techniques[k] = 'Avaliação de campo · validar POP e condição de observação'
export function technique(key: string) {
  const soil = /^soil-(\d+)$/.exec(key)
  const code = soil ? soilMethods[Number(soil[1])] : techniques[key]
  if (!code) return
  const source = soil
    ? sources.soil + ' · conferir capítulo e prática regional'
    : code.startsWith('USEPA SW')
      ? 'EPA SW-846 · conferir matriz e preparação'
      : ['freeChlorine', 'totalChlorine', 'turbidity'].includes(key)
        ? '40 CFR §141.74'
        : ['totalColiforms', 'ecoli'].includes(key)
          ? '40 CFR §141.852 · verificar formato e volume'
          : code.includes('-20') || key === 'oilGrease'
            ? '40 CFR §136.3, tabela IB'
            : 'Referência preliminar · conferir técnica, matriz e edição'
  return { code, source, prefill: !soil && !/confirmar|conferir|definir|validar/i.test(code) }
}

type Context = { model: string; source: string; stage?: string; potability?: boolean; context: string }
type Spec = [
  unit: string,
  expression: string,
  lower: string,
  upper: string,
  criterion: string,
  condition?: string,
]
const drinking: Record<string, Spec> = {
  turbidity: ['uT', 'Turbidez', '', '5', 'Art. 28 § 2º e Anexo 11'],
  apparentColor: ['uH', 'Cor aparente', '', '15', 'Anexo 11'],
  freeChlorine: [
    'mg/L',
    'Cloro residual livre',
    '0,2',
    '5',
    'Art. 32 e Anexo 9',
    'Desinfecção por cloro livre',
  ],
  fluoride: ['mg/L', 'F⁻', '', '1,5', 'Anexo 9', 'Conferir também a meta de fluoretação'],
  nitrate: [
    'mg/L N-NO₃',
    'N como nitrato',
    '',
    '10',
    'Anexo 9 e art. 39',
    'Verificar também NO₃-N/10 + NO₂-N/1 ≤ 1',
  ],
  nitrite: [
    'mg/L N-NO₂',
    'N como nitrito',
    '',
    '1',
    'Anexo 9 e art. 39',
    'Verificar também NO₃-N/10 + NO₂-N/1 ≤ 1',
  ],
  totalIron: [
    'mg/L Fe',
    'Fe',
    '',
    '0,3',
    'Art. 38 e Anexo 11',
    'Regra geral, verificar exceções de complexação',
  ],
}
const surface: Record<string, Spec> = {
  ph: ['', 'pH', '6', '9', 'Arts. 14 e 15'],
  turbidity: ['uT', 'Turbidez em UNT', '', '100', 'Art. 15 IV'],
  bod: ['mg/L O₂', 'DBO₅ a 20 °C', '', '5', 'Art. 15 V'],
  dissolvedOxygen: ['mg/L O₂', 'OD', '5', '', 'Art. 15 VI'],
  chloride: ['mg/L Cl', 'Cloreto total', '', '250', 'Art. 15 e tabela I'],
  tds: ['mg/L', 'SDT', '', '500', 'Art. 15 e tabela I'],
  nitrate: ['mg/L N-NO₃', 'N como nitrato', '', '10', 'Art. 15 e tabela I'],
  nitrite: ['mg/L N-NO₂', 'N como nitrito', '', '1', 'Art. 15 e tabela I'],
}
export const distribution = 'Distribuição SAA/SAC'
export const freshwater = 'Água doce · classe 2'
export const human = 'Uso preponderante · consumo humano'
export function comparison(d: Context, f?: BenchField) {
  if (!f) return
  const { key, unit } = f
  let spec: Spec | undefined
  let edition = ''
  let operator = ''
  const stage = d.stage
  const presence = f.expression === 'PRESENCE' && f.volume === '100 mL' && unit === '100 mL'
  const packaged =
    stage === bottled &&
    d.source.includes('717/2022') &&
    key === 'ecoli' &&
    f.expression === 'PRESENCE' &&
    unit === '250 mL' &&
    f.volume === unit
  if (!d.potability && packaged) {
    edition = 'RDC 724/2022 e IN 161/2022 · conferir redação aplicável'
    operator = 'Ausência exigida'
    spec = [
      unit,
      '250 mL',
      '',
      '',
      'IN 161 · águas envasadas',
      'Confirmar categoria e plano do lote. Não aplicar a gelo ou controle na fonte',
    ]
  } else if (
    !d.potability &&
    d.source === 'CONAMA 420/2009' &&
    stage &&
    soilUses.includes(stage) &&
    soilValues[key]
  ) {
    edition = 'CONAMA 420/2009 e alterações'
    spec = [
      'µg/kg',
      'Solo seco · µg/kg',
      '',
      '',
      'Anexo II · valor de investigação',
      'VI de ' +
        soilValues[key][soilUses.indexOf(stage)] +
        ' µg/kg em base seca. Usar para investigação, conferir regra estadual e uso do solo',
    ]
  } else if (d.potability && d.source === sources.drinking) {
    edition = 'Portaria GM/MS 888/2021 e alterações aplicáveis'
    if (stage === distribution) {
      spec = drinking[key]
      if (key === 'ph')
        spec = [
          '',
          'pH',
          '',
          '',
          'Anexo XX · controle operacional',
          'Conferir plano e tratamento. Sem faixa geral de VMP para pH',
        ]
      if (presence && ['ecoli', 'totalColiforms'].includes(key)) {
        operator = key === 'ecoli' ? 'Ausência exigida' : 'Condicionado'
        spec = [
          unit,
          '100 mL',
          '',
          '',
          'Anexo 1',
          key === 'ecoli'
            ? 'Amostra individual'
            : 'Série mensal por sistema. Abaixo de 20 mil habitantes até uma positiva, a partir de 20 mil pelo menos 95% negativas',
        ]
      }
    } else if (stage === 'Saída do tratamento' && presence && key === 'totalColiforms') {
      operator = 'Ausência exigida'
      spec = [unit, '100 mL', '', '', 'Anexo 1']
    }
  } else if (!d.potability && stage && releaseStages.includes(stage) && d.source === sources.release) {
    edition = 'Resolução CONAMA 520/2026'
    const item = 'Anexo · tabela I'
    if (key === 'ph')
      spec = ['', 'pH', '5', '9', item, 'Lançamento direto sujeito à tabela I. Conferir licença e transição']
    if (key === 'waterTemperature')
      spec = [
        '°C',
        'Temperatura',
        '',
        '',
        item,
        'Exigir < 40 °C e variação ≤ 3 °C no limite da zona de mistura',
      ]
    if (key === 'settleable')
      spec = [
        'mL/L',
        'Cone Imhoff · 1 h',
        '',
        '',
        item,
        'Até 1 mL/L. Em lagos e lagoas com circulação praticamente nula exigir ausência visual',
      ]
    if (key === 'bod')
      spec = [
        'mg/L O₂',
        'DBO₅ a 20 °C',
        '',
        '',
        item,
        'Conferir limite ou eficiência de remoção para o porte e a licença. Exige dados de entrada para avaliar eficiência',
      ]
  } else if (!d.potability && stage === freshwater && d.source === sources.river) {
    edition = 'Resolução CONAMA 357/2005 e alterações'
    spec = surface[key]
  } else if (!d.potability && stage === human && d.source === sources.ground) {
    edition = 'Resolução CONAMA 396/2008'
    if (key === 'nitrate')
      spec = [
        'mg/L N-NO₃',
        'N como nitrato',
        '',
        '10',
        'Anexo I',
        '10.000 µg/L como N. Conferir enquadramento',
      ]
    if (key === 'ecoli' && presence) {
      operator = 'Ausência exigida'
      spec = [unit, '100 mL', '', '', 'Anexo I']
    }
  } else if (!d.potability && d.source === sources.irrigation && d.model === 'Água para irrigação') {
    edition = 'Ayers e Westcot · Rev. 1'
    if (key === 'ph')
      spec = [
        '',
        'pH',
        '6,5',
        '8,4',
        'Tabela 1',
        'Intervalo usual de orientação agronômica, sem caráter legal',
      ]
    if (key === 'tds')
      spec = [
        'mg/L',
        'SDT',
        '',
        '',
        'Tabela 1',
        'Restrição de uso por salinidade. Abaixo de 450 sem restrição, 450 a 2000 leve a moderada, acima de 2000 severa',
      ]
  }
  if (
    !spec ||
    spec[0] !== unit ||
    (!presence && !packaged && f.expression && !['LIMIT', 'NUMERIC'].includes(f.expression))
  )
    return
  const [, expression, lower, upper, criterion, note] = spec
  return {
    review: true,
    source: packaged ? 'ANVISA · RDC 724/2022 e IN 161/2022' : d.source,
    edition,
    condition: [stage, d.context.trim(), note].filter(Boolean).join(' · '),
    expression,
    operator: operator || (lower ? (upper ? 'Faixa' : 'Mínimo') : upper ? 'Máximo' : 'Condicionado'),
    lower,
    upper,
    criterion,
  }
}

export const releaseStages = [
  'ETE sanitária · abaixo de 10 mil hab. eq.',
  'ETE sanitária · 10 mil a menos de 100 mil hab. eq.',
  'ETE sanitária · 100 mil hab. eq. ou mais',
  'Industrial',
]
export function stages(source: string) {
  if (source.includes('717/2022')) return [bottled]
  if (source === 'CONAMA 420/2009') return soilUses
  if (source === sources.ground) return [human]
  if (source === sources.river) return [freshwater]
  if (source === sources.release) return releaseStages
  return []
}
export function serviceSource(name: string) {
  if (/consumo humano|tratada/i.test(name)) return sources.drinking
  if (/piscina/i.test(name)) return 'ABNT NBR 10818:2026'
  if (/poço|piezômetro/i.test(name)) return sources.ground
  if (/corpo receptor/i.test(name)) return sources.river
  if (/irrigação/i.test(name)) return sources.irrigation
  if (/efluente/i.test(name) && !name.includes('multiparâmetro')) return sources.release
  if (/fertilidade|básica de solo/i.test(name)) return sources.soil
  return ''
}
export function guidance(source: string) {
  if (source.includes('717/2022'))
    return 'Para água envasada pronta, verificar E. coli em 250 mL e o plano do lote. Para gelo ou água na fonte, conferir a categoria específica.'
  if (source.includes('10818')) return 'Consultar o texto autorizado da edição de 2026 e a fração de cloro.'
  if (source === sources.release)
    return 'Verificar lançamento direto, porte, licença, transição e limites locais. Confirmar também a unidade.'
  if (source === sources.river)
    return 'Conferir classe, tipo de ambiente, vazão de referência, fração medida e plano.'
  if (source === sources.ground) return 'Conferir uso e enquadramento da água subterrânea antes de comparar.'
  if (source === sources.soil)
    return 'Escolher manual regional, cultura, extrator e classe de textura. O manual de análise não fixa a interpretação agronômica.'
  if (source.includes('420/2009'))
    return 'Conferir cenário de uso, valor de investigação e conversão para a base seca.'
  if (source === sources.drinking)
    return 'Conferir etapa, tratamento, plano e unidade. Usar a faixa do cloro livre somente com esse desinfetante.'
  if (source === sources.irrigation) return 'Conferir cultura, manejo, solo e método de irrigação.'
  return 'Conferir especificação, etapa, categoria do produto e plano aplicável.'
}
export function permittedMethod(name: string, code: string, potability: boolean) {
  const text = name + ' ' + code
  if (/\b(?:demo|demonstração|treinamento|fictício)\b/i.test(text)) return false
  return !(potability && /efluente|esgoto|residuária/i.test(text))
}

export function sourceUrl(source: string) {
  if (source.includes('717/2022'))
    return 'https://www.ial.sp.gov.br/resources/editorinplace/ial/2025_10_6/manual_para_orientacao_de_coleta_de_agua_analise_de_agua_no_instituto_adolfo_lutz_revisao_03.pdf#page=11'
  return (
    {
      [sources.drinking]: 'https://bvsms.saude.gov.br/bvs/saudelegis/gm/2021/prt0888_07_05_2021.html',
      [sources.release]: 'https://www.legisweb.com.br/legislacao/?id=506374',
      [sources.ground]: 'https://conama.mma.gov.br/?id=545&option=com_sisconama&task=arquivo.download',
      [sources.river]: 'https://conama.mma.gov.br/?id=450&option=com_sisconama&task=+arquivo.download',
      [sources.irrigation]: 'https://www.fao.org/4/t0234e/t0234e01.htm',
      [sources.soil]:
        'https://ainfo.cnptia.embrapa.br/digital/bitstream/item/181717/1/Manual-de-Metodos-de-Analise-de-Solo-2017.pdf',
      'CONAMA 420/2009': 'https://conama.mma.gov.br/images/conteudo/LivroConama.pdf#page=913',
    } as Record<string, string>
  )[source]
}
