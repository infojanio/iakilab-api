# Análise de solo — LabMoura

Na matriz **Solo**, acesse **Gerenciar métodos → Modelos de partida → Análise de solo — registro completo de resultados → Criar cópia local**. Configure o procedimento, os parâmetros obrigatórios e as unidades de reporte. Teste um caso conhecido e aprove a versão. Em **Planejar ensaios**, escolha uma versão e os parâmetros contratados para as amostras aceitas. Atribua **Fertilidade do solo — cálculo de indicadores** separadamente quando contratado.

Na ficha primária, registre o resultado original, a unidade, a data e a técnica executada. Onde houver duas apresentações, habilite a conversão somente na versão aprovada. **Não realizado** exige motivo. Um qualificador permanece na ficha e no laudo e uma entrada qualificada de fertilidade exige decisão técnica antes da aprovação do cálculo.

Na ficha de fertilidade, escolha **Origem das entradas** para vincular a revisão da ficha primária da própria amostra. A prévia pode usar uma origem em rascunho. Para revisar e aprovar os indicadores, selecione novamente a revisão primária após a aprovação. Ao trocar a revisão, confira e salve um novo cálculo. Em **Preparar laudo**, aplique os ensaios aprovados e confira as diferenças antes de salvar. Amostras com somente a ficha primária podem seguir sem indicadores.

## Cobertura

| Linhas no PDF | ID de catálogo / vínculo | Unidade |
| --- | --- | --- |
| pH (CaCl₂), C.E. | soil-0, soil-1 | Adimensional, µS/cm |
| Ca, Mg, Al, H + Al | soil-2, soil-3, soil-5, soil-6 | cmolc/dm³ |
| P (Mehlich I) | soil-8 | mg/dm³ |
| K | soil-9 e soil-10 | cmolc/dm³ e mg/dm³ quando selecionados |
| Matéria orgânica, C.O.T. | soil-11/12 e soil-14/15 | % e g/kg quando selecionados |
| Argila, silte, areia | soil-23/24, soil-25/26 e soil-27/28 | % e g/kg quando selecionados |
| S–SO₄, B, Cu, Fe, Mn, Zn, Na | soil-29 a soil-35 | mg/dm³ |
| Ca + Mg, SB, CTC a pH 7 (T), CTC efetiva (t) | Ficha aprovada de fertilidade | cmolc/dm³ |
| V, m, Ca/T, Mg/T, K/T e (H + Al)/T | Ficha aprovada de fertilidade | % |
| Ca/Mg | Ficha aprovada de fertilidade | Adimensional |

## Conferência técnica

- Confirme o procedimento de cada analito, a unidade de origem, as casas decimais e se o laudo precisa da segunda apresentação. A opção de duas unidades começa desativada. Quando aprovada, as conversões são K ÷ 391 de mg/dm³ para cmolc/dm³, ou o inverso, e % × 10 para g/kg, ou o inverso. Cada conversão guarda valor, unidade, fator e precisão. Matéria orgânica e C.O.T. são leituras independentes.
- Para o cálculo de fertilidade, o perfil aprovado controla a inclusão de Na e a aceitação de K e Na em massa. Os divisores de carga são 391 para K e 230 para Na. O serviço original calcula SB, T, t, V, m e as proporções.
- Na amostra histórica 250143, a SB publicada de 8,61 não é reproduzida com os teores impressos. A antiga linha “CTC/Efetiva” de 11,74 coincide com a SB publicada mais H + Al, relação usada para T. Esses pontos requerem conferência da responsável técnica. Os cálculos novos preservam a separação entre T e t.
- O vínculo usa o ID da ficha primária, a amostra e a revisão. Uma versão posterior torna os indicadores vinculados pendentes de nova conferência. PDFs emitidos seguem o fluxo de retificação.

## Conferência do PDF histórico e do piloto local

O PDF de referência tem uma amostra, com 25 resultados na primeira página e 11 na continuação. A coluna de posição abaixo segue a leitura do documento. Os valores mantêm as casas impressas para facilitar a comparação. Não foi localizada uma planilha aprovada que identifique a origem ou o arredondamento de cada valor. O quadro mapeia as opções do sistema. Os números não são padrões de aceitação.

