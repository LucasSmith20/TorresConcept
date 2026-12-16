// FASE 1 — Módulo Financeiro: detalhe de pagamento/escrow por pedido (Shopee Payment API v2).
// Endpoint: GET /api/v2/payment/get_escrow_detail?order_sn=... — chamado pelo mesmo
// cliente callShopApi (server/shopee/client.ts), que já renova o token automaticamente.
// Uma linha em pedido_financeiro por order_sn (upsert); só mapeamos campos que a API
// realmente devolve — o resto fica null — e o JSON bruto vai para dadosBrutos (auditoria).
// Nada aqui calcula margem: isso fica para as próximas fases.

import { and, desc, eq, gte, inArray, isNull, or, sql } from "drizzle-orm";
import {
  getDb,
  getPedidosParaAtualizarShopee,
  getShopeeLojaByShopId,
} from "../db";
import { itensPedido, pedidoFinanceiro, pedidos, produtos, type Pedido } from "../../drizzle/schema";
import { callShopApi } from "./client";

type EscrowDetail = Record<string, any>;

export type AmostraFinanceira = {
  sku: string;
  moeda: string | null;
  totalPedido: string | null;
  precoOriginal: string | null;
  descontoVendedor: string | null;
  descontoShopee: string | null;
  comissao: string | null;
  taxaServico: string | null;
  comissaoAfiliado: string | null;
  fretePagoComprador: string | null;
  freteReal: string | null;
  valorEscrow: string | null;
  dataLiberacaoEscrow: string | null;
};

export type ResumoFinanceiroShopee = {
  shopId: string;
  candidatos: number;
  processados: number;
  comFinanceiro: number;
  falhas: { orderSn: string; sku: string | null; erro: string }[];
  camposRetornados: string[];
  camposPreenchidos: Record<string, number>;
  comComissao: number;
  comAfiliado: number;
  comEscrow: number;
  comDataLiberacao: number;
  amostras: AmostraFinanceira[];  restantes?: number;  higienizados?: number;
};

// Campos monetários mapeados (decimal 12,2). "comissaoAfiliado" só é preenchido se a
// resposta trouxer um dos aliases abaixo — se a API não devolver afiliado, fica null.
const CAMPOS_MAPEADOS = [
  "precoOriginal",
  "totalPedido",
  "descontoVendedor",
  "descontoShopee",
  "voucherVendedor",
  "voucherShopee",
  "moedasShopee",
  "taxaTransacaoComprador",
  "taxaTransacaoVendedor",
  "comissao",
  "taxaServico",
  "comissaoAfiliado",
  "fretePagoComprador",
  "freteReal",
  "freteSubsidiadoShopee",
  "freteSubsidiado3pl",
  "descontoFreteVendedor",
  "valorEscrow",
  "valorEscrowAposAjuste",
  "valorAjuste",
  "valorPagoComprador",
] as const;

function dec(v: unknown): string | null {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n)) return null;
  return String(n);
}

function ts(v: unknown): Date | null {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") {
    return new Date(v > 1_000_000_000_000 ? v : v * 1000);
  }
  const d = new Date(String(v));
  return Number.isNaN(d.getTime()) ? null : d;
}

