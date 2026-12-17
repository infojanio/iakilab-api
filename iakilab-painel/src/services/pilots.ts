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
    { [physical]: 'fluoride apparentColor ph', [micro]: 'ecoli' },
  ),
  pilot('Qualidade da água de piscina', 'ABNT NBR 10818:2016', /piscina|recrea/, 'Edição adotada', {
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
    'CONAMA 430/2011 · citação do piloto',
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
    'IN MAPA nº 2 de 09/10/2008 · confirmar citação',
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
    'Licença de lançamento',
    /descarga|saída|lancamento|lançamento|efluente tratado/,
    'Ponto de descarga e licença',
    { [physical]: 'ph waterTemperature bod cod tss settleable oilGrease' },
  ),
]
