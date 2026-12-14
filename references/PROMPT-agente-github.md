# Tarefa: atualizar o repositório LucasSmith20/TorresConcept (ERP Torres Concept)

Você vai trabalhar no repositório **LucasSmith20/TorresConcept** (React 19 + Tailwind 4 + tRPC 11 + Drizzle + Postgres/Supabase). Outro agente já migrou os dados da Shopee para o banco e deixou parte do código pronta. Seu trabalho tem 2 partes: **(A) subir o código que já está pronto** e **(B) construir o filtro global de loja em todas as telas**.

## Regras do projeto (obrigatórias)
- **Não crie pastas novas.** Use só arquivos soltos dentro de pastas que já existem (o dono sobe arquivos pelo GitHub web e não consegue criar pastas).
- **Não faça commit direto na `main`.** Crie a branch `feat/catalogo-multiloja` e abra um Pull Request para o Lucas aprovar.
- **Não rode `npm run db:push` nem migrations.** O banco de produção já está atualizado (detalhes abaixo). O `drizzle/schema.ts` precisa só refletir o que já existe.
- **Não mexa em `.env` nem em credenciais.**
- O `package-lock.json` está fora de sincronia com o `package.json` (falta `tesseract.js`). Não altere isso neste PR. O build do Render usa `npm install`, então não quebra.
- Antes de abrir o PR, rode `npx tsc --noEmit`. **Já existem 3 erros antigos** (`client/src/lib/etiquetasLote.ts` linhas ~774/781 e `InsertApiLog` em `server/db.ts`); não introduza nenhum novo.
- **Visual:** sempre moderno, intuitivo, premium, "de ponta". Botões modernos, microinterações suaves, hierarquia clara, nada de layout básico. Siga a identidade que já existe no `TorresLayout.tsx`: fundo `#faf6ec`, branco com bordas `#e9e2cf`, dourado/cobre (`#f6bd5c` → `#e8a33d` → `#dd7f1d` → `#c56f14`), texto `#17150f`, cantos `rounded-2xl`/`rounded-3xl` e sombras suaves.

---

## O que JÁ FOI FEITO no banco (Supabase, projeto `torres-concept`). Não refazer.
1. **Segurança:** RLS ligado em **todas** as tabelas do schema `public`. Antes, qualquer um com a chave anon conseguia ler e escrever. O backend usa `DATABASE_URL` com o usuário `postgres` (dono), que ignora RLS, então nada quebra. **Toda tabela nova precisa de `ALTER TABLE ... ENABLE ROW LEVEL SECURITY`.** Arquivo: `add-rls-seguranca.sql`.
2. **Catálogo Shopee:**
   - Tabelas novas `anuncios_shopee` (1 por anúncio/`itemId`) e `anuncio_variacoes` (1 por variação/`modelId`, com `produtoId` → `produtos.id`). Anúncio sem variação tem 1 linha de variação.
   - Já carregados **207 anúncios** e **343 variações**, com capa e foto de cada variação (`https://down-br.img.susercontent.com/file/<id>`).
   - Arquivos: `add-catalogo-shopee.sql` e `add-catalogo-vinculo-produtos.sql`.
3. **Produtos:**
   - 345 produtos, 1 por SKU vendável, ligados às variações. Os 1.939 `itens_pedido` antigos agora têm `produtoId`.
   - Todo produto tem uma linha em `estoque` (zerada). Existe uma linha antiga em `estoque` com `produtoId = 0`, que vem de um bug; ela é inofensiva.
4. **Custos e kits** (`add-etapa2-custos-kits.sql`):
   - `custoProduto` = custo de compra e `custoInsumos` = embalagem. 195 produtos têm custo; 150 ainda estão sem.
   - `kit_componentes` tem 56 kits com composição: variações "2un/3un…" e "2x Cor" apontam para a unidade, e os kits de Tônico D'Lust apontam para `DLUST-MINOXI-120ML-2`.
   - 66 produtos estão marcados como kit mas ainda sem composição; o Lucas vai definir.
