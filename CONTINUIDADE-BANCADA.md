# Métodos, fichas e bancada · continuidade de 29/12/2026

Base local de trabalho `trabalho/iaki-lab`, commit `4f3d1d4b52848641ef871c2d6a3b71d4ce78eb60`. O checkout inicial estava limpo. As habilidades iakilab e desenvolvimento-padrao-iaki não foram encontradas. Foram usados AGENTS.md, os padrões do projeto e Playwright com Chrome local. Sem push, merge ou implantação. O banco operacional não recebeu migrations.

## O que mudou

O catálogo já tinha quatro etapas, métodos versionados, teste conhecido e publicação. Havia um único rascunho de ficha por laboratório e matriz no navegador. A grade aceitava colagem pela posição e exigia salvamento manual. A OS tinha descrição livre do serviço.

- A API de bancada ganhou as ações `sheet-drafts` e `save-sheet`. O administrador recupera a lista atual por matriz ou o histórico por ID. A transação mantém autor, editor, horários, conteúdo parcial e revisão. Só uma revisão pode ser corrente. Duas edições da mesma revisão resultam em um salvamento e um conflito. A ficha guiada só publica se a revisão corrente corresponder à composição, aos métodos, ao contexto e aos critérios enviados. O fechamento do rascunho e a publicação ocorrem na mesma transação.
- A OS pode apontar para uma versão publicada por chave composta com o laboratório. Uma nova versão da ficha não troca esse contrato. A atribuição continua verificando a matriz, a inspeção, a vigência e o método. O laboratório pode continuar informando o serviço livremente.
- A grade conserva a revisão por ensaio. O servidor ignora regravações idênticas. Há recuperação local na mesma aba após recarga e alerta de saída do navegador. A edição de resultado aprovado exige salvar manualmente uma nova revisão. A avaliação da API fica na revisão do resultado. A preparação do laudo destaca divergências e avaliações inconclusivas.
- A baixa de estoque é explícita. Usa o controle de acesso do inventário, a trava de estoque e transação com validação do saldo, validade, revisão e amostra. A chave por laboratório, ensaio e lote impede repetição. Uma quantidade diferente para a mesma combinação gera conflito. A movimentação guarda autor e revisão. Não há consumo ao salvar, devolver ou aprovar.
- Os endpoints existentes continuam usando os controllers, factories, casos de uso e repositórios do projeto. Os fluxos de assinatura, PDF, QR Code, retificação e consulta pública foram preservados.

## Roteiro para homologação

