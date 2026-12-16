# Métodos de bancada e pacotes de ensaios

## Configuração de outro laboratório

1. Entre como administrador do laboratório e confira o nome no cabeçalho de **Cadastros e OS → Métodos de bancada**. Em **Água e efluentes → Modelos de partida**, escolha **Efluentes de rotina → Criar cópia local**.
2. Informe o procedimento real, critérios, motivo da configuração, parâmetros, unidades, apresentação e método por parâmetro. Ao mudar o extrator ou a técnica para produzir um resultado distinto, use **Adicionar como técnica distinta** e identifique a diferença no nome. Alterar o rótulo de uma chave existente conserva a identidade analítica. Preserve as chaves de entrada dos indicadores de fertilidade.
3. Em **Métodos do laboratório**, teste um caso conhecido, informe os resultados esperados, confira a memória e envie para aprovação. Após a conferência, selecione **Aprovar versão do método**. Arquivar uma versão deixa as fichas históricas vinculadas. Uma atualização do modelo só entra no laboratório após criar, testar e aprovar outra versão.
4. Em **Pacotes de ensaios**, configure **Efluentes de rotina**. Defina origem, finalidade, fonte, vigência, itens e parâmetros obrigatórios e opcionais. A Referência / VMP do pacote vale para o parâmetro e a unidade escolhida. Sem referência específica, o pacote mostra apenas os dados gerais que foram informados. O procedimento fica em coluna própria. Verifique a composição antes de aprovar.
5. Em uma OS, aceite a amostra e escolha **Planejar ensaios** na matriz correspondente. Escolha pacote e amostra, confira os itens e selecione a versão se houver alternativas compatíveis. Confirme a atribuição. Se faltar versão, abra o catálogo, aprove o método e atualize a composição caso o item esteja sem vínculo ou a unidade tenha mudado. Repetir a confirmação com as mesmas escolhas preserva os vínculos. Uma ficha de outra composição já vinculada à mesma família exige conferência e não será substituída.
6. Preencha a grade. Para colagem, use uma linha por parâmetro e uma coluna por amostra na ordem visível. Confira origem, unidade, método e data de cada resultado. Salve e encaminhe para revisão. O responsável usa **Aprovar resultados da ficha**. Isso aprova uma revisão da amostra.
7. Após o encerramento operacional, crie ou abra o rascunho da matriz. Aplique as fichas, escolha a origem em caso de concorrência e confira as substituições por amostra. Salve, confira a prévia e siga para validação. Uma nova revisão exige reaplicação. Documentos emitidos continuam sujeitos ao fluxo de retificação.

## Escopo dos conjuntos de partida

| Serviço | Composição inicial |
| --- | --- |
| Água de poço | Físico-químicos, cloro residual opcional e grupo opcional de microbiologia. Ajustar a finalidade do serviço. |
| Microbiologia de água | Registro de resultados finais de coliformes totais e E. coli. A versão define presença/ausência, NMP ou UFC e volume de referência. |
| Efluentes de rotina | Registro final de pH, temperatura, DBO₅,₂₀, DQO, sólidos suspensos totais, sólidos sedimentáveis e óleos e graxas. |
| Fertilidade do solo | Primários e indicadores. Selecionar a revisão primária da própria amostra como origem na ficha de indicadores. Conferir inclusão do Na, unidades e arredondamento. |

Os conjuntos são sugestões do painel. Os métodos são cópias próprias e os pacotes salvos são versões do laboratório. O cadastro não pressupõe aprovação técnica de referências ou conformidade de amostras. Para a conferência histórica, consulte [Solo da LabMoura](painel-solo-labmoura.md).

## Dados e implantação

GET e POST /bench reutilizam a autenticação, o escopo de laboratório, o controller, a factory e o caso de uso existentes. O catálogo entrega a versão mais recente de cada pacote. A ficha aponta para a versão escolhida do método e, quando aplicável, para a versão do pacote. A revisão guarda os resultados e as referências. O rascunho fixa amostra, ensaio, versão, revisão e escolhas entre resultados concorrentes. A API reconfere esses dados na aplicação e no avanço do laudo.

A migration 202612150001_bench_packages adiciona BenchPackage e BenchAssay.packageId opcional. Não exige recriar os dados atuais. Antes de abrir o painel atualizado, aplicar a migration no banco de destino com npx prisma migrate deploy, gerar o cliente com npm run db:generate e reiniciar a API com o código atualizado. Em produção, conferir backup e migrações pendentes, executar a migration no ambiente correto, publicar a API antes do painel e validar catálogo, OS e prévia em um laboratório de teste. Em caso de reversão, manter as tabelas e os vínculos. Evitar gravar novos formatos por uma versão antiga da API.
