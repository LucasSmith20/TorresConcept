# Ajuste 2: etiquetas vinculadas pelo nº do pedido, status automático, nome do cliente e etiqueta única por pedido

> **Para o assistente que for aplicar:** o código foi testado.
> - Build do front e do back passando.
> - Etiquetas reais da Shopee lidas no navegador: nº do pedido e nome do cliente saíram certos, e os PDFs foram conferidos.
>
> **Não reescreva, não crie pastas e não mude a abordagem.** Só substitua os arquivos nos mesmos caminhos e siga a ordem.

## O que mudou

1. **Vínculo pelo nº do pedido.**
   - **Problema:** antes, a etiqueta só era vinculada pelo rastreio. Os pedidos importados no sistema não têm rastreio, então de 229 etiquetas só 30 foram vinculadas.
   - **Agora:** o navegador lê com OCR (tesseract.js) o bloco **DESTINATÁRIO** de cada etiqueta, ou seja, o **nome do cliente** e o **"Pedido: XXXXXXXX"**.
   - O vínculo é feito pelo **nº do pedido**. Se o OCR errar até 2 caracteres, o sistema corrige pela lista de pedidos.
   - O rastreio continua como segunda opção.
   - Ao salvar, o sistema **grava o rastreio e o nome do cliente no pedido**, e a amarração fica completa.
   - A planilha da Shopee passa a ser **opcional**.
2. **Botão de etiqueta em cada pedido da tabela da Expedição.**
   - **"Etiqueta"** imprime aquele pedido.
   - Depois de impresso, aparece **"Impressa"** com um cadeado, e o pedido não imprime de novo.
   - O admin vê o botão de **reimprimir**, que pede um motivo.
3. **Status automático.**
   - Ao subir as etiquetas: **Em Separação / Não pago → Etiqueta Gerada**.
   - Ao imprimir, individual ou em lote: **→ Etiqueta Impressa**.
   - Fluxo novo da expedição: Em Separação → Etiqueta Gerada → Etiqueta Impressa → Separado → Embalado → Despachado.
   - O botão manual "→ próximo status" pula as duas etapas de etiqueta, que são marcadas só pelo sistema.
4. **Nome do cliente na etiqueta Torres.** Sai o primeiro nome lido na etiqueta da Shopee (ou da planilha, se for enviada), não mais "Cliente".
5. **1 etiqueta Torres por pedido**, mesmo quando o pedido tem mais de um item.
   - **1 produto** (qualquer quantidade): o mesmo layout de antes, com código de barras do SKU.
   - **2 ou mais produtos:** lista "2x Produto A / 1x Produto B".
     - Se os produtos tiverem **a mesma dica**, mostra 1 dica.
     - Se forem **produtos diferentes**, mostra **1 dica por produto** (até 3).

## Arquivos (substituir nos mesmos caminhos)

| Caminho | O que é |
|---|---|
| `add-status-etiqueta-gerada.sql` | **novo**, rodar no Supabase (passo 1) |
| `package.json` | adiciona a dependência `tesseract.js` (OCR) |
| `drizzle/schema.ts` | status `etiqueta_gerada` (e `cancelado`/`nao_pago`, que já existiam no banco) |
| `server/etiquetasLote.ts` | busca por nº do pedido, grava rastreio/nome, muda o status ao subir e ao imprimir |
| `server/routers.ts` | aceita o status `etiqueta_gerada` |
| `client/src/lib/etiquetasLote.ts` | OCR do nº do pedido e do nome, etiqueta única por pedido |
| `client/src/components/EtiquetasLotePanel.tsx` | painel de upload e impressão (a lista de pedidos agora fica na própria tabela) |
| `client/src/pages/Expedicao.tsx` | botão de etiqueta em cada linha, status novos |
| `client/src/index.css` | cores dos status Etiqueta Gerada / Não pago / Cancelado |

## Ordem para publicar

1. **Supabase › SQL Editor › New query:** colar `add-status-etiqueta-gerada.sql` › **Run**. Tem que aparecer "Success".
2. **GitHub:** substituir os arquivos da tabela e fazer o commit.
3. **Render:** deploy automático do backend (ou **Manual Deploy › Deploy latest commit**). O `npm install` instala o `tesseract.js` sozinho.
4. **Vercel:** deploy automático do frontend.
5. **Subir de novo o mesmo ZIP de hoje.**
   - Os pedidos que ainda não foram impressos ganham a etiqueta nova, com nome e itens juntos.
   - Os 2 que já foram impressos ficam como estão, porque continuam travados.

## Como conferir que deu certo

- **No card "Lote processado":** "Vinculadas a pedidos" deve ficar perto do total de etiquetas lidas, com a linha "xx pelo nº do pedido".
- **Na tabela:** os pedidos aparecem com **Rastreio** e **Cliente** preenchidos, status **Etiqueta Gerada** e o botão **Etiqueta**.
- **Ao imprimir:** a etiqueta Torres sai com o nome do cliente. Depois, o status muda para **Etiqueta Impressa** e aparece o cadeado.

## Observações

- **Velocidade:** o OCR roda no navegador de quem sobe. Leva cerca de 1 segundo por etiqueta, então 229 etiquetas levam uns 3 a 4 minutos. A barra de progresso mostra o andamento, e a aba precisa ficar aberta.
- **Primeiro uso:** na primeira vez, o navegador baixa os arquivos do OCR do cdn.jsdelivr.net (uns 5 MB). Depois fica em cache.
- **Etiquetas sem pedido no sistema:** aparecem no aviso do card, com o nº lido. Normalmente é um pedido que ainda não foi importado. Importe os pedidos e suba essas etiquetas de novo.
- **Ordem de publicação:** se o SQL do passo 1 não for rodado antes, o vínculo funciona, mas o status não muda para "Etiqueta Gerada", e aparece um aviso pedindo para rodar o SQL.
