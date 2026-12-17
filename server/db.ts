import { and, asc, desc, eq, gte, inArray, isNull, lt, lte, or, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import {
  InsertUser,
  apiKeys,
  apiLogs,
  atestados,
  contasPagar,
  contasReceber,
  estoque,
  ferias,
  fornecedores,
  integracoes,
  itensPedido,
  kitComponentes,
  logsIntegracao,
  lotesEtiquetas, etiquetasOrfas,
  movimentacoesEstoque,
  pagamentosFuncionarios,
  pedidos,
  pontoRegistros,
  produtos,
  recompras,
  recibos,
  registrosPonto,
  shopeeLojas,
  solicitacoesVale,
  users,
  configuracaoFiscal,
  notasFiscais,
  avaliacoesShopee,
  configuracaoRespostasAvaliacao,
  mensagensChat,
  conversasShopee,
  mensagensShopeeChat,
  anunciosShopee,
  anuncioVariacoes,
  type InsertAnuncioShopee,
  type InsertAnuncioVariacao,
  type InsertApiKey,
  type InsertShopeeLoja,
  type InsertAtestado,
  type InsertContaPagar,
  type InsertContaReceber,
  type InsertEstoque,
  type InsertFerias,
  type InsertFornecedor,
  type InsertIntegracao,
  type InsertItemPedido,
  type InsertLogIntegracao,
  type InsertLoteEtiqueta,
  type InsertMovimentacaoEstoque,
  type InsertPagamentoFuncionario,
  type InsertPedido,
  type InsertPontoRegistro,
  type InsertProduto,
  type InsertRecompra,
  type InsertRegistroPonto,
  type InsertSolicitacaoVale,
  type InsertConfiguracaoFiscal,
  type InsertNotaFiscal,
  type InsertAvaliacaoShopee,
  type InsertConfiguracaoRespostasAvaliacao,
  type InsertMensagemChat,
  type InsertConversaShopee,
  type InsertMensagemShopeeChat,
  type User,
} from "../drizzle/schema";

let _db: ReturnType<typeof drizzle> | null = null;

export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      // `prepare: false` is required for connection poolers such as
      // Supabase's pgbouncer (transaction mode).
      const client = postgres(process.env.DATABASE_URL, { prepare: false });
      _db = drizzle(client);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

// ─── USERS ────────────────────────────────────────────────────────────────────
export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) throw new Error("User openId is required for upsert");
  const db = await getDb();
  if (!db) return;

  const values: InsertUser = { openId: user.openId };
  const updateSet: Record<string, unknown> = {};

  const textFields = ["name", "email", "loginMethod"] as const;
  for (const field of textFields) {
    const value = user[field];
    if (value === undefined) continue;
    const normalized = value ?? null;
    values[field] = normalized;
    updateSet[field] = normalized;
  }

  if (user.lastSignedIn !== undefined) {
    values.lastSignedIn = user.lastSignedIn;
    updateSet.lastSignedIn = user.lastSignedIn;
  }
  if (user.role !== undefined) {
    values.role = user.role;
    updateSet.role = user.role;
  }

  if (!values.lastSignedIn) values.lastSignedIn = new Date();
  if (Object.keys(updateSet).length === 0) updateSet.lastSignedIn = new Date();

  await db
    .insert(users)
    .values(values)
    .onConflictDoUpdate({ target: users.openId, set: updateSet });
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function getAllUsers() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(users).orderBy(asc(users.name));
}

export async function getUserByUsername(username: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(users).where(eq(users.username, username)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function getUserById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(users).where(eq(users.id, id)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function updateUserLastSignedIn(id: number) {
  const db = await getDb();
  if (!db) return;
  await db.update(users).set({ lastSignedIn: new Date() }).where(eq(users.id, id));
}

export async function createLocalUser(data: {
  name: string;
  username: string;
  senhaHash: string;
  role: "user" | "admin";
  perfilAcesso: "admin" | "auxiliar" | "freelance" | "domestica";
  modulosAcesso?: string[];
  salarioBase?: string;
  tipoSalario?: "mensal" | "semanal" | "diario" | "hora";
  diaVale?: number;
}) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.insert(users).values({
    name: data.name,
    username: data.username,
    senhaHash: data.senhaHash,
    role: data.role,
    perfilAcesso: data.perfilAcesso,
    modulosAcesso: data.modulosAcesso ?? null,
    salarioBase: data.salarioBase ?? "0.00",
    tipoSalario: data.tipoSalario ?? "mensal",
    diaVale: data.diaVale ?? 20,
    loginMethod: "local",
    lastSignedIn: new Date(),
  });
}

export async function updateLocalUser(id: number, data: {
  name?: string;
  username?: string;
  senhaHash?: string;
  role?: "user" | "admin";
  perfilAcesso?: "admin" | "auxiliar" | "freelance" | "domestica";
  modulosAcesso?: string[] | null;
  salarioBase?: string;
  tipoSalario?: "mensal" | "semanal" | "diario" | "hora";
  diaVale?: number;
  ativo?: boolean;
}) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  const updateData: Record<string, unknown> = {};
  if (data.name !== undefined) updateData.name = data.name;
  if (data.username !== undefined) updateData.username = data.username;
  if (data.senhaHash !== undefined) updateData.senhaHash = data.senhaHash;
  if (data.role !== undefined) updateData.role = data.role;
  if (data.perfilAcesso !== undefined) updateData.perfilAcesso = data.perfilAcesso;
  if (data.modulosAcesso !== undefined) updateData.modulosAcesso = data.modulosAcesso;
  if (data.salarioBase !== undefined) updateData.salarioBase = data.salarioBase;
  if (data.tipoSalario !== undefined) updateData.tipoSalario = data.tipoSalario;
  if (data.diaVale !== undefined) updateData.diaVale = data.diaVale;
  if (data.ativo !== undefined) updateData.ativo = data.ativo;
  if (Object.keys(updateData).length === 0) return;
  await db.update(users).set(updateData).where(eq(users.id, id));
}

// ─── FORNECEDORES ─────────────────────────────────────────────────────────────
export async function getFornecedores() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(fornecedores).where(eq(fornecedores.ativo, true)).orderBy(asc(fornecedores.nome));
}

export async function createFornecedor(data: InsertFornecedor) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.insert(fornecedores).values(data);
}

export async function updateFornecedor(id: number, data: Partial<InsertFornecedor>) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.update(fornecedores).set(data).where(eq(fornecedores.id, id));
}

// ─── PRODUTOS ─────────────────────────────────────────────────────────────────
export async function getProdutos(includeInactive = false) {
  const db = await getDb();
  if (!db) return [];
  const where = includeInactive ? undefined : eq(produtos.ativo, true);
  const query = db.select().from(produtos);
  if (where) return query.where(where).orderBy(asc(produtos.nome));
  return query.orderBy(asc(produtos.nome));
}

export async function getProdutoById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(produtos).where(eq(produtos.id, id)).limit(1);
  return result[0];
}

export async function getProdutoByCodigoInterno(codigo: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(produtos).where(eq(produtos.codigoInterno, codigo)).limit(1);
  return result[0];
}

export async function createProduto(data: InsertProduto) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  // Postgres: o id vem por RETURNING (o antigo `insertId` era do MySQL e
  // sempre voltava 0, ligando o estoque ao produto 0).
  const [criado] = await db.insert(produtos).values(data).returning({ id: produtos.id });
  const insertId = criado?.id ?? 0;
  if (!insertId) throw new Error("Falha ao criar produto (id não retornado)");
  // Create estoque entry (produtoId é UNIQUE em estoque — ignora se já existir)
  await db
    .insert(estoque)
    .values({ produtoId: insertId, quantidadeDisponivel: 0, quantidadeMinima: 0 })
    .onConflictDoNothing({ target: estoque.produtoId });
  return insertId;
}

export async function updateProduto(id: number, data: Partial<InsertProduto>) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.update(produtos).set({ ...data, updatedAt: new Date() }).where(eq(produtos.id, id));
}

// ─── CATÁLOGO SHOPEE (anúncios + variações) ───────────────────────────────────
export async function getProdutoBySku(sku: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(produtos).where(eq(produtos.sku, sku)).limit(1);
  return result[0];
}

/**
 * Catálogo agrupado como na Shopee: cada anúncio com suas variações dentro,
 * e cada variação com o produto físico ligado (custo, estoque local, kit).
 */
export async function getCatalogoAnuncios() {
  const db = await getDb();
  if (!db) return [];
  const anuncios = await db.select().from(anunciosShopee).orderBy(desc(anunciosShopee.vendidos));
  const variacoes = await db
    .select({
      variacao: anuncioVariacoes,
      produto: {
        id: produtos.id,
        nome: produtos.nome,
        codigoInterno: produtos.codigoInterno,
        custoProduto: produtos.custoProduto,
        custoInsumos: produtos.custoInsumos,
        custoOutros: produtos.custoOutros,
        isKit: produtos.isKit,
        localizacaoEstoque: produtos.localizacaoEstoque,
      },
      estoqueLocal: estoque.quantidadeDisponivel,
    })
    .from(anuncioVariacoes)
    .leftJoin(produtos, eq(anuncioVariacoes.produtoId, produtos.id))
    .leftJoin(estoque, eq(estoque.produtoId, produtos.id))
    .orderBy(asc(anuncioVariacoes.anuncioId), asc(anuncioVariacoes.tierIndex));
  const porAnuncio = new Map<number, typeof variacoes>();
  for (const v of variacoes) {
    const lista = porAnuncio.get(v.variacao.anuncioId) ?? [];
    lista.push(v);
    porAnuncio.set(v.variacao.anuncioId, lista);
  }
  return anuncios.map((a) => {
    const { dadosBrutos, ...anuncio } = a;
    return { ...anuncio, variacoes: porAnuncio.get(a.id) ?? [] };
  });
}

/** Componentes de um kit (vazio se o produto não é kit). */
export async function getComponentesKit(kitProdutoId: number) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select({ componenteProdutoId: kitComponentes.componenteProdutoId, quantidade: kitComponentes.quantidade })
    .from(kitComponentes)
    .where(eq(kitComponentes.kitProdutoId, kitProdutoId));
}

