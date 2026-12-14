# Ajuste 3: Expedição por etapas, aprovação de textos de produtos novos, OCR mais tolerante

> **Para o assistente que for aplicar:** o código parte da versão que está hoje no GitHub (com o painel de prazos que você fez) e foi testado.
> - Build do front e do back passando.
> - Tela renderizada e conferida.
>
> **Não reescreva, não crie pastas e não mude a abordagem.** Só suba os arquivos nos mesmos caminhos e siga a ordem.

## O que muda na tela de Expedição

1. **Dois cards de prazo no topo: ⚡ Entrega Rápida (NF 11h · coleta 12h) e 🚚 Normal (NF 15h · coleta 16h).**
   - **Situação, em texto e em cor:** "Corte da NF em 1h20", "Coleta em 28min", "Passou da coleta, 3 pedidos ficaram para trás" ou "Tudo despachado".
   - **Barra colorida por etapa**, com o % despachado e as pendências.
   - **Clique no card:** filtra a tela para aquela entrega.
2. **Filtro de entrega em abas:** Todas · Rápida · Normal, cada uma com o número de pendentes.
3. **Os pedidos ficam separados por etapa,** cada etapa num card clicável com contador. A tabela mostra **só a etapa aberta**:
   1. **Aguardando etiqueta** (sem etiqueta)
   2. **Imprimir** (etiqueta pronta, não impressa)
   3. **Separar** (etiqueta impressa)
   4. **Embalar** (separado)
   5. **Despachar** (embalado)
   - **Despachados hoje:** só os do dia. Os de dias anteriores saem da tela, mas continuam aparecendo na busca.
   - **Não pagos / cancelados:** ficam à parte.
4. **Barra de ação da etapa:** um botão principal só, que age nos pedidos selecionados ou em todos da etapa:
   - Etapa 1: "Subir etiquetas ZPL da Shopee"
   - Etapa 2: "Imprimir"
   - Etapa 3: "Marcar separados"
   - Etapa 4: "Marcar embalados"
   - Etapa 5: "Marcar despachados"
   - Sem pedidos na etapa, o botão mostra "Nada pendente".
5. **Pedido pendente de dias anteriores** ganha um selo **"há 1d"** (amarelo) ou **"há 2d+"** (vermelho). Isso evita pedido esquecido.
6. **Busca:** procura em todas as etapas ao mesmo tempo.
7. **O resumo "Lote processado" some sozinho** quando alguém imprime. Também tem um **X** para fechar.
8. **Removidos, porque viraram duplicados:**
   - o grid antigo de status;
   - o select de status;
   - os botões numerados "1) 2) 3) 4)";
   - o bloco "Imprimir pendentes" do painel de etiquetas.
9. **Continuam como estavam:** NF-e em massa, botões da seleção, pedido de teste e o botão de etiqueta em cada linha.

## Produtos novos (SKU sem texto na etiqueta)

1. Quando o lote tem um SKU sem título ou dica, o sistema **cria uma sugestão** com:
   - **título curto**, que é o que a equipe usa para saber qual produto separar;
   - **dica de uso**.
2. A sugestão aparece no quadro roxo **"Produtos novos aguardando aprovação"**, na Expedição. Lá o admin pode:
   - editar o título e a dica;
   - ver a **prévia da etiqueta**;
   - **Aprovar** ou **Rejeitar**.
3. **Depois de aprovado:** as próximas etiquetas já saem com o texto novo. Para pedidos já gerados e **ainda não impressos**, basta subir o ZIP de novo.
4. **Sugestão com IA:** se a variável `ANTHROPIC_API_KEY` estiver configurada no Render, a sugestão é escrita pela IA a partir do título do anúncio na Shopee.
   - Sem a chave, o sistema sugere o título a partir do anúncio e uma dica genérica, para o admin completar.
   - Modelo opcional: `SKU_IA_MODEL` (padrão `claude-haiku-5-5`).
5. O SQL já cadastra como **pendentes**, com sugestão pronta, os 2 SKUs que saíram como "Produto não mapeado" hoje: `MAY-CC-M500G` (Máscara Crina e Cauda) e `VNC-2263-PAR` (Corretor de Joanete).

## OCR mais tolerante

- Agora a comparação do nº do pedido lido na etiqueta ignora as confusões comuns do OCR: O/0/Q, I/1/J, S/5, B/8, Z/2 e G/6.
- **Exemplo:** "2612130OBMA4ERO" agora casa com o pedido 261213QBMA4ER0, que antes tinha ficado sem vínculo.

## Arquivos (substituir nos mesmos caminhos)

| Caminho | O que é |
|---|---|
| `add-sku-etiquetas.sql` | **novo**: rodar no Supabase (passo 1) |
| `drizzle/schema.ts` | tabela `sku_etiquetas` |
| `server/etiquetasLote.ts` | procedures de sugestão, listagem e aprovação de textos por SKU |
| `client/src/lib/etiquetasLote.ts` | usa os textos aprovados; OCR tolerante |
| `client/src/components/EtiquetasLotePanel.tsx` | resumo com X, some ao imprimir, quadro de aprovação de produtos novos |
| `client/src/components/ExpedicaoQuadro.tsx` | **novo**: cards de prazo, abas de entrega e etapas, barra de ação |
| `client/src/pages/Expedicao.tsx` | tela reorganizada por etapas |

## Ordem para publicar

1. **Supabase › SQL Editor › New query:** colar `add-sku-etiquetas.sql` › **Run**. Tem que aparecer "Success".
2. **GitHub:** subir os arquivos e fazer o commit.
3. **Render:** opcional, adicionar `ANTHROPIC_API_KEY` em **Environment**. Depois, deploy.
4. **Vercel:** deploy automático.
5. **Conferir na Expedição:**
   - os 2 cards de prazo aparecem;
   - as abas de etapa aparecem com contadores;
   - clicar em "Separar" mostra só os pedidos com etiqueta impressa;
   - o quadro roxo mostra os 2 produtos novos para aprovar.

## Pendente (não está neste ajuste)

- **Pedidos que não estão no sistema:** em 14/12, 77 etiquetas ficaram sem vínculo porque **a maioria dos pedidos ainda não tinha sido importada**. Os pedidos de 13/12 só foram importados até 20:41. A importação/atualização de hora em hora (Fase 2 da demanda) resolve isso. Depois de importar, é só subir o ZIP de novo: os pedidos já impressos ficam travados, e os demais são vinculados.
- **Status de pedidos antigos:** centenas de pedidos "Em Separação" de dias anteriores provavelmente já foram despachados na Shopee. Eles vão aparecer na etapa 1 com o selo "há Xd". Só a sincronização de status (Fase 4) corrige isso de forma automática.
