# Backup local e recuperação do IAkiLab

O pacote `.age` reúne o dump custom do PostgreSQL e a árvore do volume da API, com caminhos relativos preservados. Inclui PDFs assinados e importados, vias oficiais, anexos e `.a1` criptografado quando presente. As cópias individuais do R2 seguem seu fluxo próprio. Os comandos deste guia funcionam com o banco e o volume locais.

## Preparar o notebook

Use um notebook Linux com Python 3.10+, `age` e `age-keygen`, `psql`, `pg_dump` e `pg_restore`. Instale os clientes PostgreSQL da mesma versão principal da origem de preferência. `pg_dump` aceita uma origem compatível da mesma versão ou anterior à do cliente. Use um `pg_restore` capaz de ler o formato produzido pelo cliente de exportação e um servidor de destino da mesma versão principal ou compatível mais recente.

Em um diretório pessoal restrito, gere a identidade uma vez e derive o arquivo público de destinatários. Guarde a identidade no cofre, separada dos pacotes. A exportação usa apenas o destinatário público.

```sh
umask 077
age-keygen -o iakilab-recuperacao.agekey
age-keygen -y iakilab-recuperacao.agekey > destinatarios.txt
```

Guarde separadamente `A1_MANAGEMENT_KEY`, certificados e senhas externos ao volume, `A1_SECRET_FILES_JSON`, `A1_LABORATORIES_JSON`, `JWT_SECRET` e demais credenciais de operação. O manifesto guarda os nomes das configurações necessárias, sem os valores dos segredos. Registre também a origem pública dos QR, as origens permitidas e a configuração Railway. O dump contém dados sensíveis da aplicação. Proteja também o diretório temporário e use disco criptografado no notebook.

## Exportar e verificar

Execute na pasta `iakilab-api/`. Configure `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER` e um `PGPASSFILE` com modo `0600` obtido do cofre. A conta de exportação precisa ler o schema da aplicação, as tabelas, sequências e demais objetos incluídos no dump. Evite credenciais na linha de comando, histórico e arquivos de log. Em seguida, congele as gravações antes de passar a opção `--writes-paused`.

```sh
umask 077
python3 scripts/backup-local.py create --volume /caminho/do/volume \
  --environment homologacao --commit "$COMMIT_IMPLANTADO" --writes-paused \
  --recipients /cofre/destinatarios.txt --output /backups/iakilab-2026-12-11T1500Z.age

python3 scripts/backup-local.py verify --package /backups/iakilab-2026-12-11T1500Z.age \
  --identity /cofre/iakilab-recuperacao.agekey
```

Use o SHA completo do commit implantado na origem, registrado na implantação da Railway. Use um nome de saída novo por execução. O exportador valida o catálogo do dump e compara tamanho e SHA-256 para os arquivos referenciados por `ReportFile`, pelas vias oficiais e tarefas de acervo, quando essas tabelas existirem, e pelas evidências de equipamento registradas em `FieldDeviceEvent`. A mensagem de falha identifica a tabela e o ID do registro. A ausência de um PDF referenciado interrompe a publicação do pacote. A verificação reabre o pacote em área privada, confere o manifesto, o inventário e o catálogo. A relação entre banco e volume é conferida novamente no destino restaurado.

Separe espaço para o dump custom, uma cópia da árvore do volume e o pacote criptografado, mais margem para crescimento. Ao baixar um tar do volume, conte também o tamanho desse tar. A verificação usa espaço para um dump e a árvore extraída em `TMPDIR`. Na restauração, reserve esse espaço no mesmo sistema de arquivos do volume novo, além do espaço que o PostgreSQL precisa para dados, índices e WAL. Os diretórios temporários privados são removidos ao fim e em interrupções tratáveis. Após `SIGKILL`, pane ou falta de energia, confirme que o processo encerrou e remova apenas os temporários daquela execução. A saída final é publicada por link atômico e um pacote existente é preservado.

