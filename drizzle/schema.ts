import {
  bigint,
  boolean,
  decimal,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  serial,
  text,
  timestamp,
  unique,
  varchar,
} from "drizzle-orm/pg-core";

// ─── ENUMS ──────────────────────────────────────────────────────────────────────
export const roleEnum = pgEnum("role", ["user", "admin"]);
export const perfilAcessoEnum = pgEnum("perfil_acesso", ["admin", "auxiliar", "freelance", "domestica"]);
export const tipoSalarioEnum = pgEnum("tipo_salario", ["mensal", "semanal", "diario", "hora"]);
export const tipoMovimentacaoEnum = pgEnum("tipo_movimentacao", ["entrada", "saida", "ajuste"]);
export const plataformaEnum = pgEnum("plataforma", ["shopee", "tiktok", "outro", "mercado_livre"]);
export const statusPedidoEnum = pgEnum("status_pedido", [
  "em_separacao",
  "etiqueta_gerada",
  "etiqueta_impressa",
  "separado",
  "embalado",
  "despachado",
  "cancelado",
  "nao_pago",
]);
export const statusLoteEnum = pgEnum("status_lote", ["processando", "concluido", "erro"]);
export const statusRecompraEnum = pgEnum("status_recompra", ["cotar", "comprado", "aguardando_entrega", "recebido"]);
export const tipoRegistroPontoEnum = pgEnum("tipo_registro_ponto", ["entrada", "saida_almoco", "retorno_almoco", "saida"]);
export const tipoPagamentoFuncionarioEnum = pgEnum("tipo_pagamento_funcionario", ["vale", "salario", "adiantamento", "bonus"]);
export const statusPagamentoFuncionarioEnum = pgEnum("status_pagamento_funcionario", ["pendente", "pago", "cancelado"]);
export const tipoFeriasEnum = pgEnum("tipo_ferias", ["ferias", "afastamento", "falta_justificada", "falta"]);
export const statusFeriasEnum = pgEnum("status_ferias", ["solicitado", "aprovado", "rejeitado", "concluido"]);
export const statusSolicitacaoValeEnum = pgEnum("status_solicitacao_vale", ["pendente", "aprovado", "rejeitado", "pago"]);
export const statusAtestadoEnum = pgEnum("status_atestado", ["pendente", "aprovado", "rejeitado"]);
export const statusReciboEnum = pgEnum("status_recibo", ["pendente", "enviado", "assinado", "arquivado"]);
export const tipoPontoRegistroLegacyEnum = pgEnum("tipo_ponto_registro_legacy", ["entrada", "saida_almoco", "retorno_almoco", "saida_final"]);
export const tipoIntegracaoEnum = pgEnum("tipo_integracao", ["marketplace", "erp", "logistica", "pagamento", "webhook"]);
export const statusIntegracaoEnum = pgEnum("status_integracao", ["conectado", "desconectado", "erro", "pendente"]);
export const statusLogIntegracaoEnum = pgEnum("status_log_integracao", ["sucesso", "erro", "aviso"]);
export const statusContaPagarEnum = pgEnum("status_conta_pagar", ["pendente", "pago", "atrasado", "cancelado"]);
export const statusContaReceberEnum = pgEnum("status_conta_receber", ["pendente", "recebido", "atrasado", "cancelado"]);
export const statusApiKeyEnum = pgEnum("status_api_key", ["ativa", "revogada"]);