| Posição | Rótulo e valor impresso | Unidade | Origem proposta e observação |
| --- | --- | --- | --- |
| 01 | Ph (CaCl2) 4,80 | Un | Primário 0, pH em CaCl₂, adimensional no modelo |
| 02 | C.E 19,69 | µS/cm | Primário 1 |
| 03 | Ca 2,7 | cmolc/dm³ | Primário 2 |
| 04 | Mg 1,7 | cmolc/dm³ | Primário 3 |
| 05 | Ca + Mg 4,4 | cmolc/dm³ | Soma calculada ou primário 4 |
| 06 | Al 0,1 | cmolc/dm³ | Primário 5 |
| 07 | H + Al 3,13 | cmolc/dm³ | Primário 6 |
| 08 | CTC/Efetiva 11,74 | cmolc/dm³ | Conferir T e t separadamente |
| 09 | P(Mehlich I) 0,10 | mg/dm³ | Primário 8, extrator Mehlich I |
| 10 | K 0,214 | cmolc/dm³ | Primário 9 |
| 11 | K 83,46 | mg/dm³ | Primário 10 ou conversão. 0,214 × 391 resulta em 83,674 |
| 12 | Mat.Org 0,34 | % | Primário 11 |
| 13 | Mat.Org 3,49 | g/kg | Primário 12. O valor percentual impresso produziria 3,40 |
| 14 | SB 8,61 | cmolc/dm³ | Indicador ou primário 13. Com Na impresso, a soma resulta em 4,63 |
| 15 | C.O.T 0,20 | % | Primário 14 |
| 16 | C.O.T 2,02 | g/kg | Primário 15. O valor percentual impresso produziria 2,00 |
| 17 | Sat.Al (M%) 1,15 | % | m ou primário 16 |
| 18 | Sat.Base (v%) 73,35 | % | V ou primário 17 |
| 19 | Ca/Mg 1,59 | % | Razão ou primário 18. Confirmar a unidade, adimensional no cálculo |
| 20 | Ca/CTC 22,99 | % | Ca/T ou primário 19 |
| 21 | Mg/CTC 14,48 | % | Mg/T ou primário 20 |
| 22 | (H + Al)/CTC 26,65 | % | (H + Al)/T ou primário 21 |
| 23 | K/CTC 1,82 | % | K/T ou primário 22 |
| 24 | Argila 15,0 | % | Primário 23 |
| 25 | Argila 150 | g/kg | Primário 24 ou conversão |
| 26 | Silte 27,55 | % | Primário 25 |
| 27 | Silte 275,5 | g/kg | Primário 26 ou conversão |
| 28 | Areia 57,45 | % | Primário 27 |
| 29 | Areia 574,5 | g/kg | Primário 28 ou conversão |
| 30 | S- SO4 2,75 | mg/dm³ | Primário 29, S–SO₄ |
| 31 | B 0,16 | mg/dm³ | Primário 30 |
| 32 | Cu 3,2 | mg/dm³ | Primário 31 |
| 33 | Fe 29 | mg/dm³ | Primário 32 |
| 34 | Mn 12,1 | mg/dm³ | Primário 33 |
| 35 | Zn 1 | mg/dm³ | Primário 34 |
| 36 | Na 4 | mg/dm³ | Primário 35. Confirmar inclusão na SB |

Os números de primário correspondem ao sufixo da chave soil-*. Os rótulos identificam CaCl₂ e Mehlich I. Para os demais itens, solicitar o procedimento ou extrator por parâmetro, valores originais com precisão integral, regras para arredondamento e referências por finalidade. Não inferir VMP das faixas de interpretação sem aprovação.

Com a SB histórica, T seria 11,74 e t seria 8,71. A decisão afeta m, V e as proporções. O piloto local usou dados fictícios em duas profundidades, com T e t separados. A tabela do sistema agrupa até três amostras por vez e inclui procedimento e referência quando disponíveis. A quebra de páginas varia com os textos. A reprodução integral do documento histórico permanece pendente de validação técnica e visual.