O destino de backup deve suportar links físicos. Use apenas pacotes de origem conhecida e registre o SHA-256 do próprio arquivo `.age` por um canal autenticado. A identidade permite abrir o pacote. Qualquer pessoa com a chave pública de destinatário pode cifrar um pacote novo, portanto a origem confiável e o hash publicado separadamente também precisam ser conferidos antes da restauração.

## Extração da Railway

A pausa é **manual**. Combine a janela com a equipe. Suspenda o acesso de escrita externo e interno, pause integrações e rotinas administrativas e aguarde emissões, importações e gravações iniciadas terminarem. Quando o arquivamento em R2 estiver ativo, pause também o executor na instância de captura. Para isso, pode-se preparar uma implantação de manutenção já drenada com `DOCUMENT_ARCHIVE_ENABLED=false`, mantendo o mesmo banco/volume e isolando o tráfego da API. Mantenha a coleta autenticada de arquivos disponível. Confirme em homologação como a infraestrutura bloqueia ingressos internos e externos antes de usar o procedimento. Mantenha o congelamento até concluir o tar, o dump e a conferência dos vínculos, então remova os bloqueios e retome a configuração anterior.

- **PostgreSQL:** abra o túnel no serviço Postgres do ambiente correto com `railway connect <servico-postgres> --environment <ambiente> --tunnel-only --port 45432`. No notebook, configure `PGHOST=127.0.0.1`, `PGPORT=45432` com o túnel aberto e as credenciais do banco no cofre. Execute o exportador no notebook. Para usar um endpoint público que já tenha autorização, configure TLS com `PGSSLMODE=verify-full`, cadeia confiável e nome correspondente ao certificado. O túnel dispensa criar exposição pública. [Railway connect](https://docs.railway.com/cli/connect) · [PostgreSQL na Railway](https://docs.railway.com/databases/postgresql)
- **Volume:** use SSH autenticado no serviço **API** do mesmo ambiente, com o comando de conexão indicado no painel. O volume está montado em `/data/pdfs`. Faça uma prova com um arquivo sintético pequeno no ambiente isolado, compare o SHA-256 remoto com o local e remova o arquivo de prova antes de capturar o volume. Em execução sem PTY, use `ssh -T` para preservar a saída binária. [Railway SSH e transferência de arquivos](https://docs.railway.com/cli/ssh)

Exemplo com um alias SSH previamente configurado para o serviço **API**. O volume e o banco devem continuar congelados durante os dois comandos.

```sh
umask 077
capture_dir=$(mktemp -d)
trap 'rm -f "$capture_dir/volume.tar"; rmdir "$capture_dir"' EXIT
ssh -T railway-api-homolog 'tar -C /data -cf - pdfs' > "$capture_dir/volume.tar" || exit 1
python3 scripts/backup-local.py create --volume-tar "$capture_dir/volume.tar" \
  --environment homologacao --commit "$COMMIT_IMPLANTADO" --writes-paused \
  --recipients /cofre/destinatarios.txt --output /backups/iakilab-homolog.age
```

O tar bruto é intermediário e fica em área privada do notebook. Remova-o ao terminar, inclusive em falha. Se a transferência por stdout apresentar problemas, use o SFTP suportado pelo SSH da Railway para baixar um tar gerado em área privada do container, confira o hash dos dois lados e remova a cópia temporária na origem após confirmação. Dimensione também o espaço no container para essa alternativa. A capacidade de preservar bytes foi ensaiada localmente. O túnel, a pausa operacional e o percurso de transferência na Railway ainda exigem validação de ponta a ponta no ambiente autorizado.

## Restaurar em isolamento

1. Escolha o pacote mais recente que passou na verificação e confirme seu hash por canal autenticado. Recupere a identidade e os segredos do cofre. Use o código do commit registrado no manifesto.
2. Crie um cluster PostgreSQL dedicado, com um banco vazio `iakilab` ou `iaki_lab` e um role proprietário para o restore. Conceda conexão, criação de objetos no banco/schema e os privilégios requeridos pelas extensões da origem. O restore usa esse role como proprietário e não reaplica ACLs/roles da origem. Reaplique os grants mínimos para a conta da API, se ela usar outro role.
3. Sem aplicar migrations no banco vazio, com a API parada nesse ambiente, informe a porta PostgreSQL local explícita e um caminho de volume que ainda não existe. Execute como o usuário da API ou ajuste o proprietário após a restauração. Em Railway, o inicializador usa UID/GID 1000 e o caminho `/data/pdfs`. Mantenha diretórios com modo `0700` e arquivos com `0600`.

```sh
python3 scripts/backup-local.py restore --isolated \
  --package /backups/iakilab-homolog.age --identity /cofre/iakilab-recuperacao.agekey \
  --port 55432 --database iakilab --user iakilab_restore \
  --volume /dados/ensaio/iakilab-pdfs
```

O comando só conecta ao loopback e rejeita banco com objetos ou outra sessão ativa, além de rejeitar um caminho de volume existente. Use uma instância descartável de verdade. Uma porta de loopback encaminhada para produção continua apontando para produção. O `pg_restore` roda em uma transação. Depois do commit, o comando confere os vínculos e publica a árvore verificada no novo volume. Se falhar antes do commit, confirme a condição do banco antes de tentar de novo. Se o dump já tiver sido aplicado, mantenha esse destino isolado e repita o ensaio com outro banco vazio e outro volume novo.

4. Configure a API para o banco restaurado e o novo `STORAGE_ROOT`. Use a mesma `A1_MANAGEMENT_KEY` para abrir os arquivos `.a1`. Reponha do cofre certificados externos, origens e segredos necessários. Mantenha `DOCUMENT_ARCHIVE_ENABLED=false` durante o ensaio isolado.
5. Confirme o histórico de migrations restaurado com `npx prisma migrate status` na versão do backup. Ao atualizar o código, aplique as migrations posteriores em uma cópia já validada antes de iniciar a versão nova. Preserve os IDs e as chaves relativas gravadas no dump.

## Troca em incidente e aceite operacional

Registre o horário UTC do último pacote íntegro. Compare com o último evento, emissão, retificação e arquivo disponíveis no ambiente anterior. Preserve banco e volume anteriores enquanto puderem conter dados úteis. Separe o que ocorreu após o backup e reconcilie essas gravações antes da promoção. Documente lacunas ou conflitos e valide novamente os vínculos e hashes depois da reconciliação.

No ambiente isolado, confira `/health`, login, isolamento de laboratório, detalhe da OS, download do PDF original, do assinado, da retificação, da via oficial e dos anexos aplicáveis. Compare SHA-256 e execute `python scripts/pdf-a1.py verify arquivo.pdf raiz-de-confianca.pem` para os PDFs assinados. Abra os códigos original e retificado e confirme que o primeiro aponta para a versão vigente e continua oferecendo o próprio histórico. Teste uma emissão fictícia com A1 sintético se a homologação exigir reativar a emissão.

Para preservar QR Codes já entregues, mantenha o domínio de consulta original e a rota `/consulta?code=...`, além dos caminhos legados que a instalação usa. Em homologação, confira os mesmos códigos em origem isolada. A mudança efetiva do roteamento ou DNS depende de autorização e acontece somente após aceite do banco, dos PDFs e da assinatura, com plano de retorno ao ambiente anterior.

Se o banco falhar, mantenha o tráfego suspenso e confira a versão do dump, as extensões, as permissões e a etapa registrada. Se o volume falhar, confira `STORAGE_ROOT`, proprietário, modos e hashes. Se a assinatura falhar, confira o hash do arquivo, a cadeia de confiança, o certificado e a chave de gerenciamento A1 quando aplicável. Preserve os arquivos recuperados para investigação. Libere consulta e novas emissões somente depois de repetir os testes afetados com sucesso.

## Ensaio automatizado local

Use um cluster descartável em uma porta diferente de 5432, com os bancos `iakilab_test` (migrado e sem laboratórios) e `iakilab` (vazio). Ambos devem estar no mesmo cluster em 127.0.0.1. Configure `DATABASE_URL` para a origem, `BACKUP_TEST_TARGET_URL` para o destino, `BACKUP_TEST_A1_PYTHON` para o Python com `scripts/requirements-a1.txt` e deixe as ferramentas anteriores, OpenSSL e tar no PATH. Remova o cluster descartável ao terminar o teste.

```sh
npx prisma migrate deploy
RUN_BACKUP_TESTS=true npm test -- --maxWorkers=1 --minWorkers=1 tests/backup-local.integration.test.ts
```

O teste de segurança da extração pode ser executado separadamente com `python3 -B tests/backup-local.test.py`. Ele verifica a preservação de diretórios ocultos e a rejeição de caminhos inseguros, links e entradas duplicadas.

## Configurações da plataforma

O perfil `SUPER_ADMIN` encontra **Backup e restauração** em **Configurações** da plataforma. O botão de exportação vem desativado. Para habilitar durante uma janela de manutenção, configure na API:

- `PLATFORM_BACKUP_ENABLED=true` durante a janela.
- `PLATFORM_BACKUP_RECIPIENTS_FILE` apontando para um arquivo legível pela API com os destinatários públicos do age. A chave privada permanece no cofre.
- `PLATFORM_BACKUP_ENVIRONMENT` com o identificador do ambiente e `PLATFORM_BACKUP_COMMIT` com o SHA completo. Na Railway, a API usa `RAILWAY_GIT_COMMIT_SHA` quando disponível.

Use uma instância da API com o volume montado e suspenda gravações de qualquer outro processo antes de confirmar a exportação. A API bloqueia novas requisições da aplicação enquanto aguarda as ativas e gera o pacote. O health check continua disponível. A mesma pausa aguarda eventual arquivamento em execução e suspende novos ciclos do R2 até o pacote estar pronto. Ela vale para a instância que recebeu a solicitação.

A API envia o pacote com o SHA-256 e remove o temporário ao terminar ou interromper a transferência. O painel compara o hash de arquivos de até 256 MiB no navegador. Para volumes maiores ou quando o proxy interromper a espera pela exportação, use o fluxo do notebook. A imagem da API no Debian Bookworm inclui `postgresql-client-18` do PGDG. O diretório `/usr/lib/postgresql/18/bin` vem primeiro no `PATH`, inclusive para o script chamado pela API. Após construir a imagem, confirme que ambos os comandos mostram a versão principal 18. [Repositório APT oficial do PostgreSQL](https://www.postgresql.org/download/linux/debian/)

```sh
docker build -t iakilab-api:backup-pg18 iakilab-api/
docker run --rm --entrypoint pg_dump iakilab-api:backup-pg18 --version
docker run --rm --entrypoint pg_restore iakilab-api:backup-pg18 --version
```

Execute esses comandos na raiz do repositório. Use um PostgreSQL 18 descartável para ensaiar `pg_dump -Fc` e `pg_restore --list` antes de testar a exportação em homologação.

Use a identidade do cofre no comando `verify` para conferir criptografia, inventário e catálogo do dump. O painel exibe os comandos de verificação e restauração isolada e mantém a chave de recuperação e a restauração fora da API em execução.

Para testar também o pacote retornado pelo endpoint da plataforma em PostgreSQL descartável e já migrado, configure `DATABASE_URL` para `iakilab_test` em loopback, numa porta dedicada, e execute `RUN_PLATFORM_BACKUP_TESTS=true npm test -- --maxWorkers=1 --minWorkers=1 tests/platform-backup.test.ts`.