function mapearEscrow(d: EscrowDetail) {
  const pick = (...chaves: string[]) => {
    for (const k of chaves) {
      if (d[k] !== undefined && d[k] !== null && d[k] !== "") return d[k];
    }
    return null;
  };
  return {
    statusShopee: typeof d.order_status === "string" ? d.order_status : null,
    moeda: typeof d.currency === "string" ? d.currency : "BRL",
    precoOriginal: dec(d.original_price),
    totalPedido: dec(pick("buyer_total_amount", "total_amount")),
    descontoVendedor: dec(d.seller_discount),
    descontoShopee: dec(d.shopee_discount),
    voucherVendedor: dec(d.voucher_from_seller),
    voucherShopee: dec(d.voucher_from_shopee),
    moedasShopee: dec(d.coins),
    taxaTransacaoComprador: dec(d.buyer_transaction_fee),
    taxaTransacaoVendedor: dec(pick("seller_transaction_fee", "transaction_fee")),
    comissao: dec(pick("commission_fee")),
    taxaServico: dec(pick("service_fee")),
    comissaoAfiliado: dec(
      pick(
        "affiliate_commission",
        "affiliate_commission_fee",
        "affiliate_fee",
        "commission_fee_affiliate", "ams_commission_fee", "order_ams_commission_fee",
      ),
    ),
    fretePagoComprador: dec(d.buyer_paid_shipping_fee),
    freteReal: dec(pick("actual_shipping_fee", "actual_shipping_cost")),
    freteSubsidiadoShopee: dec(
      pick("shipping_fee_discount_from_shopee", "shopee_shipping_rebate"),
    ),
    freteSubsidiado3pl: dec(d.shipping_fee_discount_from_3pl),
    descontoFreteVendedor: dec(pick("seller_shipping_discount")),
    valorEscrow: dec(d.escrow_amount),
    valorEscrowAposAjuste: dec(d.escrow_amount_after_adjustment),
    valorAjuste: dec(pick("adjustment_amount", "total_adjustment_amount")),
    valorPagoComprador: dec(pick("buyer_paid_amount", "buyer_total_amount")),
    metodoPagamento:
      typeof pick("buyer_payment_method", "payment_method") === "string" ? pick("buyer_payment_method", "payment_method") : null,
    dataLiberacaoEscrow: ts(pick("escrow_release_time", "escrow_release_date")),
  };
}

