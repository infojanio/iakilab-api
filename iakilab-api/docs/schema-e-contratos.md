# Schema e contratos da primeira entrega

## Evidência inspecionada em 30/10/2026

- `infojanio/labmoura-api`: package.json, schema, upload, download, rotas e wrappers de PDF/assinatura. Árvore consultada: `19c5b884580bd5af568f8881ce99405808d7622f`.
- `infojanio/iaki_backend`, branch `stackblitz`: autenticação, refresh, middlewares e recuperação. Árvore consultada: `ca275cbc7584ead43d0b18d1f08c4b0c0263e5b8`.
- Fonte do Site `appgprj_6a74967194f48191adef9a62bfcc50ed`, branch `main`: DTOs Report/User/StructuredReportDraftDTO, serviços auth/reports/api e telas. Apenas leitura, sem push ou deploy.
- Dois modelos anexados de água e solo foram extraídos e visualizados. Serviram apenas à análise de estrutura; os arquivos e seus dados não integram o repositório.

O backend antigo ainda contém modelos de comércio e não aplica isolamento de laboratório ao Report. O upload usa QR sobre coordenadas fixas e pode persistir `signedPdfUrl` após falha de assinatura; o assinador registra comando com senha e verifica apenas existência/tamanho do arquivo. O nome da propriedade não prova assinatura criptográfica. Reaproveitar a finalidade dessas integrações requer novos adapters e testes.

## Modelo inicial (`prisma/schema.prisma`)

| Modelo | Finalidade e restrições |
|---|---|
| Laboratory | Tenant, slug único, identificação e bloqueio ativo |
| User | Identidade global e senha hash; apenas SUPER_ADMIN é papel global privilegiado |
| LaboratoryMembership | Chave composta laboratório/usuário, ADMIN ou ANALISTA, vínculo ativo |
| Session / RefreshUse | Escopo da sessão, hash atual de refresh, hashes consumidos para detectar replay |
| PasswordReset | Token por hash, prazo e consumo único; reset revoga sessões |
| Report | UUID, tenant, identificação única no tenant, tipo, estágio, snapshot de rascunho e revisão |
| ReportVersion | Versão, snapshot congelado, validação e emissão separadas; evidência da assinatura |
| ReportFile | Original, emitido ou assinado; chave privada, tamanho e SHA-256; FK composta com tenant |
| Plan / Subscription | Estrutura reservada para adaptar o módulo SaaS do IAkí; sem cobrança na primeira fase |

FKs compostas impedem uma versão de apontar para laudo de outro laboratório e um arquivo de apontar para versão de outro tenant. Usuários e planos são globais; acesso aos usuários do laboratório passa pelos vínculos. IDs de autoria em versões são reservados; o módulo de gravação deverá validar autor e vínculo, e criar histórico auditável em transação.

`Report.stage`: DRAFT → AWAITING_VALIDATION → VALIDATED → ISSUED. `ReportVersion.signatureStatus`: NOT_REQUESTED / PENDING / FAILED / VERIFIED, independente do estágio. Nenhum endpoint implementado nesta entrega executa essas transições.

A compatibilidade visual do painel mapeia DRAFT para RASCUNHO, AWAITING_VALIDATION para AGUARDANDO_VALIDACAO e VALIDATED/ISSUED ainda sem assinatura para VALIDADO. ASSINADO exige a versão mais recente emitida, estado VERIFIED, data de verificação e arquivo assinado com hash correspondente. `emissionStatus` e `signatureStatus` mantêm a distinção que os quatro estados atuais do frontend não conseguem representar integralmente.

## Evolução dos dados analíticos

O JSON de rascunho comporta o DTO efetivamente encontrado no painel; não é um contrato de gravação liberado. Na autoria, adicionar validação Zod específica por tipo e tabelas com FK composta por laboratório:

