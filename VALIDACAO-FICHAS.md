# Fichas de análise e laudos

## Roteiro de conferência

Use um laboratório de demonstração com usuários separados para administração e análise. Todos os valores, códigos de POP e licenças do roteiro são fictícios.

1. Como ADMIN, abra **Configuração de análises → Água → Minhas fichas → Nova ficha**. Pesquise “tratada” e escolha **Usar modelo**. Confira finalidade, avaliação de potabilidade, etapa e plano. O endereço da coleta é preenchido na amostra.
2. Abra **Só pendências**. Confira as unidades e vincule versões aprovadas. Quando precisar cadastrar um método, salve o rascunho e faça a aprovação com o caso conhecido. Em **Minhas fichas**, clique em **Continuar**. Confira o vínculo automático apenas se houver uma versão compatível. Com duas, escolha a versão.
3. Registre fonte, edição, artigo ou tabela, condição e base de expressão para cada comparação. Para distribuição SAA/SAC com presença ou ausência em 100 mL, confira a sugestão de E. coli e a avaliação mensal de coliformes totais separadamente. Um critério sem documentação fica a confirmar. Use **Sem critério aplicável** somente se a decisão técnica for essa.
4. Publique e abra **Novo laudo** na mesma matriz. Selecione a versão em **Preencher com ficha do laboratório**. Confira os grupos, os métodos, o LQ e as referências. Registre valores e datas, revise e salve. Crie a próxima versão em **Minhas fichas** e reabra o laudo anterior para conferir a versão de origem.
5. Abra uma OS de coleta própria com dois pontos, Rede A e Rede B. Vincule a ficha a cada amostra. Conclua a coleta e aceite as amostras. Registre os ensaios físico-químicos em 16/12/2026 e E. coli em 17/12/2026, ausente na Rede A e presente na Rede B. Submeta e aprove. Gere os laudos pela OS. Para água, o sistema abre uma amostra por vez. Confira a identificação, o ponto, a data e o resultado antes de passar à próxima amostra.
6. Repita com entrega externa, usando o modelo de piezômetro, nitrato e E. coli. Informe uso, enquadramento e base de expressão do nitrato. Para monitoramento sem avaliação de potabilidade, confira a ausência da observação de potabilidade.
7. Na ficha de lançamento de efluentes, confira tipo, porte aplicável, descarga, licença e transição. Como simulação, use um POP de pH, outro de temperatura e uma licença fictícia com faixa de 5 a 8 e máximo de 30 °C. Confira a divergência de pH em 4,95 e a separação entre licença e procedimentos. Esses valores não definem limites legais.
8. Em outro laboratório, confira que as fichas do primeiro não aparecem. Com perfil de analista, confira a ausência das ações administrativas. Confira também que uma revisão pendente oferece retorno à bancada e não importa resultados não aprovados.

## Automação

Use Node 22 ou superior. Na API, configure DATABASE_URL exclusivamente para o PostgreSQL local iakilab_test. O teste de composição pode gravar PDFs fictícios e dados auxiliares no diretório indicado.

```sh
cd iakilab-api
npm run db:generate
npm run db:validate
npx prisma migrate deploy
npm run typecheck
npm run build
mkdir -p /tmp/iaki-fichas
RUN_POSTGRES_TESTS=true IAKI_SERVICE_PREVIEWS=/tmp/iaki-fichas npm test -- --maxWorkers=1 --minWorkers=1 --testTimeout=120000
cd ../iakilab-painel
npm test
npm run build
```

Os testes de composição partem de ordens encerradas e amostras já aceitas. Os arquivos Rede A, Rede B, P-2 e P-7 correspondem aos pontos de distribuição, à água subterrânea e aos efluentes. O PDF final de teste usa uma URL fictícia para o código de verificação e não tem assinatura digital.

## Fontes para conferência pelo responsável técnico

- [Ministério da Saúde, norma de qualidade da água](https://www.gov.br/saude/pt-br/composicao/svsa/saude-ambiental/vigiagua/norma-de-qualidade/norma-de-qualidade) e [Portaria GM/MS nº 888/2021, Anexo 1](https://bvsms.saude.gov.br/bvs/saudelegis/gm/2021/prt0888_07_05_2021.html). Conferir as alterações aplicáveis e o plano.
- [Resolução CONAMA 396/2008](https://conama.mma.gov.br/?id=545&option=com_sisconama&task=arquivo.download). Confirmar uso e enquadramento.
- [MMA, atualização das regras de lançamento de efluentes](https://www.gov.br/mma/pt-br/noticias/brasil-atualiza-regras-de-lancamento-de-efluentes-e-lanca-plataforma-nacional-de-monitoramento/). Conferir a licença e as regras de transição.
- [Registro da edição 2026 da ABNT NBR 10818](https://www.dinmedia.de/en/standard/abnt-nbr-10818/407015885). Consultar o texto autorizado para os valores.
