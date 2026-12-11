# IAkiLab na Railway e migração do LabMoura

Use um ambiente de homologação da Railway com API, painel e PostgreSQL separados da operação da Hostinger. A homologação inicial usa credenciais e laudos sintéticos. O corte depende de autorização e de um novo laudo emitido com o A1 real, verificação do PDF baixado e consulta por QR em um aparelho sem sessão.

## Serviços

| Serviço | Configuração |
|---|---|
| PostgreSQL | Use a rede privada do projeto. Crie um banco vazio chamado `iakilab` ou `iaki_lab` e um usuário dedicado com permissão para migrations no seu schema. Em `DATABASE_URL`, use o endpoint privado e o nome exato desse banco, com senha escapada para URL. |
| API | Root Directory `/iakilab-api`, Dockerfile desse diretório, health check `/health` e volume em `/data/pdfs`. A imagem inclui Node 22, Prisma, Python, pyHanko, o script assinador e as fontes do gerador. A inicialização usa o CMD, com host `0.0.0.0` e `PORT` fornecida pela Railway. |
| Painel | Root Directory `/iakilab-painel`, Dockerfile desse diretório, `VITE_API_URL=https://api.exemplo.test` sem barra final e `VITE_SECURE_API_ENABLED=true` no build. O Caddy serve a SPA e aceita acesso direto a `/consulta`. Configure HTTPS na borda da Railway. |