export async function getAnuncioShopeeByItemId(itemId: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(anunciosShopee).where(eq(anunciosShopee.itemId, itemId)).limit(1);
  return result[0];
}

/** Insere ou atualiza um anúncio pelo itemId. Retorna o id local. */
export async function upsertAnuncioShopee(data: InsertAnuncioShopee): Promise<number> {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  const { itemId, ...resto } = data;
  const [row] = await db
    .insert(anunciosShopee)
    .values(data)
    .onConflictDoUpdate({
      target: anunciosShopee.itemId,
      set: { ...resto, sincronizadoEm: new Date(), updatedAt: new Date() },
    })
    .returning({ id: anunciosShopee.id });
  return row.id;
}

/** Insere ou atualiza uma variação pelo par (itemId, modelId). */
export async function upsertAnuncioVariacao(data: InsertAnuncioVariacao) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  const { itemId, modelId, produtoId, precoListaShopee, ...resto } = data; data = { ...data, /* Semeadura do precoListaShopee (de-para de preço do write-back): no INSERT nasce do original_price atual do espelho. No UPDATE ele NÃO entra no set — depois de criado, é campo do ERP, nunca da sync. */ precoListaShopee: precoListaShopee ?? data.precoOriginal ?? null };
  await db
    .insert(anuncioVariacoes)
    .values(data)
    .onConflictDoUpdate({
      target: [anuncioVariacoes.itemId, anuncioVariacoes.modelId],
      // produtoId não é sobrescrito: o vínculo é feito por vincularVariacoesAProdutos()
      set: { ...resto, ativo: true, sincronizadoEm: new Date(), updatedAt: new Date() },
    });
}

/**
 * Garante 1 produto físico por SKU de variação e liga
 * anuncio_variacoes.produtoId e itens_pedido.produtoId (match exato por SKU).
 * Não mexe em custo/estoque de produtos que já existem.
 * Mesma lógica de add-catalogo-vinculo-produtos.sql.
 */
/* Dados crus da simulação do write-back (fase 0): variações ATIVAS do espelho Shopee com o anúncio, o produto físico vinculado e seus custos, mais a tabela de componentes de kit e o mapa geral de estoque (o físico dos kits é calculado no motor, server/shopee/writeback.ts). */ export async function getDadosSimulacaoWriteback() { const db = await getDb(); if (!db) return { variacoes: [], componentes: [], estoques: [] }; const variacoes = await db.select({ variacaoId: anuncioVariacoes.id, itemId: anuncioVariacoes.itemId, modelId: anuncioVariacoes.modelId, variacaoNome: anuncioVariacoes.nome, sku: anuncioVariacoes.sku, precoOriginal: anuncioVariacoes.precoOriginal, precoPromocional: anuncioVariacoes.precoPromocional, precoListaShopee: anuncioVariacoes.precoListaShopee, estoqueVendedor: anuncioVariacoes.estoqueVendedor, produtoId: anuncioVariacoes.produtoId, anuncioNome: anunciosShopee.nome, temDesconto: anunciosShopee.temDesconto, descontoMaxPct: anunciosShopee.descontoMaxPct, produtoNome: produtos.nome, produtoAtivo: produtos.ativo, isKit: produtos.isKit, isInsumo: produtos.isInsumo, isEmbalagem: produtos.isEmbalagem, custoProduto: produtos.custoProduto, custoInsumos: produtos.custoInsumos, custoOutros: produtos.custoOutros }).from(anuncioVariacoes).innerJoin(anunciosShopee, eq(anuncioVariacoes.anuncioId, anunciosShopee.id)).leftJoin(produtos, eq(anuncioVariacoes.produtoId, produtos.id)).where(eq(anuncioVariacoes.ativo, true)).orderBy(asc(anunciosShopee.nome), asc(anuncioVariacoes.sku)); const componentes = await db.select().from(kitComponentes); const estoques = await db.select({ produtoId: estoque.produtoId, quantidadeDisponivel: estoque.quantidadeDisponivel }).from(estoque); return { variacoes, componentes, estoques }; } export async function vincularVariacoesAProdutos() {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  const criados = await db.execute(sql`
    INSERT INTO produtos ("codigoInterno","sku","nome","fotoUrl","precoVenda","isKit","ativo")
    SELECT v.sku, v.sku,
           left(CASE WHEN v.nome IS NOT NULL THEN a.nome || ' — ' || v.nome ELSE a.nome END, 255),
           COALESCE(v."imagemUrl", a."capaUrl"),
           COALESCE(v."precoPromocional", v."precoOriginal", 0),
           (v.sku ILIKE 'KIT%' OR a.nome ILIKE 'Kit %'),
           true
    FROM anuncio_variacoes v
    JOIN anuncios_shopee a ON a.id = v."anuncioId"
    WHERE v.sku IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM produtos p WHERE p.sku = v.sku)
    ON CONFLICT ("codigoInterno") DO NOTHING
    RETURNING id`);
  await db.execute(sql`
    INSERT INTO estoque ("produtoId","quantidadeDisponivel","quantidadeMinima")
    SELECT p.id, 0, 0 FROM produtos p
    WHERE NOT EXISTS (SELECT 1 FROM estoque e WHERE e."produtoId" = p.id)
    ON CONFLICT ("produtoId") DO NOTHING`);
  await db.execute(sql`
    UPDATE produtos p SET
      "fotoUrl" = COALESCE(p."fotoUrl", v."imagemUrl"),
      "precoVenda" = CASE WHEN COALESCE(p."precoVenda",0) = 0
                          THEN COALESCE(v."precoPromocional", v."precoOriginal", 0)
                          ELSE p."precoVenda" END
    FROM anuncio_variacoes v WHERE v.sku = p.sku`);
  await db.execute(sql`
    UPDATE anuncio_variacoes v SET "produtoId" = p.id
    FROM produtos p WHERE p.sku = v.sku AND v."produtoId" IS DISTINCT FROM p.id`);
  await db.execute(sql`
    UPDATE itens_pedido i SET "produtoId" = p.id
    FROM produtos p WHERE p.sku = i."skuAnuncio" AND i."produtoId" IS NULL`);
  return { produtosCriados: (criados as unknown as unknown[]).length };
}

// ─── ESTOQUE ──────────────────────────────────────────────────────────────────
export async function getEstoque() {
  const db = await getDb();
  if (!db) return [];
  return db
    .select({
      id: estoque.id,
      produtoId: estoque.produtoId,
      quantidadeDisponivel: estoque.quantidadeDisponivel,
      quantidadeMinima: estoque.quantidadeMinima,
      quantidadeComprometida: estoque.quantidadeComprometida,
      updatedAt: estoque.updatedAt,
      produto: {
        id: produtos.id,
        codigoInterno: produtos.codigoInterno,
        sku: produtos.sku,
        nome: produtos.nome,
        fotoUrl: produtos.fotoUrl,
        localizacaoEstoque: produtos.localizacaoEstoque,
        isKit: produtos.isKit,
        isEmbalagem: produtos.isEmbalagem,
        isInsumo: produtos.isInsumo,
      },
    })
    .from(estoque)
    .innerJoin(produtos, eq(estoque.produtoId, produtos.id))
    .where(eq(produtos.ativo, true))
    .orderBy(asc(produtos.nome));
}

export async function getEstoqueCritico() {
  const db = await getDb();
  if (!db) return [];
  return db
    .select({ id: estoque.id, produtoId: estoque.produtoId, quantidadeDisponivel: estoque.quantidadeDisponivel, quantidadeMinima: estoque.quantidadeMinima, produto: { nome: produtos.nome, codigoInterno: produtos.codigoInterno } })
    .from(estoque)
    .innerJoin(produtos, eq(estoque.produtoId, produtos.id))
    .where(and(eq(produtos.ativo, true), lte(estoque.quantidadeDisponivel, estoque.quantidadeMinima)));
}

export async function ajustarEstoque(produtoId: number, quantidade: number, tipo: "entrada" | "saida" | "ajuste", usuarioId: number, motivo?: string, referenciaPedido?: string) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");

  const estoqueAtual = await db.select().from(estoque).where(eq(estoque.produtoId, produtoId)).limit(1);
  if (estoqueAtual.length === 0) {
    await db.insert(estoque).values({ produtoId, quantidadeDisponivel: tipo === "entrada" ? quantidade : 0 });
  } else {
    const delta = tipo === "saida" ? -quantidade : tipo === "entrada" ? quantidade : quantidade;
    await db.update(estoque).set({ quantidadeDisponivel: sql`${estoque.quantidadeDisponivel} + ${delta}` }).where(eq(estoque.produtoId, produtoId));
  }

  await db.insert(movimentacoesEstoque).values({ produtoId, tipo, quantidade, usuarioId, motivo, referenciaPedido });
}

export async function getMovimentacoes(produtoId?: number, limit = 50) {
  const db = await getDb();
  if (!db) return [];
  const query = db
    .select({
      id: movimentacoesEstoque.id,
      produtoId: movimentacoesEstoque.produtoId,
      tipo: movimentacoesEstoque.tipo,
      quantidade: movimentacoesEstoque.quantidade,
      referenciaPedido: movimentacoesEstoque.referenciaPedido,
      motivo: movimentacoesEstoque.motivo,
      dataHora: movimentacoesEstoque.dataHora,
      createdAt: movimentacoesEstoque.dataHora,
      produto: { nome: produtos.nome, codigoInterno: produtos.codigoInterno },
    })
    .from(movimentacoesEstoque)
    .innerJoin(produtos, eq(movimentacoesEstoque.produtoId, produtos.id))
    .orderBy(desc(movimentacoesEstoque.dataHora))
    .limit(limit);

  if (produtoId) return query.where(eq(movimentacoesEstoque.produtoId, produtoId));
  return query;
}