// ─── USERS ────────────────────────────────────────────────────────────────────
export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  openId: varchar("openId", { length: 64 }).unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  // Auth própria
  username: varchar("username", { length: 64 }).unique(),
  senhaHash: varchar("senhaHash", { length: 255 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  // Perfil e acesso
  role: roleEnum("role").default("user").notNull(),
  perfilAcesso: perfilAcessoEnum("perfilAcesso").default("auxiliar").notNull(),
  modulosAcesso: jsonb("modulosAcesso").$type<string[]>(),
  // Dados de RH
  salarioBase: decimal("salarioBase", { precision: 10, scale: 2 }).default("0.00"),
  tipoSalario: tipoSalarioEnum("tipoSalario").default("mensal"),
  diaVale: integer("diaVale").default(20),
  // Status
  ativo: boolean("ativo").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().$onUpdate(() => new Date()).notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

// ─── FORNECEDORES ─────────────────────────────────────────────────────────────
export const fornecedores = pgTable("fornecedores", {
  id: serial("id").primaryKey(),
  nome: varchar("nome", { length: 255 }).notNull(),
  cnpjCpf: varchar("cnpjCpf", { length: 20 }),
  contato: varchar("contato", { length: 100 }),
  whatsapp: varchar("whatsapp", { length: 20 }),
  email: varchar("email", { length: 320 }),
  prazoMedioDias: integer("prazoMedioDias").default(0),
  condicoesPagamento: text("condicoesPagamento"),
  observacoes: text("observacoes"),
  ativo: boolean("ativo").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().$onUpdate(() => new Date()).notNull(),
});

export type Fornecedor = typeof fornecedores.$inferSelect;
export type InsertFornecedor = typeof fornecedores.$inferInsert;

// ─── PRODUTOS ─────────────────────────────────────────────────────────────────
export const produtos = pgTable("produtos", {
  id: serial("id").primaryKey(),
  codigoInterno: varchar("codigoInterno", { length: 50 }).notNull().unique(),
  sku: varchar("sku", { length: 100 }),
  nome: varchar("nome", { length: 255 }).notNull(),
  descricao: text("descricao"),
  fotoUrl: text("fotoUrl"),
  fotoKey: text("fotoKey"),
  localizacaoEstoque: varchar("localizacaoEstoque", { length: 100 }),
  custoMedio: decimal("custoMedio", { precision: 10, scale: 2 }).default("0.00"),
  fornecedorId: integer("fornecedorId"),
  embalagemRecomendada: varchar("embalagemRecomendada", { length: 100 }),
  observacoesOperacionais: text("observacoesOperacionais"),
  isKit: boolean("isKit").default(false).notNull(),
  isEmbalagem: boolean("isEmbalagem").default(false).notNull(),
  isInsumo: boolean("isInsumo").default(false).notNull(),
  ativo: boolean("ativo").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().$onUpdate(() => new Date()).notNull(),
  custoProduto: decimal("custoProduto", { precision: 10, scale: 2 }).default("0.00"),
  custoInsumos: decimal("custoInsumos", { precision: 10, scale: 2 }).default("0.00"),
  custoOutros: decimal("custoOutros", { precision: 10, scale: 2 }).default("0.00"),
  precoVenda: decimal("precoVenda", { precision: 10, scale: 2 }).default("0.00"),
  // Classificação fiscal (NF-e). Se vazio, o emissor usa o NCM padrão da
  // Configuração Fiscal — mas o ideal é cadastrar o NCM correto por produto.
  ncm: varchar("ncm", { length: 10 }),
});

export type Produto = typeof produtos.$inferSelect;
export type InsertProduto = typeof produtos.$inferInsert;

// ─── KITS (componentes de um SKU kit) ─────────────────────────────────────────
export const kitComponentes = pgTable("kit_componentes", {
  id: serial("id").primaryKey(),
  kitProdutoId: integer("kitProdutoId").notNull(),
  componenteProdutoId: integer("componenteProdutoId").notNull(),
  quantidade: integer("quantidade").default(1).notNull(),
});

export type KitComponente = typeof kitComponentes.$inferSelect;
export type InsertKitComponente = typeof kitComponentes.$inferInsert;

// ─── ESTOQUE ──────────────────────────────────────────────────────────────────
export const estoque = pgTable("estoque", {
  id: serial("id").primaryKey(),
  produtoId: integer("produtoId").notNull().unique(),
  quantidadeDisponivel: integer("quantidadeDisponivel").default(0).notNull(),
  quantidadeMinima: integer("quantidadeMinima").default(0).notNull(),
  quantidadeComprometida: integer("quantidadeComprometida").default(0).notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().$onUpdate(() => new Date()).notNull(),
});

export type Estoque = typeof estoque.$inferSelect;
export type InsertEstoque = typeof estoque.$inferInsert;

// ─── MOVIMENTAÇÕES DE ESTOQUE ─────────────────────────────────────────────────
export const movimentacoesEstoque = pgTable("movimentacoes_estoque", {
  id: serial("id").primaryKey(),
  produtoId: integer("produtoId").notNull(),
  tipo: tipoMovimentacaoEnum("tipo").notNull(),
  quantidade: integer("quantidade").notNull(),
  referenciaPedido: varchar("referenciaPedido", { length: 100 }),
  usuarioId: integer("usuarioId"),
  motivo: text("motivo"),
  dataHora: timestamp("dataHora").defaultNow().notNull(),
});

export type MovimentacaoEstoque = typeof movimentacoesEstoque.$inferSelect;
export type InsertMovimentacaoEstoque = typeof movimentacoesEstoque.$inferInsert;

// ─── PEDIDOS ──────────────────────────────────────────────────────────────────
export const pedidos = pgTable("pedidos", {
  id: serial("id").primaryKey(),
  numeroPedido: varchar("numeroPedido", { length: 100 }).notNull(),
  numeroRastreio: varchar("numeroRastreio", { length: 100 }),  etiquetaUrl: text("etiquetaUrl"),  etiquetaNomeArquivo: varchar("etiquetaNomeArquivo", { length: 255 }),
  clienteNome: varchar("clienteNome", { length: 255 }),
  clienteEndereco: text("clienteEndereco"),
  plataforma: plataformaEnum("plataforma").default("shopee").notNull(),
  status: statusPedidoEnum("status").default("em_separacao").notNull(),
  loteEtiquetaId: integer("loteEtiquetaId"),
  usuarioEmbaloId: integer("usuarioEmbaloId"),
  dataEmbalo: timestamp("dataEmbalo"),
  dataDespacho: timestamp("dataDespacho"),
  skuPrincipal: varchar("skuPrincipal", { length: 200 }),
  observacoes: text("observacoes"),
  dadosExtras: jsonb("dadosExtras"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().$onUpdate(() => new Date()).notNull(),
});

export type Pedido = typeof pedidos.$inferSelect;
export type InsertPedido = typeof pedidos.$inferInsert;

// ─── ITENS DO PEDIDO ──────────────────────────────────────────────────────────
export const itensPedido = pgTable(
  "itens_pedido",
  {
    id: serial("id").primaryKey(),
    pedidoId: integer("pedidoId").notNull(),
    produtoId: integer("produtoId"),
    skuAnuncio: varchar("skuAnuncio", { length: 100 }),
    nomeProduto: varchar("nomeProduto", { length: 255 }),
    quantidade: integer("quantidade").default(1).notNull(),
    precoUnitario: decimal("precoUnitario", { precision: 10, scale: 2 }),
  },
  (t) => [unique("itens_pedido_pedido_sku_uq").on(t.pedidoId, t.skuAnuncio)]
);

export type ItemPedido = typeof itensPedido.$inferSelect;
export type InsertItemPedido = typeof itensPedido.$inferInsert;

// ─── LOTES DE ETIQUETAS ───────────────────────────────────────────────────────
export const lotesEtiquetas = pgTable("lotes_etiquetas", {
  id: serial("id").primaryKey(),
  nomeArquivoExcel: varchar("nomeArquivoExcel", { length: 255 }),
  arquivosZpl: jsonb("arquivosZpl"),
  totalPedidos: integer("totalPedidos").default(0).notNull(),
  pedidosProcessados: integer("pedidosProcessados").default(0).notNull(),
  pedidosIgnorados: integer("pedidosIgnorados").default(0).notNull(),
  pdfUrl: text("pdfUrl"),
  pdfKey: text("pdfKey"),
  logDivergencias: jsonb("logDivergencias"),
  status: statusLoteEnum("status").default("processando").notNull(),
  usuarioId: integer("usuarioId"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type LoteEtiqueta = typeof lotesEtiquetas.$inferSelect;
export type InsertLoteEtiqueta = typeof lotesEtiquetas.$inferInsert;

// ─── IMPRESSÃO DE ETIQUETAS (trava: cada etiqueta sai 1 vez; reimpressão só admin) ───
export const etiquetaImpressoes = pgTable("etiqueta_impressoes", {
  pedidoId: integer("pedidoId").primaryKey(),
  impressaEm: timestamp("impressaEm").defaultNow().notNull(),
  usuarioId: integer("usuarioId"),
  vezes: integer("vezes").default(1).notNull(),
  ultimaImpressaoEm: timestamp("ultimaImpressaoEm").defaultNow().notNull(),
  ultimoMotivo: text("ultimoMotivo"),
});

export type EtiquetaImpressao = typeof etiquetaImpressoes.$inferSelect;

export const etiquetasOrfas = pgTable("etiquetas_orfas", { id: serial("id").primaryKey(), numeroPedido: varchar("numeroPedido", { length: 100 }), numeroRastreio: varchar("numeroRastreio", { length: 100 }), clienteNome: text("clienteNome"), pdfUrl: text("pdfUrl").notNull(), pdfKey: text("pdfKey"), nomeArquivo: varchar("nomeArquivo", { length: 255 }), status: varchar("status", { length: 20 }).notNull().default("aguardando"), pedidoId: integer("pedidoId"), createdAt: timestamp("createdAt").notNull().defaultNow(), vinculadaEm: timestamp("vinculadaEm") }); export type EtiquetaOrfa = typeof etiquetasOrfas.$inferSelect; // ─── TEXTOS DA ETIQUETA TORRES POR SKU (sugestão → aprovação do admin) ───
export const skuEtiquetas = pgTable("sku_etiquetas", {
  sku: varchar("sku", { length: 100 }).primaryKey(),
  titulo: varchar("titulo", { length: 120 }).notNull(),
  dica: text("dica").notNull(),
  status: varchar("status", { length: 20 }).default("pendente").notNull(), // pendente | aprovado | rejeitado
  nomeShopee: text("nomeShopee"),
  origem: varchar("origem", { length: 30 }).default("automatica").notNull(), // automatica | ia | manual
  aprovadoPor: integer("aprovadoPor"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
});

export type SkuEtiqueta = typeof skuEtiquetas.$inferSelect;

// ─── RECOMPRAS ────────────────────────────────────────────────────────────────
export const recompras = pgTable("recompras", {
  id: serial("id").primaryKey(),
  produtoId: integer("produtoId").notNull(),
  fornecedorId: integer("fornecedorId"),
  quantidadeSugerida: integer("quantidadeSugerida").default(0).notNull(),
  quantidadePedida: integer("quantidadePedida"),
  custoUnitario: decimal("custoUnitario", { precision: 10, scale: 2 }),
  status: statusRecompraEnum("status").default("cotar").notNull(),
  previsaoRuptura: timestamp("previsaoRuptura"),
  mediaVendasDia: decimal("mediaVendasDia", { precision: 10, scale: 2 }),
  observacoes: text("observacoes"),
  usuarioId: integer("usuarioId"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().$onUpdate(() => new Date()).notNull(),
});

export type Recompra = typeof recompras.$inferSelect;
export type InsertRecompra = typeof recompras.$inferInsert;

// ─── REGISTROS DE PONTO ───────────────────────────────────────────────────────
export const registrosPonto = pgTable("registros_ponto", {
  id: serial("id").primaryKey(),
  usuarioId: integer("usuarioId").notNull(),
  tipo: tipoRegistroPontoEnum("tipo").notNull(),
  dataHora: timestamp("dataHora").defaultNow().notNull(),
  observacao: text("observacao"),
  aprovado: boolean("aprovado").default(true).notNull(),
  aprovadoPorId: integer("aprovadoPorId"),
  editadoPorAdmin: boolean("editadoPorAdmin").default(false).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type RegistroPonto = typeof registrosPonto.$inferSelect;
export type InsertRegistroPonto = typeof registrosPonto.$inferInsert;

// ─── PAGAMENTOS DE FUNCIONÁRIOS ───────────────────────────────────────────────
export const pagamentosFuncionarios = pgTable("pagamentos_funcionarios", {
  id: serial("id").primaryKey(),
  usuarioId: integer("usuarioId").notNull(),
  tipo: tipoPagamentoFuncionarioEnum("tipo").notNull(),
  periodo: varchar("periodo", { length: 50 }), // ex: "2026-05" ou "Semana 19/05 a 25/05"
  horasTrabalhadas: decimal("horasTrabalhadas", { precision: 6, scale: 2 }),
  valorBruto: decimal("valorBruto", { precision: 10, scale: 2 }).notNull(),
  descontos: decimal("descontos", { precision: 10, scale: 2 }).default("0.00"),
  totalLiquido: decimal("totalLiquido", { precision: 10, scale: 2 }).notNull(),
  dataPagamento: timestamp("dataPagamento").notNull(),
  formaPagamento: varchar("formaPagamento", { length: 50 }).default("PIX"),
  observacoes: text("observacoes"),
  status: statusPagamentoFuncionarioEnum("status").default("pendente").notNull(),
  registradoPorId: integer("registradoPorId"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().$onUpdate(() => new Date()).notNull(),
});

export type PagamentoFuncionario = typeof pagamentosFuncionarios.$inferSelect;
export type InsertPagamentoFuncionario = typeof pagamentosFuncionarios.$inferInsert;

// ─── FÉRIAS ───────────────────────────────────────────────────────────────────
export const ferias = pgTable("ferias", {
  id: serial("id").primaryKey(),
  usuarioId: integer("usuarioId").notNull(),
  dataInicio: timestamp("dataInicio").notNull(),
  dataFim: timestamp("dataFim").notNull(),
  diasTotal: integer("diasTotal").notNull(),
  tipo: tipoFeriasEnum("tipo").default("ferias").notNull(),
  status: statusFeriasEnum("status").default("solicitado").notNull(),
  observacao: text("observacao"),
  aprovadoPorId: integer("aprovadoPorId"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().$onUpdate(() => new Date()).notNull(),
});

export type Ferias = typeof ferias.$inferSelect;
export type InsertFerias = typeof ferias.$inferInsert;

// ─── SOLICITAÇÕES DE VALE (legado — mantido para compatibilidade) ──────────────
export const solicitacoesVale = pgTable("solicitacoes_vale", {
  id: serial("id").primaryKey(),
  usuarioId: integer("usuarioId").notNull(),
  valor: decimal("valor", { precision: 10, scale: 2 }).notNull(),
  motivo: text("motivo"),
  status: statusSolicitacaoValeEnum("status").default("pendente").notNull(),
  aprovadoPorId: integer("aprovadoPorId"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().$onUpdate(() => new Date()).notNull(),
});

export type SolicitacaoVale = typeof solicitacoesVale.$inferSelect;
export type InsertSolicitacaoVale = typeof solicitacoesVale.$inferInsert;

// ─── ATESTADOS ────────────────────────────────────────────────────────────────
export const atestados = pgTable("atestados", {
  id: serial("id").primaryKey(),
  usuarioId: integer("usuarioId").notNull(),
  arquivoUrl: text("arquivoUrl"),
  arquivoKey: text("arquivoKey"),
  dataInicio: timestamp("dataInicio").notNull(),
  dataFim: timestamp("dataFim"),
  diasAfastamento: integer("diasAfastamento").default(1).notNull(),
  observacoes: text("observacoes"),
  status: statusAtestadoEnum("status").default("pendente").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type Atestado = typeof atestados.$inferSelect;
export type InsertAtestado = typeof atestados.$inferInsert;

// ─── RECIBOS DE PAGAMENTO ─────────────────────────────────────────────────────
export const recibos = pgTable("recibos", {
  id: serial("id").primaryKey(),
  favorecidoNome: varchar("favorecidoNome", { length: 255 }).notNull(),
  favorecidoCpf: varchar("favorecidoCpf", { length: 20 }),
  favorecidoEndereco: text("favorecidoEndereco"),
  favorecidoTelefone: varchar("favorecidoTelefone", { length: 20 }),
  itens: jsonb("itens").notNull(),
  totalBruto: decimal("totalBruto", { precision: 10, scale: 2 }).notNull(),
  descontos: decimal("descontos", { precision: 10, scale: 2 }).default("0.00"),
  totalLiquido: decimal("totalLiquido", { precision: 10, scale: 2 }).notNull(),
  dataPagamento: timestamp("dataPagamento").notNull(),
  periodoReferencia: varchar("periodoReferencia", { length: 100 }),
  formaPagamento: varchar("formaPagamento", { length: 50 }).default("PIX"),
  observacoes: text("observacoes"),
  pdfUrl: text("pdfUrl"),
  pdfKey: text("pdfKey"),
  assinadoUrl: text("assinadoUrl"),
  assinadoKey: text("assinadoKey"),
  status: statusReciboEnum("status").default("pendente").notNull(),
  usuarioId: integer("usuarioId").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().$onUpdate(() => new Date()).notNull(),
});

export type Recibo = typeof recibos.$inferSelect;
export type InsertRecibo = typeof recibos.$inferInsert;

// ─── PONTO REGISTROS (legado — mantido para compatibilidade) ──────────────────
export const pontoRegistros = pgTable("ponto_registros", {
  id: serial("id").primaryKey(),
  usuarioId: integer("usuarioId").notNull(),
  tipo: tipoPontoRegistroLegacyEnum("tipo").notNull(),
  dataHora: timestamp("dataHora").defaultNow().notNull(),
  observacao: text("observacao"),
  aprovado: boolean("aprovado").default(false).notNull(),
  aprovadoPorId: integer("aprovadoPorId"),
});

export type PontoRegistro = typeof pontoRegistros.$inferSelect;
export type InsertPontoRegistro = typeof pontoRegistros.$inferInsert;

// ─── INTEGRAÇÕES (Marketplaces, ERPs, Logística, Webhooks) ───────────────────
export const integracoes = pgTable("integracoes", {
  id: serial("id").primaryKey(),
  nome: varchar("nome", { length: 150 }).notNull(),
  tipo: tipoIntegracaoEnum("tipo").default("marketplace").notNull(),
  provedor: varchar("provedor", { length: 100 }).notNull(), // shopee, tiktok_shop, mercado_livre, bling, tiny, correios, custom...
  status: statusIntegracaoEnum("status").default("pendente").notNull(),
  chaveApi: varchar("chaveApi", { length: 255 }),
  chaveSecreta: varchar("chaveSecreta", { length: 255 }),
  shopId: varchar("shopId", { length: 100 }),
  webhookUrl: text("webhookUrl"),
  sincronizacaoAutomatica: boolean("sincronizacaoAutomatica").default(true).notNull(),
  intervaloSincMinutos: integer("intervaloSincMinutos").default(30),
  ultimaSincronizacao: timestamp("ultimaSincronizacao"),
  ativo: boolean("ativo").default(true).notNull(),
  observacoes: text("observacoes"),
  criadoPorId: integer("criadoPorId"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().$onUpdate(() => new Date()).notNull(),
});

export type Integracao = typeof integracoes.$inferSelect;
export type InsertIntegracao = typeof integracoes.$inferInsert;

// ─── LOGS DE INTEGRAÇÃO ───────────────────────────────────────────────────────
export const logsIntegracao = pgTable("logs_integracao", {
  id: serial("id").primaryKey(),
  integracaoId: integer("integracaoId").notNull(),
  evento: varchar("evento", { length: 150 }).notNull(),
  status: statusLogIntegracaoEnum("status").default("sucesso").notNull(),
  mensagem: text("mensagem"),
  registrosProcessados: integer("registrosProcessados").default(0),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type LogIntegracao = typeof logsIntegracao.$inferSelect;
export type InsertLogIntegracao = typeof logsIntegracao.$inferInsert;

// ─── SHOPEE: LOJAS CONECTADAS (Open Platform OAuth) ──────────────────────────
export const ambienteShopeeEnum = pgEnum("ambiente_shopee", ["sandbox", "producao"]);

export const shopeeLojas = pgTable("shopee_lojas", {
  id: serial("id").primaryKey(),
  integracaoId: integer("integracaoId").notNull(),
  shopId: varchar("shopId", { length: 50 }).notNull().unique(),
  nomeLoja: varchar("nomeLoja", { length: 255 }),
  regiao: varchar("regiao", { length: 10 }),
  ambiente: ambienteShopeeEnum("ambiente").default("sandbox").notNull(),
  accessToken: text("accessToken").notNull(),
  refreshToken: text("refreshToken").notNull(),
  tokenExpiraEm: timestamp("tokenExpiraEm").notNull(),
  autorizacaoExpiraEm: timestamp("autorizacaoExpiraEm"),
  ativo: boolean("ativo").default(true).notNull(),
  ultimaSincProdutos: timestamp("ultimaSincProdutos"),
  ultimaSincPedidos: timestamp("ultimaSincPedidos"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().$onUpdate(() => new Date()).notNull(),
});

export type ShopeeLoja = typeof shopeeLojas.$inferSelect;
export type InsertShopeeLoja = typeof shopeeLojas.$inferInsert;

// ─── FINANCEIRO: CONTAS A PAGAR ───────────────────────────────────────────────
export const contasPagar = pgTable("contas_pagar", {
  id: serial("id").primaryKey(),
  descricao: varchar("descricao", { length: 255 }).notNull(),
  categoria: varchar("categoria", { length: 100 }).default("Geral").notNull(),
  fornecedorId: integer("fornecedorId"),
  valor: decimal("valor", { precision: 10, scale: 2 }).notNull(),
  dataVencimento: timestamp("dataVencimento").notNull(),
  dataPagamento: timestamp("dataPagamento"),
  status: statusContaPagarEnum("status").default("pendente").notNull(),
  formaPagamento: varchar("formaPagamento", { length: 50 }),
  recorrente: boolean("recorrente").default(false).notNull(),
  observacoes: text("observacoes"),
  criadoPorId: integer("criadoPorId"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().$onUpdate(() => new Date()).notNull(),
});

export type ContaPagar = typeof contasPagar.$inferSelect;
export type InsertContaPagar = typeof contasPagar.$inferInsert;

// ─── FINANCEIRO: CONTAS A RECEBER ─────────────────────────────────────────────
export const contasReceber = pgTable("contas_receber", {
  id: serial("id").primaryKey(),
  descricao: varchar("descricao", { length: 255 }).notNull(),
  categoria: varchar("categoria", { length: 100 }).default("Vendas").notNull(),
  clienteNome: varchar("clienteNome", { length: 255 }),
  pedidoId: integer("pedidoId"),
  valor: decimal("valor", { precision: 10, scale: 2 }).notNull(),
  dataVencimento: timestamp("dataVencimento").notNull(),
  dataRecebimento: timestamp("dataRecebimento"),
  status: statusContaReceberEnum("status").default("pendente").notNull(),
  formaRecebimento: varchar("formaRecebimento", { length: 50 }),
  observacoes: text("observacoes"),
  criadoPorId: integer("criadoPorId"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().$onUpdate(() => new Date()).notNull(),
});

export type ContaReceber = typeof contasReceber.$inferSelect;
export type InsertContaReceber = typeof contasReceber.$inferInsert;

// ─── API: CHAVES DE ACESSO ─────────────────────────────────────────────────────
export const apiKeys = pgTable("api_keys", {
  id: serial("id").primaryKey(),
  nome: varchar("nome", { length: 150 }).notNull(),
  chavePrefix: varchar("chavePrefix", { length: 20 }).notNull(),
  chaveHash: varchar("chaveHash", { length: 255 }).notNull(),
  permissoes: jsonb("permissoes").$type<string[]>(),
  status: statusApiKeyEnum("status").default("ativa").notNull(),
  ultimoUsoEm: timestamp("ultimoUsoEm"),
  expiraEm: timestamp("expiraEm"),
  criadoPorId: integer("criadoPorId"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().$onUpdate(() => new Date()).notNull(),
});

export type ApiKey = typeof apiKeys.$inferSelect;
export type InsertApiKey = typeof apiKeys.$inferInsert;

// ─── API: LOG DE REQUISIÇÕES ───────────────────────────────────────────────────
export const apiLogs = pgTable("api_logs", {
  id: serial("id").primaryKey(),
  apiKeyId: integer("apiKeyId"),
  endpoint: varchar("endpoint", { length: 255 }).notNull(),
  metodo: varchar("metodo", { length: 10 }).default("GET").notNull(),
  statusCode: integer("statusCode").default(200).notNull(),
  tempoRespostaMs: integer("tempoRespostaMs").default(0).notNull(),
  ip: varchar("ip", { length: 45 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type ApiLog = typeof apiLogs.$inferSelect;
export type InsertApiLog = typeof apiLogs.$inferInsert;

// ─── NOTAS FISCAIS (NF-e via Focus NFe) ───────────────────────────────────────
export const ambienteFiscalEnum = pgEnum("ambiente_fiscal", ["homologacao", "producao"]);
export const statusNotaFiscalEnum = pgEnum("status_nota_fiscal", [
  "processando",
  "autorizada",
  "erro",
  "cancelada",
]);

// Dados do emitente + credenciais da Focus NFe. Uma única linha (empresa
// única do Torres Concept). O certificado digital A1 fica armazenado no
// painel da própria Focus NFe (não guardamos o arquivo aqui).
export const configuracaoFiscal = pgTable("configuracao_fiscal", {
  id: serial("id").primaryKey(),
  cnpj: varchar("cnpj", { length: 20 }),
  razaoSocial: varchar("razaoSocial", { length: 255 }),
  nomeFantasia: varchar("nomeFantasia", { length: 255 }),
  inscricaoEstadual: varchar("inscricaoEstadual", { length: 20 }),
  // 1 Simples Nacional | 2 Simples Nacional (excesso sublimite) | 3 Regime Normal | 4 Simples Nacional - MEI
  regimeTributario: integer("regimeTributario").default(1).notNull(),
  logradouro: varchar("logradouro", { length: 255 }),
  numero: varchar("numero", { length: 20 }),
  complemento: varchar("complemento", { length: 100 }),
  bairro: varchar("bairro", { length: 100 }),
  municipio: varchar("municipio", { length: 100 }),
  uf: varchar("uf", { length: 2 }),
  cep: varchar("cep", { length: 10 }),
  telefone: varchar("telefone", { length: 20 }),
  email: varchar("email", { length: 320 }),
  // Token de autenticação (Basic Auth, gerado no painel da Focus NFe) por ambiente.
  focusTokenHomologacao: text("focusTokenHomologacao"),
  focusTokenProducao: text("focusTokenProducao"),
  ambienteAtivo: ambienteFiscalEnum("ambienteAtivo").default("homologacao").notNull(),
  // Padrões usados na emissão — podem ser sobrescritos por produto (ncm) ou por nota.
  cfopInterno: varchar("cfopInterno", { length: 10 }).default("5102").notNull(),
  cfopInterestadual: varchar("cfopInterestadual", { length: 10 }).default("6102").notNull(),
  csosnPadrao: varchar("csosnPadrao", { length: 10 }).default("102").notNull(),
  ncmPadrao: varchar("ncmPadrao", { length: 10 }),
  naturezaOperacaoPadrao: varchar("naturezaOperacaoPadrao", { length: 150 }).default("Venda de mercadoria").notNull(),
  serieNfe: varchar("serieNfe", { length: 10 }).default("1").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().$onUpdate(() => new Date()).notNull(),
});

export type ConfiguracaoFiscal = typeof configuracaoFiscal.$inferSelect;
export type InsertConfiguracaoFiscal = typeof configuracaoFiscal.$inferInsert;

export const notasFiscais = pgTable("notas_fiscais", {
  id: serial("id").primaryKey(),
  pedidoId: integer("pedidoId").notNull(),
  ref: varchar("ref", { length: 80 }).notNull().unique(),
  ambiente: ambienteFiscalEnum("ambiente").notNull(),
  status: statusNotaFiscalEnum("status").default("processando").notNull(),
  numero: varchar("numero", { length: 20 }),
  serie: varchar("serie", { length: 10 }),
  chaveAcesso: varchar("chaveAcesso", { length: 60 }),
  protocoloAutorizacao: varchar("protocoloAutorizacao", { length: 60 }),
  cpfCnpjDestinatario: varchar("cpfCnpjDestinatario", { length: 20 }),
  nomeDestinatario: varchar("nomeDestinatario", { length: 255 }),
  valorProdutos: decimal("valorProdutos", { precision: 10, scale: 2 }).notNull(),
  valorFrete: decimal("valorFrete", { precision: 10, scale: 2 }).default("0.00").notNull(),
  valorDesconto: decimal("valorDesconto", { precision: 10, scale: 2 }).default("0.00").notNull(),
  valorTotal: decimal("valorTotal", { precision: 10, scale: 2 }).notNull(),
  xmlUrl: text("xmlUrl"),
  pdfUrl: text("pdfUrl"),
  mensagemErro: text("mensagemErro"),
  justificativaCancelamento: text("justificativaCancelamento"),
  dataEmissao: timestamp("dataEmissao").defaultNow().notNull(),
  dataAutorizacao: timestamp("dataAutorizacao"),
  dataCancelamento: timestamp("dataCancelamento"),
  criadoPorId: integer("criadoPorId"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().$onUpdate(() => new Date()).notNull(),
});

export type NotaFiscal = typeof notasFiscais.$inferSelect;
export type InsertNotaFiscal = typeof notasFiscais.$inferInsert;

// ─── AVALIAÇÕES SHOPEE (reputação) ─────────────────────────────────────────────
export const statusRespostaAvaliacaoEnum = pgEnum("status_resposta_avaliacao", [
  "sem_resposta", // ainda não gerou sugestão (ou não precisa, se não houver template)
  "pendente", // sugestão gerada, aguardando revisão do admin
  "enviada", // resposta publicada na Shopee
  "dispensada", // admin decidiu não responder
]);

export const avaliacoesShopee = pgTable("avaliacoes_shopee", {
  id: serial("id").primaryKey(),
  shopId: varchar("shopId", { length: 50 }).notNull(),
  commentId: varchar("commentId", { length: 100 }).notNull().unique(),
  orderSn: varchar("orderSn", { length: 100 }),
  itemId: varchar("itemId", { length: 50 }),
  nomeProduto: varchar("nomeProduto", { length: 255 }),
  compradorUsername: varchar("compradorUsername", { length: 100 }),
  nota: integer("nota").notNull(),
  comentario: text("comentario"),
  // Mídia que o comprador anexou à avaliação (get_comment → media):
  // URLs públicas do CDN da Shopee, exibidas direto na tela de Reputação.
  imagens: jsonb("imagens").$type<string[]>(),
  videos: jsonb("videos").$type<string[]>(),
  respostaSugerida: text("respostaSugerida"),
  respostaStatus: statusRespostaAvaliacaoEnum("respostaStatus").default("sem_resposta").notNull(),
  respostaLoja: text("respostaLoja"),
  respostaEnviadaEm: timestamp("respostaEnviadaEm"),
  respostaEnviadaPorId: integer("respostaEnviadaPorId"),
  dataAvaliacao: timestamp("dataAvaliacao"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type AvaliacaoShopee = typeof avaliacoesShopee.$inferSelect;
export type InsertAvaliacaoShopee = typeof avaliacoesShopee.$inferInsert;

// ─── MODELOS DE RESPOSTA AUTOMÁTICA (configuração única) ───────────────────────
export const configuracaoRespostasAvaliacao = pgTable("configuracao_respostas_avaliacao", {
  id: serial("id").primaryKey(),
  ativo: boolean("ativo").default(true).notNull(),
  // Placeholders suportados: {cliente} e {produto}
  templatePositivo: text("templatePositivo").default(
    "Olá {cliente}! Muito obrigado pela sua avaliação e por escolher a Torres Concept 💛 Ficamos muito felizes que tenha gostado do(a) {produto}. Esperamos vê-lo(a) novamente em breve!"
  ),
  templateNeutro: text("templateNeutro").default(
    "Olá {cliente}, obrigado pelo seu feedback sobre o(a) {produto}! Se tiver qualquer dúvida ou sugestão, estamos à disposição para ajudar."
  ),
  templateNegativo: text("templateNegativo").default(
    "Olá {cliente}, sentimos muito que sua experiência com o(a) {produto} não tenha sido a melhor. Queremos resolver isso — por favor, entre em contato conosco pelo chat da Shopee para que possamos ajudar."
  ),
  updatedAt: timestamp("updatedAt").defaultNow().$onUpdate(() => new Date()).notNull(),
});

export type ConfiguracaoRespostasAvaliacao = typeof configuracaoRespostasAvaliacao.$inferSelect;
export type InsertConfiguracaoRespostasAvaliacao = typeof configuracaoRespostasAvaliacao.$inferInsert;

// ─── CHAT INTERNO (canal único, dono + expedição) ──────────────────────────────
export const mensagensChat = pgTable("mensagens_chat", {
  id: serial("id").primaryKey(),
  usuarioId: integer("usuarioId").notNull(),
  mensagem: text("mensagem"), tipo: varchar("tipo", { length: 20 }).notNull().default("texto"), audioUrl: text("audioUrl"), duracaoSegundos: integer("duracaoSegundos"), destinoUserId: integer("destinoUserId"), origem: varchar("origem", { length: 20 }).notNull().default("sistema"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type MensagemChat = typeof mensagensChat.$inferSelect;
export type InsertMensagemChat = typeof mensagensChat.$inferInsert;

// ─── CHAT COM COMPRADORES (Shopee sellerchat) ──────────────────────────────────
export const statusAtendimentoEnum = pgEnum("status_atendimento", [
  "aguardando_bot",
  "respondida_bot",
  "aguardando_humano",
  "respondida_humano",
]);

export const remetenteMensagemChatEnum = pgEnum("remetente_mensagem_chat", ["comprador", "loja", "bot"]);

export const conversasShopee = pgTable("conversas_shopee", {
  id: serial("id").primaryKey(),
  shopId: varchar("shopId", { length: 50 }).notNull(),
  conversationId: varchar("conversationId", { length: 100 }).notNull().unique(),
  compradorUserId: varchar("compradorUserId", { length: 50 }),
  compradorUsername: varchar("compradorUsername", { length: 100 }),
  pedidoId: integer("pedidoId"),
  ultimaMensagem: text("ultimaMensagem"),
  ultimaMensagemEm: timestamp("ultimaMensagemEm"), /* Marcador da sonda incremental (patch v3): latest_message_id da lista de conversas no momento do ultimo processamento desta conversa. */ ultimaMensagemIdSincronizada: varchar("ultimaMensagemIdSincronizada", { length: 100 }),
  naoLidas: integer("naoLidas").default(0).notNull(),
  statusAtendimento: statusAtendimentoEnum("statusAtendimento").default("aguardando_humano").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().$onUpdate(() => new Date()).notNull(),
});

export type ConversaShopee = typeof conversasShopee.$inferSelect;
export type InsertConversaShopee = typeof conversasShopee.$inferInsert;

export const mensagensShopeeChat = pgTable("mensagens_shopee_chat", {
  id: serial("id").primaryKey(),
  conversationId: varchar("conversationId", { length: 100 }).notNull(),
  messageId: varchar("messageId", { length: 100 }).notNull().unique(),
  remetente: remetenteMensagemChatEnum("remetente").notNull(),
  conteudo: text("conteudo"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type MensagemShopeeChat = typeof mensagensShopeeChat.$inferSelect;
export type InsertMensagemShopeeChat = typeof mensagensShopeeChat.$inferInsert;

// ─── CATÁLOGO SHOPEE (anúncios + variações) ───────────────────────────────────
// 1 linha por anúncio (item_id) e 1 linha por variação (model_id). Anúncio sem
// variação tem 1 linha em anuncio_variacoes com o model_id padrão da Shopee.
// anuncio_variacoes.produtoId liga o SKU vendável ao produto físico
// (custo/estoque/kit). Ver add-catalogo-shopee.sql.
export const anunciosShopee = pgTable("anuncios_shopee", {
  id: serial("id").primaryKey(),
  itemId: bigint("itemId", { mode: "number" }).notNull().unique(),
  plataforma: plataformaEnum("plataforma").default("shopee").notNull(),
  nome: text("nome").notNull(),
  skuPai: varchar("skuPai", { length: 100 }),
  status: integer("status"),
  statusTexto: varchar("statusTexto", { length: 30 }),
  capaImagemId: varchar("capaImagemId", { length: 120 }),
  capaUrl: text("capaUrl"),
  precoMin: decimal("precoMin", { precision: 10, scale: 2 }),
  precoMax: decimal("precoMax", { precision: 10, scale: 2 }),
  precoVendaMin: decimal("precoVendaMin", { precision: 10, scale: 2 }),
  precoVendaMax: decimal("precoVendaMax", { precision: 10, scale: 2 }),
  temDesconto: boolean("temDesconto").default(false).notNull(),
  descontoMaxPct: integer("descontoMaxPct"),
  estoqueTotal: integer("estoqueTotal").default(0).notNull(),
  vendidos: integer("vendidos").default(0).notNull(),
  visualizacoes: integer("visualizacoes").default(0).notNull(),
  curtidas: integer("curtidas").default(0).notNull(),
  temVariacoes: boolean("temVariacoes").default(false).notNull(),
  categoriaPath: jsonb("categoriaPath"),
  criadoShopeeEm: timestamp("criadoShopeeEm"),
  atualizadoShopeeEm: timestamp("atualizadoShopeeEm"),
  dadosBrutos: jsonb("dadosBrutos"),
  sincronizadoEm: timestamp("sincronizadoEm").defaultNow().notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().$onUpdate(() => new Date()).notNull(),
});

export type AnuncioShopee = typeof anunciosShopee.$inferSelect;
export type InsertAnuncioShopee = typeof anunciosShopee.$inferInsert;

export const anuncioVariacoes = pgTable(
  "anuncio_variacoes",
  {
    id: serial("id").primaryKey(),
    anuncioId: integer("anuncioId").notNull().references(() => anunciosShopee.id, { onDelete: "cascade" }),
    itemId: bigint("itemId", { mode: "number" }).notNull(),
    modelId: bigint("modelId", { mode: "number" }).default(0).notNull(),
    nome: varchar("nome", { length: 255 }),
    sku: varchar("sku", { length: 100 }),
    tierIndex: jsonb("tierIndex"),
    imagemId: varchar("imagemId", { length: 120 }),
    imagemUrl: text("imagemUrl"),
    precoOriginal: decimal("precoOriginal", { precision: 10, scale: 2 }),
    precoPromocional: decimal("precoPromocional", { precision: 10, scale: 2 }), /* Preço de lista Shopee por variação (de-para de preço do write-back): semeado do precoOriginal na criação e NUNCA sobrescrito pela sync — é o campo-fonte editável no ERP. Ver add-preco-lista-shopee.sql. */ precoListaShopee: decimal("precoListaShopee", { precision: 10, scale: 2 }),
    estoqueDisponivel: integer("estoqueDisponivel").default(0).notNull(),
    estoqueVendedor: integer("estoqueVendedor").default(0).notNull(),
    vendidos: integer("vendidos").default(0).notNull(),
    isDefault: boolean("isDefault").default(false).notNull(),
    
    produtoId: integer("produtoId"),
    ativo: boolean("ativo").default(true).notNull(),
    sincronizadoEm: timestamp("sincronizadoEm").defaultNow().notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().$onUpdate(() => new Date()).notNull(),
  },
  (t) => [unique("anuncio_variacoes_item_model_uq").on(t.itemId, t.modelId)],
);

export type AnuncioVariacao = typeof anuncioVariacoes.$inferSelect;
export type InsertAnuncioVariacao = typeof anuncioVariacoes.$inferInsert;

// FASE 1 — Módulo Financeiro: detalhe financeiro por pedido Shopee (Payment/Escrow API v2).
// Uma linha por order_sn (unique), atualizada por upsert a cada re-sync. Valores monetários
// no formato da API (ex.: "59.90"); campos que a API não retornar ficam null.
export const pedidoFinanceiro = pgTable(
  "pedido_financeiro",
  {
    id: serial("id").primaryKey(),
    pedidoId: integer("pedidoId").notNull(),
    orderSn: varchar("orderSn", { length: 100 }).notNull(),
    shopId: varchar("shopId", { length: 50 }),
    statusShopee: varchar("statusShopee", { length: 30 }),
    moeda: varchar("moeda", { length: 10 }).default("BRL"),
    precoOriginal: decimal("precoOriginal", { precision: 12, scale: 2 }),
    totalPedido: decimal("totalPedido", { precision: 12, scale: 2 }),
    descontoVendedor: decimal("descontoVendedor", { precision: 12, scale: 2 }),
    descontoShopee: decimal("descontoShopee", { precision: 12, scale: 2 }),
    voucherVendedor: decimal("voucherVendedor", { precision: 12, scale: 2 }),
    voucherShopee: decimal("voucherShopee", { precision: 12, scale: 2 }),
    moedasShopee: decimal("moedasShopee", { precision: 12, scale: 2 }),
    taxaTransacaoComprador: decimal("taxaTransacaoComprador", { precision: 12, scale: 2 }),
    taxaTransacaoVendedor: decimal("taxaTransacaoVendedor", { precision: 12, scale: 2 }),
    comissao: decimal("comissao", { precision: 12, scale: 2 }),
    taxaServico: decimal("taxaServico", { precision: 12, scale: 2 }),
    comissaoAfiliado: decimal("comissaoAfiliado", { precision: 12, scale: 2 }),
    fretePagoComprador: decimal("fretePagoComprador", { precision: 12, scale: 2 }),
    freteReal: decimal("freteReal", { precision: 12, scale: 2 }),
    freteSubsidiadoShopee: decimal("freteSubsidiadoShopee", { precision: 12, scale: 2 }),
    freteSubsidiado3pl: decimal("freteSubsidiado3pl", { precision: 12, scale: 2 }),
    descontoFreteVendedor: decimal("descontoFreteVendedor", { precision: 12, scale: 2 }),
    valorEscrow: decimal("valorEscrow", { precision: 12, scale: 2 }),
    valorEscrowAposAjuste: decimal("valorEscrowAposAjuste", { precision: 12, scale: 2 }),
    valorAjuste: decimal("valorAjuste", { precision: 12, scale: 2 }),
    valorPagoComprador: decimal("valorPagoComprador", { precision: 12, scale: 2 }),
    metodoPagamento: varchar("metodoPagamento", { length: 100 }),
    dataLiberacaoEscrow: timestamp("dataLiberacaoEscrow"),
    dadosBrutos: jsonb("dadosBrutos"),
    sincronizadoEm: timestamp("sincronizadoEm").defaultNow(),
    createdAt: timestamp("createdAt").defaultNow(),
    updatedAt: timestamp("updatedAt").defaultNow().$onUpdate(() => new Date()),
  },
  (t) => [unique("pedido_financeiro_order_sn_uq").on(t.orderSn)],
);

export type InsertPedidoFinanceiro = typeof pedidoFinanceiro.$inferInsert;
export type PedidoFinanceiro = typeof pedidoFinanceiro.$inferSelect;
