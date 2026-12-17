# Conferência dos métodos analíticos da LabMoura

A tabela separa as transcrições atribuídas aos pilotos no pedido das opções complementares. Os sete originais completos não foram identificados no repositório. “Pendente” indica que o código exato do laudo não pôde ser confirmado. O inventário de 796/2026 orienta sugestões de água, sem presumir que o mesmo código constou nos outros laudos. Unidades e expressões são as da ficha inicial e exigem verificação. As citações duplas permanecem juntas até identificar se são etapas ou alternativas. POPs internos permanecem no laboratório que os aprovou.

## Fontes e limites

- [Inventário de água 796/2026](iakilab-api/docs/painel-agua-tratada.md) e [modelos locais](iakilab-painel/src/data/report-templates.ts). A extração dos PDFs locais de água contém, entre outros, “SMEWW 4500 NO3- D”, “SMEWW 9221 F”, “SMEWW 2120 E” e “SMEWW 4500 F-C”. Não foi possível atribuir todas essas ocorrências aos respectivos pilotos.
- [NEMI, 4500-NO3- D](https://www.nemi.gov/methods/method_summary/9888/). Catálogo para água com referência à 21ª edição. Conferir edição efetiva, unidade e base como N.
- [Relatório público de potabilidade](https://www.proaguas.com.br/wp-content/uploads/2024/12/2024-12-06-Analise-de-Potabilidade-Saida-do-Tratamento-24210.2024.pdf#page=2). Evidência externa de SMWW 9221 F para E. coli. A edição daquele laboratório não é atribuída à LabMoura.
- [Águas de Joinville](https://www.aguasdejoinville.com.br/conteudo/aguaesgoto/certificado/02.2026.pdf). Evidência pública de 2120 E para cor aparente e 2130 B para turbidez.
- [EPA, referência complementar de turbidez 180.1](https://www.epa.gov/sites/default/files/documents/apcol-sdwa.pdf#page=125). Confirmar compatibilidade antes do uso.
- [EPA 9071B](https://19january2017snapshot.epa.gov/sites/production/files/2015-12/documents/9071b.pdf). Material extraível em n-hexano em sólidos. Confirmar a correspondência com a fração reportada. Não aplicar às frações individuais nem à avaliação visual.
- [Embrapa, Manual de Métodos de Análise de Solo, 3ª edição, 2017](https://ainfo.cnptia.embrapa.br/digital/bitstream/item/181717/1/Manual-de-Metodos-de-Analise-de-Solo-2017.pdf). Confirmar capítulos, procedimentos, fórmulas e conversões. A IN MAPA nº 2 citada em rodapé permanece complementar. O PDF local menciona CTC/Efetiva.

O perfil de referência determina a comparação. Não há restrição metodológica normativa confirmada nesta coleta de dados. Um código bibliográfico não concede aprovação técnica. A identificação local deve incluir a edição ou revisão quando conhecida.
## A · Água tratada — controle de ponto de distribuição

Portaria GM/MS 888/2021 · Anexo XX · Redação aplicável

Matriz | Parâmetro | ID | Citação do piloto | Sugestão e fonte | Busca normalizada | Edição ou revisão local | Unidade | Base e resultado | Conferência
---|---|---|---|---|---|---|---|---|---
Água | Fluoreto | fluoride | Pendente | SMEWW 4500 F⁻ C ou 4110 B (Inventário de água 796/2026 · conferir transcrição e aplicação) | smww4500fcou4110b | Pendente | mg/L | Número ou limite | Método e unidade · aprovar localmente
Água | Cor aparente | apparentColor | SMEWW 2120 E | SMEWW 2120 E (Piloto de água tratada · conferir edição) | smww2120e | Pendente | uH | Número ou limite | Método e unidade · aprovar localmente
Água | pH | ph | Pendente | SMEWW 4500 B (Inventário de água 796/2026 · conferir transcrição e aplicação) | smww4500b | Pendente | — | Número ou limite | Faixa e natureza · aprovar localmente
Água | Escherichia coli | ecoli | Pendente | SMEWW 9221 F (Piloto de piezômetro · conferir edição e expressão) | smww9221f | Pendente | 100 mL | Volume a confirmar · Presença ou ausência | Expressão e volume · aprovar localmente

## B · Qualidade da água de piscina

ABNT NBR 10818:2016 · Edição adotada

Matriz | Parâmetro | ID | Citação do piloto | Sugestão e fonte | Busca normalizada | Edição ou revisão local | Unidade | Base e resultado | Conferência
---|---|---|---|---|---|---|---|---|---
Água | Cloro residual | chlorine | Pendente | Sem sugestão confirmada | — | Pendente | — | Registro final | Escolher freeChlorine ou totalChlorine · aprovar localmente
Água | Fluoreto | fluoride | Pendente | SMEWW 4500 F⁻ C ou 4110 B (Inventário de água 796/2026 · conferir transcrição e aplicação) | smww4500fcou4110b | Pendente | mg/L | Número ou limite | Método e unidade · aprovar localmente
Água | Turbidez | turbidity | Pendente | SMEWW 2130 B (Inventário de água 796/2026 · conferir transcrição e aplicação)<br>EPA 180.1 (Catálogo EPA · confirmar aplicabilidade local) | smww2130b<br>epa1801 | Pendente | uT | Número ou limite | Método e unidade · aprovar localmente
Água | Cor aparente | apparentColor | Pendente | SMEWW 2120 E (Piloto de água tratada · conferir edição) | smww2120e | Pendente | uH | Número ou limite | Método e unidade · aprovar localmente
Água | pH | ph | Pendente | SMEWW 4500 B (Inventário de água 796/2026 · conferir transcrição e aplicação) | smww4500b | Pendente | — | Número ou limite | Faixa e natureza · aprovar localmente
Água | Temperatura da água | waterTemperature | Pendente | SMEWW 2550 B (Inventário de água 796/2026 · conferir transcrição e aplicação) | smww2550b | Pendente | °C | Número ou limite | Método e unidade · aprovar localmente
Água | Alcalinidade total | alkalinity | Pendente | SMEWW 2320 B (Inventário de água 796/2026 · conferir transcrição e aplicação) | smww2320b | Pendente | mg/L CaCO₃ | Número ou limite | Método e unidade · aprovar localmente
Água | Ferro total | totalIron | Pendente | SMEWW 3500 Fe B (Inventário de água 796/2026 · conferir transcrição e aplicação) | smww3500feb | Pendente | mg/L Fe | Número ou limite | Método e unidade · aprovar localmente
Água | Alumínio | aluminium | Pendente | SMEWW 3500 Al B (Inventário de água 796/2026 · conferir transcrição e aplicação) | smww3500alb | Pendente | mg/L Al | Número ou limite | Método e unidade · aprovar localmente
Água | Dureza total | hardness | Pendente | SMEWW 2340 C (Inventário de água 796/2026 · conferir transcrição e aplicação) | smww2340c | Pendente | mg/L CaCO₃ | Número ou limite | Método e unidade · aprovar localmente
Água | Matéria orgânica por oxigênio consumido | oxygenConsumed | Pendente | SMEWW 4500-O B (Inventário de água 796/2026 · conferir transcrição e aplicação) | smww4500ob | Pendente | mg/L O₂ | Número ou limite | Método e unidade · aprovar localmente
Água | Cloretos | chloride | Pendente | SMEWW 4500 Cl⁻ B ou 4110 B (Inventário de água 796/2026 · conferir transcrição e aplicação) | smww4500clbou4110b | Pendente | mg/L Cl | Número ou limite | Método e unidade · aprovar localmente
Água | Gás carbônico | carbonDioxide | Pendente | SMEWW 4500 CO₂ B (Inventário de água 796/2026 · conferir transcrição e aplicação) | smww4500co2b | Pendente | mg/L CO₂ | Número ou limite | Método e unidade · aprovar localmente
Água | Nitrato | nitrate | Pendente | SMEWW 4500 NO₃⁻ D (Piloto de piezômetro · conferir edição e expressão)<br>SMEWW 4500 NO₃⁻ D ou 4110 B (Inventário 796/2026 · esclarecer relação entre os códigos) | smww4500no3d<br>smww4500no3dou4110b | Pendente | mg/L N-NO₃ | Como N a confirmar · Número ou limite | Base em N · aprovar localmente
Água | Nitrito | nitrite | Pendente | USEPA 8507 ou SMEWW 4110 B (Inventário de água 796/2026 · conferir transcrição e aplicação) | usepa8507ousmww4110b | Pendente | mg/L N-NO₂ | Número ou limite | Método e unidade · aprovar localmente
Água | Amônia | ammonia | Pendente | Sem sugestão confirmada | — | Pendente | mg/L N-NH₃ | Número ou limite | Método e unidade · aprovar localmente
Água | Cálcio | calcium | Pendente | SMEWW 3500 Ca B (Inventário de água 796/2026 · conferir transcrição e aplicação) | smww3500cab | Pendente | mg/L Ca | Número ou limite | Método e unidade · aprovar localmente
Água | Magnésio | magnesium | Pendente | SMEWW 3500 Mg B (Inventário de água 796/2026 · conferir transcrição e aplicação) | smww3500mgb | Pendente | mg/L Mg | Número ou limite | Método e unidade · aprovar localmente
Água | Manganês | manganese | Pendente | SMEWW 3500 Mn B (Inventário de água 796/2026 · conferir transcrição e aplicação) | smww3500mnb | Pendente | mg/L Mn | Número ou limite | Método e unidade · aprovar localmente
Água | Sulfato | sulfate | Pendente | USEPA 8051 ou SMEWW 4110 B (Inventário de água 796/2026 · conferir transcrição e aplicação) | usepa8051ousmww4110b | Pendente | mg/L SO₄ | Número ou limite | Método e unidade · aprovar localmente
Água | Coliformes totais | totalColiforms | Pendente | SMEWW 9222 B (Inventário de água 796/2026 · conferir transcrição e aplicação) | smww9222b | Pendente | 100 mL | Volume a confirmar · Presença ou ausência | Expressão e volume · aprovar localmente
Água | Coliformes termotolerantes | thermotolerantColiforms | Pendente | SMEWW 9221 F (Inventário de água 796/2026 · conferir transcrição e aplicação) | smww9221f | Pendente | 100 mL | Volume a confirmar · Presença ou ausência | Expressão e volume · aprovar localmente
Água | Escherichia coli | ecoli | Pendente | SMEWW 9221 F (Piloto de piezômetro · conferir edição e expressão) | smww9221f | Pendente | 100 mL | Volume a confirmar · Presença ou ausência | Expressão e volume · aprovar localmente

## C · Monitoramento de piezômetro — nitrato e E. coli

Água subterrânea — CONAMA 396/2008 · Anexo I · Uso ou enquadramento e base do nitrato

Matriz | Parâmetro | ID | Citação do piloto | Sugestão e fonte | Busca normalizada | Edição ou revisão local | Unidade | Base e resultado | Conferência
---|---|---|---|---|---|---|---|---|---
Água | Nitrato | nitrate | SMEWW 4500 NO₃⁻ D | SMEWW 4500 NO₃⁻ D (Piloto de piezômetro · conferir edição e expressão)<br>SMEWW 4500 NO₃⁻ D ou 4110 B (Inventário 796/2026 · esclarecer relação entre os códigos) | smww4500no3d<br>smww4500no3dou4110b | Pendente | mg/L N-NO₃ | Como N a confirmar · Número ou limite | Base em N · aprovar localmente
Água | Escherichia coli | ecoli | SMEWW 9221 F | SMEWW 9221 F (Piloto de piezômetro · conferir edição e expressão) | smww9221f | Pendente | 100 mL | Volume a confirmar · Presença ou ausência | Expressão e volume · aprovar localmente

## D · Monitoramento de corpo receptor — água superficial

Água superficial — CONAMA 357/2005 · Tipo de água, classe e condição do ambiente

Matriz | Parâmetro | ID | Citação do piloto | Sugestão e fonte | Busca normalizada | Edição ou revisão local | Unidade | Base e resultado | Conferência
---|---|---|---|---|---|---|---|---|---
Água | Corantes de origem antrópica | dyes | Pendente | Sem sugestão confirmada | — | Pendente | — | Visual | Método e unidade · aprovar localmente
Água | Materiais flutuantes | floating | Pendente | Sem sugestão confirmada | — | Pendente | — | Visual | Método e unidade · aprovar localmente
Água | Resíduos sólidos objetáveis | waste | Pendente | Sem sugestão confirmada | — | Pendente | — | Visual | Método e unidade · aprovar localmente
Água | Substâncias que comuniquem sabor ou odor | taste | Pendente | Sem sugestão confirmada | — | Pendente | — | Visual | Método e unidade · aprovar localmente
Água | Óleos e graxas (visual) | visualOil | Pendente | Sem sugestão confirmada | — | Pendente | — | Visual | Método e unidade · aprovar localmente
Água | Turbidez | turbidity | Pendente | SMEWW 2130 B (Inventário de água 796/2026 · conferir transcrição e aplicação)<br>EPA 180.1 (Catálogo EPA · confirmar aplicabilidade local) | smww2130b<br>epa1801 | Pendente | uT | Número ou limite | Método e unidade · aprovar localmente
Água | Temperatura da água | waterTemperature | Pendente | SMEWW 2550 B (Inventário de água 796/2026 · conferir transcrição e aplicação) | smww2550b | Pendente | °C | Número ou limite | Método e unidade · aprovar localmente
Água | Cor aparente | apparentColor | Pendente | SMEWW 2120 E (Piloto de água tratada · conferir edição) | smww2120e | Pendente | uH | Número ou limite | Método e unidade · aprovar localmente
Água | pH | ph | Pendente | SMEWW 4500 B (Inventário de água 796/2026 · conferir transcrição e aplicação) | smww4500b | Pendente | — | Número ou limite | Faixa e natureza · aprovar localmente
Água | Cloretos | chloride | Pendente | SMEWW 4500 Cl⁻ B ou 4110 B (Inventário de água 796/2026 · conferir transcrição e aplicação) | smww4500clbou4110b | Pendente | mg/L Cl | Número ou limite | Método e unidade · aprovar localmente
Água | Sólidos totais dissolvidos | tds | Pendente | SMEWW 2510 B (Inventário de água 796/2026 · conferir transcrição e aplicação) | smww2510b | Pendente | mg/L | Número ou limite | Método e unidade · aprovar localmente
Água | Fósforo total | phosphorus | Pendente | SMEWW 4500-P B (Modelo de laudo do painel · conferir aplicação) | smww4500pb | Pendente | mg/L | Número ou limite | Ambiente · aprovar localmente
Água | Nitrato | nitrate | Pendente | SMEWW 4500 NO₃⁻ D (Piloto de piezômetro · conferir edição e expressão)<br>SMEWW 4500 NO₃⁻ D ou 4110 B (Inventário 796/2026 · esclarecer relação entre os códigos) | smww4500no3d<br>smww4500no3dou4110b | Pendente | mg/L N-NO₃ | Como N a confirmar · Número ou limite | Base em N · aprovar localmente
Água | Nitrito | nitrite | Pendente | USEPA 8507 ou SMEWW 4110 B (Inventário de água 796/2026 · conferir transcrição e aplicação) | usepa8507ousmww4110b | Pendente | mg/L N-NO₂ | Número ou limite | Método e unidade · aprovar localmente
Água | Nitrogênio amoniacal total | ammoniacal | Pendente | SMEWW 4500-NH₃ D (Modelo de laudo do painel · conferir aplicação) | smww4500nh3d | Pendente | mg/L N | Número ou limite | pH da amostra · aprovar localmente
Água | Oxigênio dissolvido | dissolvedOxygen | Pendente | SMEWW 4500 O-C (Modelo de laudo do painel · conferir aplicação) | smww4500oc | Pendente | mg/L O₂ | Número ou limite | Mínimo · aprovar localmente
Água | DBO₅,₂₀ | bod | Pendente | Sem sugestão confirmada | — | Pendente | mg/L O₂ | Número ou limite | Método e unidade · aprovar localmente
Água | DQO | cod | Pendente | Sem sugestão confirmada | — | Pendente | mg/L O₂ | Número ou limite | Método e unidade · aprovar localmente
Água | Surfactantes | surfactants | Pendente | Sem sugestão confirmada | — | Pendente | mg/L | Número ou limite | Método e unidade · aprovar localmente
Água | Coliformes totais | totalColiforms | Pendente | SMEWW 9222 B (Inventário de água 796/2026 · conferir transcrição e aplicação) | smww9222b | Pendente | 100 mL | Volume a confirmar · Presença ou ausência | Expressão e volume · aprovar localmente
Água | Coliformes termotolerantes | thermotolerantColiforms | Pendente | SMEWW 9221 F (Inventário de água 796/2026 · conferir transcrição e aplicação) | smww9221f | Pendente | 100 mL | Volume a confirmar · Presença ou ausência | Expressão e volume · aprovar localmente
Água | Escherichia coli | ecoli | Pendente | SMEWW 9221 F (Piloto de piezômetro · conferir edição e expressão) | smww9221f | Pendente | 100 mL | Volume a confirmar · Presença ou ausência | Expressão e volume · aprovar localmente

## E · Esgoto bruto — caracterização de entrada

CONAMA 430/2011 · citação do piloto · Etapa do tratamento

Matriz | Parâmetro | ID | Citação do piloto | Sugestão e fonte | Busca normalizada | Edição ou revisão local | Unidade | Base e resultado | Conferência
---|---|---|---|---|---|---|---|---|---
Esgoto bruto · entrada | Turbidez | turbidity | Pendente | SMEWW 2130 B (Inventário de água 796/2026 · conferir transcrição e aplicação)<br>EPA 180.1 (Catálogo EPA · confirmar aplicabilidade local) | smww2130b<br>epa1801 | Pendente | uT | Número ou limite | Método e unidade · aprovar localmente
Esgoto bruto · entrada | Temperatura da água | waterTemperature | Pendente | SMEWW 2550 B (Inventário de água 796/2026 · conferir transcrição e aplicação) | smww2550b | Pendente | °C | Número ou limite | Método e unidade · aprovar localmente
Esgoto bruto · entrada | Cor verdadeira | trueColor | Pendente | Sem sugestão confirmada | — | Pendente | uH | Número ou limite | Método e unidade · aprovar localmente
Esgoto bruto · entrada | pH | ph | Pendente | SMEWW 4500 B (Inventário de água 796/2026 · conferir transcrição e aplicação) | smww4500b | Pendente | — | Número ou limite | Faixa e natureza · aprovar localmente
Esgoto bruto · entrada | Alcalinidade total | alkalinity | Pendente | SMEWW 2320 B (Inventário de água 796/2026 · conferir transcrição e aplicação) | smww2320b | Pendente | mg/L CaCO₃ | Número ou limite | Método e unidade · aprovar localmente
Esgoto bruto · entrada | Cloretos | chloride | Pendente | SMEWW 4500 Cl⁻ B ou 4110 B (Inventário de água 796/2026 · conferir transcrição e aplicação) | smww4500clbou4110b | Pendente | mg/L Cl | Número ou limite | Método e unidade · aprovar localmente
Esgoto bruto · entrada | Dureza total | hardness | Pendente | SMEWW 2340 C (Inventário de água 796/2026 · conferir transcrição e aplicação) | smww2340c | Pendente | mg/L CaCO₃ | Número ou limite | Método e unidade · aprovar localmente
Esgoto bruto · entrada | Sólidos sedimentáveis (massa) | settledMass | Pendente | Sem sugestão confirmada | — | Pendente | mg/L | Número ou limite | Base mássica · aprovar localmente
Esgoto bruto · entrada | Sólidos totais dissolvidos | tds | Pendente | SMEWW 2510 B (Inventário de água 796/2026 · conferir transcrição e aplicação) | smww2510b | Pendente | mg/L | Número ou limite | Método e unidade · aprovar localmente
Esgoto bruto · entrada | Sólidos totais | solids | Pendente | Sem sugestão confirmada | — | Pendente | mg/L | Número ou limite | Método e unidade · aprovar localmente
Esgoto bruto · entrada | Sólidos voláteis totais | volatile | Pendente | Sem sugestão confirmada | — | Pendente | mg/L | Número ou limite | Método e unidade · aprovar localmente
Esgoto bruto · entrada | Sólidos suspensos totais | tss | Pendente | Sem sugestão confirmada | — | Pendente | mg/L | Número ou limite | Método e unidade · aprovar localmente
Esgoto bruto · entrada | Sólidos fixos totais | fixed | Pendente | Sem sugestão confirmada | — | Pendente | mg/L | Número ou limite | Método e unidade · aprovar localmente
Esgoto bruto · entrada | Fósforo total | phosphorus | Pendente | SMEWW 4500-P B (Modelo de laudo do painel · conferir aplicação) | smww4500pb | Pendente | mg/L | Número ou limite | Ambiente · aprovar localmente
Esgoto bruto · entrada | Nitrato | nitrate | Pendente | SMEWW 4500 NO₃⁻ D (Piloto de piezômetro · conferir edição e expressão)<br>SMEWW 4500 NO₃⁻ D ou 4110 B (Inventário 796/2026 · esclarecer relação entre os códigos) | smww4500no3d<br>smww4500no3dou4110b | Pendente | mg/L N-NO₃ | Como N a confirmar · Número ou limite | Base em N · aprovar localmente
Esgoto bruto · entrada | Nitrito | nitrite | Pendente | USEPA 8507 ou SMEWW 4110 B (Inventário de água 796/2026 · conferir transcrição e aplicação) | usepa8507ousmww4110b | Pendente | mg/L N-NO₂ | Número ou limite | Método e unidade · aprovar localmente
Esgoto bruto · entrada | Manganês | manganese | Pendente | SMEWW 3500 Mn B (Inventário de água 796/2026 · conferir transcrição e aplicação) | smww3500mnb | Pendente | mg/L Mn | Número ou limite | Método e unidade · aprovar localmente
Esgoto bruto · entrada | Nitrogênio amoniacal total | ammoniacal | Pendente | SMEWW 4500-NH₃ D (Modelo de laudo do painel · conferir aplicação) | smww4500nh3d | Pendente | mg/L N | Número ou limite | pH da amostra · aprovar localmente
Esgoto bruto · entrada | Oxigênio dissolvido | dissolvedOxygen | Pendente | SMEWW 4500 O-C (Modelo de laudo do painel · conferir aplicação) | smww4500oc | Pendente | mg/L O₂ | Número ou limite | Mínimo · aprovar localmente
Esgoto bruto · entrada | DBO₅,₂₀ | bod | Pendente | Sem sugestão confirmada | — | Pendente | mg/L O₂ | Número ou limite | Método e unidade · aprovar localmente
Esgoto bruto · entrada | DQO | cod | Pendente | Sem sugestão confirmada | — | Pendente | mg/L O₂ | Número ou limite | Método e unidade · aprovar localmente
Esgoto bruto · entrada | Surfactantes | surfactants | Pendente | Sem sugestão confirmada | — | Pendente | mg/L | Número ou limite | Método e unidade · aprovar localmente
Esgoto bruto · entrada | Óleos e graxas quantitativos | oilGrease | Pendente | Sem sugestão confirmada | — | Pendente | mg/L | Número ou limite | Método e unidade · aprovar localmente
Esgoto bruto · entrada | Coliformes totais | totalColiforms | Pendente | SMEWW 9222 B (Inventário de água 796/2026 · conferir transcrição e aplicação) | smww9222b | Pendente | 100 mL | Volume a confirmar · Presença ou ausência | Expressão e volume · aprovar localmente
Esgoto bruto · entrada | Coliformes termotolerantes | thermotolerantColiforms | Pendente | SMEWW 9221 F (Inventário de água 796/2026 · conferir transcrição e aplicação) | smww9221f | Pendente | 100 mL | Volume a confirmar · Presença ou ausência | Expressão e volume · aprovar localmente
Esgoto bruto · entrada | Escherichia coli | ecoli | Pendente | SMEWW 9221 F (Piloto de piezômetro · conferir edição e expressão) | smww9221f | Pendente | 100 mL | Volume a confirmar · Presença ou ausência | Expressão e volume · aprovar localmente

## F · Solo ambiental — hidrocarbonetos, óleos e surfactantes

CONAMA 420/2009 · Cenário de uso e tipo de valor orientador

Matriz | Parâmetro | ID | Citação do piloto | Sugestão e fonte | Busca normalizada | Edição ou revisão local | Unidade | Base e resultado | Conferência
---|---|---|---|---|---|---|---|---|---
Solo ambiental | pH | soilPh | Pendente | Sem sugestão confirmada | — | Pendente | — | Número ou limite | Método e unidade · aprovar localmente
Solo ambiental | Surfactantes | soilSurf | Pendente | Sem sugestão confirmada | — | Pendente | mg/kg | Número ou limite | Método e unidade · aprovar localmente
Solo ambiental | Óleos e graxas totais | soilOil | EPA 9071B | EPA 9071B (Piloto de solo ambiental · EPA, conferir fração e base) | epa9071b | Pendente | mg/kg | Número ou limite | Método e unidade · aprovar localmente
Solo ambiental | Óleos minerais | mineralOil | Pendente | Sem sugestão confirmada | — | Pendente | mg/kg | Número ou limite | Método e unidade · aprovar localmente
Solo ambiental | Óleos vegetais e gorduras animais | plantOil | Pendente | Sem sugestão confirmada | — | Pendente | mg/kg | Número ou limite | Método e unidade · aprovar localmente
Solo ambiental | Benzeno | benzene | Pendente | Sem sugestão confirmada | — | Pendente | µg/kg | Número ou limite | Método e unidade · aprovar localmente
Solo ambiental | Etilbenzeno | ethylbenzene | Pendente | Sem sugestão confirmada | — | Pendente | µg/kg | Número ou limite | Método e unidade · aprovar localmente
Solo ambiental | Tolueno | toluene | Pendente | Sem sugestão confirmada | — | Pendente | µg/kg | Número ou limite | Método e unidade · aprovar localmente
Solo ambiental | Xileno total | xylene | Pendente | Sem sugestão confirmada | — | Pendente | µg/kg | Número ou limite | Método e unidade · aprovar localmente

## G · Fertilidade do solo — análise agronômica

IN MAPA nº 2 de 09/10/2008 · confirmar citação · Tabela regional adotada

Matriz | Parâmetro | ID | Citação do piloto | Sugestão e fonte | Busca normalizada | Edição ou revisão local | Unidade | Base e resultado | Conferência
---|---|---|---|---|---|---|---|---|---
Solo agronômico | pH (CaCl₂) | soil-0 | Pendente | Manual de Métodos de Análise de Solo, Embrapa, 2017 (Piloto agronômico · confirmar capítulo e procedimento) | manualdemetodosdeanalisedesoloembrapa2017 | 3ª ed. 2017 · capítulo pendente | — | Registro final | Resultado final · Método e unidade · aprovar localmente
Solo agronômico | C.E. | soil-1 | Pendente | Manual de Métodos de Análise de Solo, Embrapa, 2017 (Piloto agronômico · confirmar capítulo e procedimento) | manualdemetodosdeanalisedesoloembrapa2017 | 3ª ed. 2017 · capítulo pendente | µS/cm | Registro final | Resultado final · Método e unidade · aprovar localmente
Solo agronômico | Ca | soil-2 | Pendente | Manual de Métodos de Análise de Solo, Embrapa, 2017 (Piloto agronômico · confirmar capítulo e procedimento) | manualdemetodosdeanalisedesoloembrapa2017 | 3ª ed. 2017 · capítulo pendente | cmolc/dm³ | Registro final | Resultado final · Método e unidade · aprovar localmente
Solo agronômico | Mg | soil-3 | Pendente | Manual de Métodos de Análise de Solo, Embrapa, 2017 (Piloto agronômico · confirmar capítulo e procedimento) | manualdemetodosdeanalisedesoloembrapa2017 | 3ª ed. 2017 · capítulo pendente | cmolc/dm³ | Registro final | Resultado final · Método e unidade · aprovar localmente
Solo agronômico | Ca + Mg | soil-4 | Pendente | Manual de Métodos de Análise de Solo, Embrapa, 2017 (Piloto agronômico · confirmar capítulo e procedimento) | manualdemetodosdeanalisedesoloembrapa2017 | 3ª ed. 2017 · capítulo pendente | cmolc/dm³ | Registro final | Indicador ou cálculo a confirmar · Método e unidade · aprovar localmente
Solo agronômico | Al | soil-5 | Pendente | Manual de Métodos de Análise de Solo, Embrapa, 2017 (Piloto agronômico · confirmar capítulo e procedimento) | manualdemetodosdeanalisedesoloembrapa2017 | 3ª ed. 2017 · capítulo pendente | cmolc/dm³ | Registro final | Resultado final · Método e unidade · aprovar localmente
Solo agronômico | H + Al | soil-6 | Pendente | Manual de Métodos de Análise de Solo, Embrapa, 2017 (Piloto agronômico · confirmar capítulo e procedimento) | manualdemetodosdeanalisedesoloembrapa2017 | 3ª ed. 2017 · capítulo pendente | cmolc/dm³ | Registro final | Resultado final · Método e unidade · aprovar localmente
Solo agronômico | CTC | soil-36 | Pendente | Manual de Métodos de Análise de Solo, Embrapa, 2017 (Piloto agronômico · confirmar capítulo e procedimento) | manualdemetodosdeanalisedesoloembrapa2017 | 3ª ed. 2017 · capítulo pendente | cmolc/dm³ | Registro final | Indicador ou cálculo a confirmar · Indicador · aprovar localmente
Solo agronômico | P (Mehlich I) | soil-8 | Pendente | Manual de Métodos de Análise de Solo, Embrapa, 2017 (Piloto agronômico · confirmar capítulo e procedimento) | manualdemetodosdeanalisedesoloembrapa2017 | 3ª ed. 2017 · capítulo pendente | mg/dm³ | Registro final | Resultado final · Método e unidade · aprovar localmente
Solo agronômico | K | soil-9 | Pendente | Manual de Métodos de Análise de Solo, Embrapa, 2017 (Piloto agronômico · confirmar capítulo e procedimento) | manualdemetodosdeanalisedesoloembrapa2017 | 3ª ed. 2017 · capítulo pendente | cmolc/dm³ | Registro final | Resultado final · Método e unidade · aprovar localmente
Solo agronômico | K | soil-10 | Pendente | Manual de Métodos de Análise de Solo, Embrapa, 2017 (Piloto agronômico · confirmar capítulo e procedimento) | manualdemetodosdeanalisedesoloembrapa2017 | 3ª ed. 2017 · capítulo pendente | mg/dm³ | Registro final | Resultado final · Método e unidade · aprovar localmente
Solo agronômico | Mat. orgânica | soil-11 | Pendente | Manual de Métodos de Análise de Solo, Embrapa, 2017 (Piloto agronômico · confirmar capítulo e procedimento) | manualdemetodosdeanalisedesoloembrapa2017 | 3ª ed. 2017 · capítulo pendente | % | Registro final | Resultado final · Método e unidade · aprovar localmente
Solo agronômico | Mat. orgânica | soil-12 | Pendente | Manual de Métodos de Análise de Solo, Embrapa, 2017 (Piloto agronômico · confirmar capítulo e procedimento) | manualdemetodosdeanalisedesoloembrapa2017 | 3ª ed. 2017 · capítulo pendente | g/kg | Registro final | Resultado final · Método e unidade · aprovar localmente
Solo agronômico | SB | soil-13 | Pendente | Manual de Métodos de Análise de Solo, Embrapa, 2017 (Piloto agronômico · confirmar capítulo e procedimento) | manualdemetodosdeanalisedesoloembrapa2017 | 3ª ed. 2017 · capítulo pendente | cmolc/dm³ | Registro final | Indicador ou cálculo a confirmar · SB · aprovar localmente
Solo agronômico | C.O.T. | soil-14 | Pendente | Manual de Métodos de Análise de Solo, Embrapa, 2017 (Piloto agronômico · confirmar capítulo e procedimento) | manualdemetodosdeanalisedesoloembrapa2017 | 3ª ed. 2017 · capítulo pendente | % | Registro final | Resultado final · Relação com MO · aprovar localmente
Solo agronômico | C.O.T. | soil-15 | Pendente | Manual de Métodos de Análise de Solo, Embrapa, 2017 (Piloto agronômico · confirmar capítulo e procedimento) | manualdemetodosdeanalisedesoloembrapa2017 | 3ª ed. 2017 · capítulo pendente | g/kg | Registro final | Resultado final · Relação com MO · aprovar localmente
Solo agronômico | Saturação por Al (m%) | soil-16 | Pendente | Manual de Métodos de Análise de Solo, Embrapa, 2017 (Piloto agronômico · confirmar capítulo e procedimento) | manualdemetodosdeanalisedesoloembrapa2017 | 3ª ed. 2017 · capítulo pendente | % | Registro final | Indicador ou cálculo a confirmar · Método e unidade · aprovar localmente
Solo agronômico | Saturação por bases (V%) | soil-17 | Pendente | Manual de Métodos de Análise de Solo, Embrapa, 2017 (Piloto agronômico · confirmar capítulo e procedimento) | manualdemetodosdeanalisedesoloembrapa2017 | 3ª ed. 2017 · capítulo pendente | % | Registro final | Indicador ou cálculo a confirmar · Método e unidade · aprovar localmente
Solo agronômico | Ca/Mg | soil-18 | Pendente | Manual de Métodos de Análise de Solo, Embrapa, 2017 (Piloto agronômico · confirmar capítulo e procedimento) | manualdemetodosdeanalisedesoloembrapa2017 | 3ª ed. 2017 · capítulo pendente | — | Registro final | Indicador ou cálculo a confirmar · Método e unidade · aprovar localmente
Solo agronômico | Ca/CTC | soil-19 | Pendente | Manual de Métodos de Análise de Solo, Embrapa, 2017 (Piloto agronômico · confirmar capítulo e procedimento) | manualdemetodosdeanalisedesoloembrapa2017 | 3ª ed. 2017 · capítulo pendente | % | Registro final | Indicador ou cálculo a confirmar · Método e unidade · aprovar localmente
Solo agronômico | Mg/CTC | soil-20 | Pendente | Manual de Métodos de Análise de Solo, Embrapa, 2017 (Piloto agronômico · confirmar capítulo e procedimento) | manualdemetodosdeanalisedesoloembrapa2017 | 3ª ed. 2017 · capítulo pendente | % | Registro final | Indicador ou cálculo a confirmar · Método e unidade · aprovar localmente
Solo agronômico | (H + Al)/CTC | soil-21 | Pendente | Manual de Métodos de Análise de Solo, Embrapa, 2017 (Piloto agronômico · confirmar capítulo e procedimento) | manualdemetodosdeanalisedesoloembrapa2017 | 3ª ed. 2017 · capítulo pendente | % | Registro final | Indicador ou cálculo a confirmar · Método e unidade · aprovar localmente
Solo agronômico | K/CTC | soil-22 | Pendente | Manual de Métodos de Análise de Solo, Embrapa, 2017 (Piloto agronômico · confirmar capítulo e procedimento) | manualdemetodosdeanalisedesoloembrapa2017 | 3ª ed. 2017 · capítulo pendente | % | Registro final | Indicador ou cálculo a confirmar · Método e unidade · aprovar localmente
Solo agronômico | Argila | soil-23 | Pendente | Manual de Métodos de Análise de Solo, Embrapa, 2017 (Piloto agronômico · confirmar capítulo e procedimento) | manualdemetodosdeanalisedesoloembrapa2017 | 3ª ed. 2017 · capítulo pendente | % | Registro final | Resultado final · Método e unidade · aprovar localmente
Solo agronômico | Argila | soil-24 | Pendente | Manual de Métodos de Análise de Solo, Embrapa, 2017 (Piloto agronômico · confirmar capítulo e procedimento) | manualdemetodosdeanalisedesoloembrapa2017 | 3ª ed. 2017 · capítulo pendente | g/kg | Registro final | Resultado final · Método e unidade · aprovar localmente
Solo agronômico | Silte | soil-25 | Pendente | Manual de Métodos de Análise de Solo, Embrapa, 2017 (Piloto agronômico · confirmar capítulo e procedimento) | manualdemetodosdeanalisedesoloembrapa2017 | 3ª ed. 2017 · capítulo pendente | % | Registro final | Resultado final · Método e unidade · aprovar localmente
Solo agronômico | Silte | soil-26 | Pendente | Manual de Métodos de Análise de Solo, Embrapa, 2017 (Piloto agronômico · confirmar capítulo e procedimento) | manualdemetodosdeanalisedesoloembrapa2017 | 3ª ed. 2017 · capítulo pendente | g/kg | Registro final | Resultado final · Método e unidade · aprovar localmente
Solo agronômico | Areia | soil-27 | Pendente | Manual de Métodos de Análise de Solo, Embrapa, 2017 (Piloto agronômico · confirmar capítulo e procedimento) | manualdemetodosdeanalisedesoloembrapa2017 | 3ª ed. 2017 · capítulo pendente | % | Registro final | Resultado final · Método e unidade · aprovar localmente
Solo agronômico | Areia | soil-28 | Pendente | Manual de Métodos de Análise de Solo, Embrapa, 2017 (Piloto agronômico · confirmar capítulo e procedimento) | manualdemetodosdeanalisedesoloembrapa2017 | 3ª ed. 2017 · capítulo pendente | g/kg | Registro final | Resultado final · Método e unidade · aprovar localmente
Solo agronômico | S–SO₄ | soil-29 | Pendente | Manual de Métodos de Análise de Solo, Embrapa, 2017 (Piloto agronômico · confirmar capítulo e procedimento) | manualdemetodosdeanalisedesoloembrapa2017 | 3ª ed. 2017 · capítulo pendente | mg/dm³ | Registro final | Resultado final · Método e unidade · aprovar localmente
Solo agronômico | B | soil-30 | Pendente | Manual de Métodos de Análise de Solo, Embrapa, 2017 (Piloto agronômico · confirmar capítulo e procedimento) | manualdemetodosdeanalisedesoloembrapa2017 | 3ª ed. 2017 · capítulo pendente | mg/dm³ | Registro final | Resultado final · Método e unidade · aprovar localmente
Solo agronômico | Cu | soil-31 | Pendente | Manual de Métodos de Análise de Solo, Embrapa, 2017 (Piloto agronômico · confirmar capítulo e procedimento) | manualdemetodosdeanalisedesoloembrapa2017 | 3ª ed. 2017 · capítulo pendente | mg/dm³ | Registro final | Resultado final · Método e unidade · aprovar localmente
Solo agronômico | Fe | soil-32 | Pendente | Manual de Métodos de Análise de Solo, Embrapa, 2017 (Piloto agronômico · confirmar capítulo e procedimento) | manualdemetodosdeanalisedesoloembrapa2017 | 3ª ed. 2017 · capítulo pendente | mg/dm³ | Registro final | Resultado final · Método e unidade · aprovar localmente
Solo agronômico | Mn | soil-33 | Pendente | Manual de Métodos de Análise de Solo, Embrapa, 2017 (Piloto agronômico · confirmar capítulo e procedimento) | manualdemetodosdeanalisedesoloembrapa2017 | 3ª ed. 2017 · capítulo pendente | mg/dm³ | Registro final | Resultado final · Método e unidade · aprovar localmente
Solo agronômico | Zn | soil-34 | Pendente | Manual de Métodos de Análise de Solo, Embrapa, 2017 (Piloto agronômico · confirmar capítulo e procedimento) | manualdemetodosdeanalisedesoloembrapa2017 | 3ª ed. 2017 · capítulo pendente | mg/dm³ | Registro final | Resultado final · Método e unidade · aprovar localmente
Solo agronômico | Na | soil-35 | Pendente | Manual de Métodos de Análise de Solo, Embrapa, 2017 (Piloto agronômico · confirmar capítulo e procedimento) | manualdemetodosdeanalisedesoloembrapa2017 | 3ª ed. 2017 · capítulo pendente | mg/dm³ | Registro final | Resultado final · Método e unidade · aprovar localmente

## Roteiro de homologação do piezômetro

1. Entre como ADMIN no laboratório de teste. Abra Cadastros e OS → Métodos de bancada → Água e efluentes → Pacotes de ensaios → Criar pacote a partir de um serviço.
2. Informe “piezômetro” na origem e “monitoramento” na finalidade. Escolha o serviço de nitrato e E. coli.
3. Na linha Nitrato, abra a busca e digite `SMWW 4500 NO3 D`. Confira a unidade como N. Se a versão local ainda não existir, escolha “Configurar para este laboratório” em SMEWW 4500 NO₃⁻ D. Complete código, edição ou revisão, referência do procedimento e motivo. Salve, teste um caso conhecido e encaminhe para aprovação. A citação dupla do inventário permanece separada da citação específica do piezômetro.
4. Em Pacotes de ensaios, use “Continuar rascunho local”. Repita para SMEWW 9221 F em Escherichia coli. Confira a expressão e o volume definidos pelo laboratório. Uma forma quantitativa precisa de versão própria compatível.
5. Confira a cobertura de duas linhas. Em Prévia do relatório, confira a fonte Água subterrânea — CONAMA 396/2008 · Anexo I e o uso aplicável. Use “Usar fonte citada e revisar critérios” se conferida e preencha o contexto. Deixe pendente o que ainda não foi confirmado. Aprove o pacote.
6. Na bancada da OS, selecione uma amostra de água aceita, aplique o pacote e confira versões e métodos. Na ficha, confira resultados, origem e data. Uma troca exige uma versão aprovada compatível, justificativa e nova revisão. Após aprovação, aplique os ensaios ao rascunho e abra a prévia em PDF.
7. Confira os códigos na coluna Método analítico e a CONAMA na coluna Referência / VMP. No segundo laboratório, confirme que a biblioteca está disponível e as versões do primeiro laboratório não aparecem.

### Escopo da implementação

A identificação analítica é texto aprovado por campo da versão de bancada, incluindo edição ou revisão quando informadas. Cada pacote novo registra o código na definição JSON. A OS aponta para o pacote e a versão da ficha. A revisão armazena a leitura, o procedimento executado e a eventual substituição. O PDF usa o resultado aprovado. Versões antigas continuam legíveis sem preenchimento retroativo. Nenhuma migração adicional foi criada.

A validação dos sete modelos usou dados fictícios e um rascunho montado pelo teste de integração. As prévias são exemplos sem assinatura. Não usar os POPs fictícios como referências reais.
