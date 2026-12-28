const physical = 'Físico-químicos'
const micro = 'Microbiologia'
const bacteria = 'totalColiforms thermotolerantColiforms ecoli'
const soil = (a: number, b: number) =>
  Array.from({ length: b - a + 1 }, (_, i) => 'soil-' + (i + a)).join(' ')
function pilot(
  name: string,
  source: string,
  match: RegExp,
  context: string,
  groups: Record<string, string>,
  matrix: 'SOIL' | 'WATER' = 'WATER',
) {
  return {
    name,
    source,
    match,
    context,
    matrix,
    rows: Object.entries(groups).flatMap(([group, list]) =>
      list.split(' ').map((key) => ({ key, group })),
    ),
  }
}
export const pilots = [
  pilot(
    'Água tratada — controle de ponto de distribuição',
    'Portaria GM/MS 888/2021 · Anexo XX',
    /distribui|tratada|potabil/,
    'Redação aplicável',
    { [physical]: 'turbidity apparentColor fluoride nitrate nitrite freeChlorine', [micro]: 'totalColiforms ecoli' },
  ),
  pilot('Qualidade da água de piscina', 'ABNT NBR 10818:2026', /piscina|recrea/, 'Edição adotada', {
    [physical]:
      'chlorine fluoride turbidity apparentColor ph waterTemperature alkalinity totalIron aluminium hardness oxygenConsumed chloride carbonDioxide nitrate nitrite ammonia calcium magnesium manganese sulfate',
    [micro]: bacteria,
  }),
  pilot(
    'Monitoramento de piezômetro — nitrato e E. coli',
    'Água subterrânea — CONAMA 396/2008 · Anexo I',
    /piez|subterr|poço/,
    'Uso ou enquadramento e base do nitrato',
    { [physical]: 'nitrate', [micro]: 'ecoli' },
  ),
  pilot(
    'Monitoramento de corpo receptor — água superficial',
    'Água superficial — CONAMA 357/2005',
    /receptor|montante|jusante|superficial/,
    'Tipo de água, classe e condição do ambiente',
    {
      'Avaliação visual e sensorial': 'dyes floating waste taste visualOil',
      [physical]:
        'turbidity waterTemperature apparentColor ph chloride tds phosphorus nitrate nitrite ammoniacal dissolvedOxygen bod cod surfactants',
      [micro]: bacteria,
    },
  ),
  pilot(
    'Esgoto bruto — caracterização de entrada',
    'Caracterização operacional de entrada',
    /entrada|bruto|bruta de esgoto/,
    'Etapa do tratamento',
    {
      Caracterização: 'turbidity waterTemperature trueColor ph alkalinity chloride hardness',
      Sólidos: 'settledMass tds solids volatile tss fixed',
      'Outros físico-químicos':
        'phosphorus nitrate nitrite manganese ammoniacal dissolvedOxygen bod cod surfactants oilGrease',
      [micro]: bacteria,
    },
  ),
  pilot(
    'Solo ambiental — hidrocarbonetos, óleos e surfactantes',
    'CONAMA 420/2009',
    /ambiental|hidrocarbon|investiga|contamina/,
    'Cenário de uso e tipo de valor orientador',
    {
      'Resultados primários':
        'soilPh soilSurf soilOil mineralOil plantOil benzene ethylbenzene toluene xylene',
    },
    'SOIL',
  ),
  pilot(
    'Fertilidade do solo — análise agronômica',
    'Embrapa · Manual de Métodos de Análise de Solo (2017)',
    /fertilidade|agron|plantio/,
    'Tabela regional adotada',
    {
      'Resultados primários': soil(0, 6) + ' soil-36 ' + soil(8, 15),
      Indicadores: soil(16, 22),
      Granulometria: soil(23, 28),
      Nutrientes: soil(29, 35),
    },
    'SOIL',
  ),
  pilot(
    'Efluentes de rotina — lançamento',
    'CONAMA 520/2026 · conferir vigência, transição e licença',
    /descarga|saída|lancamento|lançamento|efluente tratado/,
    'Tipo, porte se aplicável, descarga, licença e transição',
    { [physical]: 'ph waterTemperature bod cod tss settleable oilGrease' },
  ),
  pilot(
    'Água envasada e gelo',
    'RDC ANVISA 717/2022 · RDC 724/2022 · IN 161/2022 e atualizações',
    /envasad|gelo/,
    'Identifique o produto, a categoria e o plano amostral',
    { [micro]: 'ecoli' },
  ),
  pilot(
    'Água mineral e potável de mesa',
    'Resolução ANM 193/2024 · RDC ANVISA 717/2022',
    /mineral|potável de mesa/,
    'Identifique a fonte, a etapa de controle e a categoria do produto',
    { [micro]: 'ecoli' },
  ),
]

// Sugestões de composição. O laboratório confirma os métodos e critérios antes de ativar.
export const starterPackages = [
  pilot('Água para consumo humano', '', /consumo|potabil/, 'Ponto e finalidade do controle',
    { [physical]: 'ph turbidity apparentColor freeChlorine', [micro]: 'totalColiforms ecoli' }),
  { ...pilots[1], name: 'Água de piscina', source: '' },
  pilot('Água de poço', '', /poço|subterr/, 'Uso previsto para a água',
    { [physical]: 'ph turbidity nitrate totalIron', [micro]: 'totalColiforms ecoli' }),
  pilot('Água para irrigação', '', /irriga/, 'Cultura e uso da água',
    { [physical]: 'ph tds chloride calcium magnesium' }),
  pilot('Efluentes', '', /efluente/, 'Etapa do tratamento e destino',
    { [physical]: 'ph waterTemperature bod cod tss settleable oilGrease' }),
  pilot('Análise básica de solo', '', /solo/, 'Finalidade da análise',
    { 'Resultados primários': soil(0, 6) }, 'SOIL'),
  { ...pilots[6], name: 'Fertilidade completa de solo', source: '' },
  pilot('Análise microbiológica', '', /microbiol/, 'Uso da água e plano de amostragem',
    { [micro]: bacteria }),
]