// ─── FILTRO GLOBAL DE LOJA (multi-plataforma) ─────────────────────────────────
// "todas" (ou vazio) = sem filtro. Os demais valores seguem o enum plataforma.
export type FiltroPlataforma = "todas" | "shopee" | "mercado_livre" | "tiktok" | "outro";
export function condPlataformaPedido(plataforma?: string | null) {
  if (!plataforma || plataforma === "todas") return undefined;
  return eq(pedidos.plataforma, plataforma as typeof pedidos.plataforma._.data);
}

// ─── PEDIDOS ──────────────────────────────────────────────────────────────────
export async function getPedidos(status?: string, search?: string, plataforma?: string) {
  const db = await getDb();
  if (!db) return [];
  const conditions = [];
  if (status) conditions.push(eq(pedidos.status, status as typeof pedidos.status._.data));
  const condPf = condPlataformaPedido(plataforma);
  if (condPf) conditions.push(condPf);
  if (conditions.length > 0) {
    return db.select().from(pedidos).where(and(...conditions)).orderBy(desc(pedidos.createdAt));
  }
  return db.select().from(pedidos).orderBy(desc(pedidos.createdAt));
}

export async function getPedidoById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(pedidos).where(eq(pedidos.id, id)).limit(1);
  return result[0];
}

export async function getPedidosByIds(ids: number[]) {
  const db = await getDb();
  if (!db || ids.length === 0) return [];
  return db.select().from(pedidos).where(inArray(pedidos.id, ids));
}

export async function updatePedidoLoteEtiqueta(id: number, loteEtiquetaId: number) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.update(pedidos).set({ loteEtiquetaId, updatedAt: new Date() }).where(eq(pedidos.id, id));
}

export async function getPedidoByNumeroPedido(numeroPedido: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(pedidos).where(eq(pedidos.numeroPedido, numeroPedido)).limit(1);
  return result[0];
}

export async function createPedido(data: InsertPedido) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.insert(pedidos).values(data).onConflictDoUpdate({ target: pedidos.numeroPedido, set: data }); await vincularOrfasDoPedido(data.numeroPedido, data.numeroRastreio ?? "").catch(() => 0);
}

// Cria um pedido manualmente (sem passar pela sincronização Shopee) — usado
// para testar etiqueta/NF-e/expedição quando não há pedido real disponível
// (ex: sandbox da Shopee fora do ar). Marca dadosExtras.manual = true para
// diferenciar visualmente de pedidos reais na Expedição.
export async function createPedidoManual(data: {
  numeroPedido: string;
  clienteNome: string;
  plataforma: "shopee" | "tiktok" | "outro";
  observacoes?: string;
  dadosExtras?: Record<string, unknown>;
  itens: { produtoId?: number; skuAnuncio?: string; nomeProduto: string; quantidade: number; precoUnitario: string }[];
}) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  const skuPrincipal = data.itens[0]?.skuAnuncio;
  const [pedidoCriado] = await db.insert(pedidos).values({
    numeroPedido: data.numeroPedido,
    clienteNome: data.clienteNome,
    plataforma: data.plataforma,
    observacoes: data.observacoes,
    dadosExtras: data.dadosExtras,
    skuPrincipal, }).onConflictDoUpdate({ target: pedidos.numeroPedido, set: { clienteNome: data.clienteNome, plataforma: data.plataforma, observacoes: data.observacoes, dadosExtras: data.dadosExtras, skuPrincipal } }).returning({ id: pedidos.id });
  const insertId = pedidoCriado?.id ?? 0;
  if (!insertId) throw new Error("Falha ao criar pedido manual (id não retornado)");
  for (const item of data.itens) {
    await db.insert(itensPedido).values({
      pedidoId: insertId,
      produtoId: item.produtoId,
      skuAnuncio: item.skuAnuncio,
      nomeProduto: item.nomeProduto,
      quantidade: item.quantidade,
      precoUnitario: item.precoUnitario,
    });
  }
  return insertId;
}

export async function getPedidosParaAtualizarShopee(limite = 1000) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(pedidos)
    .where(
      and(
        eq(pedidos.plataforma, "shopee"),
        or(
          inArray(pedidos.status, ["nao_pago", "em_separacao", "etiqueta_gerada", "etiqueta_impressa", "separado", "embalado"]),
          and(eq(pedidos.status, "despachado"), isNull(pedidos.numeroRastreio))
        )
      )
    )
    .orderBy(sql`CASE WHEN ${pedidos.status} = 'despachado' AND ${pedidos.numeroRastreio} IS NULL THEN 0 ELSE 1 END`, asc(pedidos.updatedAt))
    .limit(limite);
}

export async function atualizarPedidoDaSincronizacao(
  numeroPedido: string,
  campos: { status?: typeof pedidos.status._.data; numeroRastreio?: string; dataDespacho?: Date; dadosExtras?: Record<string, unknown> }
) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.update(pedidos).set({ ...campos, updatedAt: new Date() }).where(eq(pedidos.numeroPedido, numeroPedido));
}

export async function updatePedidoStatus(id: number, status: typeof pedidos.status._.data, usuarioId: number) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  const updateData: Partial<InsertPedido> = { status, updatedAt: new Date() };
  if (status === "embalado") { updateData.usuarioEmbaloId = usuarioId; updateData.dataEmbalo = new Date(); }
  if (status === "despachado") updateData.dataDespacho = new Date();
  await db.update(pedidos).set(updateData).where(eq(pedidos.id, id));
}

export async function getItensPedido(pedidoId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(itensPedido).where(eq(itensPedido.pedidoId, pedidoId));
}

export async function createItemPedido(data: InsertItemPedido) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  // Idempotente: o mesmo pedido nunca guarda o mesmo SKU duas vezes
  // (unique pedidoId+skuAnuncio; SKU nulo não conflita no Postgres).
  await db.insert(itensPedido).values(data).onConflictDoNothing({
    target: [itensPedido.pedidoId, itensPedido.skuAnuncio],
  });
}

// ─── LOTES DE ETIQUETAS ───────────────────────────────────────────────────────
export async function getLotesEtiquetas() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(lotesEtiquetas).orderBy(desc(lotesEtiquetas.createdAt)).limit(50);
}

export async function createLoteEtiqueta(data: InsertLoteEtiqueta) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  const [loteCriado] = await db.insert(lotesEtiquetas).values(data).returning({ id: lotesEtiquetas.id });
  return loteCriado?.id ?? 0;
}

export async function updateLoteEtiqueta(id: number, data: Partial<InsertLoteEtiqueta>) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.update(lotesEtiquetas).set(data).where(eq(lotesEtiquetas.id, id));
}

// ─── RECOMPRAS ────────────────────────────────────────────────────────────────
export async function getRecompras() {
  const db = await getDb();
  if (!db) return [];
  return db
    .select({
      id: recompras.id,
      produtoId: recompras.produtoId,
      fornecedorId: recompras.fornecedorId,
      quantidadeSugerida: recompras.quantidadeSugerida,
      quantidadePedida: recompras.quantidadePedida,
      custoUnitario: recompras.custoUnitario,
      status: recompras.status,
      previsaoRuptura: recompras.previsaoRuptura,
      mediaVendasDia: recompras.mediaVendasDia,
      observacoes: recompras.observacoes,
      createdAt: recompras.createdAt,
      produto: { nome: produtos.nome, codigoInterno: produtos.codigoInterno, sku: produtos.sku },
      estoqueAtual: estoque.quantidadeDisponivel,
      estoqueMinimo: estoque.quantidadeMinima,
    })
    .from(recompras)
    .innerJoin(produtos, eq(recompras.produtoId, produtos.id))
    .leftJoin(estoque, eq(recompras.produtoId, estoque.produtoId))
    .orderBy(desc(recompras.createdAt));
}

export async function createRecompra(data: InsertRecompra) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.insert(recompras).values(data);
}

export async function updateRecompraStatus(id: number, status: typeof recompras.status._.data) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.update(recompras).set({ status, updatedAt: new Date() }).where(eq(recompras.id, id));
}

export async function getProdutosAbaixoMinimo() {
  const db = await getDb();
  if (!db) return [];
  return db
    .select({
      produtoId: estoque.produtoId,
      quantidadeDisponivel: estoque.quantidadeDisponivel,
      quantidadeMinima: estoque.quantidadeMinima,
      produto: { nome: produtos.nome, codigoInterno: produtos.codigoInterno, sku: produtos.sku, fornecedorId: produtos.fornecedorId },
    })
    .from(estoque)
    .innerJoin(produtos, eq(estoque.produtoId, produtos.id))
    .where(and(eq(produtos.ativo, true), lt(estoque.quantidadeDisponivel, estoque.quantidadeMinima)));
}

// ─── PONTO ────────────────────────────────────────────────────────────────────
export async function registrarPonto(data: InsertPontoRegistro) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.insert(pontoRegistros).values(data);
}

export async function getPontoHoje(usuarioId: number) {
  const db = await getDb();
  if (!db) return [];
  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);
  const amanha = new Date(hoje);
  amanha.setDate(amanha.getDate() + 1);
  return db.select().from(pontoRegistros).where(and(eq(pontoRegistros.usuarioId, usuarioId), gte(pontoRegistros.dataHora, hoje), lt(pontoRegistros.dataHora, amanha))).orderBy(asc(pontoRegistros.dataHora));
}

export async function getPontoHistorico(usuarioId: number, limit = 30) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(pontoRegistros).where(eq(pontoRegistros.usuarioId, usuarioId)).orderBy(desc(pontoRegistros.dataHora)).limit(limit);
}

// ─── SOLICITAÇÕES DE VALE ─────────────────────────────────────────────────────
export async function getSolicitacoesVale(usuarioId?: number) {
  const db = await getDb();
  if (!db) return [];
  if (usuarioId) return db.select().from(solicitacoesVale).where(eq(solicitacoesVale.usuarioId, usuarioId)).orderBy(desc(solicitacoesVale.createdAt));
  return db.select().from(solicitacoesVale).orderBy(desc(solicitacoesVale.createdAt));
}

export async function createSolicitacaoVale(data: InsertSolicitacaoVale) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.insert(solicitacoesVale).values(data);
}