- Client e CollectionPoint; OrderOfService e Sample com código, matriz, coleta, recebimento, município, origem, coletor, coordenadas e chuva.
- WaterReportData com referência normativa e enquadramento. AnalysisResult por amostra, parâmetro, grupo físico-químico/bacteriológico, resultado textual original, valor numérico opcional, unidade, referência, método e data. Valores como `<0,1`, `Ausente` e vírgula decimal não devem perder sua representação original.
- SoilReportData com propriedade, solicitante, cultura e envio de resultados; SoilSample com código analítico, identificação/talhão e profundidade. Relação 1:N: não limitar o banco a três amostras; três é a paginação visual do modelo anexado. Resultados por amostra e parâmetro, com unidades distintas mesmo quando o nome se repete.
- PDF_UPLOAD preserva o arquivo original e hash. Dados ausentes permanecem ausentes; não preencher resultados inferidos por OCR ou IA como confirmados. QR em área aprovada/página adicional, nunca cobrindo o conteúdo do cliente; assinatura sempre depois da inclusão do QR. PDFs já assinados precisam de política específica antes de qualquer alteração.
- ReportVersion.snapshot mantém identidade do laboratório/cliente e o conteúdo usado naquela emissão; atualizações cadastrais posteriores não reescrevem laudos emitidos.

## Endpoints implementados

URLs sem prefixo `/v1` para compatibilidade com os serviços do Site. JSON em UTF-8; datas ISO 8601. Erros `{code, message?}`. 400 entrada inválida, 401 sessão/token inválido, 403 papel/tenant negado, 404 registro fora do tenant ou inexistente, 409 conflito/arquivo assinado indisponível, 429 limite e 503 adapter de recuperação ausente.

| Método e rota | Entrada | Resposta / autorização |
|---|---|---|
| GET /health | — | 200 `{status:"ok",environment:"homologation"}` |
| POST /sessions | `{email,password,laboratoryId?}` | 200 `{accessToken}` + refresh HttpOnly em cookie. Origin obrigatório e permitido |
| POST /sessions/refresh | Cookie; sem JSON | 200 `{accessToken}`, cookie rotacionado; Origin obrigatório |
| POST /sessions/logout | Cookie | 204, revoga sessão e apaga cookie; Origin obrigatório |
| POST /password/forgot | `{email}` | 202 genérico quando transporte configurado; 503 sem adapter |
| POST /password/reset | `{token,newPassword}` | 204, token consumido uma vez e sessões revogadas |
| GET /users/me | Bearer | 200 User do frontend, sem hash ou refresh token |
| GET /laboratories/me | Bearer; `laboratoryId?` para SUPER_ADMIN | 200 `{id,name,active}`; contrato novo, distinto do LaboratoryDTO comercial completo |
| GET /users | Bearer, `laboratoryId?` | 200 `{users:[{id,name,email,role,active}]}`; ADMIN/SUPER_ADMIN apenas |
| GET /reports | Bearer; filtros abaixo | 200 `{reports,total,totalPages}` |
| GET /reports/:id | Bearer; `laboratoryId?` | 200 Report diretamente, conforme normalização atual |
| GET /pdf/:id | Bearer; `laboratoryId?` | 200 bytes application/pdf, private/no-store; 409 quando sem assinatura verificada |

`laboratoryId` nunca concede acesso: para ADMIN/ANALISTA deve coincidir com a sessão; discrepância gera 403. SUPER_ADMIN precisa indicar tenant explícito na sessão ou query e não obtém leitura global por omissão.

Após validar a senha de uma conta com vários vínculos ativos, o login sem `laboratoryId` retorna 409 LABORATORY_SELECTION_REQUIRED com os laboratórios autorizados. O painel solicita a seleção antes de abrir a sessão. Contas com um vínculo ativo continuam entrando diretamente.

Filtros `/reports`: `page` inteiro >=1 (padrão 1), `perPage` 1..100 (padrão 20), `search` até 200 caracteres, `status` do DTO atual, `startDate` e `endDate` YYYY-MM-DD válidos, `laboratoryId` UUID opcional. Datas de filtro usam criação; limite final é inclusivo em dias UTC, implementado como início exclusivo do dia seguinte. O frontend deve comunicar essa convenção ou ajustar o fuso em versão futura.