1. Em **Métodos e fichas → Água e efluentes → Métodos**, escolha **Registro multiparâmetro de água e efluentes** no procedimento de referência. Selecione os parâmetros do laboratório. Defina código, POP, unidade, expressão, método executado por parâmetro e limites instrumentais pertinentes. Salve e teste um caso conhecido com resultados esperados independentes. Confira o cálculo antes da aprovação. A validação analítica e os controles de qualidade continuam sob responsabilidade técnica.
2. Em **Escolher modelo**, procure **Monitoramento de corpo receptor**. Confira os parâmetros e use o modelo. Em **Montar e publicar**, dê o nome **Água superficial — Classe 2 — CONAMA 357/2005**, informe finalidade e vigência. Selecione CONAMA 357/2005 e **Água doce · classe 2** sem ambiente fixo quando houver rio e represa. Registre a justificativa do enquadramento no contexto. A escolha pelo nome do ponto não determina a classe.
3. Para repetir o recorte testado, selecione pH, nitrogênio amoniacal total e fósforo total. Vincule as versões aprovadas, revise expressão e referência de cada parâmetro e confirme as comparações. Só use **Sem critério aplicável** com justificativa técnica. A falta de verificação é uma pendência. Em **Conferir e publicar**, aguarde a sincronização e publique deliberadamente.
4. Para interromper, aguarde **Salvo no laboratório**. Em **Minhas fichas**, use **Continuar** ou **Duplicar**. A lista de fichas publicadas permite pesquisa, filtro, composição, histórico e nova versão. A cópia antiga do navegador permanece disponível. Em conflito, salve como cópia e compare com a versão corrente antes de publicar.
5. Em **Ordens de serviço → Nova OS**, escolha **Ficha contratada**, confira versão e parâmetros e informe destinatário e origem. Cadastre as amostras AM-001 (rio, montante), AM-002 (rio, jusante) e AM-003 (represa). Faça o recebimento e a inspeção. Na **Bancada → Planejar ensaios**, confirme a ficha e os opcionais em cada amostra aceita. Não atribua ensaios a uma amostra recusada.
6. Em **Preencher fichas**, pesquise na fila, abra a grade do método e confira os códigos. Informe o ambiente de cada amostra para o fósforo e o pH no mesmo ensaio para o amoniacal. Use **Dados comuns** depois de digitar as leituras. Confira as exceções em cada célula. Para planilha, copie o modelo, mantenha os cabeçalhos Parâmetro e Unidade e os códigos, cole a tabela tabulada, confira a prévia e confirme a substituição. Células vazias também substituem leituras. Em conflito, copie os dados locais antes de voltar à revisão salva.
7. Em cada leitura aplicável, selecione o equipamento e registre o lote analítico. Confira a situação metrológica no cadastro. Quando o estoque estiver habilitado, o administrador pode registrar, após salvar e antes de enviar para revisão, a quantidade total de cada lote de reagente no ensaio. Confira a unidade antes de confirmar. Correções exigem reconciliação com o inventário.
8. Em **Revisar resultados**, filtre as exceções e confira original, unidade, resultado, comparação e memória. Devolva com motivo quando necessário. Corrija e reenvie. Um valor fora do limite pode ser tecnicamente válido. Em **Preparar laudo**, confira as ressalvas, a OS e as amostras, crie o rascunho da matriz e verifique as versões e referências antes da revisão documental.

## Fontes e decisões técnicas

