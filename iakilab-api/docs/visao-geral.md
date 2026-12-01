# Indicadores da Visão geral

O painel autenticado usa `GET /dashboard/metrics?laboratoryId=<uuid>` e a listagem de laudos para o bloco de documentos recentes. A autenticação e o vínculo com o laboratório autorizam as consultas de ADMIN e ANALISTA. O servidor agrega os dados de todo o laboratório em uma transação de leitura. A listagem recente mantém os quatro primeiros laudos por data de cadastro decrescente, com desempate pelo ID.

## Contrato

A resposta mantém `total`, `clients`, `samples` e `byStage`. O objeto adicional `overview` traz os campos abaixo.

| Campo | Fonte |
| --- | --- |
| `today`, `month`, `timeZone` | Data e mês correntes em `America/Sao_Paulo`, o fuso usado pelo cronograma. O cadastro de laboratório ainda não tem um campo de fuso. |
| `issuance` | Seis meses em ordem cronológica. Cada entrada contém `month` no formato `YYYY-MM` e `count` de versões com `ReportVersion.issuedAt` no intervalo. Cada versão efetivamente emitida conta uma vez, inclusive uma retificação emitida. Rascunhos, versões apenas validadas e registros históricos sem data de emissão ficam fora da série. |
| `reception` | Amostras ativas com coleta registrada e decisão de inspeção ausente. |
| `analysis` | Amostras ativas aceitas, com ou sem ressalva, com análise iniciada e resultado pendente. |
| `collectionsToday` | Rotas com `plannedDate` igual ao dia local, em qualquer situação. |
| `recollections` | Amostras rejeitadas ativas sem `recollectionResolvedAt`. Inclui casos ainda aguardando programação. |
| `matrices` | Recebimentos do mês por `Sample.receivedAt`, agrupados pelo texto de `Sample.type`. O campo vazio entra em **Sem classificação**. Registros sem data de recebimento ficam fora do recorte. |
| `activity` | Até seis eventos em ordem decrescente. Usa `Sample.receivedAt` de amostras ativas, `CollectionRoute.completedAt`, `CollectionStop.recollectionRecord.recordedAt` e `ReportVersion.issuedAt`. Cada evento tem `id`, `kind`, `recordId`, `label` e `at` em ISO 8601. |

O cartão de validação usa a contagem de `AWAITING_VALIDATION` em `byStage`. O gráfico de emissão alterna entre quatro e seis meses a partir da mesma série. O cartão de emissão abre a lista de assinados. O filtro de datas dessa lista usa o cadastro do laudo, por isso o cartão não envia o mês de emissão como filtro de datas.

As amostras recebidas antes do registro eletrônico da inspeção podem não ter `receivedAt`. Rotas históricas que não registraram `completedAt` não entram como concluídas na atividade recente. A demonstração usa seus próprios dados.

## Arquivos da entrega

- API e contrato em `src/repositories/prisma/prisma-dashboard-repository.ts` e `src/repositories/prisma/Iprisma/dashboard-repository.ts`.
- Testes com PostgreSQL em `tests/laboratory.integration.test.ts`.
- Página e estilos em `iakilab-painel/src/pages/Dashboard.tsx` e `iakilab-painel/src/pages/dashboard.css`.
- Filtros de destino em `iakilab-painel/src/pages/ConnectedResources.tsx` e `iakilab-painel/src/pages/CollectionRoutes.tsx`.