// Cria a tabela caso ainda não exista (idempotente). A definição canônica vive em
// drizzle/schema.ts (pedidoFinanceiro) e em add-pedido-financeiro.sql; isto só garante
// que o deploy da Vercel consiga persistir sem um `drizzle-kit push` manual.
async function garantirTabelaPedidoFinanceiro() {
  const db = await getDb();
  if (!db) throw new Error("Banco de dados indisponível");
  await db.execute(sql`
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
    )
  `);
  await db.execute(sql`
    CREATE UNIQUE INDEX IF NOT EXISTS "pedido_financeiro_order_sn_uq"
    ON "pedido_financeiro" ("orderSn")
  `);
  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS "pedido_financeiro_pedido_id_idx"
    ON "pedido_financeiro" ("pedidoId")
  `);
}

/* FASE 2: higieniza buyer_user_name do JSON bruto (dadosBrutos) antes de salvar e nas linhas já gravadas. */ function sanitizarDadosBrutos(d: any): any { if (!d || typeof d !== "object") return d; const copia: Record<string, any> = { ...(d as Record<string, any>) }; delete copia.buyer_user_name; const oi = copia.order_income; if (oi && typeof oi === "object") { const oiCopia: Record<string, any> = { ...(oi as Record<string, any>) }; delete oiCopia.buyer_user_name; copia.order_income = oiCopia; } return copia; } async function higienizarDadosBrutosFinanceiro(db: any, shopId: string): Promise<number> { const linhas = await db.select({ id: pedidoFinanceiro.id, dadosBrutos: pedidoFinanceiro.dadosBrutos }).from(pedidoFinanceiro).where(eq(pedidoFinanceiro.shopId, shopId)); let n = 0; for (const l of linhas) { const brutos = (l as any).dadosBrutos; if (!brutos || typeof brutos !== "object" || !("buyer_user_name" in brutos)) continue; await db.update(pedidoFinanceiro).set({ dadosBrutos: sanitizarDadosBrutos(brutos) }).where(eq(pedidoFinanceiro.id, (l as any).id)); n++; } return n; } async function contarFaltantesFinanceiro(db: any, shopId: string): Promise<number> { void shopId; const linhas = await db.select({ id: pedidos.id }).from(pedidos).leftJoin(pedidoFinanceiro, eq(pedidoFinanceiro.pedidoId, pedidos.id)).where(and(eq(pedidos.plataforma, "shopee"), or(isNull(pedidoFinanceiro.id), isNull(pedidoFinanceiro.valorEscrow)))); return linhas.length; } export async function syncFinanceiroShopee(
  shopId: string,
  opts: { limite?: number; dias?: number; orderSns?: string[]; somenteFaltantes?: boolean } = {},
): Promise<ResumoFinanceiroShopee> {
  const limite = Math.min(Math.max(opts.limite ?? 60, 1), 100);
  const dias = Math.min(Math.max(opts.dias ?? 15, 1), 30);
  const loja = await getShopeeLojaByShopId(shopId);
  if (!loja) throw new Error("Loja Shopee não conectada");
  const db = await getDb();
  if (!db) throw new Error("Banco de dados indisponível");
  await garantirTabelaPedidoFinanceiro();

  // Candidatos: pedidos recentes da loja (últimos N dias) + pedidos em aberto;
  // ou, quando informados, apenas os order_sns da sincronização de pedidos.
  let candidatos: Pedido[] = [];
  if (opts.somenteFaltantes) { const semFin = await db.select().from(pedidos).leftJoin(pedidoFinanceiro, eq(pedidoFinanceiro.pedidoId, pedidos.id)).where(and(eq(pedidos.plataforma, "shopee"), or(isNull(pedidoFinanceiro.id), isNull(pedidoFinanceiro.valorEscrow)))).orderBy(pedidos.createdAt).limit(limite); candidatos = semFin.map((r: any) => r.pedidos); } else if (opts.orderSns && opts.orderSns.length > 0) {
    candidatos = await db
      .select()
      .from(pedidos)
      .where(
        and(
          eq(pedidos.plataforma, "shopee"),
          inArray(pedidos.numeroPedido, opts.orderSns.slice(0, limite)),
        ),
      )
      .limit(limite);
  } else {
    const desde = new Date(Date.now() - dias * 24 * 60 * 60 * 1000);
    const recentes = await db
      .select()
      .from(pedidos)
      .where(
        and(eq(pedidos.plataforma, "shopee"), gte(pedidos.createdAt, desde)),
      )
      .orderBy(desc(pedidos.createdAt))
      .limit(limite);
    const abertos = await getPedidosParaAtualizarShopee(1000);
    const vistos = new Set(recentes.map((p) => p.numeroPedido));
    candidatos = [...recentes];
    for (const p of abertos) {
      if (!vistos.has(p.numeroPedido)) {
        vistos.add(p.numeroPedido);
        candidatos.push(p);
      }
    }
    candidatos = candidatos.slice(0, limite);
  }

  const falhas: ResumoFinanceiroShopee["falhas"] = [];
  const camposRetornados = new Set<string>();
  const camposPreenchidos: Record<string, number> = {};
  for (const c of CAMPOS_MAPEADOS) camposPreenchidos[c] = 0;
  let comFinanceiro = 0;
  let comComissao = 0;
  let comAfiliado = 0;
  let comEscrow = 0;
  let comDataLiberacao = 0;
  const amostras: AmostraFinanceira[] = [];

  for (const pedido of candidatos) {
    const orderSn = pedido.numeroPedido;
    try {
      const resp = await callShopApi<{ response?: EscrowDetail; error?: string; message?: string }>(
        "/api/v2/payment/get_escrow_detail",
        shopId,
        loja.accessToken,
        { query: { order_sn: orderSn } },
      );
      if (resp?.error) throw new Error("Shopee payment.get_escrow_detail: " + (resp.message ?? resp.error)); const d = (resp?.response ?? {}) as EscrowDetail; const f = { ...d, ...((d.order_income ?? {}) as EscrowDetail) } as EscrowDetail; // valores financeiros vivem em order_income
      Object.keys(d).forEach((k) => camposRetornados.add(k)); Object.keys(((d.order_income ?? {}) as EscrowDetail)).forEach((k) => camposRetornados.add("order_income." + k));
      const m = mapearEscrow(f);
      for (const c of CAMPOS_MAPEADOS) if (m[c] !== null) camposPreenchidos[c] += 1;
      if (m.comissao !== null) comComissao += 1;
      if (m.comissaoAfiliado !== null) comAfiliado += 1;
      if (m.valorEscrow !== null) comEscrow += 1;
      if (m.dataLiberacaoEscrow !== null) comDataLiberacao += 1;

      const valores = {
        pedidoId: pedido.id,
        orderSn,
        shopId,
        ...m,
        dadosBrutos: sanitizarDadosBrutos(d),
        sincronizadoEm: new Date(),
      };
      await db
        .insert(pedidoFinanceiro)
        .values(valores)
        .onConflictDoUpdate({
          target: pedidoFinanceiro.orderSn,
          set: { ...valores, updatedAt: new Date() },
        });
      comFinanceiro += 1;

      if (amostras.length < 2 && m.totalPedido !== null) {
        amostras.push({
          sku: pedido.skuPrincipal ?? "sem-sku",
          moeda: m.moeda,
          totalPedido: m.totalPedido,
          precoOriginal: m.precoOriginal,
          descontoVendedor: m.descontoVendedor,
          descontoShopee: m.descontoShopee,
          comissao: m.comissao,
          taxaServico: m.taxaServico,
          comissaoAfiliado: m.comissaoAfiliado,
          fretePagoComprador: m.fretePagoComprador,
          freteReal: m.freteReal,
          valorEscrow: m.valorEscrow,
          dataLiberacaoEscrow: m.dataLiberacaoEscrow
            ? m.dataLiberacaoEscrow.toISOString()
            : null,
        });
      }
    } catch (e) {
      falhas.push({
        orderSn,
        sku: pedido.skuPrincipal ?? null,
        erro: e instanceof Error ? e.message : String(e),
      });
    }
  }

  return {
    shopId,
    candidatos: candidatos.length,
    processados: candidatos.length,
    comFinanceiro,
    falhas,
    camposRetornados: [...camposRetornados].sort(),
    camposPreenchidos,
    comComissao,
    comAfiliado,
    comEscrow,
    comDataLiberacao,
    amostras, restantes: opts.somenteFaltantes ? await contarFaltantesFinanceiro(db, shopId) : undefined, higienizados: await higienizarDadosBrutosFinanceiro(db, shopId),
  };
}

export async function listarFinanceiroShopee(shopId: string, limite = 50) {
  const db = await getDb();
  if (!db) throw new Error("Banco de dados indisponível");
  await garantirTabelaPedidoFinanceiro();
  const rows = await db
    .select({
      id: pedidoFinanceiro.id,
      pedidoId: pedidoFinanceiro.pedidoId,
      orderSn: pedidoFinanceiro.orderSn,
      shopId: pedidoFinanceiro.shopId,
      statusShopee: pedidoFinanceiro.statusShopee,
      moeda: pedidoFinanceiro.moeda,
      precoOriginal: pedidoFinanceiro.precoOriginal,
      totalPedido: pedidoFinanceiro.totalPedido,
      descontoVendedor: pedidoFinanceiro.descontoVendedor,
      descontoShopee: pedidoFinanceiro.descontoShopee,
      voucherVendedor: pedidoFinanceiro.voucherVendedor,
      voucherShopee: pedidoFinanceiro.voucherShopee,
      moedasShopee: pedidoFinanceiro.moedasShopee,
      taxaTransacaoComprador: pedidoFinanceiro.taxaTransacaoComprador,
      taxaTransacaoVendedor: pedidoFinanceiro.taxaTransacaoVendedor,
      comissao: pedidoFinanceiro.comissao,
      taxaServico: pedidoFinanceiro.taxaServico,
      comissaoAfiliado: pedidoFinanceiro.comissaoAfiliado,
      fretePagoComprador: pedidoFinanceiro.fretePagoComprador,
      freteReal: pedidoFinanceiro.freteReal,
      freteSubsidiadoShopee: pedidoFinanceiro.freteSubsidiadoShopee,
      freteSubsidiado3pl: pedidoFinanceiro.freteSubsidiado3pl,
      descontoFreteVendedor: pedidoFinanceiro.descontoFreteVendedor,
      valorEscrow: pedidoFinanceiro.valorEscrow,
      valorEscrowAposAjuste: pedidoFinanceiro.valorEscrowAposAjuste,
      valorAjuste: pedidoFinanceiro.valorAjuste,
      valorPagoComprador: pedidoFinanceiro.valorPagoComprador,
      metodoPagamento: pedidoFinanceiro.metodoPagamento,
      dataLiberacaoEscrow: pedidoFinanceiro.dataLiberacaoEscrow,
      dadosBrutos: pedidoFinanceiro.dadosBrutos,
      sincronizadoEm: pedidoFinanceiro.sincronizadoEm,
      skuPrincipal: pedidos.skuPrincipal,
      statusPedido: pedidos.status,
    })
    .from(pedidoFinanceiro)
    .leftJoin(pedidos, eq(pedidoFinanceiro.pedidoId, pedidos.id))
    .where(eq(pedidoFinanceiro.shopId, shopId))
    .orderBy(desc(pedidoFinanceiro.sincronizadoEm))
    .limit(Math.min(Math.max(limite, 1), 100));
  return rows;
}