- Foram consultados os arts. 14 a 17 e tabelas da [Resolução CONAMA 357/2005](https://conama.mma.gov.br/?id=450&option=com_sisconama&task=+arquivo.download). O catálogo oferece um subconjunto de águas doces. Para classe 2, o teste compara 0,06 mg/L de P com 0,100 em ambiente lótico e 0,030 em lêntico. O terceiro perfil distingue tempo de residência de 2 a 40 dias e tributários diretos de lênticos. A classificação dos tributários de intermediários acompanha o perfil lótico. Confirmar se a expressão do fósforo é em P.
- O amoniacal usa o pH válido da mesma amostra no mesmo ensaio. Não se deduz pH de outra ficha, ponto ou amostra. Sem dependência válida, o resultado fica inconclusivo. As fronteiras de pH são avaliadas com aritmética decimal. Para água doce classe 4, OD superior a 2 é estrito. As propostas exigem conferência do responsável técnico.
- O link de lançamento foi atualizado para a [publicação no DOU de 17/12/2026](https://pesquisa.in.gov.br/imprensa/servlet/INPDFViewer?captchafield=firstAccess&data=17%2F12%2F2026&jornal=603&pagina=70). Permanecem pendentes a conferência integral de vigência, transição, licença e regras estaduais. Para potabilidade, consultar a [página consolidada do Ministério da Saúde](https://www.gov.br/saude/pt-br/composicao/svsa/saude-ambiental/vigiagua/norma-de-qualidade/norma-de-qualidade).
- Os demais perfis exigem validação individual. Foram localizadas referências para [águas subterrâneas](https://conama.mma.gov.br/?id=545&option=com_sisconama&task=arquivo.download), [atos da Anvisa](https://www.gov.br/anvisa/pt-br/assuntos/noticias-anvisa/2022/regulacao-de-alimentos-consolidacao-de-atos-normativos) e [métodos de solo da Embrapa](https://www.infoteca.cnptia.embrapa.br/handle/doc/1085209). Isso não confirma a vigência de cada limite. Conferir edição autorizada para piscina e os referenciais regionais para solo e irrigação.

## Arquivos e migrações

- API em `iakilab-api/`. Alterados `prisma/schema.prisma`, controllers de inventário e criação de OS, contratos e implementações Prisma de bancada, OS e inventário, `bench-packages.ts`, casos de uso e esquemas de bancada e inventário. Novo `src/use-cases/bench/drafts.ts`.
- Novos diretórios em `prisma/migrations/` com os respectivos `migration.sql` em ordem de aplicação. `202612290001_sheet_drafts` cria a tabela e o índice parcial de revisão atual. `202612290002_contracted_package` adiciona a relação opcional de OS. `202612290003_bench_consumption` adiciona o vínculo opcional de movimentações. Não há exclusão nem reescrita dos registros antigos. Aplicados exclusivamente em iakilab_test local.
- Painel em `iakilab-painel/src/`. Novos `components/useSheetDraft.ts`, `components/AssayConsumption.tsx` e `services/worksheet.ts`. Alterados GuidedPackage, MethodCatalog, MethodBench, BenchPackages, analysis-setup.css, ServiceOrders, OrderCalculations e serviços de API, bancada, avaliação, catálogo técnico, procedimentos analíticos, inventário e OS.
- Testes em `iakilab-api/tests/guided-packages.test.ts`, `iakilab-api/tests/service-composition.test.ts` e `iakilab-painel/tests/contracts.test.mjs`.

## Validação

Ambiente local Node 24 e PostgreSQL exclusivo iakilab_test. Nenhuma aprovação, emissão ou assinatura em laboratório real.

- API com npm run db:generate, npm run db:validate e npx prisma migrate deploy aprovados. npm run typecheck e npm run build aprovados após correção da importação de benchFields.
- Primeira integração apresentou 129 aprovados, uma falha na sugestão de cor verdadeira e dois ignorados. O teste do painel exigia sugestões para todas as chaves sem informar unidade. A correção preserva a ausência de sugestão sem unidade para cor verdadeira e exercita o catálogo com uH. A referência preliminar exige conferência.
- Na repetição com RUN_POSTGRES_TESTS=true npm test -- --maxWorkers=1 --minWorkers=1 --testTimeout=120000, 130 testes aprovados e dois ignorados. Backup local depende de RUN_BACKUP_TESTS e o teste de arquivo documental depende de Python configurado. Após reforçar a comparação entre a publicação e o rascunho salvo, foram repetidos os três arquivos relevantes com PostgreSQL, nove testes aprovados.
- O piloto automatizado criou laboratório temporário, método testado e aprovado, duas edições concorrentes, publicação, contrato de OS, três amostras com inspeção aceita inserida no banco, grade via API, baixa simultânea idempotente, revisão, devolução, correção, aprovação e projeção para laudo. A projeção preservou as divergências. Não se emitiu um PDF específico deste piloto. O recebimento manual e a inspeção ponta a ponta dessa OS não foram homologados.
- Chrome com Playwright e API real em portas locais isoladas, laboratório temporário e resolução de 1366 por 768. Login, uso de modelo, salvamento automático, recarga, retomada do rascunho e presença do seletor na nova OS conferidos.
- Uma segunda sessão do Chrome abriu uma grade com duas amostras e método aprovado em laboratório temporário. O teste digitou pH 7,6 em AM-001 e 8,9 em AM-002, aguardou a confirmação do servidor, recarregou, reabriu a grade e conferiu os dois valores. Não foi exercitada a perda de rede no navegador.
- Durante a checagem final, o TypeScript apontou uma inferência booleana excessiva na recuperação de fichas legadas. O estado passou a distinguir explicitamente dado válido, ausente e ilegível. Uma execução da suíte padrão da API excedeu os cinco segundos no teste de recuperação de senha. O teste já havia passado na execução com PostgreSQL e tempo ampliado.

## Pendências de homologação e desenvolvimento

- A cobertura da Resolução 357 é parcial. Faltam os demais perfis, parâmetros e exceções, incluindo a revisão completa dos inorgânicos, orgânicos e agrotóxicos. Não foi automatizado o enquadramento pela ausência de classe, nem o tratamento de séries de microbiologia. A opção de série estatística sinaliza que falta avaliar a série. Não há conclusão por E. coli isolada. As avaliações dão suporte à conferência técnica.
- O catálogo ainda não é um cadastro normativo independente com metadados completos de fração, item, consulta, validação e vigência por regra. A aprovação e a versão pertencem à ficha. A aplicação da incerteza e das regras de decisão específicas do laboratório, os casos censurados conclusivos e a consulta ao pH de outro ensaio continuam pendentes. ND e limites simbólicos são aceitos em campos de expressão LIMIT. Falta homologar a saída desses qualificadores em todos os formatos de laudo.
- A montagem guiada tem validações adicionais no servidor. A entrada avançada legada mantém o contrato anterior. Ainda não há arquivamento da ficha publicada, mesclagem automática de conflitos ou comparação visual entre duas revisões. O seletor de contrato da OS é geral. A atribuição é confirmada por amostra. Não há aplicação em massa do contrato a todas as amostras.
- A colagem usa TSV com correspondência exata. Não há leitor de arquivo XLSX nem conciliação de nomes alternativos. A grade e a fila têm filtros, mas faltam agrupamento completo por categoria e revisão de todas as transições de teclado. O preenchimento comum cobre data e lote analítico. Faltam hora, equipe e demais campos em lote, importação coletiva de dados de campo e sua trilha de substituições.
- O cadastro de parâmetros do equipamento é usado para filtrar opções. Sem restrição cadastrada, a seleção depende de conferência humana. Ainda faltam o vínculo específico método–equipamento, políticas metrológicas por laboratório, acesso a evidências diretamente na bancada e a associação prévia de reagentes por método. A baixa é por ensaio e lote. Faltam detalhamento por parâmetro, estorno específico e consumos complementares do mesmo lote.
- Não houve validação em segundo computador físico, homologação integral em celular, teste de acessibilidade, implantação em base operacional nem emissão ou assinatura de documento real. O próximo passo recomendado é homologar recebimento, grade, revisão e prévia documental do piloto com o responsável técnico, antes de aplicar as migrations em outro banco.

## Aceite por área

| Itens do pedido | Evidência local e limite do aceite |
| --- | --- |
| 1 a 3 | O fluxo existente de métodos e modelos foi preservado. Teste conhecido e aprovação passaram via API. A revisão visual integral do editor multiparâmetro está pendente. |
| 4 a 6 | Lista e revisões no servidor, concorrência e retomada após recarga verificadas. Vínculos em lote usam versões aprovadas. Falta repetir o fluxo em duas máquinas físicas. |
| 7 e 8 | Critério do método e critério da ficha separados. Cobertura normativa parcial conforme seção de fontes. |
| 9 e 10 | Seleção na OS, vínculo da versão, atribuição e isolamento exercitados. Aplicação em lote do contrato ainda pendente. |
| 11 a 13 | Grade com duas amostras verificada no Chrome. Mapeamento por cabeçalhos validado nos testes. Data e lote comuns e importação individual de campo requerem conferência operacional. |
| 14 a 17 | Avaliação por contexto, fronteiras e revisão com devolução exercitadas. Critérios estatísticos, incerteza e decisão para censura continuam parciais. |
| 18 | Consumo concorrente do mesmo lote verificado. O cadastro de equipamento não substitui a liberação metrológica pelo laboratório. |
| 19 a 21 | Regressão local com PostgreSQL cobriu versões, laudos e isolamento. Sem intervenções na base de operação. |
| 22 | Resultados dos comandos abaixo. Não existem scripts lint declarados nos dois package.json. |

### Resultado final dos comandos

- API padrão com `npm test -- --maxWorkers=1 --minWorkers=1` repetido sem alterar o tempo de teste. Foram 106 aprovados e 26 ignorados por configuração. O cenário de recuperação de senha passou em 2,962 s. A suíte de integração acima usa os mesmos arquivos e as contagens não se somam.
- Painel com `node tests/contracts.test.mjs` (44 aprovados), `npm test` e `npm run build` aprovados. O Vite informou avisos de diretivas do React Router e tamanho de pacote superior a 500 kB.
- `git diff --check` sem erro. Arquivos locais sem commit. O diff completo e o status foram exportados para /tmp no ambiente de trabalho.

## Atualização local posterior à homologação · 29/12/2026

Após autorização, as habilidades iakilab e desenvolvimento-padrao-iaki foram instaladas no Codex local. No PostgreSQL local iakilab, o Prisma aplicou as quatro migrations pendentes, incluindo 202612210001_report_pdf_templates e as três de bancada. O status confirmou o schema atualizado com 36 migrations. A operação não envolveu o banco de produção.

## Consolidação do fluxo · 29/12/2026

### Diagnóstico antes das alterações

Base 90025cb, branch trabalho/iaki-lab. Status e diffs local e de índice vazios. Não havia arquivos novos ou pendentes. Os 44 contratos do painel passaram antes das mudanças. Triagem por código e documentação, sem acessar os dados do LabMoura. Os riscos abaixo indicam verificações necessárias, sem pressupor falha de autorização observada.

| Área | Existente | Risco ou lacuna a acompanhar |
| --- | --- | --- |
| Visão geral | Contadores de ensaios e laudos por laboratório | Distinguir ensaios, parâmetros e amostras nos atalhos |
| Clientes | Cadastro e vínculo à OS | Conferir duplicatas e repetição dos dados de atendimento |
| Pontos | Ponto na amostra e planejamento | Evitar redigitação e divergência de nomes |
| OS | Serviço livre, ficha contratada e entrega externa | Escolha manual mesmo com serviço informado |
| Planejamento | Origem, amostras e coletas | Contrato aplicado individualmente |
| Rotas | Paradas e frascos | Não exigir rota em entrega externa |
| Campo | Leituras com origem e correções | Conferir divergências de unidade antes da transferência |
| Recebimento | Inspeção, ressalvas e rejeição | Faltam prazos específicos consolidados na amostra |
| Métodos e fichas | Quatro etapas, versões e rascunhos | Compatibilidade dos fluxos guiado e legado e histórico de importação |
| Bancada | Grade por OS e método com autosave | Envio para revisão individual e risco de troca de revisão entre seleção e confirmação |
| Qualidade | Caso conhecido e critérios do método | Evidência de controle de lote não é coberta pelo teste conhecido |
| Equipamentos | Vínculo de execução por leitura | Faltam políticas específicas por método |
| Calibrações | Eventos recentes | Falta retrato metrológico completo no resultado |
| Estoque | Transação e controle de repetição por lote e ensaio | Reconciliar correções |
| Reagentes | Seleção explícita de lote | Faltam vínculos prévios por método |
| Revisão | Aprovação, devolução e histórico | Tabela mistura situações, comentário de aprovação não exposto na tela |
| Laudos | Projeção de resultados aprovados e versões | Conferir ressalvas e escopo antes de emitir |
| Usuários | JWT, ator e vínculo de laboratório | Revalidar separação entre submissão e aprovação |
| Configuração | Cadastro e identidade visual | Falta progresso de implantação consolidado |
| SUPER_ADMIN | Administração da plataforma e catálogos parciais | Falta comparação de versões globais com personalizações locais |

Prioridade desta entrega vertical conforme seção 21 do pedido: enviar as revisões selecionadas de uma grade para conferência em uma única operação. A alteração deve preservar resultados, exigir o mesmo laboratório, OS e versão de método, impedir gravação parcial e manter aprovação individual. Depois validar o caminho até a projeção de laudo.

### Entrega local de 29/12/2026 — da escolha da ficha à revisão

Base 90025cb em trabalho/iaki-lab. Status e diffs inicial e preparado estavam limpos. A OS exigia procurar manualmente a ficha e a grade exigia encaminhar os ensaios um a um. A entrega mantém as ações individuais e a seleção explícita da versão.

- Em `iakilab-painel/src/pages/ServiceOrders.tsx` e `src/services/analysis-setup.ts` do painel, o serviço informado prioriza fichas disponíveis por palavras do nome, modelo ou finalidade. Sinônimos podem ficar sem sugestão. A ordenação não comprova aplicabilidade normativa.
- Em `iakilab-painel/src/components/MethodBench.tsx`, Enter e Shift+Enter navegam pela grade. Os novos `src/components/SubmitBenchBatch.tsx` e `src/services/bench-submission.ts` mostram as revisões visíveis, resultados, referência disponível e impedimentos antes de confirmar. A seleção vale para a revisão exibida. Aprovação continua individual com comentário opcional. Devolução exige motivo.
- Em `iakilab-api/src/use-cases/bench/manage-bench.ts`, `src/repositories/prisma/Iprisma/bench-repository.ts` e `src/repositories/prisma/prisma-bench-repository.ts` da API, a rota existente POST /bench aceita a ação submit-batch com orderId, methodId, rows (1 a 40 itens com assayId, sampleId e revision, sem repetir ensaio) e note opcional. A transação verifica laboratório, OS, método e revisão e registra o histórico individual. Se algum item falhar, nenhum é encaminhado. Atualizar a grade e revisar a seleção antes de repetir. Nenhuma rota, tabela ou migration nova.
- Cobertura ampliada em `iakilab-api/tests/service-composition.test.ts` e `iakilab-painel/tests/contracts.test.mjs`. O registro do diagnóstico e da entrega está neste arquivo.

#### Conferência manual com dados fictícios em ambiente de teste

1. Em Métodos e fichas (`/app/bench-methods`), conferir uma ficha publicada com método aprovado, obrigatório e vigente. Anotar a versão.
2. Em Ordens de serviço → Nova OS (`/app/service-orders/new`), escolher cliente e digitar o nome da ficha no serviço. Conferir sugestão e escolher explicitamente a versão. Salvar e conferir o vínculo no detalhe.
3. No detalhe da OS, cadastrar duas amostras compatíveis, concluir o recebimento e a inspeção e verificar se ambas têm o mesmo método atribuído.
4. Abrir Bancada (`/app/service-orders/<id>/calculations`), preencher a grade, testar Enter e Shift+Enter, salvar e recarregar. Conferir que uma coluna incompleta fica bloqueada para envio.
5. Completar e salvar as leituras. Em Enviar em lote para revisão, verificar os resultados e selecionar as prontas. Conferir identificações e revisões, escrever comentário e confirmar. Repetir em outra OS com seleção parcial para verificar as colunas restantes.
6. Com perfil revisor, aprovar uma leitura, devolver outra com motivo e conferir histórico. Corrigir, reenviar e aprovar a segunda. Em Novo laudo, comparar a prévia antes e depois da aprovação com as revisões aprovadas. Não assinar.

#### Próximo ponto de continuidade

Começar pelo teste de navegador persistente do passo 6, incluindo dois perfis, retorno à grade, conferência de valores, unidades e referências no PDF e isolamento entre laboratórios. O ensaio manual automatizado temporário cobriu até o envio. Revisão e projeção foram verificadas pela API. A emissão visual do PDF e os demais cenários completos do pedido continuam pendentes.

Em seguida, tratar a fila de revisão entre OS e a linha do tempo por amostra. Permanecem fora deste incremento a distribuição versionada de catálogo SUPER_ADMIN com comparação e reaplicação idempotente, critérios agregados e estatísticos, novos controles de qualidade, equipamentos, calibrações e estoque, fluxos especializados de microbiologia, colunas adicionais de laudo, painel de próxima ação, filtros globais e implantação guiada. Preservar versões contratadas ao ampliar o catálogo. Não houve revisão normativa nem alteração de limites.

#### Verificações da entrega

- PostgreSQL local exclusivo iakilab_test, Prisma db:validate e migrate status aprovados, 36 migrations já aplicadas. Nenhuma execução de migration necessária.
- API com Node 24, typecheck e build concluídos. Vitest com RUN_POSTGRES_TESTS=true e um worker, 130 testes passaram e 2 foram pulados pela suíte, incluindo backup local. Os 12 direcionados também passaram separadamente, incluindo concorrência, reversão por revisão desatualizada e autorização.
- Painel com 46 testes aprovados e build concluído com aviso de pacotes acima de 500 kB. Sem scripts dedicados de lint ou E2E. Playwright temporário com API real e dados fictícios validou recuperação de rascunho, seleção na OS, grade após recarga e envio de duas amostras.
- git diff --check sem erros. Sem commit, push ou deploy.

### 29/12/2026 — revisão de Métodos e fichas e Bancada

A proposta partiu de 4f3d1d4. O checkout 90025cb com alterações locais já abre em Minhas fichas quando há publicações, usa tabela compacta de parâmetros, sincroniza vários rascunhos de ficha e pede confirmação da troca de fonte. A bancada já possui salvamento de rascunho, alerta de saída, tratamento de revisão desatualizada, dados comuns, cabeçalhos fixos e colagem com identificação. A OS permite contratar ficha. O catálogo contém perfis de água doce por classe e há avaliações condicionais por ambiente e pH. Esta revisão não certifica abrangência ou vigência das referências.

- Painel, MethodCatalog.tsx — retirado o campo genérico de VMP da edição do procedimento. A referência herdada permanece visível e preservada. Definir os limites ao montar a ficha. Não houve conversão de registros legados nem mudança no laudo.
- MethodBench.tsx e style.css — planejamento por painel recolhido em Opções avançadas, grade expansível em navegadores com Fullscreen API e contadores interativos na revisão.
- bench-assessment.ts e contracts.test.mjs — priorizar leituras fora do limite, depois avaliações pendentes, resultados sem critério e resultados dentro do limite. O grupo pendente reúne inconclusivos e critérios a confirmar. A contagem inclui resultados exibíveis de ensaios enviados, devolvidos e aprovados. Aprovação técnica não muda a classificação.
- Próxima validação funcional sugerida com o RT — piloto completo de água superficial com três amostras até o PDF. Avaliar também recuperação após desconexão prolongada, importação de campo em lote, vínculo por amostra na OS e substituição de referências herdadas em novas versões. Não alterar valores normativos com base nos exemplos ilustrativos da proposta.
- Validação em 29/12/2026 — build do painel e 47 testes aprovados. Chromium com API real e iakilab_test validou recuperação, OS, grade, entrada e saída de tela cheia, envio e filtros. Na primeira execução ocorreram respostas 500 em /bench e /analysis-worklists na abertura. Não se repetiram na segunda execução. Causa ainda não determinada. Build com aviso de tamanho dos pacotes.

### 30/12/2026 — Fichas de análise por segmento

A base local já continha sugestões da OS, envio em lote e revisão por exceções. As mudanças desta rodada preservam esses arquivos e o endereço /app/bench-methods. Prioridades de prospecção são Ambiental e Agrícola. O catálogo usa os modelos já cadastrados e as matrizes WATER e SOIL. A classificação serve para busca e apresentação, sem atribuir competência técnica, alterar referências ou criar novas modalidades de laudo.

#### Decisões e contratos

- Painel em Layout, BenchMethods, MethodCatalog, GuidedPackage, ProcedurePicker e analysis-setup.css. Quando o administrador ainda não tem fichas na matriz, começar pelo catálogo. Com publicações, iniciar em Minhas fichas. Rascunhos, métodos e cálculos são acessos independentes. Escolher modelo → Personalizar → Conferir e publicar. Revisões antigas preservadas. O cadastro rápido abre sobre a ficha. Conferir a elegibilidade ao voltar e escolher explicitamente a versão quando necessário.
- analysis-setup.ts classifica os modelos locais, identifica o caminho documental e compara versões da mesma família. BenchPackages permite consultar alterações no histórico. As diferenças por parâmetro usam a chave técnica. A prévia de composição não calcula valores nem reproduz o PDF.
- PlatformSheetCatalog e PlatformDashboard exibem o catálogo compartilhado em consulta, sem dados privados dos laboratórios. A edição central, o versionamento global e a distribuição de atualizações ainda não estão disponíveis. A pesquisa e a seleção por família usam metadados locais de apresentação e devem migrar para IDs de modelos na implantação de um catálogo central.
- API em manage-bench, Iprisma/bench-repository e prisma-bench-repository. POST /bench ganha submit-document com id e revision, sem leituras ou resultados esperados. O servidor verifica laboratório, perfil, revisão e definição armazenada em transação. A revisão de um painel DIRECT sem fórmula declarada, precisão individual ou segunda unidade calculada exige identificação do procedimento de cada saída. Grava DOCUMENT na evidência JSON existente, com definição, revisão de origem, autor e data. A aprovação permanece separada. Não foram criadas migrations. O fluxo submit com caso conhecido continua disponível para testes e versões legadas. Publicar o painel compatível antes de utilizar a nova evidência em outros clientes.
- Medição sugerida no piloto de água de poço — contar redigitações, tempo ativo até publicação e divergências em retificações. Meta de zero leituras fictícias para revisão de registro direto. Não há ganho de tempo medido.

#### Conferência manual

1. Abrir Fichas de análise → Água e efluentes → Catálogo de modelos. Filtrar Agrícola e conferir irrigação. Selecionar Ambiental e buscar poço sem acentos. Usar modelo e conferir seis parâmetros.
2. Aguardar sincronização. Recarregar e retomar em Rascunhos. Verificar ordenação por arraste ou setas, unidades, origem da referência e condições. Métodos marcados para demonstração continuam inelegíveis no fluxo guiado.
3. Cadastrar um registro direto sem transformação em Métodos analíticos. Conferir documentação, encaminhar e revisar em laboratório de teste. Tentar a mesma ação com perfil analista e com revisão obsoleta. Testar fórmula na área Cálculos de bancada e confirmar exigência de evidência.
4. Conferir prévia das linhas e publicar somente com vínculos e referências conferidos. Editar e comparar o histórico da família. Conferir que a versão contratada em OS anterior não muda.
5. Em Solo, conferir separação entre investigação ambiental e fertilidade. Propriedade, talhão e profundidade já existem no cadastro da amostra de solo. A consulta na plataforma permite verificar a oferta sem abrir um laboratório.

#### Próximas entregas

- Validar o piloto completo de seis parâmetros com o RT até o PDF. A revisão documental é um estado do software e não certifica a validação do método. Não houve revisão normativa nesta rodada.
- Isolar treinamento por ambiente e por registro, abrangendo inclusive assinatura, exportação e consulta pública, antes de retirar os filtros de demonstração existentes.
- Evoluir a gestão global de modelos, recepção de versões pelos assinantes e comparação por origem. Cobrir contingência de gravação e importação de equipamentos com validação de mapeamento.
- Agrícola ainda precisa de cadastros próprios de propriedades e talhões e matriz vegetal. Agroquímico e Alimentos exigem contratos, parâmetros, referências e modelos de laudo específicos. Não apresentar esses segmentos como homologados. Para qualidade transversal, vincular evidências metrológicas e documentos controlados à revisão e à execução.

#### Evidências de 30/12/2026

Prisma validate, typecheck e build da API concluídos. PostgreSQL 127.0.0.1/iakilab_test, Vitest com um worker e RUN_POSTGRES_TESTS=true, 130 passaram e dois foram pulados em backup local e arquivo documental. Inclui concorrência da submissão documental, ator e laboratório incorretos e recusa de cálculo sem evidência. No painel, build e npm test aprovados, execução direta de contracts.test.mjs com 50 testes aprovados. Aviso do Vite de pacote acima de 500 kB. Não há script dedicado de lint.

Chrome com API e laboratório temporários em iakilab_test confirmou filtro Agrícola, modelo de poço, recuperação após recarga, reordenação por teclado, seis linhas na prévia, publicação bloqueada com pendências, envio e aprovação documental sem digitar resultados e acesso a Cálculos de bancada. Script temporário /tmp/e2e-fichas30.mjs. Comparação de versões e consulta da plataforma verificadas por testes de contrato. Nenhuma emissão operacional. git diff --check sem erros.