export async function listSolicitacoesValeComUsuario() {
  const db = await getDb();
  if (!db) return [];
  return db
    .select({
      id: solicitacoesVale.id,
      usuarioId: solicitacoesVale.usuarioId,
      usuarioNome: users.name,
      valor: solicitacoesVale.valor,
      motivo: solicitacoesVale.motivo,
      status: solicitacoesVale.status,
      aprovadoPorId: solicitacoesVale.aprovadoPorId,
      createdAt: solicitacoesVale.createdAt,
    })
    .from(solicitacoesVale)
    .leftJoin(users, eq(solicitacoesVale.usuarioId, users.id))
    .orderBy(desc(solicitacoesVale.createdAt));
}

export async function getSolicitacaoValeById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(solicitacoesVale).where(eq(solicitacoesVale.id, id)).limit(1);
  return result[0];
}

export async function updateSolicitacaoValeStatus(id: number, status: "pendente" | "aprovado" | "rejeitado" | "pago", aprovadoPorId: number) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.update(solicitacoesVale).set({ status, aprovadoPorId, updatedAt: new Date() }).where(eq(solicitacoesVale.id, id));
}

// ─── ATESTADOS ────────────────────────────────────────────────────────────────
export async function createAtestado(data: InsertAtestado) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.insert(atestados).values(data);
}

export async function getAtestados(usuarioId?: number) {
  const db = await getDb();
  if (!db) return [];
  if (usuarioId) return db.select().from(atestados).where(eq(atestados.usuarioId, usuarioId)).orderBy(desc(atestados.createdAt));
  return db.select().from(atestados).orderBy(desc(atestados.createdAt));
}

// ─── DASHBOARD ────────────────────────────────────────────────────────────────
export async function getDashboardIndicadores(plataforma?: string) {
  const db = await getDb();
  if (!db) return null;
  const pf = condPlataformaPedido(plataforma);

  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);

  const [pedidosHoje, pedidosPendentes, pedidosEmbalados, pedidosSemEtiqueta, estoqueCritico] = await Promise.all([
    db.select({ count: sql<number>`count(*)` }).from(pedidos).where(and(gte(pedidos.createdAt, hoje), pf)),
    db.select({ count: sql<number>`count(*)` }).from(pedidos).where(and(eq(pedidos.status, "em_separacao"), pf)),
    db.select({ count: sql<number>`count(*)` }).from(pedidos).where(and(eq(pedidos.status, "embalado"), pf)),
    db.select({ count: sql<number>`count(*)` }).from(pedidos).where(and(eq(pedidos.status, "em_separacao"), sql`${pedidos.loteEtiquetaId} IS NULL`, pf)),
    db.select({ count: sql<number>`count(*)` }).from(estoque).innerJoin(produtos, eq(estoque.produtoId, produtos.id)).where(and(eq(produtos.ativo, true), lte(estoque.quantidadeDisponivel, estoque.quantidadeMinima))),
  ]);

  return {
    vendasHoje: pedidosHoje[0]?.count ?? 0,
    pedidosPendentes: pedidosPendentes[0]?.count ?? 0,
    pedidosEmbalados: pedidosEmbalados[0]?.count ?? 0,
    pedidosSemEtiqueta: pedidosSemEtiqueta[0]?.count ?? 0,
    estoqueCritico: estoqueCritico[0]?.count ?? 0,
  };
}

// ─── RECIBOS ──────────────────────────────────────────────────────────────────
export async function createRecibo(data: {
  favorecidoNome: string;
  favorecidoCpf?: string;
  favorecidoEndereco?: string;
  favorecidoTelefone?: string;
  itens: Array<{ descricao: string; valor: number }>;
  totalBruto: string;
  descontos?: string;
  totalLiquido: string;
  dataPagamento: Date;
  periodoReferencia?: string;
  formaPagamento?: string;
  observacoes?: string;
  pdfUrl?: string;
  pdfKey?: string;
  usuarioId: number;
}) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  const [result] = await db.insert(recibos).values({
    favorecidoNome: data.favorecidoNome,
    favorecidoCpf: data.favorecidoCpf,
    favorecidoEndereco: data.favorecidoEndereco,
    favorecidoTelefone: data.favorecidoTelefone,
    itens: data.itens,
    totalBruto: data.totalBruto,
    descontos: data.descontos ?? "0.00",
    totalLiquido: data.totalLiquido,
    dataPagamento: data.dataPagamento,
    periodoReferencia: data.periodoReferencia,
    formaPagamento: data.formaPagamento ?? "PIX",
    observacoes: data.observacoes,
    pdfUrl: data.pdfUrl,
    pdfKey: data.pdfKey,
    status: "pendente",
    usuarioId: data.usuarioId,
  });
  return result;
}

export async function getRecibos(usuarioId?: number) {
  const db = await getDb();
  if (!db) return [];
  const query = db.select().from(recibos).orderBy(desc(recibos.createdAt));
  if (usuarioId) {
    return query.where(eq(recibos.usuarioId, usuarioId));
  }
  return query;
}

export async function getReciboById(id: number) {
  const db = await getDb();
  if (!db) return null;
  const result = await db.select().from(recibos).where(eq(recibos.id, id)).limit(1);
  return result[0] ?? null;
}

export async function updateReciboStatus(id: number, status: "pendente" | "enviado" | "assinado" | "arquivado") {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.update(recibos).set({ status, updatedAt: new Date() }).where(eq(recibos.id, id));
}

export async function updateReciboAssinado(id: number, assinadoUrl: string, assinadoKey: string) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.update(recibos).set({ assinadoUrl, assinadoKey, status: "assinado", updatedAt: new Date() }).where(eq(recibos.id, id));
}

// ─── REGISTROS PONTO (novo módulo ADP-style) ──────────────────────────────────
export async function registrarPontoNovo(data: InsertRegistroPonto) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  const [result] = await db.insert(registrosPonto).values(data);
  return result;
}

export async function getRegistrosPontoHoje(usuarioId: number) {
  const db = await getDb();
  if (!db) return [];
  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);
  const amanha = new Date(hoje);
  amanha.setDate(amanha.getDate() + 1);
  return db
    .select()
    .from(registrosPonto)
    .where(and(eq(registrosPonto.usuarioId, usuarioId), gte(registrosPonto.dataHora, hoje), lt(registrosPonto.dataHora, amanha)))
    .orderBy(asc(registrosPonto.dataHora));
}

export async function getRegistrosPontoHistorico(usuarioId: number, limit = 60) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(registrosPonto)
    .where(eq(registrosPonto.usuarioId, usuarioId))
    .orderBy(desc(registrosPonto.dataHora))
    .limit(limit);
}

export async function getRegistrosPontoTodos(limit = 200) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select({
      id: registrosPonto.id,
      usuarioId: registrosPonto.usuarioId,
      tipo: registrosPonto.tipo,
      dataHora: registrosPonto.dataHora,
      observacao: registrosPonto.observacao,
      aprovado: registrosPonto.aprovado,
      aprovadoPorId: registrosPonto.aprovadoPorId,
      editadoPorAdmin: registrosPonto.editadoPorAdmin,
      createdAt: registrosPonto.createdAt,
      userName: users.name,
    })
    .from(registrosPonto)
    .leftJoin(users, eq(registrosPonto.usuarioId, users.id))
    .orderBy(desc(registrosPonto.dataHora))
    .limit(limit);
}

export async function updateRegistroPonto(id: number, data: Partial<InsertRegistroPonto> & { editadoPorAdmin?: boolean }) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.update(registrosPonto).set(data).where(eq(registrosPonto.id, id));
}

export async function deleteRegistroPonto(id: number) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.delete(registrosPonto).where(eq(registrosPonto.id, id));
}

// ─── PAGAMENTOS FUNCIONÁRIOS ──────────────────────────────────────────────────
export async function createPagamentoFuncionario(data: InsertPagamentoFuncionario) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  const [result] = await db.insert(pagamentosFuncionarios).values(data);
  return result;
}

export async function getPagamentosFuncionario(usuarioId?: number) {
  const db = await getDb();
  if (!db) return [];
  const query = db
    .select({
      id: pagamentosFuncionarios.id,
      usuarioId: pagamentosFuncionarios.usuarioId,
      tipo: pagamentosFuncionarios.tipo,
      periodo: pagamentosFuncionarios.periodo,
      horasTrabalhadas: pagamentosFuncionarios.horasTrabalhadas,
      valorBruto: pagamentosFuncionarios.valorBruto,
      descontos: pagamentosFuncionarios.descontos,
      totalLiquido: pagamentosFuncionarios.totalLiquido,
      dataPagamento: pagamentosFuncionarios.dataPagamento,
      formaPagamento: pagamentosFuncionarios.formaPagamento,
      observacoes: pagamentosFuncionarios.observacoes,
      status: pagamentosFuncionarios.status,
      registradoPorId: pagamentosFuncionarios.registradoPorId,
      createdAt: pagamentosFuncionarios.createdAt,
      updatedAt: pagamentosFuncionarios.updatedAt,
      userName: users.name,
    })
    .from(pagamentosFuncionarios)
    .leftJoin(users, eq(pagamentosFuncionarios.usuarioId, users.id))
    .orderBy(desc(pagamentosFuncionarios.dataPagamento));
  if (usuarioId) {
    return query.where(eq(pagamentosFuncionarios.usuarioId, usuarioId));
  }
  return query;
}

export async function updatePagamentoStatus(id: number, status: "pendente" | "pago" | "cancelado") {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.update(pagamentosFuncionarios).set({ status, updatedAt: new Date() }).where(eq(pagamentosFuncionarios.id, id));
}

// ─── FÉRIAS / AFASTAMENTOS ────────────────────────────────────────────────────
export async function createFerias(data: InsertFerias) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  const [result] = await db.insert(ferias).values(data);
  return result;
}