Exemplo de perfil:

```json
{"id":"<user-uuid>","name":"Administrador","email":"<email>","role":"ADMIN","laboratoryId":"<laboratory-uuid>","laboratoryName":"LabMoura"}
```

O Report devolve os campos legados permitidos existentes no snapshot (cliente, contato, coleta, análise e notas), mais id, tenant, identificação, tipo, status visual, estado de emissão e assinatura, criação e `draftData`. `signedPdfUrl` é relativo (`/pdf/<report-id>`) e aparece apenas com evidência válida. Não retorna storageKey nem links públicos irrestritos. O frontend atual ignora os campos novos, mas já normaliza esse formato.

## Próximos módulos e critérios de aceite

1. **Homologação persistente**: executar testes PostgreSQL, configurar banco/armazenamento novos e transporte de e-mail. Provisionar usuários reais somente no ambiente separado.
2. **Integração do painel em cópia de homologação**: CORS/cookies, login, expiração, download Blob e dados reais sem habilitar rotas simuladas. Teste no navegador, principalmente política de cookies entre domínios.
3. **Autoria**: POST/PATCH /reports/drafts, tipos água/solo, importação multipart e limite de 20 MB, revisão otimista e histórico. Não reutilizar POST legado que emite automaticamente.
4. **Validação**: ação separada por ADMIN, snapshot e trilha de revisão; ANALISTA salva rascunho e solicita validação. Critério técnico de independência do revisor deve ser definido pelo laboratório antes de ativar essa regra.
5. **Emissão**: versão imutável, QR seguro e idempotência. Original permanece intacto.
6. **Assinatura A1**: worker isolado, secret store e verificação criptográfica. Falha permanece FAILED sem URL de documento assinado e sem publicação silenciosa de versão anterior.
7. **Público e legado**: resolvedor por IDs antigos, URLs antigas mantidas e respostas mínimas aprovadas; nenhum documento antigo será reprocessado automaticamente. A integridade e assinatura de arquivos migrados precisam ser verificadas, não presumidas por signedPdfUrl.
8. **SaaS**: adaptar planos, limites e assinaturas por laboratório, sem relação com Store/cashback.

## Atualização de 19/11/2026

A segunda migration adiciona Client, Sample e ReportEvent. Para os endpoints acrescentados e os ajustes do painel, consulte [integração do painel](integracao-painel.md). Os contratos e os itens futuros descritos acima registram a entrega original de 30/10.

## Gestão de laboratórios na plataforma

`GET /laboratories/:id` retorna cadastro, vínculos, vigências, trilha de operações e uso de vínculos ativos. `PATCH /laboratories/:id` altera o cadastro. A suspensão segue a regra de acesso do laboratório em cada requisição. `POST /laboratories` aceita cadastro simples e os blocos opcionais `admin` e `subscription`. Quando incluídos, os dados são gravados na mesma transação.

As vigências usam intervalos com início inclusivo e fim exclusivo. As datas de calendário da API representam a meia-noite UTC. A renovação de período vigente começa no vencimento atual. A troca encerra a vigência atual e inicia a nova no mesmo instante, em uma transação que também cancela e audita os períodos futuros que se sobrepõem ao novo. Um novo período preserva as datas do anterior. Cancelamento de vigência atual ocorre no vencimento. Antes do vencimento, é possível desfazer o cancelamento. Um período futuro pode ser cancelado imediatamente.

O catálogo pode retirar um plano de novas contratações. Os períodos existentes mantêm suas referências. Os limites de usuários são verificados na gravação e a capacidade de um período futuro é reservada para que o uso permaneça dentro do limite quando ele começar. O servidor recalcula a situação comercial na leitura. Quando chega a data de início com uso acima do limite, a vigência aparece como aguardando regularização. O acesso operacional segue as regras de autenticação do IAkiLab.

