# Ajuste: etiquetas Shopee + Torres na Expedição, com trava de impressão

> **Para o assistente que for aplicar:** o código abaixo já foi testado (build do front e do back
> passando; etiqueta real da Shopee decodificada e PDF por pedido gerado e conferido).
> **Não reescreva, não junte com outra abordagem, não crie pastas.** Só suba os arquivos
> nos caminhos indicados (todas as pastas já existem no repositório) e siga a ordem.

## Como o processo funciona

1. Na Shopee: emitir as NF e gerar as etiquetas (formato térmico/ZPL). Baixar os ZIPs em **Meus Relatórios**.
2. Exportar a planilha dos pedidos (**Meus Pedidos › Exportar**) **depois** de gerar as etiquetas, para ela já vir com o nº de rastreamento.
3. No sistema, em **Expedição › Subir etiquetas**: selecionar **juntos** os ZIPs (ou .txt) + a planilha.
4. O navegador de quem sobe faz o trabalho pesado:
   - abre os ZIPs e decodifica cada etiqueta ZPL;
   - lê o rastreio pelo QR da etiqueta;
   - acha o pedido pelo rastreio: primeiro na planilha, depois nos pedidos que já estão no sistema;
   - gera a etiqueta personalizada Torres, igual à do App.py: 1 por item, com nome, produto, código de barras do SKU, dica e QR de avaliação;
   - monta **1 PDF por pedido**: Torres e depois Shopee, em 100x150 mm.
5. O sistema recebe em lotes de 20. Para cada pedido, ele **cria ou atualiza** o pedido (rastreio, cliente e itens), guarda o PDF e vincula.
6. A equipe imprime em **Imprimir pendentes** ou **Imprimir selecionadas**. Sai **um PDF único**, e cada etiqueta fica **travada**: não imprime de novo.
   - Só o **admin** pode **Reimprimir**, e precisa informar o motivo, que fica registrado.
   - Se duas pessoas clicarem juntas, cada etiqueta sai para uma só.

**Por que a planilha vai junto:** a etiqueta da Shopee só traz o **rastreio** nos QR codes. O nº do pedido aparece só como imagem. Hoje, quase todos os pedidos "em separação" no banco estão sem rastreio. Por isso é a planilha que liga rastreio → pedido. Ela também traz o nome do cliente e os SKUs.

## Arquivos

| Caminho no repositório | O que fazer |
|---|---|
| `add-etiqueta-impressoes.sql` | **novo** — rodar no Supabase (passo 1) |
| `drizzle/schema.ts` | substituir — adiciona a tabela `etiqueta_impressoes` |
| `server/etiquetasLote.ts` | **novo** — procedures de salvar, buscar, status e imprimir |
| `server/routers.ts` | substituir — liga as procedures novas em `pedidos.*` e tira o `importarZplLote` |
| `server/storage.ts` | substituir — adiciona `storageGetBytes` (lê o PDF para juntar na impressão) |
| `server/zplImport.ts` | **apagar** — substituído (tinha bug: não lia nenhuma etiqueta e misturava etiquetas de clientes diferentes no mesmo PDF) |
| `client/src/lib/etiquetasLote.ts` | **novo** — decodifica ZPL, lê QR, gera etiqueta Torres, monta PDF |
| `client/src/lib/skuMapEtiquetas.ts` | **novo** — nomes e dicas dos 332 SKUs, copiados do App.py |
| `client/src/components/EtiquetasLotePanel.tsx` | **novo** — painel de subir/imprimir da Expedição |
| `client/src/pages/Expedicao.tsx` | substituir — usa o painel novo |
| `client/public/LogoLoja_Termica.png`, `client/public/LogoShope.png`, `client/public/Corinthia-Bold.ttf` | **novos** — logo e fonte da etiqueta Torres |

Nenhuma dependência nova: o projeto já tinha `xlsx`, `jsqr`, `qrcode`, `bwip-js` e `pdf-lib`.

## Ordem para publicar

1. **Supabase › SQL Editor › New query:** colar `add-etiqueta-impressoes.sql` › **Run**. Tem que aparecer "Success".
2. **GitHub:** subir/substituir os arquivos da tabela acima nos mesmos caminhos e apagar `server/zplImport.ts`. Fazer o commit.
3. **Render:** esperar o deploy automático do backend, ou usar **Manual Deploy › Deploy latest commit**.
4. **Vercel:** esperar o deploy automático do frontend.
5. **Teste com poucos pedidos:**
   - Na Expedição, clicar em **Subir etiquetas** e selecionar 1 ZIP + a planilha.
   - Tem que aparecer o card **"Lote processado"**, com "Vinculadas a pedidos" maior que 0.
   - Clicar em **Imprimir** em 1 pedido: abre um PDF com a etiqueta Torres e a da Shopee.
   - Depois disso, o pedido aparece como **"Impressa"**, e o botão Imprimir some.

## Se der erro

| Mensagem | Causa | O que fazer |
|---|---|---|
| "Tabela etiqueta_impressoes não existe" | passo 1 não foi feito | rodar o SQL |
| "No procedure found pedidos.salvarEtiquetasLote" | backend do Render está na versão antiga | fazer deploy de novo no Render |
| "Etiquetas sem pedido correspondente" | o pedido não está na planilha | exportar a planilha de novo (depois de gerar as etiquetas) e subir outra vez |
| "Pedidos da planilha sem etiqueta" | faltou baixar o ZPL desses pedidos | baixar e subir só eles |
| "SKUs sem nome/dica no mapa" | SKU novo que não está no mapa | adicionar em `client/src/lib/skuMapEtiquetas.ts` |

Subir o mesmo lote duas vezes não duplica nada: o sistema atualiza os pedidos e pula os que já foram impressos.