export async function getFeriasList(usuarioId?: number) {
  const db = await getDb();
  if (!db) return [];
  const query = db
    .select({
      id: ferias.id,
      usuarioId: ferias.usuarioId,
      dataInicio: ferias.dataInicio,
      dataFim: ferias.dataFim,
      diasTotal: ferias.diasTotal,
      tipo: ferias.tipo,
      status: ferias.status,
      observacao: ferias.observacao,
      aprovadoPorId: ferias.aprovadoPorId,
      createdAt: ferias.createdAt,
      updatedAt: ferias.updatedAt,
      userName: users.name,
    })
    .from(ferias)
    .leftJoin(users, eq(ferias.usuarioId, users.id))
    .orderBy(desc(ferias.dataInicio));
  if (usuarioId) {
    return query.where(eq(ferias.usuarioId, usuarioId));
  }
  return query;
}

export async function updateFeriasStatus(id: number, status: "solicitado" | "aprovado" | "rejeitado" | "concluido", aprovadoPorId?: number) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  const data: Record<string, unknown> = { status, updatedAt: new Date() };
  if (aprovadoPorId !== undefined) data.aprovadoPorId = aprovadoPorId;
  await db.update(ferias).set(data).where(eq(ferias.id, id));
}

// ─── INTEGRAÇÕES ────────────────────────────────────────────────────────────────
export async function getIntegracoes() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(integracoes).orderBy(asc(integracoes.nome));
}

export async function getIntegracaoById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(integracoes).where(eq(integracoes.id, id)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function createIntegracao(data: InsertIntegracao) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  const result = await db.insert(integracoes).values(data);
  return result;
}

export async function getOrCreateIntegracaoShopee() {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  const existentes = await db.select().from(integracoes).where(eq(integracoes.provedor, "shopee")).limit(1);
  if (existentes[0]) return existentes[0];

  await db.insert(integracoes).values({
    nome: "Shopee Open Platform",
    tipo: "marketplace",
    provedor: "shopee",
    status: "conectado",
    sincronizacaoAutomatica: true,
  });
  const [criada] = await db.select().from(integracoes).where(eq(integracoes.provedor, "shopee")).limit(1);
  return criada;
}

export async function updateIntegracao(id: number, data: Partial<InsertIntegracao>) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.update(integracoes).set(data).where(eq(integracoes.id, id));
}

export async function deleteIntegracao(id: number) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.delete(logsIntegracao).where(eq(logsIntegracao.integracaoId, id));
  await db.delete(integracoes).where(eq(integracoes.id, id));
}

export async function registrarLogIntegracao(data: InsertLogIntegracao) {
  const db = await getDb();
  if (!db) return;
  await db.insert(logsIntegracao).values(data);
}

export async function getLogsIntegracao(integracaoId?: number, limit = 50) {
  const db = await getDb();
  if (!db) return [];
  const query = db.select().from(logsIntegracao).orderBy(desc(logsIntegracao.createdAt)).limit(limit);
  if (integracaoId) return query.where(eq(logsIntegracao.integracaoId, integracaoId));
  return query;
}

// ─── FINANCEIRO: CONTAS A PAGAR ─────────────────────────────────────────────────
export async function getContasPagar(status?: string) {
  const db = await getDb();
  if (!db) return [];
  const query = db.select().from(contasPagar).orderBy(asc(contasPagar.dataVencimento));
  if (status) return query.where(eq(contasPagar.status, status as typeof contasPagar.status._.data));
  return query;
}

export async function createContaPagar(data: InsertContaPagar) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.insert(contasPagar).values(data);
}

export async function updateContaPagar(id: number, data: Partial<InsertContaPagar>) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.update(contasPagar).set(data).where(eq(contasPagar.id, id));
}

export async function marcarContaPagarPaga(id: number, formaPagamento?: string) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.update(contasPagar).set({ status: "pago", dataPagamento: new Date(), formaPagamento }).where(eq(contasPagar.id, id));
}

export async function deleteContaPagar(id: number) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.delete(contasPagar).where(eq(contasPagar.id, id));
}

// ─── FINANCEIRO: CONTAS A RECEBER ───────────────────────────────────────────────
export async function getContasReceber(status?: string) {
  const db = await getDb();
  if (!db) return [];
  const query = db.select().from(contasReceber).orderBy(asc(contasReceber.dataVencimento));
  if (status) return query.where(eq(contasReceber.status, status as typeof contasReceber.status._.data));
  return query;
}

export async function createContaReceber(data: InsertContaReceber) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.insert(contasReceber).values(data);
}

export async function updateContaReceber(id: number, data: Partial<InsertContaReceber>) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.update(contasReceber).set(data).where(eq(contasReceber.id, id));
}

export async function marcarContaReceberRecebida(id: number, formaRecebimento?: string) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.update(contasReceber).set({ status: "recebido", dataRecebimento: new Date(), formaRecebimento }).where(eq(contasReceber.id, id));
}

export async function deleteContaReceber(id: number) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.delete(contasReceber).where(eq(contasReceber.id, id));
}

// ─── FINANCEIRO: RESUMO E FLUXO DE CAIXA ────────────────────────────────────────
export async function getResumoFinanceiro() {
  const db = await getDb();
  if (!db) {
    return {
      totalReceber: 0,
      totalPagar: 0,
      totalRecebido: 0,
      totalPago: 0,
      contasAtrasadasPagar: 0,
      contasAtrasadasReceber: 0,
      saldoProjetado: 0,
      fluxoMensal: [],
    };
  }

  const hoje = new Date();

  // Marca como atrasado quem passou do vencimento e ainda está pendente
  await db.update(contasPagar).set({ status: "atrasado" }).where(and(eq(contasPagar.status, "pendente"), lt(contasPagar.dataVencimento, hoje)));
  await db.update(contasReceber).set({ status: "atrasado" }).where(and(eq(contasReceber.status, "pendente"), lt(contasReceber.dataVencimento, hoje)));

  const [pagarPendente, pagarPago, pagarAtrasado, receberPendente, receberRecebido, receberAtrasado] = await Promise.all([
    db.select({ total: sql<string>`COALESCE(SUM(${contasPagar.valor}), 0)` }).from(contasPagar).where(eq(contasPagar.status, "pendente")),
    db.select({ total: sql<string>`COALESCE(SUM(${contasPagar.valor}), 0)` }).from(contasPagar).where(eq(contasPagar.status, "pago")),
    db.select({ total: sql<string>`COALESCE(SUM(${contasPagar.valor}), 0)`, count: sql<number>`COUNT(*)` }).from(contasPagar).where(eq(contasPagar.status, "atrasado")),
    db.select({ total: sql<string>`COALESCE(SUM(${contasReceber.valor}), 0)` }).from(contasReceber).where(eq(contasReceber.status, "pendente")),
    db.select({ total: sql<string>`COALESCE(SUM(${contasReceber.valor}), 0)` }).from(contasReceber).where(eq(contasReceber.status, "recebido")),
    db.select({ total: sql<string>`COALESCE(SUM(${contasReceber.valor}), 0)`, count: sql<number>`COUNT(*)` }).from(contasReceber).where(eq(contasReceber.status, "atrasado")),
  ]);

  const totalPagar = Number(pagarPendente[0]?.total ?? 0) + Number(pagarAtrasado[0]?.total ?? 0);
  const totalReceber = Number(receberPendente[0]?.total ?? 0) + Number(receberAtrasado[0]?.total ?? 0);

  // Fluxo dos últimos 6 meses (entradas x saídas realizadas)
  const seisMesesAtras = new Date();
  seisMesesAtras.setMonth(seisMesesAtras.getMonth() - 5);
  seisMesesAtras.setDate(1);
  seisMesesAtras.setHours(0, 0, 0, 0);

  const [entradasPorMes, saidasPorMes] = await Promise.all([
    db
      .select({ mes: sql<string>`TO_CHAR(${contasReceber.dataRecebimento}, 'YYYY-MM')`, total: sql<string>`SUM(${contasReceber.valor})` })
      .from(contasReceber)
      .where(and(eq(contasReceber.status, "recebido"), gte(contasReceber.dataRecebimento, seisMesesAtras)))
      .groupBy(sql`TO_CHAR(${contasReceber.dataRecebimento}, 'YYYY-MM')`),
    db
      .select({ mes: sql<string>`TO_CHAR(${contasPagar.dataPagamento}, 'YYYY-MM')`, total: sql<string>`SUM(${contasPagar.valor})` })
      .from(contasPagar)
      .where(and(eq(contasPagar.status, "pago"), gte(contasPagar.dataPagamento, seisMesesAtras)))
      .groupBy(sql`TO_CHAR(${contasPagar.dataPagamento}, 'YYYY-MM')`),
  ]);

  const fluxoMensal: { mes: string; entradas: number; saidas: number }[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date();
    d.setMonth(d.getMonth() - i);
    const chave = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const entrada = entradasPorMes.find((e) => e.mes === chave);
    const saida = saidasPorMes.find((s) => s.mes === chave);
    fluxoMensal.push({
      mes: d.toLocaleDateString("pt-BR", { month: "short" }),
      entradas: Number(entrada?.total ?? 0),
      saidas: Number(saida?.total ?? 0),
    });
  }

  return {
    totalReceber,
    totalPagar,
    totalRecebido: Number(receberRecebido[0]?.total ?? 0),
    totalPago: Number(pagarPago[0]?.total ?? 0),
    contasAtrasadasPagar: Number(pagarAtrasado[0]?.count ?? 0),
    contasAtrasadasReceber: Number(receberAtrasado[0]?.count ?? 0),
    saldoProjetado: totalReceber - totalPagar,
    fluxoMensal,
  };
}

// ─── API: CHAVES DE ACESSO ──────────────────────────────────────────────────────
export async function getApiKeys() {
  const db = await getDb();
  if (!db) return [];
  return db
    .select({
      id: apiKeys.id,
      nome: apiKeys.nome,
      chavePrefix: apiKeys.chavePrefix,
      permissoes: apiKeys.permissoes,
      status: apiKeys.status,
      ultimoUsoEm: apiKeys.ultimoUsoEm,
      expiraEm: apiKeys.expiraEm,
      createdAt: apiKeys.createdAt,
    })
    .from(apiKeys)
    .orderBy(desc(apiKeys.createdAt));
}

