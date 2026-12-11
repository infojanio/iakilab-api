# Análise de solo — LabMoura

Na matriz **Solo**, acesse **Gerenciar métodos → Criar Análise de solo — LabMoura**. Configure o procedimento, os parâmetros obrigatórios e as unidades de reporte. Teste um caso conhecido e aprove a versão. Em **Planejar ensaios**, escolha uma versão e os parâmetros contratados para as amostras aceitas. Atribua **Indicadores de fertilidade** separadamente quando contratado.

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