Configure a API com `APP_ENV=homologation`, `JWT_SECRET` aleatório com pelo menos 48 caracteres, `COOKIE_SECURE=true`, `WEB_ORIGINS=https://painel.exemplo.test`, `PUBLIC_REPORT_ORIGIN=https://painel.exemplo.test`, `STORAGE_ROOT=/data/pdfs` e `RAILWAY_RUN_UID=0`. Use origens exatas, sem caminhos nem barra final. O inicializador prepara o diretório do volume e baixa os privilégios para o usuário `node` antes de carregar segredos ou iniciar a API. Use um domínio próprio com subdomínios de API e painel sob o mesmo domínio registrável e teste login, refresh e logout em navegadores reais. O cookie atual é `HttpOnly`, `Secure`, `SameSite=None` e exige que o navegador aceite seu envio. A origem pública é gravada permanentemente nos novos QR Codes. [Dockerfiles](https://docs.railway.com/builds/dockerfiles) · [Monorepo](https://docs.railway.com/deployments/monorepo) · [Volumes](https://docs.railway.com/volumes)

Configure como comando de pré-implantação da API:

```bash
node build/scripts/migrate-homolog.js
```

Ele roda `prisma migrate deploy` explicitamente sem precisar do volume. Faça backup antes de migrar um banco existente. A API aceita `iakilab_test` somente para a suíte local, com `RUN_POSTGRES_TESTS=true` e host loopback. A migração do legado usa uma base IAkiLab com schema próprio. [Volumes e pré-implantação](https://docs.railway.com/volumes)

## Segredos e troca do A1

Use uma variável selada `A1_SECRET_FILES_JSON` na API. O valor é um objeto com nomes simples de arquivo como chaves e o conteúdo de cada arquivo em Base64 como valores. Inclua o PKCS#12, o arquivo com apenas a senha, a raiz e, se houver, o PEM dos intermediários. Base64 é transporte. A proteção vem da variável selada. O inicializador materializa os arquivos em `/run/iakilab-a1` com permissão 0600, antes de iniciar a API. A variável fica fora do Git, dos argumentos de build, dos logs e do volume dos PDFs. [Variáveis seladas](https://docs.railway.com/variables)

Configure `A1_LABORATORIES_JSON` com um registro por UUID e caminhos como `/run/iakilab-a1/labmoura-2026.p12`, ou use as variáveis individuais em [Emissão e legado](emissao-e-legado.md). Para a importação assinada legada use `LEGACY_A1_TRUST_ROOT` explícita, independente da troca do emissor. O Python da imagem vem de `/opt/a1/bin/python3` no PATH. Um exemplo de mapeamento de produção deve usar os UUIDs confirmados no banco de destino.

Para habilitar o cadastro do A1 pelo painel, configure também `A1_MANAGEMENT_KEY` como variável selada, com 32 bytes aleatórios em hexadecimal. Inclua o subdiretório criptografado `.a1` no backup do volume e preserve a chave em um cofre separado. O A1 cadastrado pelo administrador tem precedência sobre o A1 fornecido por arquivos para o mesmo laboratório. [Cadastro pelo painel](emissao-e-legado.md#cadastro-do-a1-pelo-painel)

Para trocar o A1, prepare arquivos com nomes versionados, atualize o segredo e as referências no mesmo deploy e confira o estado do certificado em um laudo validado. Rode a checagem no contêiner da API com `node build/scripts/check-report-a1.js UUID` e faça uma emissão de teste. Guarde a evidência da troca e remova as credenciais antigas do ambiente ativo. Preserve as âncoras públicas necessárias para o acervo. Mantenha a nova emissão bloqueada se a assinatura ou a cadeia falhar. PDFs já entregues permanecem como foram emitidos.

## Persistência, backup e restauração

1. Mantenha uma réplica da API com o volume persistente. Separe o volume dos PDFs do volume de PostgreSQL. Dimensione e monitore espaço livre e ensaie a janela de reinicialização. [Limitações dos volumes](https://docs.railway.com/volumes/reference)
2. Agende backups do PostgreSQL e do volume. Para uma cópia consistente do par, suspenda gravações e espere as emissões em curso terminarem. Exporte `pg_dump -Fc` e copie a árvore de `/data/pdfs` preservando nomes e diretórios. Gere inventário SHA-256, identifique o par com data e commit e mantenha cópia criptografada fora do serviço, com acesso restrito. Faça backup dos segredos separadamente no cofre aprovado. [Volumes](https://docs.railway.com/volumes)
3. Restaure em ambiente isolado. Use `pg_restore` em um banco vazio e recoloque os PDFs nos mesmos caminhos relativos do volume, com dono UID/GID 1000 e permissões privadas. Aplique migrations pendentes. Valide a relação entre metadados e bytes com downloads, hashes, consulta sem sessão e restauração de um PDF original. Promova a cópia após essa validação e conserve a origem para rollback.

## Ensaio com o acervo da Hostinger

1. Após aprovação, exporte em janela consistente o banco legado com `pg_dump -Fc`, a árvore dos PDFs efetivamente servidos e o roteamento ativo do domínio legado. Trabalhe em uma cópia de acesso restrito e registre hashes. Restaure o dump com `pg_restore` num banco separado para leitura da estrutura legada. Use outro banco vazio e migrado para a API nova.
2. Exporte um manifesto a partir da tabela de laudos do legado e dos arquivos efetivamente baixados. Compare endereço do QR e UUID do banco, nome original servido, identificação e data de criação com fuso. Use o UUID antigo em `id`, a data original em `createdAt`, o caminho relativo dentro da pasta do manifesto em `pdf` e, se conhecido, o nome servido exatamente em `legacyPdfFilename`. Copie os bytes sem conversão. Trate `signedPdfUrl` como referência de localização.
3. Rode `--check` com a raiz legada e arquive a saída por UUID. Trate separadamente `PDF_HAS_NO_SIGNATURE`, `SIGNATURE_VERIFICATION_FAILED`, `INVALID_OR_UNREADABLE_PDF` e problemas de configuração. Preserve os arquivos rejeitados na origem e entregue a triagem à responsável técnica. A validade histórica precisa de evidência e análise próprias quando a cadeia atual não aceita o certificado. QR e nome do arquivo não provam assinatura.
4. Rode `--apply` em homologação após revisar a triagem. Historicidade, identificadores e bytes permanecem os da origem. Repita a importação e confira a contagem. Use os mesmos hashes no arquivo de origem, no volume novo e nos downloads. Preserve as versões entregues e as datas.
5. Inventarie URLs reais escaneando amostras de QR em aparelho sem sessão. O código legado gera `/reports/<UUID>` com `PUBLIC_REPORT_URL` e também contém referência a `https://labmoura-web-production.up.railway.app/reports/<UUID>`. O campo de download aponta para `/pdf/<nome>`. A compatibilidade da API nova cobre nomes gravados e o alias `laudo-<UUID>.pdf`. Confirme hosts e caminhos com uma amostra de cada formato e registre exceções. [Upload do LabMoura](https://github.com/infojanio/labmoura-api/blob/19c5b884580bd5af568f8881ce99405808d7622f/src/use-cases/reports/upload-pdf.ts)
6. No corte autorizado, mantenha o domínio antigo e seu HTTPS. Encaminhe a rota de metadados legada ao `GET /legacy/reports/<UUID>` e o download antigo ao `GET /legacy/pdf/<nome>` da API. Encaminhe também `/public/reports/<UUID>/pdf` no host legado se clientes antigos seguirem o caminho relativo devolvido nos metadados. Por hostname, identifique as rotas que exibem uma página e encaminhe-as à consulta do painel novo em `/consulta?code=<UUID>`. Preserve nomes com espaços, acentos e o encoding. Configure inicialmente roteamento reversível, mantenha disponível a origem dos casos em triagem e teste o QR e o SHA-256 do PDF antes de encerrar a VPS.

Na imagem da API, use o importador compilado com os arquivos da cópia de homologação acessíveis ao contêiner:

```bash
node build/scripts/import-legacy-reports.js /caminho/manifesto.json --check
node build/scripts/import-legacy-reports.js /caminho/manifesto.json --apply
```

## Homologação da análise de solo

A migration aditiva `202612080005_soil_analysis_review_history` acrescenta o histórico de revisão. Antes de habilitar o piloto no ambiente isolado, aplique as migrations pelo comando de pré-implantação e selecione somente o UUID do laboratório de homologação em `SOIL_ANALYSIS_PILOT_LAB_ID`. A emissão de teste usa A1 sintético.

| Regra proposta | Conferência da responsável técnica |
|---|---|
| A versão inclui Na na SB por padrão. `SOIL_ANALYSIS_INCLUDE_SODIUM=false` seleciona a variante sem Na. | Confirmar a inclusão de Na para o método do LabMoura. |
| Entradas em cmolc/dm³. Com `SOIL_ANALYSIS_MASS_METHOD_VALIDATED=true`, K e Na em mg/dm³ são divididos por 391 e 230, respectivamente. | Validar unidades de origem e fatores antes de habilitar a conversão. As células D15 a D23 da planilha usam os valores diretamente, embora o rótulo das entradas seja mg/cm³. Solicitar correção explícita da unidade quando esse rótulo aparecer. |
| A memória mantém os decimais intermediários e arredonda a apresentação para duas casas, com empates para cima. Ca/Mg é uma razão sem unidade. | Aprovar precisão, arredondamento, apresentação e critérios para resultados qualificados. O perfil atual preserva o qualificador e bloqueia somente os cálculos dependentes. |

Na amostra histórica 250143, Ca = 2,70, Mg = 1,70 e K = 0,214 cmolc/dm³, com Na = 4 mg/dm³. Com Na convertido e incluído, a SB calculada é aproximadamente 4,63 cmolc/dm³. O PDF traz 8,61. O campo impresso “CTC/Efetiva” de 11,74 resulta da soma da SB impressa com a acidez potencial de 3,13. Essa operação corresponde à CTC a pH 7 (T). A CTC efetiva (t) soma Al à SB. O PDF histórico permanece com seus bytes originais.

Na homologação, abra uma OS fictícia com duas amostras de solo. Registre a inspeção, incluindo uma ressalva, salve e envie as análises para revisão. Exercite a devolução com motivo e a aprovação técnica. Em um laudo de solo vinculado à OS encerrada, confira as diferenças da aplicação, a versão por amostra e as duas colunas no PDF. Revise uma das análises depois da aprovação e verifique se o rascunho exige nova conferência. Emita com A1 sintético, verifique o PDF baixado e compare o SHA-256 de um PDF histórico antes e depois do ensaio.

Para repetir localmente com Node 22 ou superior, configure `DATABASE_URL` para o PostgreSQL local exclusivo `iakilab_test`. Em `iakilab-api/`, execute:

```sh
npm run db:generate
npm run db:validate
npx prisma migrate deploy
npm run typecheck
npm run build
export TEST_A1_DIRECTORY="$(mktemp -d /tmp/iakilab-a1.XXXXXX)"
export TEST_A1_PYTHON="$PWD/.venv/bin/python"
"$TEST_A1_PYTHON" tests/create-a1-fixtures.py "$TEST_A1_DIRECTORY"
RUN_POSTGRES_TESTS=true npm test -- --maxWorkers=1 --minWorkers=1
```

Use um ambiente Python com as dependências do assinador para gerar os certificados sintéticos. Em `iakilab-painel/`, rode `npm run build` e `npm test`.

## Fichas de bancada por método

A etapa **Ensaios e fichas de bancada** no detalhe da OS abre o catálogo e a grade. Os modelos disponíveis são leitura direta em água, fertilidade em solo e clorofila a e feofitina a em água. Cada laboratório cria suas próprias versões a partir dos modelos. Analistas podem configurar rascunhos, registrar fichas e enviá-las à revisão. A aprovação e o arquivamento de versões, assim como a aprovação e a devolução de fichas, usam a permissão administrativa do laboratório já aplicada às fichas de solo. A ativação de uma nova versão exige um caso de referência com valores esperados conferidos pela responsável técnica.

A migration `202612080006_method_bench` cria `BenchMethod`, `BenchAssay` e `BenchRecord`. A versão do método fica fixada por atribuição. Cada lançamento e decisão acrescenta uma revisão com o estado, o autor, a data e a memória. O arquivamento restringe novas atribuições e mantém as existentes disponíveis. Os registros de solo e pigmentos anteriores continuam acessíveis pelos fluxos existentes.

- `GET /bench?laboratoryId=<uuid>&orderId=<uuid>` retorna modelos, versões próprias e fichas da OS. `orderId` é opcional.
- `POST /bench?laboratoryId=<uuid>` recebe `action`, com operações de catálogo (`create`, `configure`, `simulate`, `submit`, `approve`, `archive`) e de OS (`assign`, `preview`, `save`, `review`, `projection`). Simulações têm resposta identificada e ficam fora da projeção do laudo.
- A grade envia `assayId`, `sampleId` e a revisão esperada. Erros por campo voltam sem gravar o lote. Depois da conferência da colagem, a posição visual das colunas deixa de interferir no mapeamento.
- No rascunho vinculado à OS encerrada, **Aplicar ensaios aprovados** importa o resultado por amostra e registra o ensaio, a revisão e a versão do método. Alterações posteriores exigem outra aplicação e conferência. O backend valida a procedência e os valores na gravação, na revisão e na emissão.

Na leitura direta, confirme a lista de parâmetros, referências, unidades e casas decimais. Os qualificadores permanecem no resultado apresentado. Em fertilidade, valide as conversões de K e Na, a inclusão de Na na SB, as proporções com T e o tratamento de resultados qualificados. O caso histórico 250143 está descrito na seção anterior.

Para pigmentos, confirme os coeficientes 26,7 e 1,7, as correções a 750 nm, a conversão de mL para L, a faixa de absorbância, o volume de extrato, o caminho óptico e as regras de apresentação dos negativos. O modelo registra as leituras efetivamente usadas. O fator 1 indica leitura sem diluição. Fatores maiores representam diluição já realizada, informada pelo analista. A memória separa o alerta desse fator e conserva os resultados brutos. O laudo 796/2026 se refere a outra amostra e precisa ser substituído como referência por um laudo que reporte pigmentos.

Em homologação, aplique a migration pelo comando de pré-implantação e use dois laboratórios fictícios. Clone e aprove versões com precisões distintas. Na OS de água, atribua leitura direta e pigmentos. Na OS de solo, cole uma grade com duas amostras, confira o mapeamento, inverta as colunas e salve. Aprove cada ficha, aplique ao rascunho e confira os valores no PDF. Salve uma nova revisão depois da aprovação para exercitar a exigência de revalidação. Para a emissão e retificação de teste, use A1 sintético e compare os bytes do PDF anterior.

Para a verificação local, use o banco `iakilab_test` e os comandos da seção anterior. O teste `tests/method-bench.test.ts` cobre cálculo, isolamento, armazenamento atômico e atualização do laudo por revisão.

## Etiquetas de amostras e frascos

A migration `202612090001_bottle_labels` acrescenta um número sequencial único aos frascos persistidos, com preenchimento dos registros existentes. O formato impresso é `F-000001`. O QR contém somente esse código. Digite ou leia o código no campo de busca de Amostras e confirme com Enter para localizar o recipiente no laboratório ativo. A identificação anterior por código da amostra continua disponível. Frascos antigos representados apenas por quantidade permanecem com etiqueta legada.

O contrato anterior de `POST /samples/labels` com `ids` continua disponível. O painel pede `detailed: true` para incluir dados da amostra e dos recipientes. A consulta por `bottles` usa o vínculo existente entre ponto, amostra e número. `GET /samples/bottles/:code` resolve o recipiente e `PATCH /samples/bottles/:code` registra finalidade e preservação. As consultas e edições usam o laboratório autorizado.

A impressão avulsa usa A4 com margens de 10 mm. Cada etiqueta tem 90 mm de largura, altura mínima de 60 mm e QR de 20 mm. As dimensões ficam em `iakilab-painel/src/components/sample-labels.css`. Na impressora física do LabMoura, confira escala de 100%, margens da mídia, legibilidade em frasco curvo e leitura do QR pelo leitor usado na recepção.

## Backup local e recuperação isolada

O procedimento de exportação criptografada, extração por túnel/SSH, ensaio de restauração e critérios para mudar o tráfego está em [Backup local e recuperação do IAkiLab](backup-externo.md). O pacote reúne o banco e o volume em uma janela de gravações congeladas. O acervo individual no R2 continua descrito no [guia de acervo](acervo-r2.md).