export async function createApiKey(data: InsertApiKey) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  const result = await db.insert(apiKeys).values(data);
  return result;
}

export async function revokeApiKey(id: number) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.update(apiKeys).set({ status: "revogada" }).where(eq(apiKeys.id, id));
}

export async function deleteApiKey(id: number) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.delete(apiKeys).where(eq(apiKeys.id, id));
}

// ─── API: LOGS DE REQUISIÇÕES ────────────────────────────────────────────────────
export async function getApiLogs(limit = 100) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(apiLogs).orderBy(desc(apiLogs.createdAt)).limit(limit);
}

export async function registrarApiLog(data: InsertApiLog) {
  const db = await getDb();
  if (!db) return;
  await db.insert(apiLogs).values(data);
}

export async function getApiStats() {
  const db = await getDb();
  if (!db) return { totalRequests: 0, requestsHoje: 0, taxaErro: 0, tempoMedioMs: 0, chavesAtivas: 0 };

  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);

  const [total, hojeCount, erros, tempoMedio, chavesAtivas] = await Promise.all([
    db.select({ count: sql<number>`COUNT(*)` }).from(apiLogs),
    db.select({ count: sql<number>`COUNT(*)` }).from(apiLogs).where(gte(apiLogs.createdAt, hoje)),
    db.select({ count: sql<number>`COUNT(*)` }).from(apiLogs).where(gte(apiLogs.statusCode, 400)),
    db.select({ media: sql<string>`COALESCE(AVG(${apiLogs.tempoRespostaMs}), 0)` }).from(apiLogs),
    db.select({ count: sql<number>`COUNT(*)` }).from(apiKeys).where(eq(apiKeys.status, "ativa")),
  ]);

  const totalCount = Number(total[0]?.count ?? 0);
  const errosCount = Number(erros[0]?.count ?? 0);

  return {
    totalRequests: totalCount,
    requestsHoje: Number(hojeCount[0]?.count ?? 0),
    taxaErro: totalCount > 0 ? Math.round((errosCount / totalCount) * 1000) / 10 : 0,
    tempoMedioMs: Math.round(Number(tempoMedio[0]?.media ?? 0)),
    chavesAtivas: Number(chavesAtivas[0]?.count ?? 0),
  };
}

// ─── ESTOQUE: VALORIZAÇÃO ────────────────────────────────────────────────────────
export async function getEstoqueValorizado() {
  const db = await getDb();
  if (!db) return { valorTotal: 0, quantidadeTotal: 0, skusAtivos: 0 };

  const result = await db
    .select({
      valorTotal: sql<string>`COALESCE(SUM(${estoque.quantidadeDisponivel} * (${produtos.custoProduto} + ${produtos.custoInsumos} + ${produtos.custoOutros})), 0)`,
      quantidadeTotal: sql<string>`COALESCE(SUM(${estoque.quantidadeDisponivel}), 0)`,
      skusAtivos: sql<number>`COUNT(*)`,
    })
    .from(estoque)
    .innerJoin(produtos, eq(estoque.produtoId, produtos.id))
    .where(eq(produtos.ativo, true));

  return {
    valorTotal: Number(result[0]?.valorTotal ?? 0),
    quantidadeTotal: Number(result[0]?.quantidadeTotal ?? 0),
    skusAtivos: Number(result[0]?.skusAtivos ?? 0),
  };
}

// ─── SHOPEE: LOJAS CONECTADAS ─────────────────────────────────────────────────

export async function getShopeeLojas() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(shopeeLojas).where(eq(shopeeLojas.ativo, true)).orderBy(desc(shopeeLojas.createdAt));
}

export async function getShopeeLojaByShopId(shopId: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(shopeeLojas).where(eq(shopeeLojas.shopId, shopId)).limit(1);
  return result[0];
}

export async function getShopeeLojaById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(shopeeLojas).where(eq(shopeeLojas.id, id)).limit(1);
  return result[0];
}

export async function upsertShopeeLoja(data: InsertShopeeLoja) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  const existing = await getShopeeLojaByShopId(data.shopId);
  if (existing) {
    await db
      .update(shopeeLojas)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(shopeeLojas.shopId, data.shopId));
    return existing.id;
  }
  const [lojaCriada] = await db.insert(shopeeLojas).values(data).returning({ id: shopeeLojas.id });
  return lojaCriada?.id ?? 0;
}

export async function updateShopeeLojaTokens(
  shopId: string,
  data: { accessToken: string; refreshToken: string; tokenExpiraEm: Date }
) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.update(shopeeLojas).set({ ...data, updatedAt: new Date() }).where(eq(shopeeLojas.shopId, shopId));
}

export async function updateShopeeLojaSincronizacao(shopId: string, campo: "ultimaSincProdutos" | "ultimaSincPedidos") {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.update(shopeeLojas).set({ [campo]: new Date(), updatedAt: new Date() }).where(eq(shopeeLojas.shopId, shopId));
}

export async function desativarShopeeLoja(shopId: string) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.update(shopeeLojas).set({ ativo: false, updatedAt: new Date() }).where(eq(shopeeLojas.shopId, shopId));
}

// ─── FISCAL: CONFIGURAÇÃO (dados do emitente + credenciais Focus NFe) ────────
export async function getConfiguracaoFiscal() {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(configuracaoFiscal).limit(1);
  return result[0];
}

export async function upsertConfiguracaoFiscal(data: Partial<InsertConfiguracaoFiscal>) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  const existing = await getConfiguracaoFiscal();
  if (existing) {
    await db
      .update(configuracaoFiscal)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(configuracaoFiscal.id, existing.id));
    return existing.id;
  }
  const result = await db.insert(configuracaoFiscal).values(data as InsertConfiguracaoFiscal);
  return (result as unknown as { insertId: number }[])[0]?.insertId ?? 0;
}

// ─── FISCAL: NOTAS FISCAIS ─────────────────────────────────────────────────────
export async function createNotaFiscal(data: InsertNotaFiscal) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  const result = await db.insert(notasFiscais).values(data);
  return (result as unknown as { insertId: number }[])[0]?.insertId ?? 0;
}

export async function updateNotaFiscal(id: number, data: Partial<InsertNotaFiscal>) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.update(notasFiscais).set({ ...data, updatedAt: new Date() }).where(eq(notasFiscais.id, id));
}

export async function getNotaFiscalById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(notasFiscais).where(eq(notasFiscais.id, id)).limit(1);
  return result[0];
}

export async function getNotaFiscalByRef(ref: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(notasFiscais).where(eq(notasFiscais.ref, ref)).limit(1);
  return result[0];
}

export async function getNotasFiscaisByPedidoId(pedidoId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(notasFiscais).where(eq(notasFiscais.pedidoId, pedidoId)).orderBy(desc(notasFiscais.createdAt));
}

export async function listNotasFiscais() {
  const db = await getDb();
  if (!db) return [];
  return db
    .select({
      id: notasFiscais.id,
      pedidoId: notasFiscais.pedidoId,
      ref: notasFiscais.ref,
      ambiente: notasFiscais.ambiente,
      status: notasFiscais.status,
      numero: notasFiscais.numero,
      serie: notasFiscais.serie,
      chaveAcesso: notasFiscais.chaveAcesso,
      nomeDestinatario: notasFiscais.nomeDestinatario,
      valorTotal: notasFiscais.valorTotal,
      xmlUrl: notasFiscais.xmlUrl,
      pdfUrl: notasFiscais.pdfUrl,
      mensagemErro: notasFiscais.mensagemErro,
      dataEmissao: notasFiscais.dataEmissao,
      dataCancelamento: notasFiscais.dataCancelamento,
      numeroPedido: pedidos.numeroPedido,
    })
    .from(notasFiscais)
    .leftJoin(pedidos, eq(notasFiscais.pedidoId, pedidos.id))
    .orderBy(desc(notasFiscais.createdAt))
    .limit(200);
}

// ─── AVALIAÇÕES SHOPEE (reputação) ─────────────────────────────────────────────

export async function getAvaliacaoByCommentId(commentId: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(avaliacoesShopee).where(eq(avaliacoesShopee.commentId, commentId)).limit(1);
  return result[0];
}

export async function listAvaliacoesByCommentIds(commentIds: string[]) {
  const db = await getDb();
  if (!db || commentIds.length === 0) return [];
  return db.select().from(avaliacoesShopee).where(inArray(avaliacoesShopee.commentId, commentIds));
}

export async function createAvaliacaoShopee(data: InsertAvaliacaoShopee) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.insert(avaliacoesShopee).values(data);
}

export async function updateAvaliacaoShopee(id: number, data: Partial<InsertAvaliacaoShopee>) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.update(avaliacoesShopee).set(data).where(eq(avaliacoesShopee.id, id));
}

export async function getAvaliacaoById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(avaliacoesShopee).where(eq(avaliacoesShopee.id, id)).limit(1);
  return result[0];
}

export async function listAvaliacoes(filtro?: { respostaStatus?: string; notaMax?: number }) {
  const db = await getDb();
  if (!db) return [];
  const conditions = [];
  // Na tela de Reputação, "pendente" significa PENDENTE DE RESPOSTA DA LOJA:
  // tanto faz já ter sugestão gerada ("pendente") ou não ("sem_resposta") —
  // o que define é não existir resposta publicada. Sem esta tradução, a
  // avaliação sem template/config cai em "sem_resposta" e some da aba.
  if (filtro?.respostaStatus === "pendente") {
    conditions.push(inArray(avaliacoesShopee.respostaStatus, ["sem_resposta", "pendente"]));
  } else if (filtro?.respostaStatus) {
    conditions.push(eq(avaliacoesShopee.respostaStatus, filtro.respostaStatus as typeof avaliacoesShopee.respostaStatus._.data));
  }
  if (filtro?.notaMax) conditions.push(lte(avaliacoesShopee.nota, filtro.notaMax));
  const query = db.select().from(avaliacoesShopee).orderBy(desc(avaliacoesShopee.dataAvaliacao));
  if (conditions.length > 0) return query.where(and(...conditions));
  return query;
}