`PUT /laboratories/:id/memberships` cria ou altera o vínculo de uma conta existente por e-mail. A inativação revoga as sessões desse vínculo. A criação de usuário sem senha usa primeiro acesso por e-mail. O envio ocorre após a transação e pode ser repetido pelo SUPER_ADMIN em `POST /laboratories/:id/memberships/:userId/first-access`. Configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` e `PASSWORD_RESET_ORIGIN` para habilitar a entrega. O link expira em 15 minutos e a definição de senha invalida as outras solicitações abertas para a conta.

A regra comercial ainda precisa definir o período de apuração de laudos, o tratamento das retificações e quais arquivos entram no armazenamento contratado. O painel exibe os limites do catálogo para esses recursos. A gestão de vigência é manual.

O cadastro do laboratório inclui telefone, cidade, CEP, endereço, latitude, longitude, logomarca e capa. Os campos são opcionais para preservar os cadastros existentes. As imagens aceitam URL HTTPS ou envio de PNG, JPEG ou WebP de até 96 KB. Planos têm duração padrão de 30 dias e podem usar `null` para limites ilimitados de usuários, laudos e armazenamento. A duração sugere um vencimento ao criar ou renovar uma assinatura. O SUPER_ADMIN pode editar o vencimento de um período vigente ou futuro, com verificação de sobreposição e registro no histórico.

## Ficha de análise química de solo

A ficha piloto aparece no detalhe das amostras coletadas cujo tipo começa com Solo ou Soil no laboratório indicado por `SOIL_ANALYSIS_PILOT_LAB_ID`. Configure o UUID do LabMoura no ambiente da API de homologação e aplique a migration `202612040001_soil_analysis`. A ficha usa as permissões de revisão dos laudos. Analistas podem lançar e encaminhar resultados. Administradores podem aprovar ou devolver com justificativa.

| Operação | Rota |
| --- | --- |
| Consultar a ficha e a versão aprovada mais recente | `GET /samples/:id/soil-analysis` |
| Calcular sem gravar | `POST /samples/:id/soil-analysis/preview` |
| Salvar, encaminhar, devolver ou aprovar | `POST /samples/:id/soil-analysis` |
| Conferir o PDF de uma versão aprovada | `GET /samples/:id/soil-analysis/versions/:version/pdf` |

A prévia recebe `entries`, um objeto com as chaves `Ca`, `Mg`, `K`, `Na`, `H + Al` e `Al`. Cada entrada é omitida, nula ou contém `value` como decimal textual com ponto e `unit` como unidade declarada. A gravação recebe `action: "save"`, `entries` e `expected: { version, revision }`, com `expected: null` na primeira gravação. As ações `submit`, `return` e `approve` também exigem a revisão esperada. A devolução exige `note`. A API retorna HTTP 409 se a revisão ou a etapa mudou.

A chave da ficha inclui laboratório, amostra e versão. O banco exige que a amostra pertença ao laboratório. A versão aprovada fica disponível pelo número no PDF de conferência. Uma edição posterior cria um novo rascunho e exige nova revisão. A ficha guarda entradas originais, valores normalizados, resultados, versão do cálculo e responsáveis pelo envio e pela revisão. A prévia PDF usa o renderizador de laudo de solo e inclui o código da amostra e a versão da ficha.

### Auditoria da planilha e homologação

- A ODS `Planilha_Calculos_Quimicos_Revisada.ods` lança Ca, Mg, K, Na, H + Al e Al em D2:D7, com rótulos em mg/cm³. D15 soma as quatro bases. D16 soma D15 e D6 e D17 soma D15 e D7. V divide D15 por D16 e m divide D7 por D17. As proporções de Ca, Mg, K e H + Al dividem as respectivas entradas por D16. Os percentuais usam duas casas na planilha.
- A regressão declara todos os valores em cmolc/dm³. O cálculo usa precisão decimal de 40 dígitos, com uma casa para SB, T e t e duas para percentuais na apresentação piloto. A API preserva os resultados anteriores à formatação. Na integra a soma de bases. A tela lista as proporções da ODS individualmente.
- O laboratório deve confirmar a unidade real de cada entrada, inclusive H + Al, os fatores do método para K e Na em mg/dm³ e o arredondamento oficial. Até essa validação, mantenha `SOIL_ANALYSIS_MASS_METHOD_VALIDATED=false`. O exemplo da planilha é a referência de regressão. A equivalência documental depende de um laudo cuja origem nesta versão da planilha esteja confirmada. A amostra 250143 foi excluída da comparação.
- A aprovação da ficha libera a prévia de homologação. Para a emissão oficial, falta homologar o método e o modelo do laudo com o LabMoura e incorporar ao rascunho oficial a referência imutável à ficha aprovada antes da revisão, emissão com QR e assinatura A1.

## Clorofila a e feofitina a

Configure `PIGMENT_ANALYSIS_PILOT_LAB_ID` com o UUID do LabMoura no ambiente da API de homologação. A ativação é independente da ficha de solo. A migration `202612040002_pigment_analysis` acrescenta o tipo de ficha à chave composta de laboratório, amostra e versão. Os registros anteriores recebem o tipo `SOIL`.

No painel, abra a ficha no detalhe de uma amostra de água coletada ou na grade da OS. A grade usa o identificador interno da amostra, o código visível, a data de coleta e o ponto de coleta ou origem já cadastrados. Para revisar, abra a ficha no detalhe da amostra.

- `GET /samples/:id/pigment-analysis` consulta a ficha e informa a versão aprovada.
- `POST /samples/:id/pigment-analysis/preview` recebe `entries` e aceita `mode: "spreadsheet"` para reprodução da planilha. O modo operacional é o padrão e o único usado na gravação.
- `POST /samples/:id/pigment-analysis` recebe `save`, `submit`, `return` ou `approve` em `action` e a revisão esperada em `expected`, com `null` na primeira gravação. A devolução exige justificativa.
- `GET /service-orders/:id/pigment-analysis` consulta as amostras compatíveis e suas fichas mais recentes. O POST recebe até 100 `rows` com `sampleId`, `entries` e `expected`. Cada resultado informa `saved` e a ficha gravada ou o código do erro. O vínculo com a OS é verificado novamente na transação de cada gravação. Repetir uma requisição com revisão desatualizada retorna conflito e preserva as gravações anteriores.
- `GET /samples/:id/pigment-analysis/versions/:version/pdf` usa a versão aprovada para preencher a prévia do laudo de água existente. A prévia identifica a versão da ficha e o método, usa os dados de amostragem e da OS registrados na ficha e apresenta os resultados em µg/L.

`entries` contém o volume filtrado em `volumeMl` e as leituras em `original`, com valores decimais textuais. Use `before664`, `before750`, `after665` e `after750` para as leituras. Quando houver diluição executada, envie `dilution.factor` maior que 1 e registre as quatro leituras correspondentes em `dilution.readings`. A revisão exige os dados completos. A ficha guarda os dados originais e usados no cálculo, correções, fator, parâmetros, resultados brutos e reportáveis, ocorrências e autores de lançamento e revisão.

### Auditoria do XLSX e homologação

- A aba **Parâmetros & Notas** define V1 = 3 mL e caminho óptico de 1 cm, referenciados nas fórmulas da aba **Formulário (entrada-resultados)**. As constantes 26,7 e 1,7 na grade são literais. A definição `pigments-labmoura-v1-homologation` centraliza esses valores e os registra em cada cálculo.
- Conferidas as colunas B a M, linhas 6 a 15. A, D e DF usam fórmulas compartilhadas. As fórmulas de resultado referenciam a coluna da respectiva amostra. O XLSX usa DF 10 acima de 1,0 e DF 1 inclusive em 1,0. O cálculo operacional usa o fator efetivamente registrado e as quatro leituras correspondentes.
- A formatação condicional usa os limites estritos abaixo de 0,1 e acima de 1,0 em B7:M7 e também em B8:B10. Durante a homologação, o alerta operacional aplica a faixa a 664 nm antes, na leitura original e na leitura após diluição. Os resultados da ficha conservam precisão intermediária e usam duas casas na apresentação.
- Na primeira coluna, A = −0,064 e D = −0,130. A clorofila bruta é positiva, mas A e D não positivos fazem a planilha reportar zero. A feofitina também zera pelo limite mínimo. A API guarda os resultados brutos e os motivos dessas duas regras.
- O responsável técnico precisa confirmar quais leituras devem ser controladas, os limites e as fronteiras, o procedimento de diluição e o reporte de zeros e negativos. A aprovação atual libera a prévia de homologação. A emissão oficial depende de uma versão homologada do método e do vínculo da ficha aprovada ao rascunho oficial antes da assinatura.

## Estoque de reagentes e insumos

Ative a integração para o LabMoura com `STOCK_PILOT_LAB_ID=<UUID do laboratório>` após a migration `202612060001_inventory` no ambiente local de homologação. A migração mantém os preparos existentes como históricos e conserva tanto as descrições originais dos insumos quanto os vínculos com coletas. Os preparos históricos continuam consultáveis. A ativação direciona novos lançamentos do piloto ao formulário integrado.

A lista, os alertas e as movimentações usam os lotes do laboratório autorizado. As unidades de controle disponíveis são un, mL, L, g e kg. A unidade fica fixa após o cadastro. As operações usam a unidade do item e aceitam até seis casas decimais nas unidades fracionárias. Entradas, perdas e ajustes geram movimentos com autor e data. Perdas, ajustes, configuração da janela e estornos exigem perfil ADMIN. Analistas podem cadastrar itens e entradas, salvar e finalizar preparos.

A validade do estoque é uma data de calendário de São Paulo. Um lote é utilizável até o fim da data de validade. O saldo utilizável soma os saldos dentro da validade. O aviso de validade próxima começa com 30 dias e pode ser regulado de 1 a 365 dias. O custo unitário é opcional e é copiado para a movimentação; o total e o custo por frasco ficam registrados no preparo. Lotes com custo ausente deixam o total pendente e preservam o subtotal conhecido.

### Conferência no piloto

1. Em **Operações do laboratório → Estoque de reagentes e insumos → Itens**, cadastre um frasco em `un` com mínimo 10. Em **Lotes**, registre entrada de 28 com custo unitário de R$ 0,60 e validade nos próximos 15 dias.
2. Em **Operações do laboratório → Preparo de frascos**, registre 24 frascos aptos e consumo de 25 desse lote. Salve o rascunho e confira que o saldo continua 28. Reabra pelo botão **Editar preparo** e finalize. Confira saldo 3, alerta de estoque baixo, custo de R$ 15,00 e custo por frasco de R$ 0,625.
3. Na tela do estoque, abra **Movimentações**, filtre por Consumo e siga o atalho para o preparo. Antes de vincular os frascos a uma coleta, um ADMIN pode estornar com justificativa. O estorno acrescenta movimentos de devolução e conserva o consumo e o custo originais. Para corrigir o preparo estornado, registre um novo preparo com código próprio. Uma associação já registrada em coleta ou o uso dos frascos bloqueia o estorno.
4. Para validar vencimento, registre outro lote com entrada histórica e validade anterior à data atual. Confira o lote no card **Lote vencido** e o histórico de entrada. Esse saldo fica fora do saldo utilizável e a API impede a finalização de um rascunho que tente usá-lo.

Cada gravação do estoque usa a mesma trava transacional por laboratório do despacho. A API soma quantidades por lote antes de validar a baixa. O rascunho usa revisão otimista e a finalização repetida com a mesma revisão retorna o resultado consolidado. Rascunhos e estornos não podem ser associados a frascos de uma coleta.