5. **Multi-loja** (`add-plataformas-multiloja.sql`):
   - O enum `plataforma` agora é `shopee | tiktok | outro | mercado_livre`.
   - `anuncios_shopee.plataforma` foi criado (default `shopee`).
   - `pedidos.plataforma` já existia.
6. Existe um schema `migracao` com a função `migracao.importar_catalogo(jsonb)`, usada só na carga. Não precisa estar no Drizzle.

---

## PARTE A — Subir o código pronto (zip `TorresConcept-etapas-1-2.zip`)
Substitua no repositório os arquivos que já existem pelos do zip, nas mesmas pastas, e adicione os `.sql` na raiz. Todos já passaram no `tsc` sem erro novo.

| Arquivo | O que mudou |
|---|---|
| `drizzle/schema.ts` | Tabelas `anunciosShopee` (com coluna `plataforma`) e `anuncioVariacoes`; enum `plataforma` com `mercado_livre`; imports `bigint` e `unique` |
| `server/db.ts` | Corrige o bug do `createProduto`: o `insertId` era do MySQL e voltava 0; agora usa `.returning()`. Novos helpers: `upsertAnuncioShopee`, `upsertAnuncioVariacao`, `vincularVariacoesAProdutos`, `getProdutoBySku`, `getAnuncioShopeeByItemId`, `getComponentesKit`, `getCatalogoAnuncios`, `condPlataformaPedido`. `getPedidos`, `getDashboardIndicadores`, `getFaturamentoDiario`, `getFaturamentoPorMes`, `getProdutosComTendencia`, `getTopProdutosSemana` e `getUltimasVendas` aceitam o parâmetro `plataforma` |
| `server/routers.ts` | `produtos.anuncios` (catálogo agrupado). `pedidos.list`, `dashboard.indicadores/topProdutosSemana/ultimasVendas` e `analise.vendasDiarias/faturamentoPorMes/produtosEmAlta` aceitam `{ plataforma?: "todas"\|"shopee"\|"mercado_livre"\|"tiktok"\|"outro" }`. **Baixa de estoque ao embalar agora respeita kits** (baixa os componentes × quantidade) |
| `server/shopee/sync.ts` | `syncProdutosShopee` pagina **todo** o catálogo (antes eram só os 50 primeiros), traz anúncios NORMAL e UNLIST, busca variações (`get_model_list`) e grava em `anuncios_shopee` e `anuncio_variacoes`. Pedidos ligam o item ao produto pelo SKU da variação (`model_sku`) |
| `client/src/pages/Produtos.tsx` | Seletor **Anúncios / SKUs**. "Anúncios" mostra 1 card por anúncio, com capa, selo "N variações", faixa de preço, vendidos e estoque; o clique abre um modal com as variações dentro (miniatura, SKU, preço com e sem promoção, custo, margem, estoque, vendidos e Editar). "SKUs" é a visão antiga |
| `add-*.sql` (5 arquivos) | Só registro do que já foi aplicado no banco. **Não executar** |

---

## PARTE B — Filtro global de loja em TODOS os módulos (construir)
**Objetivo:** o Lucas vende na Shopee e vai trazer Mercado Livre e TikTok Shop. Ele quer, em qualquer tela, poder ver **"Todas as lojas"** ou **uma loja só**.

### B1. Estado global (sem pasta nova)
- Crie `client/src/lib/plataforma.ts` com um store simples (`useSyncExternalStore`) e o hook `usePlataforma(): [plataforma, setPlataforma]`.
- Valores: `"todas" | "shopee" | "mercado_livre" | "tiktok"`. O padrão é `"todas"`.
- Persista em `localStorage` (chave `tc.plataforma`), sempre dentro de `try/catch`.
- Exporte também a lista `PLATAFORMAS`, com `id`, `label` ("Todas as lojas", "Shopee", "Mercado Livre", "TikTok Shop"), cor de marca (Shopee `#EE4D2D`, Mercado Livre `#FFE600` com texto `#2D3277`, TikTok `#000000` com detalhe `#25F4EE`/`#FE2C55`) e ícone.