export async function getAvaliacoesStats() {
  const db = await getDb();
  if (!db) return { total: 0, media: 0, distribuicao: {}, pendentesResposta: 0 };
  const todas = await db.select().from(avaliacoesShopee);
  const total = todas.length;
  const media = total > 0 ? todas.reduce((acc, a) => acc + a.nota, 0) / total : 0;
  const distribuicao: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const a of todas) {
    if (distribuicao[a.nota] !== undefined) distribuicao[a.nota]++;
  }
  // Mesma definição da aba Pendentes: sem resposta publicada da loja.
  const pendentesResposta = todas.filter((a) => a.respostaStatus === "pendente" || a.respostaStatus === "sem_resposta").length;
  return { total, media, distribuicao, pendentesResposta };
}

export async function getConfiguracaoRespostasAvaliacao() {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(configuracaoRespostasAvaliacao).limit(1);
  return result[0];
}

export async function upsertConfiguracaoRespostasAvaliacao(data: Partial<InsertConfiguracaoRespostasAvaliacao>) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  const existing = await getConfiguracaoRespostasAvaliacao();
  if (existing) {
    await db.update(configuracaoRespostasAvaliacao).set({ ...data, updatedAt: new Date() }).where(eq(configuracaoRespostasAvaliacao.id, existing.id));
  } else {
    await db.insert(configuracaoRespostasAvaliacao).values(data);
  }
}

// ─── CHAT INTERNO ───────────────────────────────────────────────────────────────

export async function listMensagensChat(limit = 100) {
  const db = await getDb();
  if (!db) return [];
  const rows = await db
    .select({
      id: mensagensChat.id,
      usuarioId: mensagensChat.usuarioId,
      mensagem: mensagensChat.mensagem, tipo: mensagensChat.tipo, audioUrl: mensagensChat.audioUrl, duracaoSegundos: mensagensChat.duracaoSegundos, destinoUserId: mensagensChat.destinoUserId, origem: mensagensChat.origem,
      createdAt: mensagensChat.createdAt,
      usuarioNome: users.name,
    })
    .from(mensagensChat)
    .leftJoin(users, eq(mensagensChat.usuarioId, users.id))
    .orderBy(desc(mensagensChat.createdAt))
    .limit(limit);
  return rows.reverse();
}

export async function createMensagemChat(data: InsertMensagemChat) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.insert(mensagensChat).values(data);
}

// ─── CHAT COM COMPRADORES (Shopee sellerchat) ──────────────────────────────────

export async function getConversaByConversationId(conversationId: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(conversasShopee).where(eq(conversasShopee.conversationId, conversationId)).limit(1);
  return result[0];
}

export async function upsertConversaShopee(data: InsertConversaShopee) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  const existente = await getConversaByConversationId(data.conversationId);
  if (existente) {
    await db.update(conversasShopee).set({ ...data, updatedAt: new Date() }).where(eq(conversasShopee.conversationId, data.conversationId));
    return existente.id;
  }
  const result = await db.insert(conversasShopee).values(data);
  return (result as unknown as { insertId: number }[])[0]?.insertId ?? 0;
}

export async function listConversasShopee(filtro?: { statusAtendimento?: string }) {
  const db = await getDb();
  if (!db) return [];
  const query = db.select().from(conversasShopee).orderBy(desc(conversasShopee.ultimaMensagemEm));
  if (filtro?.statusAtendimento) {
    return query.where(eq(conversasShopee.statusAtendimento, filtro.statusAtendimento as typeof conversasShopee.statusAtendimento._.data));
  }
  return query;
}

export async function getMensagemShopeeByMessageId(messageId: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(mensagensShopeeChat).where(eq(mensagensShopeeChat.messageId, messageId)).limit(1);
  return result[0];
}

export async function createMensagemShopeeChat(data: InsertMensagemShopeeChat) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  // Insert idempotente (UNIQUE messageId): duplicata ignorada, sem abortar a sync.
    await db.insert(mensagensShopeeChat).values(data).onConflictDoNothing({ target: mensagensShopeeChat.messageId });
}

export async function listMensagensShopeeChat(conversationId: string) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(mensagensShopeeChat).where(eq(mensagensShopeeChat.conversationId, conversationId)).orderBy(asc(mensagensShopeeChat.createdAt));
}

export async function updateConversaShopeeStatus(conversationId: string, statusAtendimento: string) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db
    .update(conversasShopee)
    .set({ statusAtendimento: statusAtendimento as typeof conversasShopee.statusAtendimento._.data, updatedAt: new Date() })
    .where(eq(conversasShopee.conversationId, conversationId));
}

// ─── ANÁLISE: VENDAS ────────────────────────────────────────────────────────

export async function getFaturamentoDiario(dias = 30, plataforma?: string) {
  const db = await getDb();
  if (!db) return [];
  const desde = new Date();
  desde.setDate(desde.getDate() - dias);
  desde.setHours(0, 0, 0, 0);

  const rows = await db
    .select({
      dia: sql<string>`to_char(${pedidos.createdAt}, 'YYYY-MM-DD')`,
      faturamento: sql<string>`COALESCE(SUM(${itensPedido.precoUnitario} * ${itensPedido.quantidade}), 0)`,
      pedidos: sql<number>`COUNT(DISTINCT ${pedidos.id})`,
    })
    .from(pedidos)
    .innerJoin(itensPedido, eq(itensPedido.pedidoId, pedidos.id))
    .where(and(gte(pedidos.createdAt, desde), condPlataformaPedido(plataforma)))
    .groupBy(sql`to_char(${pedidos.createdAt}, 'YYYY-MM-DD')`)
    .orderBy(sql`to_char(${pedidos.createdAt}, 'YYYY-MM-DD')`);

  return rows.map((r) => ({ dia: r.dia, faturamento: Number(r.faturamento), pedidos: Number(r.pedidos) }));
}

export async function getFaturamentoPorMes(meses = 6, plataforma?: string) {
  const db = await getDb();
  if (!db) return [];
  const desde = new Date();
  desde.setMonth(desde.getMonth() - meses);
  desde.setDate(1);
  desde.setHours(0, 0, 0, 0);

  const rows = await db
    .select({
      mes: sql<string>`to_char(${pedidos.createdAt}, 'YYYY-MM')`,
      faturamento: sql<string>`COALESCE(SUM(${itensPedido.precoUnitario} * ${itensPedido.quantidade}), 0)`,
      pedidos: sql<number>`COUNT(DISTINCT ${pedidos.id})`,
    })
    .from(pedidos)
    .innerJoin(itensPedido, eq(itensPedido.pedidoId, pedidos.id))
    .where(and(gte(pedidos.createdAt, desde), condPlataformaPedido(plataforma)))
    .groupBy(sql`to_char(${pedidos.createdAt}, 'YYYY-MM')`)
    .orderBy(sql`to_char(${pedidos.createdAt}, 'YYYY-MM')`);

  return rows.map((r) => ({ mes: r.mes, faturamento: Number(r.faturamento), pedidos: Number(r.pedidos) }));
}

/** Top produtos por quantidade vendida no período, com variação % contra o período anterior de mesmo tamanho. */
export async function getProdutosComTendencia(diasPeriodo = 14, limit = 8, plataforma?: string) {
  const db = await getDb();
  if (!db) return [];

  const agora = new Date();
  const inicioAtual = new Date(agora);
  inicioAtual.setDate(inicioAtual.getDate() - diasPeriodo);
  const inicioAnterior = new Date(inicioAtual);
  inicioAnterior.setDate(inicioAnterior.getDate() - diasPeriodo);

  async function periodo(inicio: Date, fim: Date) {
    return db!
      .select({
        nome: sql<string>`COALESCE(${itensPedido.nomeProduto}, ${itensPedido.skuAnuncio}, 'Produto')`,
        quantidade: sql<number>`COALESCE(SUM(${itensPedido.quantidade}), 0)`,
        receita: sql<string>`COALESCE(SUM(${itensPedido.precoUnitario} * ${itensPedido.quantidade}), 0)`,
      })
      .from(itensPedido)
      .innerJoin(pedidos, eq(itensPedido.pedidoId, pedidos.id))
      .where(and(gte(pedidos.createdAt, inicio), lt(pedidos.createdAt, fim), condPlataformaPedido(plataforma)))
      .groupBy(sql`COALESCE(${itensPedido.nomeProduto}, ${itensPedido.skuAnuncio}, 'Produto')`);
  }

  const [atual, anterior] = await Promise.all([periodo(inicioAtual, agora), periodo(inicioAnterior, inicioAtual)]);
  const anteriorMap = new Map(anterior.map((r) => [r.nome, Number(r.quantidade)]));

  return atual
    .map((r) => {
      const quantidade = Number(r.quantidade);
      const quantidadeAnterior = anteriorMap.get(r.nome) ?? 0;
      const variacaoPercentual = quantidadeAnterior > 0
        ? ((quantidade - quantidadeAnterior) / quantidadeAnterior) * 100
        : quantidade > 0 ? 100 : 0;
      return { nome: r.nome, quantidade, receita: Number(r.receita), quantidadeAnterior, variacaoPercentual };
    })
    .sort((a, b) => b.quantidade - a.quantidade)
    .slice(0, limit);
}

// ─── ANÁLISE: DESPESAS ───────────────────────────────────────────────────────

export async function getDespesasPorCategoria(dias = 30) {
  const db = await getDb();
  if (!db) return [];
  const desde = new Date();
  desde.setDate(desde.getDate() - dias);

  const rows = await db
    .select({
      categoria: contasPagar.categoria,
      total: sql<string>`COALESCE(SUM(${contasPagar.valor}), 0)`,
    })
    .from(contasPagar)
    .where(and(eq(contasPagar.status, "pago"), gte(contasPagar.dataPagamento, desde)))
    .groupBy(contasPagar.categoria)
    .orderBy(desc(sql`SUM(${contasPagar.valor})`));

  return rows.map((r) => ({ categoria: r.categoria, total: Number(r.total) }));
}

