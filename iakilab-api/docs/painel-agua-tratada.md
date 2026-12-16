# Painel Água para consumo e poços

O relatório 796/2026 orienta a ordem, o agrupamento e as unidades de apresentação. As referências de método no quadro servem para conferência. O modelo começa sem método analítico executado, norma ou VMP definidos. O laboratório configura referências, critérios A/B bacteriológicos e, se desejar, um método sugerido. A ficha registra o método realmente executado.

## Causa e fluxo

A versão de Leitura direta define as chaves aceitas na ficha. Na versão básica, pH e condutividade eram os únicos resultados da ficha, mesmo quando a configuração de coleta ou o planejamento mencionava cloro e temperatura. Medições registradas no campo percorriam um bloco próprio do PDF, separado da tabela de ensaios. A projeção anterior também fixava o grupo físico-químico e usava a referência da ficha como o método de todas as linhas. O painel resolve essas lacunas sem criar fórmulas para resultados já obtidos.

A linha interna “Registro de bancada” era criada quando o texto do resumo da amostra não seguia o formato de ensaio; ela é omitida por origem e nome no formulário estruturado e na renderização de PDFs novos. Os vínculos e arquivos emitidos ficam preservados.

1. Em **Gerenciar métodos**, crie a partir do modelo **Água para consumo e poços — registro multiparâmetro**. Confira as unidades, configure referências e aprove a versão após o teste do catálogo.
2. Em **Planejar ensaios**, selecione a versão aprovada, as amostras aceitas e os parâmetros contratados. A composição básica deixa cloro residual livre como opcional. Marque também cloro residual total, ou use somente o total, conforme o serviço. Confira a seleção antes de atribuir.
3. Em **Preencher fichas**, registre a expressão observada e use **Dados do resultado** para completar data, método analítico, unidade e origem. Use **Não realizado** com motivo. A aprovação da ficha registra a decisão técnica. Salve e envie para revisão.
4. Para os parâmetros presentes em campo e em bancada, escolha explicitamente **Usar medição de campo** na ficha ou mantenha o valor de bancada. A API confere valor, unidade, data e origem da medição para a amostra antes de gravar. A medição de campo permanece identificada no bloco de campo; a tabela de ensaios recebe a versão revisada da ficha.
5. Em **Preparar laudo**, confira pendências por amostra e abra a ficha correspondente. Use **Criar laudo desta matriz** e **Aplicar ensaios aprovados**. Confira a proposta de substituição de linhas manuais, salve e gere a prévia. Digite a série do laboratório, como `796/2026`, independentemente do número da OS. Uma revisão posterior exige reaplicar as fichas.

## Cobertura

Cada linha selecionada usa a chave da versão do método para registrar a ficha. Ao aprovar, a projeção leva grupo, unidade, método, resultado e data ao rascunho. O renderizador usa esses campos na prévia e no PDF final. Para os critérios A/B, configure as referências na versão do painel.

| Parâmetro                               | Bancada / chave         | Rascunho e PDF                       | Unidade no modelo    | Método no 796/2026 a confirmar                                           |
| --------------------------------------- | ----------------------- | ------------------------------------ | -------------------- | ------------------------------------------------------------------------ |
| Cloro residual livre                    | freeChlorine            | Físico-químico, separado do total    | mg/L                 | SMEWW 4500 Cl⁻ G. Confirmar se a linha original reportava a fração livre |
| Cloro residual total                    | totalChlorine           | Físico-químico, opcional             | mg/L                 | Confirmar técnica e expressão da fração total                            |
| Fluoreto                                | fluoride                | Físico-químico, aceita Não realizado | mg/L                 | SMEWW 4500 F⁻ C ou 4110 B                                                |
| Turbidez                                | turbidity               | Físico-químico                       | uT                   | SMEWW 2130 B                                                             |
| Cor aparente                            | apparentColor           | Físico-químico                       | uH                   | SMEWW 2120 E                                                             |
| pH                                      | ph                      | Físico-químico                       | Adimensional         | SMEWW 4500 B. Confirmar identificação completa                           |
| Temperatura da água                     | waterTemperature        | Físico-químico                       | °C                   | SMEWW 2550 B                                                             |
| Alcalinidade total                      | alkalinity              | Físico-químico                       | mg/L CaCO₃           | SMEWW 2320 B                                                             |
| Ferro total                             | totalIron               | Físico-químico                       | mg/L Fe              | SMEWW 3500 Fe B                                                          |
| Alumínio                                | aluminium               | Físico-químico                       | mg/L Al              | SMEWW 3500 Al B                                                          |
| Dureza total                            | hardness                | Físico-químico                       | mg/L CaCO₃           | SMEWW 2340 C                                                             |
| Matéria orgânica por oxigênio consumido | oxygenConsumed          | Físico-químico                       | mg/L O₂              | SMEWW 4500-O B                                                           |
| Cloretos                                | chloride                | Físico-químico                       | mg/L Cl              | SMEWW 4500 Cl⁻ B ou 4110 B                                               |
| Gás carbônico                           | carbonDioxide           | Físico-químico                       | mg/L CO₂             | SMEWW 4500 CO₂ B                                                         |
| Sólidos totais dissolvidos              | tds                     | Físico-químico                       | mg/L                 | SMEWW 2510 B. Confirmar método efetivo de determinação de SDT            |
| Nitrato                                 | nitrate                 | Físico-químico                       | mg/L N-NO₃           | SMEWW 4500 NO₃⁻ D ou 4110 B                                              |
| Nitrito                                 | nitrite                 | Físico-químico                       | mg/L N-NO₂           | USEPA 8507 ou SMEWW 4110 B                                               |
| Amônia                                  | ammonia                 | Físico-químico                       | mg/L N-NH₃           | Conferir alternativas e técnica utilizada                                |
| Cálcio                                  | calcium                 | Físico-químico                       | mg/L Ca              | SMEWW 3500 Ca B                                                          |
| Magnésio                                | magnesium               | Físico-químico                       | mg/L Mg              | SMEWW 3500 Mg B                                                          |
| Condutividade                           | conductivity            | Físico-químico                       | µS/cm                | SMEWW 2510 B                                                             |
| Manganês                                | manganese               | Físico-químico                       | mg/L Mn              | SMEWW 3500 Mn B                                                          |
| Sulfato                                 | sulfate                 | Físico-químico                       | mg/L SO₄             | USEPA 8051 ou SMEWW 4110 B                                               |
| Coliformes totais                       | totalColiforms          | Bacteriológico                       | Definida pelo método | SMEWW 9222 B. Confirmar unidade quantitativa                             |
| Coliformes termotolerantes              | thermotolerantColiforms | Bacteriológico                       | Definida pelo método | SMEWW 9221 F. Confirmar unidade quantitativa                             |
| Escherichia coli                        | ecoli                   | Bacteriológico                       | Definida pelo método | SMEWW 9221 F. Confirmar unidade quantitativa                             |

Confirme as bases de expressão e unidades nos registros de método. Para resultados bacteriológicos quantitativos, confirme NMP/100 mL ou a unidade correspondente ao método executado. Cadastre critérios A/B, VMP, a referência normativa e a distinção entre sem limite aplicável e referência não configurada conforme a matriz, o ensaio e o procedimento do laboratório. Clorofila a e feofitina a permanecem como ensaio opcional separado.

## Migration

`202612100001_bench_water_panel` inclui as chaves contratadas de cada atribuição. A lista vazia em atribuições antigas mantém todos os campos da versão originalmente atribuída. Os detalhes do resultado ficam nas revisões já versionadas e os dados do laudo ficam no rascunho estruturado.
