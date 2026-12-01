# Relatório de interface e usabilidade do IAkiLab

**30 de novembro de 2026 · Painel local · Conta de administração do laboratório**

O fluxo já conecta ordens de serviço, rotas, amostras e laudos. A página da OS destaca a próxima tarefa, e o cronograma reúne planejamento, ficha, etiquetas e despacho. As prioridades são manter a sessão durante o trabalho, apresentar o estado real do sistema e reduzir o esforço para localizar registros e resolver pendências.

## Melhorias prioritárias

| Prioridade | Achado | Próxima entrega e critério de aceite |
| --- | --- | --- |
| Alta | Uma sequência de recargas completas redirecionou o painel para o login. O navegador recebeu HTTP 429 em `POST /sessions/refresh`. A rota de renovação tem limite de 10 chamadas por minuto, e o painel trata qualquer erro de renovação como fim da sessão. A navegação interna do painel funcionou na repetição. | Diferenciar expiração de indisponibilidade ou limitação temporária. Coordenar a renovação entre abas e preservar o destino pretendido ao autenticar novamente. Testar recargas e duas abas, incluindo resposta 429, sem perder o contexto de trabalho. |
| Alta | O login autenticou a conta, mas a tela ainda declara que o acesso depende da conexão com a API. A tela de Configurações usa textos fixos de demonstração para ambiente, persistência e integrações. | Mostrar no painel autenticado o laboratório selecionado e o estado real das integrações. Reservar os textos demonstrativos para o modo demonstração. Conferir os dois modos com os mesmos fluxos de entrada. |
| Alta | O despacho expõe o campo manual de aparelhos, o seletor de aparelhos cadastrados, a associação de lotes, a avaliação e o histórico de frascos no mesmo formulário. No ambiente testado, aparelho e lote estavam vazios no cadastro, e o formulário apresentava a preparação sem um atalho direto para resolver essa ausência. | Destacar junto ao botão de confirmação o que bloqueia a saída e onde regularizar. Oferecer atalhos para cadastrar aparelho, registrar verificação e preparar lote. Ao retornar, restaurar a seleção e os materiais já preenchidos. |
| Média | Na visão geral, os indicadores são informativos e o único botão principal cria um laudo. As pendências que aparecem na OS e no cronograma exigem navegar para outros módulos sem atalho no painel inicial. | Transformar os indicadores em atalhos para listas filtradas e destacar as próximas ações do dia, como rotas pendentes e amostras aguardando recebimento. |
| Média | Em 390 px, as tabelas do cronograma, de amostras e de laudos são mais largas que a tela. Os campos secundários da visão geral também têm pouca ênfase visual no desktop. | Manter código, situação e ação acessíveis em tela estreita, com colunas secundárias recolhidas ou rolagem sinalizada. Aumentar a legibilidade dos rótulos menores e verificar contraste e foco visível no reteste. |
| Média | A OS lista cartões com filtros de situação, mas não oferece busca por número, cliente ou unidade nessa tela. A lista de clientes visitada também não ofereceu busca. | Adicionar busca consistente com os filtros, resultado zero com ação de limpar e preservação do filtro ao voltar de um detalhe. |
| Média | Na OS percorrida, **Concluir visita** apareceu tanto na próxima tarefa quanto no painel da visita. A navegação também combina **Validação**, **Laudos** e **Novo laudo**, enquanto a fila de Validação manda o usuário para uma listagem separada. | Consolidar a ação primária da OS em um lugar. Mostrar a fila real dentro de Validação, com quantidade, situação e entrada direta no item, ou integrá-la à lista de Laudos com filtro visível. |
| Média | A consulta pública mostrou **Não foi possível concluir a consulta (HTTP 400)** ao receber um código inválido. A pessoa que recebeu o documento não sabe se deve corrigir o código ou tentar de novo depois. | Diferenciar código inválido, código não encontrado e serviço indisponível. Indicar onde localizar o código no PDF e manter o valor digitado para correção. |
| Média | **Novo cadastro** é usado na lista de clientes. A ficha de coleta abre a apresentação completa, incluindo uma segunda página de resultados, mesmo quando a intenção é só consultar o ponto. | Nomear cada ação pelo objeto que cria, como **Novo cliente**. Na rota, destacar os dados do ponto e separar a consulta operacional da prévia em tamanho de impressão. |

## O que vale preservar

- A próxima tarefa da OS já encaminha para a inspeção da amostra. O detalhe mantém juntos o atendimento, a visita e os vínculos com amostras e laudos.
- O cronograma oferece entradas distintas para rota avulsa e plano recorrente. No detalhe de uma rota existente, abriram o planejamento, o despacho, a ficha de campo e as prévias de ficha e etiqueta, sem o HTTP 500 relatado anteriormente.
- O despacho permite salvar a preparação, associar lotes em grupo e reavaliar condições. A suíte com PostgreSQL confirmou bloqueio antes da verificação pós-ajuste, saída com alerta, isolamento entre laboratórios e preservação da evidência do despacho após novos eventos.
- Nas listas de amostras e laudos, a busca por um termo inexistente mostrou uma mensagem específica de resultado vazio.
- O formulário de entrada oferece controle para mostrar ou ocultar a senha e um caminho para a recuperação de acesso.

## Cobertura e limites

O painel foi percorrido no Chrome local com a conta fornecida, em telas de 1440 px e 390 px. Na conta local, foram exercitadas navegação, buscas, prévias e abertura de formulários. As mudanças de estado foram testadas separadamente no PostgreSQL exclusivo `iakilab_test`, com **43 testes aprovados**. O escopo da auditoria não inclui envio de e-mail de recuperação, mudança de usuários ou certificado real, assinatura de documento da conta, administração global da plataforma ou impressão física.

| Área | Exercitada no navegador |
| --- | --- |
| Acesso e visão geral | Login, exibição de senha, entrada e retorno da tela de recuperação, indicadores e acesso a laudo recente. |
| Clientes e ordens de serviço | Listas, abertura de formulários de criação, detalhe da OS, próxima tarefa e transição para o recebimento da amostra. |
| Cronograma e despacho | Rota avulsa e recorrente, perfis de medição, cadastro de aparelho, lote e regras, edição de planejamento, despacho e prévias da ficha e etiqueta. Na rota visitada, a ficha exibiu duas páginas na prévia. Em 390 px, o formulário de rota avulsa abriu e fechou com Escape. |
| Amostras e laudos | Busca com resultado vazio, cadastro de amostra, inspeção, lista e detalhe de laudo, visualizador de PDF, editores de água e efluentes e de solo, e formulário de importação de PDF. |
| Administração e consulta | Telas de validação, certificado A1, usuários e configurações. Submissão de um código inválido na consulta pública. |

## Sequência de melhoria

1. Corrigir a recuperação da sessão e substituir as mensagens demonstrativas do painel autenticado.
2. Revisar o caminho completo **OS → coleta → despacho → recebimento → laudo**, com uma ação principal por etapa e recuperação de pendências no lugar onde aparecem.
3. Padronizar busca, filtros e mensagens de erro. Testar o mesmo fluxo em tela pequena, com teclado e com uma rota de vários pontos.