export async function getDespesasPorMes(meses = 6) {
  const db = await getDb();
  if (!db) return [];
  const desde = new Date();
  desde.setMonth(desde.getMonth() - meses);
  desde.setDate(1);

  const rows = await db
    .select({
      mes: sql<string>`to_char(${contasPagar.dataPagamento}, 'YYYY-MM')`,
      total: sql<string>`COALESCE(SUM(${contasPagar.valor}), 0)`,
    })
    .from(contasPagar)
    .where(and(eq(contasPagar.status, "pago"), gte(contasPagar.dataPagamento, desde)))
    .groupBy(sql`to_char(${contasPagar.dataPagamento}, 'YYYY-MM')`)
    .orderBy(sql`to_char(${contasPagar.dataPagamento}, 'YYYY-MM')`);

  return rows.map((r) => ({ mes: r.mes, total: Number(r.total) }));
}

export async function getPedidoMaisRecentePorComprador(buyerUsername: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db
    .select()
    .from(pedidos)
    .where(sql`${pedidos.dadosExtras}->>'buyerUsername' = ${buyerUsername}`)
    .orderBy(desc(pedidos.createdAt))
    .limit(1);
  return result[0];
}

export async function getTopProdutosSemana(plataforma?: string) {
  const db = await getDb(); if (!db) return [];
  const seteDiasAtras = new Date(); seteDiasAtras.setDate(seteDiasAtras.getDate() - 7); seteDiasAtras.setHours(0,0,0,0);
  const rows = await db.select({ produtoId: sql`max(${itensPedido.produtoId})`, nome: sql`max(${itensPedido.nomeProduto})`, fotoUrl: sql`max(${produtos.fotoUrl})`, unidades: sql`coalesce(sum(${itensPedido.quantidade}), 0)`, receita: sql`coalesce(sum(${itensPedido.quantidade} * coalesce(${itensPedido.precoUnitario}, 0)), 0)`, pedidos: sql`count(distinct ${itensPedido.pedidoId})` }).from(itensPedido).innerJoin(pedidos, eq(itensPedido.pedidoId, pedidos.id)).leftJoin(produtos, sql`${itensPedido.produtoId} = ${produtos.id} OR ${produtos.sku} = ${itensPedido.skuAnuncio}`).where(and(gte(pedidos.createdAt, seteDiasAtras), sql`${pedidos.status} not in ('cancelado','nao_pago')`, condPlataformaPedido(plataforma))).groupBy(itensPedido.nomeProduto).orderBy(desc(sql`coalesce(sum(${itensPedido.quantidade}), 0)`)).limit(10);
  return rows.map((r:any) => ({ produtoId: r.produtoId ?? 0, nome: r.nome ?? "Produto", fotoUrl: r.fotoUrl ?? null, unidades: Number(r.unidades ?? 0), receita: String(r.receita ?? "0"), pedidos: Number(r.pedidos ?? 0) }));
}
export async function getUltimasVendas(plataforma?: string) {
  const db = await getDb(); if (!db) return [];
  const ultimos = await db.select({ id: pedidos.id, numeroPedido: pedidos.numeroPedido, createdAt: pedidos.createdAt }).from(pedidos).where(condPlataformaPedido(plataforma)).orderBy(desc(pedidos.id)).limit(10);
  if (ultimos.length === 0) return [];
  const ids = ultimos.map((p:any) => p.id);
  const itens = await db.select({ pedidoId: itensPedido.pedidoId, nomeProduto: itensPedido.nomeProduto, quantidade: itensPedido.quantidade, precoUnitario: itensPedido.precoUnitario }).from(itensPedido).where(inArray(itensPedido.pedidoId, ids)).orderBy(itensPedido.pedidoId);
  const primeiro = new Map(); for (const item of itens) { if (!primeiro.has(item.pedidoId)) primeiro.set(item.pedidoId, item); }
  return ultimos.map((p:any) => { const item = primeiro.get(p.id); const valor = item ? Number(item.quantidade) * Number(item.precoUnitario ?? 0) : 0; return { id: p.id, numeroPedido: p.numeroPedido, produtoNome: item?.nomeProduto ?? null, valor: valor.toFixed(2), createdAt: p.createdAt }; });
}

// ─── ETIQUETAS (upload lote → storage → vínculo pedido) ───
export async function buscarPedidoPorNumeroOuRastreio(token: string) { const db = await getDb(); if (!db) return null; const porNumero = await db.select().from(pedidos).where(eq(pedidos.numeroPedido, token)).limit(1); if (porNumero[0]) return porNumero[0]; const porRastreio = await db.select().from(pedidos).where(eq(pedidos.numeroRastreio, token)).limit(1); return porRastreio[0] ?? null; }
export async function anexarEtiquetaAoPedido(pedidoId: number, url: string, nomeArquivo: string, loteId?: number | null) { const db = await getDb(); if (!db) throw new Error("DB indisponível"); await db.update(pedidos).set({ etiquetaUrl: url, etiquetaNomeArquivo: nomeArquivo, loteEtiquetaId: loteId ?? undefined }).where(eq(pedidos.id, pedidoId)); }
export async function criarLoteEtiquetas(dados: { nomeArquivoExcel?: string | null; arquivos?: unknown; totalPedidos?: number; pedidosProcessados?: number; pedidosIgnorados?: number; status?: "processando" | "concluido" | "erro"; usuarioId?: number | null }) { const db = await getDb(); if (!db) throw new Error("DB indisponível"); const [row] = await db.insert(lotesEtiquetas).values({ nomeArquivoExcel: dados.nomeArquivoExcel ?? null, arquivosZpl: dados.arquivos ?? [], totalPedidos: dados.totalPedidos ?? 0, pedidosProcessados: dados.pedidosProcessados ?? 0, pedidosIgnorados: dados.pedidosIgnorados ?? 0, status: dados.status ?? "concluido", usuarioId: dados.usuarioId ?? null }).returning({ id: lotesEtiquetas.id }); return row; }


export async function buscarPedidoPorRastreioPrefixo(prefixo: string) {
  const db = await getDb();
  if (!db || !prefixo) return null;
  const rows = await db.select().from(pedidos).where(sql`${pedidos.numeroRastreio} like ${prefixo + "%"}`).limit(1);
  return rows[0] ?? null;
}


// ─── FILA DE ETIQUETAS ÓRFÃS (sem pedido ainda) ───
export interface NovaEtiquetaOrfa {
  numeroPedido?: string | null;
  numeroRastreio?: string | null;
  clienteNome?: string | null;
  pdfUrl: string;
  pdfKey?: string | null;
  nomeArquivo?: string | null;
}
export async function guardarEtiquetaOrfa(dados: NovaEtiquetaOrfa): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.insert(etiquetasOrfas).values({
    numeroPedido: dados.numeroPedido || null,
    numeroRastreio: dados.numeroRastreio || null,
    clienteNome: dados.clienteNome || null,
    pdfUrl: dados.pdfUrl,
    pdfKey: dados.pdfKey ?? null,
    nomeArquivo: dados.nomeArquivo ?? null,
  });
}
function rastreioCasa(a: string, b: string): boolean {
  const x = a.trim();
  const y = b.trim();
  if (!x || !y) return false;
  return x === y || x.startsWith(y) || y.startsWith(x);
}
export async function vincularOrfasDoPedido(numeroPedido: string, numeroRastreio: string): Promise<number> {
  const db = await getDb();
  if (!db) return 0;
  const np = (numeroPedido ?? "").trim();
  const nr = (numeroRastreio ?? "").trim();
  if (!np && !nr) return 0;
  let pedido: typeof pedidos.$inferSelect | undefined;
  if (np) {
    const rows = await db.select().from(pedidos).where(eq(pedidos.numeroPedido, np)).limit(1);
    pedido = rows[0];
  }
  if (!pedido && nr) {
    const rows = await db.select().from(pedidos).where(eq(pedidos.numeroRastreio, nr)).limit(1);
    pedido = rows[0];
  }
  if (!pedido || pedido.etiquetaUrl) return 0;
  const aguardando = await db.select().from(etiquetasOrfas).where(eq(etiquetasOrfas.status, "aguardando"));
  aguardando.sort((a, b) => a.id - b.id);
  const orfa = aguardando.find((o) => (np !== "" && o.numeroPedido === np) || (nr !== "" && o.numeroRastreio !== null && rastreioCasa(o.numeroRastreio, nr)));
  if (!orfa) return 0;
  await db.update(pedidos).set({ etiquetaUrl: orfa.pdfUrl, etiquetaNomeArquivo: (orfa.nomeArquivo ?? orfa.pdfKey ?? "").slice(0, 255) || undefined, updatedAt: new Date() }).where(eq(pedidos.id, pedido.id));
  if (pedido.status === "em_separacao" || pedido.status === "nao_pago") {
    try {
      await db.update(pedidos).set({ status: "etiqueta_gerada" }).where(eq(pedidos.id, pedido.id));
    } catch { /* enum pode não existir neste ambiente */ }
  }
  await db.update(etiquetasOrfas).set({ status: "vinculada", pedidoId: pedido.id, vinculadaEm: new Date() }).where(eq(etiquetasOrfas.id, orfa.id));
  return 1;
}
export async function vincularEtiquetasOrfasPendentes(): Promise<{ vinculadas: number; restantes: number }> {
  const db = await getDb();
  if (!db) return { vinculadas: 0, restantes: 0 };
  const aguardando = await db.select().from(etiquetasOrfas).where(eq(etiquetasOrfas.status, "aguardando"));
  aguardando.sort((a, b) => a.id - b.id);
  let vinculadas = 0;
  for (const o of aguardando) {
    vinculadas += await vincularOrfasDoPedido(o.numeroPedido ?? "", o.numeroRastreio ?? "").catch(() => 0);
  }
  return { vinculadas, restantes: Math.max(0, aguardando.length - vinculadas) };
}
