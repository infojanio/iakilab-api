# IAkiLab

A API Fastify, TypeScript e Prisma fica em `iakilab-api/`. O painel React e Vite fica em `iakilab-painel/`.

## Padrão IAkí na API

Operações novas ou alteradas seguem `routes.ts` → controller → factory → caso de uso com `execute()` → interface em `repositories/prisma/Iprisma` → implementação Prisma. Reaproveite os middlewares de autenticação e a composição de dependências de `iakilab-api/src/use-cases/_factories/make-services.ts` e `make-laboratory-use-cases.ts`. As factories instanciam os casos de uso e a composição entrega as instâncias às rotas.

A criação de uma ordem de serviço passa pelos seguintes arquivos, relativos a `iakilab-api/src/`.

1. `http/controllers/service-orders/routes.ts` registra `POST /service-orders` com `verifyJWT`.
2. `http/controllers/service-orders/create-service-order.ts` valida o corpo e chama `execute()` com o escopo da requisição.
3. `use-cases/_factories/make-create-service-order-use-case.ts` instancia `CreateServiceOrderUseCase`.
4. `use-cases/service-orders/create-service-order.ts` resolve o laboratório autorizado e chama o repositório.
5. `repositories/prisma/Iprisma/service-order-repository.ts` declara o contrato de persistência.
6. `repositories/prisma/prisma-service-order-repository.ts` valida o cliente ativo no laboratório, gera o número automático e grava a ordem na mesma transação. A numeração automática usa seis dígitos no mínimo e avança a partir do maior número decimal existente no laboratório. Os números manuais continuam disponíveis pelo contrato anterior da API.

No painel, `iakilab-painel/src/pages/ServiceOrders.tsx` envia a OS por `iakilab-painel/src/services/service-orders.ts`. O detalhe usa `iakilab-painel/src/components/SampleForm.tsx` e `iakilab-painel/src/services/resources.ts` para enviar a amostra com `serviceOrderId` a `POST /samples`.

## Isolamento por laboratório

Resolva o laboratório via `auth.tenant(scope.actor, scope.laboratoryId)` nos casos de uso. Use o ID autorizado nas consultas de formulários, nas leituras por identificador e nas gravações. Relações entre OS, cliente e amostra usam chaves compostas com `laboratoryId` para que o banco também verifique o isolamento. A unidade interna é um nome armazenado na própria OS. Ao cadastrar uma amostra no detalhe, resolva a OS no mesmo laboratório e grave a amostra com `serviceOrderId` na mesma transação.

## Validação local

Use Node.js 22 ou superior para a API. Na pasta `iakilab-api/`, com `DATABASE_URL` configurada para o ambiente local, execute:

```sh
npm run db:generate
npm run db:validate
npm run typecheck
npm run build
npm test -- --maxWorkers=1 --minWorkers=1
```

Para os testes de integração, aponte `DATABASE_URL` para um PostgreSQL local exclusivo chamado `iakilab_test`, aplique `npx prisma migrate deploy` nesse banco e rode `RUN_POSTGRES_TESTS=true npm test -- --maxWorkers=1 --minWorkers=1`.

Na pasta `iakilab-painel/`, execute:

```sh
npm run build
npm test
```
