-- FASE 2 — Higienizar buyer_user_name do JSON bruto (dados_brutos) de pedido_financeiro.
-- Equivalente manual do que o sync faz em código (sanitizarDadosBrutos +
-- higienizarDadosBrutosFinanceiro em server/shopee/financeiro.ts): remove a
-- chave buyer_user_name do JSON de nível superior e de order_income, sem
-- tocar em nenhuma outra coluna. Idempotente: rodar de novo não muda nada.
-- Uso: psql "$DATABASE_URL" -f higienizar-buyer-user-name.sql

-- Quantas linhas ainda têm o campo (conferência antes/depois):
SELECT count(*) AS linhas_com_buyer_user_name
FROM pedido_financeiro
WHERE dados_brutos ? 'buyer_user_name';

UPDATE pedido_financeiro
SET dados_brutos = dados_brutos - 'buyer_user_name'
WHERE dados_brutos ? 'buyer_user_name';

-- Dentro de order_income (algumas respostas do escrow aninham o comprador lá):
UPDATE pedido_financeiro
SET dados_brutos = jsonb_set(
  dados_brutos,
  '{order_income}',
  (dados_brutos -> 'order_income') - 'buyer_user_name'
)
WHERE dados_brutos -> 'order_income' ? 'buyer_user_name';
