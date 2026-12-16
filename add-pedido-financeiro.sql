-- FASE 1 — Módulo Financeiro: tabela pedido_financeiro (detalhe de escrow por pedido Shopee).
-- Espelha drizzle/schema.ts (pedidoFinanceiro). Idempotente; aplicar com:
--   node apply-pedido-financeiro.mjs
-- (A sincronização financeira também cria a tabela sozinha via CREATE TABLE IF NOT EXISTS.)

CREATE TABLE IF NOT EXISTS "pedido_financeiro" (
  "id" SERIAL PRIMARY KEY,
  "pedidoId" INTEGER NOT NULL,
  "orderSn" VARCHAR(100) NOT NULL,
  "shopId" VARCHAR(50),
  "statusShopee" VARCHAR(30),
  "moeda" VARCHAR(10) DEFAULT 'BRL',
  "precoOriginal" NUMERIC(12, 2),
  "totalPedido" NUMERIC(12, 2),
  "descontoVendedor" NUMERIC(12, 2),
  "descontoShopee" NUMERIC(12, 2),
  "voucherVendedor" NUMERIC(12, 2),
  "voucherShopee" NUMERIC(12, 2),
  "moedasShopee" NUMERIC(12, 2),
  "taxaTransacaoComprador" NUMERIC(12, 2),
  "taxaTransacaoVendedor" NUMERIC(12, 2),
  "comissao" NUMERIC(12, 2),
  "taxaServico" NUMERIC(12, 2),
  "comissaoAfiliado" NUMERIC(12, 2),
  "fretePagoComprador" NUMERIC(12, 2),
  "freteReal" NUMERIC(12, 2),
  "freteSubsidiadoShopee" NUMERIC(12, 2),
  "freteSubsidiado3pl" NUMERIC(12, 2),
  "descontoFreteVendedor" NUMERIC(12, 2),
  "valorEscrow" NUMERIC(12, 2),
  "valorEscrowAposAjuste" NUMERIC(12, 2),
  "valorAjuste" NUMERIC(12, 2),
  "valorPagoComprador" NUMERIC(12, 2),
  "metodoPagamento" VARCHAR(100),
  "dataLiberacaoEscrow" TIMESTAMP,
  "dadosBrutos" JSONB,
  "sincronizadoEm" TIMESTAMP DEFAULT NOW(),
  "createdAt" TIMESTAMP DEFAULT NOW(),
  "updatedAt" TIMESTAMP DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS "pedido_financeiro_order_sn_uq"
  ON "pedido_financeiro" ("orderSn");
CREATE INDEX IF NOT EXISTS "pedido_financeiro_pedido_id_idx"
  ON "pedido_financeiro" ("pedidoId");
