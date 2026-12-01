# Organização do backend e backlog de reaproveitamento

A refatoração aplica o fluxo de lojas do IAkí ao backend do IAkiLab. As
rotas recebem os casos de uso já compostos no bootstrap, o que permite
injetar repositórios e armazenamento de teste. Os contratos de persistência
ficam em `src/repositories/prisma/Iprisma/`, e as implementações ficam em
`src/repositories/prisma/`.

A referência de organização foi o commit
[`483460d` do IAkí](https://github.com/infojanio/iaki_backend/tree/483460dccff49e19ab375803b84620aeb6dcbaba/src).
O histórico do IAkiLab foi conferido a partir de `23e819a`. A branch de
trabalho já incluía criação, alteração e desativação de usuários vinculados a
laboratórios, além de ajustes em senha e cookies.

## Criação de ordem de serviço

| Etapa | Arquivo |
|---|---|
| `POST /service-orders` com `verifyJWT` | [routes.ts](../src/http/controllers/service-orders/routes.ts) |
| Validação do número, contexto da sessão e resposta 201 | [create-service-order.ts](../src/http/controllers/service-orders/create-service-order.ts) |
| Composição de `CreateServiceOrderUseCase` | [make-create-service-order-use-case.ts](../src/use-cases/_factories/make-create-service-order-use-case.ts) |
| Resolução do laboratório autorizado e criação | [create-service-order.ts](../src/use-cases/service-orders/create-service-order.ts) |
| Contrato `ServiceOrderRepository.createOrder` | [service-order-repository.ts](../src/repositories/prisma/Iprisma/service-order-repository.ts) |
| Escrita em `db.serviceOrder` | [prisma-service-order-repository.ts](../src/repositories/prisma/prisma-service-order-repository.ts) |

Os módulos de ordens de serviço, clientes, amostras, dashboard,
autenticação, usuários, laboratórios, planos, assinaturas e laudos têm
composição por operação. Sessão e autorização de laboratório continuam
compartilhadas. A prévia de laudo e as duas consultas de metadados públicos
compartilham as respectivas regras entre rotas. O perfil pessoal usa os
dados que o middleware já carregou para a sessão.

## Backlog de reaproveitamento

Os caminhos de origem abaixo são relativos a `src/` no commit de referência
do IAkí. No IAkiLab, os caminhos na coluna de equivalente também são
relativos a `src/`, salvo indicação em contrário.

| Funcionalidade | Classificação | Origem no IAkí | Equivalente no IAkiLab | Lacuna | Adaptação necessária |
|---|---|---|---|---|---|
| Provisionamento de ADMIN e ANALISTA pelo SUPER_ADMIN | Existente | `use-cases/users/register.ts`, `use-cases/store-onboarding/create.ts`, `repositories/prisma/prisma-store-onboarding-repository.ts` | `http/controllers/users/routes.ts`, `use-cases/users/create-user.ts`, `repositories/prisma/prisma-users-repository.ts` | A criação com senha hoje faz a escrita do usuário e do vínculo com laboratório ativo em conjunto. Convite de primeiro acesso é uma entrega separada. | Manter a autorização de SUPER_ADMIN, o papel no vínculo e a atomicidade do cadastro ao projetar o primeiro acesso. |
| E-mail de recuperação e primeiro acesso | Reaproveitável com adaptação | `use-cases/auth/forgot-password.ts`, `providers/mail/mail-provider.ts`, `providers/mail/nodemailer-mail-provider.ts`, `providers/mail/templates/user-registration-confirmation.ts` | `use-cases/auth/recovery-mailer.ts`, `use-cases/auth/forgot-password.ts`, `use-cases/auth/reset-password.ts` | A composição real ainda deixa o adaptador de entrega ausente. O reset existe e usa token descartável. O primeiro acesso carece de um fluxo de entrega. | Implementar adaptador e templates no contrato local. Usar expiração, consumo único e revogação de sessões do IAkiLab. Definir a emissão de token de primeiro acesso e a experiência em caso de falha de entrega. |
| Ciclo do plano e da assinatura | Reaproveitável com adaptação | `use-cases/subscriptions/create-initial-subscription.ts`, `renew-subscription.ts`, `cancel-subscription.ts`, `reactive-subscription.ts`, `subscribe-store-to-plan.ts` no mesmo diretório. `http/controllers/plans/change-plan.ts`, `use-cases/plans/validate-downgrade-plan.ts`. | `use-cases/plans/`, `use-cases/subscriptions/`, `repositories/prisma/prisma-subscriptions-repository.ts` | O IAkiLab cadastra e atualiza planos e cadastra e lista assinaturas, com verificação de sobreposição. Plano inicial automático, renovação, cancelamento, reativação, troca e downgrade ainda carecem de fluxo. | Definir plano inicial, datas efetivas e tratamento da vigência. Modelar transições por laboratório e preservar o controle de concorrência. Usar a medição de uso contratada na validação de downgrade. |
| Limites por recurso e alertas de uso | Dependente de decisão comercial | `use-cases/subscriptions/validate-store-limits.ts`, `use-cases/products/get-store-usage.ts`, `repositories/prisma/Iprisma/store-usage-repository.ts`, `http/middlewares/check-store-limit.ts` | `repositories/prisma/prisma-plans-repository.ts`, `repositories/prisma/prisma-dashboard-repository.ts` e os modelos `Plan` e `Subscription` em `prisma/schema.prisma` | Existem campos de capacidade para usuários, laudos e armazenamento. O dashboard contabiliza relatórios, clientes e amostras. Falta medição de uso contratual, aplicação de limites e alerta por limiar. | Definir quais recursos contam, janela, franquia, limiares, canal de alerta e tratamento do excedente. Contabilizar por laboratório e proteger as escritas concorrentes sujeitas ao limite. |

## Verificação de referência

O build passou antes da alteração. A suíte padrão passou com 36 testes e
7 ignorados por configuração. A suíte optativa, executada no commit original
com PostgreSQL descartável, retornou HTTP 429 na leitura do histórico do
laudo após vários fluxos compartilharem o IP de teste. O cenário de
integração agora simula IPs por fase, com os limites HTTP originais ativos.

## Verificação da refatoração

| Comando ou verificação | Resultado |
|---|---|
| `npm run typecheck`, `npm run build` e `npm run db:validate` | Aprovados com Node.js 24. |
| `npx --no-install prisma migrate deploy` | Seis migrations existentes aplicadas no PostgreSQL 16 descartável. |
| `tests/create-a1-fixtures.py` e `RUN_POSTGRES_TESTS=true npm test` | 43 testes aprovados com certificados sintéticos. Inclui ordens de serviço, inspeção, resultados, isolamento, sessões, concorrência, emissão A1, falhas de emissão, PDFs, QR, retificação e legado. |
| `npm start` e `GET /health` | HTTP 200 na API compilada em loopback. |
| `app.printRoutes()` e `diff` | Mesmo catálogo de rotas na versão original e na refatorada. |
| `npm --prefix ../iakilab-painel test` e `npm run build` em cópia local do painel | Teste de contratos e build aprovados. |
| `git diff --check` | Sem erros de whitespace. |

A navegação visual no painel e o acesso a acervos reais permanecem sem
verificação. Os testes de compatibilidade dos documentos usaram dados e
PDFs sintéticos em uma instância local.
