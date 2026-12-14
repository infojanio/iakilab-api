# Acervo de PDFs oficiais no R2

O volume Railway em `/data/pdfs` é o armazenamento principal. O bucket privado `iakilab-backups` guarda uma segunda cópia dos laudos assinados e das vias oficiais de OS gerados depois da ativação. O banco guarda vínculo, versão, chave, tamanho e SHA-256. O backup do PostgreSQL faz parte de outra rotina.

## Habilitação na Railway de homologação

1. Aplique as migrations com `npx prisma migrate deploy` antes de iniciar a API nova. Mantenha `STORAGE_ROOT=/data/pdfs` e conecte o volume ao serviço que executa a API.
2. Crie o bucket privado `iakilab-backups` e uma credencial S3 com leitura e escrita restritas a esse bucket. Mantenha o acesso público desativado.
3. Configure somente na API `R2_ENDPOINT=https://<ACCOUNT_ID>.r2.cloudflarestorage.com`, `R2_BUCKET=iakilab-backups`, `R2_PREFIX=acervo`, `R2_ACCESS_KEY_ID` e `R2_SECRET_ACCESS_KEY`. O SDK usa a região `auto`.
4. Mantenha `PLATFORM_BACKUP_ENABLED=false` e ative `DOCUMENT_ARCHIVE_ENABLED=true` em homologação. Com a opção desativada, os novos PDFs ficam no volume, a aplicação registra zero tarefas e os downloads usam somente o armazenamento local. Com a opção ativa e configuração incompleta, a API registra `DOCUMENT_ARCHIVE_CONFIGURATION_INVALID`, mantém as novas tarefas pendentes e cria a cópia quando o executor voltar a funcionar.
5. Emita um laudo fictício com A1 sintético e gere a via oficial de uma OS fictícia encerrada. Aguarde **Arquivado** para as duas versões. Baixe os originais pela API e guarde o SHA-256.
6. Em ambiente isolado de homologação, inicie a API com o mesmo banco de homologação e um diretório de PDFs vazio no lugar do volume original. Preserve o volume original. Baixe os mesmos dois PDFs pela API. Compare os hashes com os originais e valide a assinatura recuperada com a cadeia fictícia.
7. Libere para produção depois de registrar os hashes coincidentes e o resultado do verificador. A recuperação exige que banco, API e credenciais privadas do R2 estejam disponíveis.

A geração da via oficial exige administrador. A tela da OS permite abrir a mesma via para reimprimir. Use **Gerar nova versão** para publicar uma alteração. Cada retificação emitida tem ID próprio e segue a mesma regra do laudo original.

## Executor e integridade

O executor inicia após o servidor começar a escutar. A cada cinco segundos, procura uma tarefa vencida. Usa um lease de dois minutos com token próprio e uma atualização condicional no banco. Na parada, cancela a próxima execução e aguarda a operação atual antes de desconectar o Prisma. A instância executora deve ter acesso ao volume. Configure a implantação Railway com essa condição para todas as instâncias executoras.

O executor confirma o hash local e envia `application/pdf` com `If-None-Match: *`. Em seguida, lê o objeto e compara tamanho e SHA-256. A próxima tentativa também pode confirmar um objeto criado antes da interrupção. Uma chave com bytes diferentes vira `OBJECT_CONFLICT`, preserva o objeto existente e exige investigação antes de uma nova tentativa. Falhas transitórias são reagendadas a partir de 30 segundos, com limite de uma hora entre tentativas. [Operações condicionais do R2](https://developers.cloudflare.com/r2/api/s3/conditional-operations/)

## Recuperar uma versão

As chaves são `acervo/<laboratorioId>/laudos/<laudoId>/<versao>.pdf` ou `acervo/<laboratorioId>/ordens-de-servico/<osId>/<versao>.pdf`. Consulte a tarefa pelo laboratório, tipo, ID e versão, usando acesso de leitura ao banco:

```sql
SELECT "objectKey", sha256, "byteLength", status, "archivedAt"
FROM "DocumentArchive"
WHERE "laboratoryId" = :laboratory_id
  AND kind = :kind
  AND "documentId" = :document_id
  AND version = :version;
```

Com estado `ARCHIVED`, use o download autenticado existente do laudo ou `GET /service-orders/<osId>/official-pdfs/<versao>`. A API usa a cópia confirmada quando o arquivo local falta ou falha na conferência. Os downloads públicos já autorizados pelo código de verificação seguem o mesmo mecanismo.

Para conferir diretamente pelo R2, use uma sessão CLI com credencial de leitura do bucket e substitua os valores pelos obtidos acima:

```sh
aws s3api get-object --endpoint-url "$R2_ENDPOINT" --region auto \
  --bucket iakilab-backups --key "$OBJECT_KEY" recuperado.pdf
sha256sum original.pdf recuperado.pdf
python scripts/pdf-a1.py verify recuperado.pdf /caminho/raiz-de-confianca.pem
```

Compare os hashes com `sha256` no banco. Execute o verificador A1 para laudos assinados, com a raiz de confiança correspondente ao emissor. Use diretório restrito e trate os arquivos recuperados como documentos oficiais.

## Acervo anterior

A ativação só enfileira novas emissões e vias oficiais. Para dimensionar um processamento futuro dos laudos já emitidos, conte os arquivos `SIGNED` com versão verificada e some `ReportFile.byteLength` por laboratório, cruzando laboratório, versão e chave local com `DocumentArchive`. Um processamento posterior deve conferir cada PDF e criar tarefas idempotentes com a mesma chave estável. A impressão antiga da OS era sob demanda. O acervo de vias oficiais começa na primeira versão persistida de cada OS.

## Teste local

Use um PostgreSQL exclusivo `iakilab_test`, já migrado, e configure `A1_ARCHIVE_TEST_PYTHON` para um Python com `scripts/requirements-a1.txt` instalado. O teste cria um certificado A1 sintético com OpenSSL e usa o cliente S3 da API contra um servidor HTTP de teste em loopback. Ele confere a retentativa após falha temporária, a retomada após upload e um conflito de escrita condicional. Com o volume original indisponível, compara a OS, o laudo e a retificação e verifica as duas assinaturas. A autenticação e o acesso ao bucket real ficam para a homologação.

```sh
RUN_POSTGRES_TESTS=true A1_ARCHIVE_TEST_PYTHON=/caminho/python \
  npm test -- --maxWorkers=1 --minWorkers=1 tests/document-archive.test.ts
```
