# Custo de afiliado por pedido na Shopee — pesquisa (Fase 2)

Data: 15/12/2026. Loja: 945809331 (produção).

## Conclusão

**Não existe, com os escopos/app atuais do ERP, um endpoint viável da API
aberta da Shopee (Open Platform) para trazer o custo de afiliado por pedido.
Nenhuma integração foi inventada.** O que existe — e o que já está sendo
aproveitado — é o campo de afiliado dentro do próprio escrow (ver abaixo).

## 1. O que o escrow já traz (usado desde a Fase 2)

O detalhe de escrow (`GET /api/v2/payment/get_escrow_detail`) devolve, dentro
de `order_income`, os campos:

- `ams_commission_fee` / `order_ams_commission_fee` — comissão de afiliado
  (AMS — Affiliate Marketing Solutions) descontada naquele pedido;
- `commission_fee` — comissão da Shopee;
- `service_fee` — taxa de serviço;
- `escrow_amount` — repasse.

Na Fase 1, o `mapearEscrow` procurava a comissão de afiliado apenas pelos
aliases `affiliate_commission`, `affiliate_commission_fee`, `affiliate_fee` e
`commission_fee_affiliate` — nenhum deles existe na resposta real. Por isso
`pedido_financeiro.comissao_afiliado` ficava sempre nulo. Na Fase 2 foram
acrescentados os aliases reais `ams_commission_fee` e
`order_ams_commission_fee`, de modo que a comissão de afiliado passa a ser
gravada quando a Shopee a desconta no escrow.

Nos pedidos observados até 15/12/2026, `ams_commission_fee` é `0` — ou seja,
nenhum dos pedidos com financeiro veio (até aqui) por afiliado. Isso é um
dado real da resposta da Shopee, não uma suposição.

## 2. O caminho que existiria: API AMS

A Shopee Open Platform tem a API **AMS (Affiliate Marketing Solutions)**
— guia “Shopee AMS API Integration Guide” (developer-guide/702) — com
relatórios por pedido:

| Endpoint | Para que serve |
| --- | --- |
| `GET /api/v2/ams/get_conversion_report` | Conversões por pedido: `order_sn`, `item_brand_commission_to_affiliate`, `order_brand_commission`, `affiliate_id`, `affiliate_name`. Filtro por `order_sn` (um pedido) ou por período (máx. 3 meses, `page_size` máx. 500). |
| `GET /api/v2/ams/get_validation_list` | Lista de faturas/validações de comissão AMS por período. |
| `GET /api/v2/ams/get_validation_report` | Detalhe de uma validação (pedidos e valores deduzidos). |
| `GET /api/v2/ams/get_performance_report` | Performance agregada por dia/campanha (sem detalhe por pedido). |

## 3. Por que não é viável com o app atual

O próprio guia da AMS diz:

> “Only Affiliate Marketing Solution Management applications are eligible
> to access the AMS OpenAPI” (e também apps “Migoo”).

Ou seja, a AMS OpenAPI **não é liberada para o app geral de vendedor** que o
ERP usa hoje (pedidos, pagamento/escrow, produtos). Seria necessário:

1. criar/solicitar na Shopee Open Platform um **app do tipo “Affiliate
   Marketing Solution Management”** (ou Migoo) separado;
2. autorizar a loja nesse app (novo fluxo OAuth, novos tokens);
3. chamar `v2.ams.get_conversion_report` com o token AMS (o token atual do
   ERP não tem essa permissão);
4. cruzar `order_sn` com `pedido_financeiro` e gravar a comissão por pedido.

Além disso, os dados de performance/conversão AMS são atualizados
**diariamente (dia anterior)** — não há dado em tempo real por pedido.

## 4. Alternativa sem API (manual)

O relatório de afiliados também existe no Seller Center / painel do
programa de afiliados (relatórios de conversão e validação). Se o Lucas
quiser o custo de afiliado por pedido antes de existir o app AMS, o caminho
é exportar esse relatório no Seller Center e lançar os valores por pedido
— não há atalho via API com o app atual.

## 5. Decisão registrada

- Fase 2: **não integrar AMS**. Usar `ams_commission_fee` do escrow (já
  implementado) como a comissão de afiliado por pedido.
- Se no futuro houver pedidos com `ams_commission_fee > 0`, eles já serão
gravados em `pedido_financeiro.comissao_afiliado` e poderão ser exibidos na
tela Financeiro Shopee.
- Uma integração AMS completa é um projeto à parte (novo app + autorização
  + token), a ser decidida com o Lucas.