### B2. Seletor no topo (vale para o sistema inteiro)
- Em `client/src/components/TorresLayout.tsx`, no `header`, ao lado do selo "Loja aberta", crie o componente **SeletorLoja**:
  - Segmented control em pílula premium: fundo branco, borda `#e9e2cf`, item ativo com gradiente dourado ou com a cor da marca e um pontinho colorido da plataforma.
  - Animação suave de deslize do indicador ativo e tooltips.
  - No mobile, vira um dropdown compacto.
  - Lojas ainda sem integração (Mercado Livre e TikTok hoje) aparecem com o selo "em breve", mas **continuam selecionáveis**: as telas mostram estado vazio elegante.
- Adicione a prop `filtroLoja?: "ativo" | "compartilhado"` no `TorresLayout`. Quando for `"compartilhado"`, o seletor aparece **desabilitado** com o tooltip "Este módulo é compartilhado entre todas as lojas".

### B3. Aplicar em cada módulo
Toda query que aceita `plataforma` deve recebê-la, assim o React Query recarrega sozinho ao trocar de loja:

| Tela | Como filtrar |
|---|---|
| **Dashboard** | Passar `{ plataforma }` em `dashboard.indicadores`, `dashboard.topProdutosSemana`, `dashboard.ultimasVendas` e `pedidos.list`. Mostrar no hero a loja ativa (ex.: "Visão: Shopee") |
| **Expedição** | `pedidos.list({ status, plataforma })`. Em cada pedido, trocar o texto da plataforma por um **badge colorido da plataforma** |
| **Etiquetas** | `pedidos.list({ status: "em_separacao", plataforma })` |
| **Produtos** | Visão Anúncios: filtrar por `anuncio.plataforma` (vem em `produtos.anuncios`). Visão SKUs: mostrar só produtos ligados a variações da plataforma (monte um `Set` de `produtoId` a partir de `produtos.anuncios`). Badge da plataforma no card do anúncio |
| **Estoque** e **Recompras** | O estoque físico é compartilhado; filtrar a **lista** para os produtos vendidos na plataforma (mesmo `Set` acima) e avisar com uma linha discreta: "estoque físico é compartilhado entre lojas" |
| **Análise & Insights** | Passar `{ plataforma }` em `analise.vendasDiarias`, `analise.faturamentoPorMes` e `analise.produtosEmAlta`. Despesas, previsão, saúde e dicas continuam consolidadas: mostrar o selo "consolidado" nesses cards |
| **Reputação** e **Atendimento** | Os dados hoje são só da Shopee. Com `todas` ou `shopee`, funciona normal. Com `mercado_livre` ou `tiktok`, mostrar um **empty state premium**: ícone da plataforma, "Nenhuma loja <X> conectada ainda" e botão "Conectar em Integrações" (`/integracoes`) |
| **Financeiro** e **Notas Fiscais** | Ainda não existe vínculo de plataforma no banco. Usar `filtroLoja="compartilhado"` e o selo "consolidado de todas as lojas" |
| **Integrações** | Mostrar cards por plataforma (Shopee conectada / Mercado Livre / TikTok "em breve"). Usar `filtroLoja="compartilhado"` |
| **Ponto, Ponto Admin, Usuários, Pagamentos, Recibos, Fornecedores, Chat da Equipa, API** | Não dependem de loja: `filtroLoja="compartilhado"` |

### B4. Acabamento
- Crie um componente reutilizável `BadgePlataforma` (em `client/src/components/`, arquivo solto) para usar em pedidos, anúncios e onde mais fizer sentido.
- Estados vazios bonitos, com ilustração ou ícone e uma ação clara. Nunca uma tela "quebrada" ou em branco.
- Quando o filtro estiver ativo (≠ todas), mostre um chip "Filtrando: Shopee ✕" perto do título, que limpa o filtro com um clique.

---

## Entrega
1. Branch `feat/catalogo-multiloja`, commits separados: (A) código pronto e (B) filtro multi-loja.
2. Pull Request com descrição curta do que mudou e prints das telas principais (Dashboard, Expedição, Produtos com o modal de variações, Reputação no empty state).
3. `npx tsc --noEmit` sem erros novos (só os 3 antigos).
4. Não fazer merge: o Lucas aprova.
