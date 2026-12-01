# Validação em homologação

Use um laboratório de homologação com um usuário ADMIN e outro ANALISTA. A atualização usa a migration `202611300002_collection_preparation`. Ela acrescenta as tabelas de aparelhos, eventos, lotes e regras, além dos campos de preparação e evidência na rota. Os despachos existentes continuam legíveis.

1. Em **Cronograma de coletas → Aparelhos, calibração e preparo de frascos**, crie o aparelho `PH-12`, do tipo `pHmetro`. Registre uma calibração com referência de procedimento, dois padrões com seus lotes, PDF e próxima calibração anterior à data atual. Registre um ajuste posterior e confira o histórico e o PDF.
2. Crie um lote de frascos com saldo suficiente para a rota. Informe o tipo de frasco, o responsável, o horário, a validade e um insumo com nome, lote, quantidade e unidade.
3. Como ADMIN, configure **Calibração vencida → Alertar** para o tipo `pHmetro`. Configure **Ajuste sem verificação posterior aprovada → Bloquear** para o tipo de coleta usado na rota. Configure **Frasco sem lote de preparo → Bloquear** para o mesmo tipo de coleta. Deixe os filtros vazios para aplicar uma regra a todos os tipos correspondentes.
4. Planeje uma rota avulsa chamada **Rota 12**, com o tipo de coleta usado na regra e pelo menos dois frascos. No detalhe, abra **Registrar saída**, selecione o aparelho e confira as condições apresentadas. Aplique o lote à rota toda, a um ponto ou a cada frasco. Informe os reagentes entregues no campo separadamente e clique em **Salvar preparação**. Feche e reabra a janela para conferir a seleção salva.
5. Com o ajuste pendente, a tela mostra o bloqueio. A API também recusa a confirmação com HTTP 409 e mantém a preparação salva. Volte ao cadastro do aparelho e registre uma verificação **Aprovada** com data igual ou posterior ao ajuste, selecionando esse ajuste no campo **Ajuste anterior**. O intervalo opcional da regra pós-ajuste limita a idade da verificação vinculada.
6. Reabra **Registrar saída** na Rota 12 e confirme a saída com o alerta de calibração vencida. A rota pode ser despachada antes de existir uma OS. No histórico, abra o aparelho, a verificação, os lotes e **Frascos por ponto**. Confira o alerta, o lote de cada frasco, os insumos de preparo e os reagentes entregues.
7. Registre uma nova verificação ou corrija a anterior com um motivo. Mude a regra de calibração. Reabra a rota despachada e confira que a evidência, o alerta e as regras consideradas na saída continuam iguais.
8. Com uma sessão de outro laboratório, tente usar os identificadores de aparelho, lote e anexo no despacho ou download. A API deve recusar os vínculos e o acesso ao PDF. Como ANALISTA do laboratório original, confira que é possível preparar e despachar, e que a gravação de regras retorna HTTP 403.
9. Abra uma rota despachada antes da atualização. Os itens originais aparecem no histórico, e a seção de rastreabilidade mostra **Não registrado**.

## Arquivos da entrega

| Área | Arquivos |
| --- | --- |
| Banco | `prisma/schema.prisma`, `prisma/migrations/202611300002_collection_preparation/migration.sql` |
| Entrada da API | `src/app.ts`, `src/domain.ts`, `src/http/controllers/collection-routes/{routes,controller,preparation-controller}.ts`, `src/http/controllers/report-drafts/report-pdf-upload.ts` |
| Validação, composição e casos de uso | `src/lib/collection-preparation-input.ts`, `src/use-cases/_factories/{make-services,make-collection-preparation-use-case}.ts`, `src/use-cases/collection-routes/{manage-collection-preparation,manage-collection-routes}.ts` |
| Persistência e avaliação | `src/repositories/prisma/Iprisma/{collection-preparation-repository,collection-routes-repository}.ts`, `src/repositories/prisma/{prisma-collection-preparation-repository,prisma-collection-routes-repository,collection-preparation-evaluation}.ts` |
| Painel | `iakilab-painel/src/components/{PreparationCatalog,RouteDispatch}.tsx`, `iakilab-painel/src/pages/CollectionRoutes.tsx`, `iakilab-painel/src/pages/collection-routes.css`, `iakilab-painel/src/services/{api,collection-routes,collection-preparation}.ts` |
| Integração | `tests/laboratory.integration.test.ts` |
