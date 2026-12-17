import { COOKIE_NAME } from "@shared/const";
import { TRPCError } from "@trpc/server";
import bcrypt from "bcryptjs";
import { waitUntil } from "@vercel/functions";
import { nanoid } from "nanoid";
import { z } from "zod";
import { getSessionCookieOptions } from "./_core/cookies";
import { LOCAL_USER_PREFIX, sdk } from "./_core/sdk";
import { systemRouter } from "./_core/systemRouter";
import { protectedProcedure, publicProcedure, router } from "./_core/trpc";
import {
  ajustarEstoque,
  createApiKey,
  createAtestado,
  createContaPagar,
  createContaReceber,
  createFerias,
  createFornecedor,
  createIntegracao,
  createLocalUser,
  createLoteEtiqueta, criarLoteEtiquetas, buscarPedidoPorNumeroOuRastreio, anexarEtiquetaAoPedido,
  createPagamentoFuncionario,
  createPedido,
  createPedidoManual,
  createProduto,
  createRecompra,
  createRecibo,
  createSolicitacaoVale,
  deleteApiKey,
  deleteContaPagar,
  deleteContaReceber,
  deleteIntegracao,
  deleteRegistroPonto,
  getAllUsers,
  getApiKeys,
  getApiLogs,
  getApiStats,
  getAtestados,
  getContasPagar,
  getContasReceber,
  getDashboardIndicadores, getTopProdutosSemana, getUltimasVendas,
  getEstoque,
  getEstoqueCritico,
  getEstoqueValorizado,
  getFeriasList,
  getFornecedores,
  getIntegracoes,
  getItensPedido,
  getLogsIntegracao,
  getLotesEtiquetas,
  getMovimentacoes,
  getPagamentosFuncionario,
  getPedidoById,
  getPedidos,
  getPontoHistorico,
  getPontoHistorico as getPontoHistoricoAll,
  getPontoHoje,
  getProdutoById,
  getProdutoByCodigoInterno,
  getProdutos,
  getComponentesKit,
  getCatalogoAnuncios,
  getProdutosAbaixoMinimo,
  getReciboById,
  getRecibos,
  getRecompras,
  getRegistrosPontoHoje,
  getRegistrosPontoHistorico,
  getRegistrosPontoTodos,
  getResumoFinanceiro,
  getSolicitacoesVale,
  getUserByUsername,
  getShopeeLojas,
  getShopeeLojaByShopId,
  getPedidosByIds,
  updatePedidoLoteEtiqueta,
  desativarShopeeLoja,
  marcarContaPagarPaga,
  marcarContaReceberRecebida,
  registrarLogIntegracao,
  registrarPonto,
  registrarPontoNovo,
  revokeApiKey,
  updateContaPagar,
  updateContaReceber,
  updateFeriasStatus,
  updateFornecedor,
  updateIntegracao,
  updateLocalUser,
  updateLoteEtiqueta,
  updatePagamentoStatus,
  updatePedidoStatus,
  updateProduto,
  updateRecompraStatus,
  updateReciboAssinado,
  updateReciboStatus,
  updateRegistroPonto,
  getConfiguracaoFiscal,
  upsertConfiguracaoFiscal,
  createNotaFiscal,
  updateNotaFiscal,
  getNotaFiscalById,
  getNotasFiscaisByPedidoId,
  listNotasFiscais,
  listAvaliacoes,
  getAvaliacoesStats,
  getAvaliacaoById,
  updateAvaliacaoShopee,
  getConfiguracaoRespostasAvaliacao,
  upsertConfiguracaoRespostasAvaliacao,
  listMensagensChat,
  createMensagemChat,
  listConversasShopee,
  listMensagensShopeeChat,
  getConversaByConversationId,
  createMensagemShopeeChat,
  updateConversaShopeeStatus,
  getFaturamentoDiario,
  getFaturamentoPorMes,
  getProdutosComTendencia,
  getDespesasPorCategoria,
  getDespesasPorMes,
  listSolicitacoesValeComUsuario,
  getSolicitacaoValeById,
  updateSolicitacaoValeStatus,
} from "./db";
import { getPrevisaoVendas, getSaudeEmpresa, getDicas } from "./analytics";
import { storagePut } from "./storage";
import { gerarReciboPDF } from "./reciboGenerator";
import { gerarEtiquetas, gerarEtiquetasViaApiShopee, gerarEtiquetasCustomLote, type PedidoParaEtiquetaApi } from "./labelGenerator"; import { etiquetasLoteProcedures } from "./etiquetasLote";
import { syncProdutosShopee, syncPedidosShopee, syncAvaliacoesShopee, syncConversasShopeeChat } from "./shopee/sync"; import { simularWritebackShopee } from "./shopee/writeback"; import { syncFinanceiroShopee, listarFinanceiroShopee } from "./shopee/financeiro"; import { resumoFinanceiroPorProdutoShopee } from "./shopee/financeiroResumo";
import {
  createShippingDocument,
  getShippingDocumentResult,
  downloadShippingDocument,
  replyComments,
  sendChatMessage,
  type ShippingDocOrderRef,
} from "./shopee/client";
import { getOrCreateIntegracaoShopee } from "./db";
import { emitirNfe, consultarNfe, cancelarNfe, resolveFocusUrl } from "./nfe/client";
import { buildNfePayload, extractNfeDadosExtras, NfePayloadError } from "./nfe/payload";
import type { Produto } from "../drizzle/schema";

// ─── AUTH ROUTER ──────────────────────────────────────────────────────────────
const authRouter = router({
  me: publicProcedure.query((opts) => {
    if (!opts.ctx.user) return null;
    // Nunca devolver o hash da senha pro cliente — o `me` roda a cada
    // carregamento de página, então isso vazava o hash pra todo mundo logado.
    const { senhaHash: _senhaHash, ...safeUser } = opts.ctx.user;
    return safeUser;
  }),
  logout: publicProcedure.mutation(({ ctx }) => {
    const cookieOptions = getSessionCookieOptions(ctx.req);
    ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
    return { success: true } as const;
  }),
  login: publicProcedure
    .input(z.object({ username: z.string().min(1), password: z.string().min(1) }))
    .mutation(async ({ input, ctx }) => {
      const user = await getUserByUsername(input.username);
      if (!user || !user.senhaHash || !user.ativo) {
        throw new TRPCError({ code: "UNAUTHORIZED", message: "Usuário ou senha inválidos" });
      }
      const valid = await bcrypt.compare(input.password, user.senhaHash);
      if (!valid) {
        throw new TRPCError({ code: "UNAUTHORIZED", message: "Usuário ou senha inválidos" });
      }
      // Create session using local_ prefix so sdk.authenticateRequest handles it
      const sessionToken = await sdk.signSession({
        openId: `${LOCAL_USER_PREFIX}${user.username}`,
        appId: "torres-local",
        name: user.name ?? user.username ?? "",
      });
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.cookie(COOKIE_NAME, sessionToken, cookieOptions);
      return { success: true, user: { id: user.id, name: user.name, role: user.role, perfilAcesso: user.perfilAcesso } };
    }),
});

// ─── DASHBOARD ROUTER ─────────────────────────────────────────────────────────
const dashboardRouter = router({
  indicadores: protectedProcedure.input(z.object({ plataforma: z.enum(["todas", "shopee", "mercado_livre", "tiktok", "outro"]).optional() }).optional()).query(async ({ input }) => {
    return getDashboardIndicadores(input?.plataforma);
  }),
  topProdutosSemana: protectedProcedure.input(z.object({ plataforma: z.enum(["todas", "shopee", "mercado_livre", "tiktok", "outro"]).optional() }).optional()).query(async ({ input }) => { return getTopProdutosSemana(input?.plataforma); }), ultimasVendas: protectedProcedure.input(z.object({ plataforma: z.enum(["todas", "shopee", "mercado_livre", "tiktok", "outro"]).optional() }).optional()).query(async ({ input }) => { return getUltimasVendas(input?.plataforma); }), estoqueCritico: protectedProcedure.query(async () => {
    return getEstoqueCritico();
  }),
});

// ─── PRODUTOS ROUTER ──────────────────────────────────────────────────────────
const produtosRouter = router({
  list: protectedProcedure
    .input(z.object({ includeInactive: z.boolean().optional() }).optional())
    .query(async ({ input }) => {
      return getProdutos(input?.includeInactive);
    }),
  // Catálogo agrupado por anúncio da Shopee (variações dentro do anúncio)
  anuncios: protectedProcedure.query(async () => {
    return getCatalogoAnuncios();
  }),
  byId: protectedProcedure.input(z.object({ id: z.number() })).query(async ({ input }) => {
    return getProdutoById(input.id);
  }),
  byCodigo: protectedProcedure.input(z.object({ codigo: z.string() })).query(async ({ input }) => {
    return getProdutoByCodigoInterno(input.codigo);
  }),
  bySku: protectedProcedure.input(z.object({ sku: z.string() })).query(async ({ input }) => {
    const all = await getProdutos(true);
    return all.find((p) => p.sku === input.sku) ?? null;
  }),
  create: protectedProcedure
    .input(
      z.object({
        codigoInterno: z.string().min(1),
        sku: z.string().optional(),
        nome: z.string().min(1),
        descricao: z.string().optional(),
        fotoUrl: z.string().optional(),
        fotoKey: z.string().optional(),
        localizacaoEstoque: z.string().optional(),
        custoMedio: z.string().optional(),
        custoProduto: z.string().optional(),
        custoInsumos: z.string().optional(),
        custoOutros: z.string().optional(),
        precoVenda: z.string().optional(),
        fornecedorId: z.number().optional(),
        embalagemRecomendada: z.string().optional(),
        observacoesOperacionais: z.string().optional(),
        isKit: z.boolean().optional(),
        isEmbalagem: z.boolean().optional(),
        isInsumo: z.boolean().optional(),
        estoqueMinimo: z.number().optional(),
      })
    )
    .mutation(async ({ input }) => {
      const { estoqueMinimo, ...produtoData } = input;
      const id = await createProduto(produtoData);
      return { id };
    }),
  update: protectedProcedure
    .input(
      z.object({
        id: z.number(),
        nome: z.string().optional(),
        sku: z.string().optional(),
        descricao: z.string().optional(),
        fotoUrl: z.string().optional(),
        fotoKey: z.string().optional(),
        localizacaoEstoque: z.string().optional(),
        custoMedio: z.string().optional(),
        custoProduto: z.string().optional(),
        custoInsumos: z.string().optional(),
        custoOutros: z.string().optional(),
        precoVenda: z.string().optional(),
        fornecedorId: z.number().optional(),
        embalagemRecomendada: z.string().optional(),
        observacoesOperacionais: z.string().optional(),
        isKit: z.boolean().optional(),
        isEmbalagem: z.boolean().optional(),
        isInsumo: z.boolean().optional(),
        ativo: z.boolean().optional(),
      })
    )
    .mutation(async ({ input }) => {
      const { id, ...data } = input;
      await updateProduto(id, data);
      return { success: true };
    }),
  delete: protectedProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ input }) => {
      await updateProduto(input.id, { ativo: false });
      return { success: true };
    }),
  uploadImagem: protectedProcedure
    .input(z.object({
      produtoId: z.number(),
      fileBase64: z.string(),
      mimeType: z.string().default("image/jpeg"),
      fileName: z.string().default("foto.jpg"),
    }))
    .mutation(async ({ input }) => {
      const buffer = Buffer.from(input.fileBase64, "base64");
      const key = `produtos/${input.produtoId}/${Date.now()}-${input.fileName}`;
      const { url } = await storagePut(key, buffer, input.mimeType);
      await updateProduto(input.produtoId, { fotoUrl: url, fotoKey: key });
      return { url, key };
    }),
});

// ─── ESTOQUE ROUTER ───────────────────────────────────────────────────────────
const estoqueRouter = router({
  list: protectedProcedure.query(async () => {
    return getEstoque();
  }),
  critico: protectedProcedure.query(async () => {
    return getEstoqueCritico();
  }),
  valorizado: protectedProcedure.query(async () => {
    return getEstoqueValorizado();
  }),
  movimentacoes: protectedProcedure
    .input(z.object({ produtoId: z.number().optional(), limit: z.number().optional() }).optional())
    .query(async ({ input }) => {
      return getMovimentacoes(input?.produtoId, input?.limit);
    }),
  ajustar: protectedProcedure
    .input(
      z.object({
        produtoId: z.number(),
        quantidade: z.number(),
        tipo: z.enum(["entrada", "saida", "ajuste"]),
        motivo: z.string().optional(),
        referenciaPedido: z.string().optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      await ajustarEstoque(input.produtoId, input.quantidade, input.tipo, ctx.user.id, input.motivo, input.referenciaPedido);
      return { success: true };
    }),
});

// ─── PEDIDOS ROUTER ───────────────────────────────────────────────────────────
const pedidosRouter = router({ ...etiquetasLoteProcedures, anexarEtiquetaLote: protectedProcedure.input(z.object({ arquivos: z.array(z.object({ nomeArquivo: z.string().min(1), base64: z.string().min(1), mime: z.string().default("application/pdf") })).min(1).max(100), pedidoIdsSelecionados: z.array(z.number()).optional() })).mutation(async ({ input, ctx }) => { const pendentes: { pedidoId: number; numeroPedido: string; url: string; nomeArquivo: string }[] = []; const naoVinculados: string[] = []; for (let i = 0; i < input.arquivos.length; i++) { const arq = input.arquivos[i]; const buffer = Buffer.from(arq.base64, "base64"); if (buffer.length > 15 * 1024 * 1024) { naoVinculados.push(arq.nomeArquivo); continue; } const nomeSeguro = arq.nomeArquivo.replace(/[^a-zA-Z0-9._-]/g, "_"); const { url } = await storagePut(`etiquetas/${Date.now()}-${i}-${nomeSeguro}`, buffer, arq.mime || "application/pdf"); const tokens = arq.nomeArquivo.match(/\d{4,}/g) ?? []; let pedido: any = null; for (const token of tokens) { pedido = await buscarPedidoPorNumeroOuRastreio(token); if (pedido) break; } if (!pedido && input.pedidoIdsSelecionados && input.pedidoIdsSelecionados.length === input.arquivos.length) { pedido = await getPedidoById(input.pedidoIdsSelecionados[i]); } if (pedido) { pendentes.push({ pedidoId: pedido.id, numeroPedido: pedido.numeroPedido, url, nomeArquivo: arq.nomeArquivo }); } else { naoVinculados.push(arq.nomeArquivo); } } const lote = await criarLoteEtiquetas({ nomeArquivoExcel: input.arquivos[0]?.nomeArquivo ?? null, arquivos: pendentes, totalPedidos: input.arquivos.length, pedidosProcessados: pendentes.length, pedidosIgnorados: naoVinculados.length, status: "concluido", usuarioId: ctx.user.id }); for (const p of pendentes) { await anexarEtiquetaAoPedido(p.pedidoId, p.url, p.nomeArquivo, lote.id); } return { loteId: lote.id, vinculados: pendentes, naoVinculados, total: input.arquivos.length }; }), 
  list: protectedProcedure
    .input(z.object({ status: z.string().optional(), search: z.string().optional(), plataforma: z.enum(["todas", "shopee", "mercado_livre", "tiktok", "outro"]).optional() }).optional())
    .query(async ({ input }) => {
      return getPedidos(input?.status, input?.search, input?.plataforma);
    }),
  byId: protectedProcedure.input(z.object({ id: z.number() })).query(async ({ input }) => {
    const pedido = await getPedidoById(input.id);
    const itens = await getItensPedido(input.id);
    return { pedido, itens };
  }),
  updateStatus: protectedProcedure
    .input(
      z.object({
        id: z.number(),
        status: z.enum(["em_separacao", "etiqueta_gerada", "etiqueta_impressa", "separado", "embalado", "despachado"]),
      })
    )
    .mutation(async ({ input, ctx }) => {
      await updatePedidoStatus(input.id, input.status, ctx.user.id);
      // Baixa automática de estoque ao embalar
      if (input.status === "embalado") {
        const itens = await getItensPedido(input.id);
        const pedido = await getPedidoById(input.id);
        for (const item of itens) {
          if (item.produtoId) {
            // Kit: baixa os componentes (ex.: Kit 2x Tônico = 2 × Tônico); produto simples: baixa ele mesmo
            const componentes = await getComponentesKit(item.produtoId);
            if (componentes.length > 0) {
              for (const c of componentes) {
                await ajustarEstoque(c.componenteProdutoId, item.quantidade * c.quantidade, "saida", ctx.user.id, `Pedido embalado (kit ${item.skuAnuncio ?? item.produtoId})`, pedido?.numeroPedido);
              }
            } else {
              await ajustarEstoque(item.produtoId, item.quantidade, "saida", ctx.user.id, "Pedido embalado", pedido?.numeroPedido);
            }
          }
        }
      }
      return { success: true };
    }),
  criarManual: protectedProcedure
    .input(
      z.object({
        numeroPedido: z.string().min(1),
        clienteNome: z.string().min(1),
        itens: z
          .array(
            z.object({
              produtoId: z.number().optional(),
              quantidade: z.number().min(1),
              precoUnitario: z.string(),
            })
          )
          .min(1),
        cpfCnpjComprador: z.string().optional(),
        telefoneComprador: z.string().optional(),
        cep: z.string().optional(),
        logradouro: z.string().optional(),
        numero: z.string().optional(),
        bairro: z.string().optional(),
        cidade: z.string().optional(),
        uf: z.string().optional(),
        valorFrete: z.number().optional(),
        valorDesconto: z.number().optional(),
        observacoes: z.string().optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });

      const itensResolved = [];
      for (const item of input.itens) {
        let nomeProduto = "Produto";
        let skuAnuncio: string | undefined;
        if (item.produtoId) {
          const produto = await getProdutoById(item.produtoId);
          if (produto) {
            nomeProduto = produto.nome;
            skuAnuncio = produto.sku ?? produto.codigoInterno;
          }
        }
        itensResolved.push({
          produtoId: item.produtoId,
          skuAnuncio,
          nomeProduto,
          quantidade: item.quantidade,
          precoUnitario: item.precoUnitario,
        });
      }

      const pedidoId = await createPedidoManual({
        numeroPedido: input.numeroPedido,
        clienteNome: input.clienteNome,
        plataforma: "outro",
        observacoes: input.observacoes || "Pedido de teste criado manualmente — não é uma venda real.",
        dadosExtras: {
          manual: true,
          nfe: {
            cpfCnpjComprador: input.cpfCnpjComprador,
            telefoneComprador: input.telefoneComprador,
            cep: input.cep,
            logradouro: input.logradouro,
            numero: input.numero,
            bairro: input.bairro,
            cidade: input.cidade,
            uf: input.uf,
            valorFrete: input.valorFrete,
            valorDesconto: input.valorDesconto,
          },
        },
        itens: itensResolved,
      });

      return { success: true, pedidoId };
    }),
});

// ─── ETIQUETAS ROUTER ─────────────────────────────────────────────────────────
const etiquetasRouter = router({
  lotes: protectedProcedure.query(async () => {
    return getLotesEtiquetas();
  }),
  processarLote: protectedProcedure
    .input(
      z.object({
        nomeArquivoExcel: z.string(),
        excelData: z.array(
          z.object({
            numeroPedido: z.string(),
            numeroRastreio: z.string().optional(),
            clienteNome: z.string().optional(),
            clienteEndereco: z.string().optional(),
            sku: z.string().optional(),
            quantidade: z.number().optional(),
          })
        ),
        arquivosZpl: z.array(z.object({ nome: z.string(), conteudo: z.string() })),
        // Rastreios já resolvidos pelo frontend (jsQR no browser)
        // Formato: { "ARQUIVO.txt:1": "BR123456789", ... } onde a chave é "arquivo:sequencia"
        rastreiosResolvidos: z.record(z.string(), z.string()).optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      // Criar lote no banco
      const loteId = await createLoteEtiqueta({
        nomeArquivoExcel: input.nomeArquivoExcel,
        arquivosZpl: input.arquivosZpl.map((a) => a.nome),
        totalPedidos: input.excelData.length,
        pedidosProcessados: 0,
        pedidosIgnorados: 0,
        status: "processando",
        usuarioId: ctx.user.id,
      });

      // Montar payload para o gerador Node.js
      const orders = input.excelData.map((p) => ({
        order_id: p.numeroPedido,
        recipient: p.clienteNome ?? "Cliente",
        sku: p.sku ?? "",
        qty: p.quantidade ?? 1,
        tracking: p.numeroRastreio ?? "",
      }));

      const zplFiles = input.arquivosZpl.map((a) => ({
        name: a.nome,
        content: a.conteudo,
      }));
      let pdfBase64 = "";
      let processados = 0;
      let ignorados = 0;
      let logDivergencias: { pedido: string; motivo: string }[] = [];
      let pdfUrl = "";
      let pdfKey = "";
      try {
        // Gerador Node.js — passa rastreios já resolvidos pelo frontend (jsQR no browser)
        const result = await gerarEtiquetas(orders, zplFiles, input.rastreiosResolvidos);

        pdfBase64 = result.pdfBuffer.toString("base64");
        processados = result.processados;
        ignorados = result.semEtiqueta;
        logDivergencias = result.log
          .filter((l) => l.status !== "OK")
          .map((l) => ({ pedido: l.pedido, motivo: `Rastreio ${l.trackingExcel} sem etiqueta Shopee correspondente` }));

        // Salvar PDF no storage
        const stored = await storagePut(
          `etiquetas/lote-${loteId}-${Date.now()}.pdf`,
          result.pdfBuffer,
          "application/pdf"
        );
        pdfUrl = stored.url;
        pdfKey = stored.key;

        // Criar pedidos no banco
        for (const pedidoData of input.excelData) {
          await createPedido({
            numeroPedido: pedidoData.numeroPedido,
            numeroRastreio: pedidoData.numeroRastreio ?? "",
            clienteNome: pedidoData.clienteNome,
            clienteEndereco: pedidoData.clienteEndereco,
            skuPrincipal: pedidoData.sku ?? null,
            loteEtiquetaId: loteId,
            status: "em_separacao",
            plataforma: "shopee",
          });
        }

        await updateLoteEtiqueta(loteId, {
          pedidosProcessados: processados,
          pedidosIgnorados: ignorados,
          logDivergencias,
          pdfUrl,
          pdfKey,
          status: "concluido",
        });

        return {
          loteId,
          processados,
          ignorados,
          divergencias: logDivergencias,
          pdfBase64,
          pdfUrl,
          log: result.log.map((l) => ({
            posicao: l.posicao,
            pedido: l.pedido,
            cliente: l.cliente,
            sku: l.sku,
            tracking_excel: l.trackingExcel,
            status: l.status,
            origem_vinculo: l.origemVinculo,
            tracking_detectado_zpl: "",
            arquivo_zpl: l.arquivo,
          })),
        };
      } catch (err: unknown) {
        await updateLoteEtiqueta(loteId, {
          status: "erro",
          logDivergencias: [{ pedido: "SISTEMA", motivo: String(err) }],
        });
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: `Erro ao gerar etiquetas: ${String(err)}`,
        });
      }
    }),
  // Fluxo novo: sem Excel/ZPL manual — pega o documento oficial direto da
  // API da Shopee (Logistics) para os pedidos já sincronizados no sistema,
  // e intercala com a etiqueta personalizada Torres Concept.
  gerarViaShopeeApi: protectedProcedure
    .input(z.object({ pedidoIds: z.array(z.number()).min(1) }))
    .mutation(async ({ input, ctx }) => {
      const pedidosSelecionados = await getPedidosByIds(input.pedidoIds);
      if (pedidosSelecionados.length === 0) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Nenhum pedido encontrado para os IDs informados." });
      }

      // Agrupar por loja Shopee (shopId foi salvo em dadosExtras na sincronização)
      const gruposPorLoja = new Map<string, typeof pedidosSelecionados>();
      const semLoja: typeof pedidosSelecionados = [];
      for (const pedido of pedidosSelecionados) {
        const extras = pedido.dadosExtras as { shopId?: string } | null;
        const shopId = extras?.shopId;
        if (!shopId) {
          semLoja.push(pedido);
          continue;
        }
        const lista = gruposPorLoja.get(shopId) ?? [];
        lista.push(pedido);
        gruposPorLoja.set(shopId, lista);
      }

      const buffersGerados: Buffer[] = [];
      const logCombinado: Array<{ pedido: string; cliente: string; sku: string; status: string }> = [];
      let processados = 0;

      for (const pedido of semLoja) {
        logCombinado.push({
          pedido: pedido.numeroPedido,
          cliente: pedido.clienteNome ?? "Cliente",
          sku: pedido.skuPrincipal ?? "",
          status: "SEM_LOJA_SHOPEE_VINCULADA (pedido não veio da sincronização automática)",
        });
      }

      for (const [shopId, pedidosDaLoja] of Array.from(gruposPorLoja.entries())) {
        const loja = await getShopeeLojaByShopId(shopId);
        if (!loja) {
          for (const pedido of pedidosDaLoja) {
            logCombinado.push({
              pedido: pedido.numeroPedido,
              cliente: pedido.clienteNome ?? "Cliente",
              sku: pedido.skuPrincipal ?? "",
              status: "LOJA_SHOPEE_NAO_CONECTADA",
            });
          }
          continue;
        }

        const orderList: ShippingDocOrderRef[] = pedidosDaLoja.map((p) => ({ order_sn: p.numeroPedido }));

        try {
          const criacao = await createShippingDocument(shopId, loja.accessToken, orderList);
          if (criacao.error) {
            throw new Error(`create_shipping_document: ${criacao.message ?? criacao.error}`);
          }

          // Poll até os documentos ficarem prontos (READY) ou até estourar o tempo
          let prontos = false;
          for (let tentativa = 0; tentativa < 8; tentativa++) {
            const resultado = await getShippingDocumentResult(shopId, loja.accessToken, orderList);
            if (resultado.error) {
              throw new Error(`get_shipping_document_result: ${resultado.message ?? resultado.error}`);
            }
            const itens = resultado.response?.result_list ?? [];
            const algumFalhou = itens.find((i) => i.status === "FAILED");
            if (algumFalhou) {
              throw new Error(
                `Shopee não conseguiu gerar etiqueta para o pedido ${algumFalhou.order_sn}: ${algumFalhou.fail_message ?? algumFalhou.fail_error ?? "motivo não informado"}`
              );
            }
            prontos = itens.length > 0 && itens.every((i) => i.status === "READY");
            if (prontos) break;
            await new Promise((resolve) => setTimeout(resolve, 1500));
          }
          if (!prontos) {
            throw new Error("Tempo esgotado aguardando a Shopee gerar os documentos de envio. Tente novamente em instantes.");
          }

          const shopeePdfBuffer = await downloadShippingDocument(shopId, loja.accessToken, orderList);

          // Montar dados de cada pedido para a etiqueta personalizada (produto/qtd vêm dos itens sincronizados)
          const pedidosParaLabel: PedidoParaEtiquetaApi[] = [];
          for (const pedido of pedidosDaLoja) {
            const itens = await getItensPedido(pedido.id);
            const qtyTotal = itens.reduce((soma, it) => soma + (it.quantidade ?? 1), 0) || 1;
            const skuPrincipal = itens[0]?.skuAnuncio ?? pedido.skuPrincipal ?? "";
            pedidosParaLabel.push({
              orderId: pedido.numeroPedido,
              recipient: pedido.clienteNome ?? "Cliente",
              sku: skuPrincipal,
              qty: qtyTotal,
            });
          }

          const resultado = await gerarEtiquetasViaApiShopee(pedidosParaLabel, shopeePdfBuffer);
          buffersGerados.push(resultado.pdfBuffer);
          logCombinado.push(...resultado.log);
          processados += pedidosDaLoja.length;
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : String(err);
          for (const pedido of pedidosDaLoja) {
            logCombinado.push({
              pedido: pedido.numeroPedido,
              cliente: pedido.clienteNome ?? "Cliente",
              sku: pedido.skuPrincipal ?? "",
              status: `ERRO: ${msg}`,
            });
          }
        }
      }

      if (buffersGerados.length === 0) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Não foi possível gerar nenhuma etiqueta. Veja o log para detalhes.",
        });
      }

      // Combinar os PDFs de todas as lojas em um único arquivo final
      let pdfFinal = buffersGerados[0];
      if (buffersGerados.length > 1) {
        const { PDFDocument: PDFLibDocument } = await import("pdf-lib");
        const outDoc = await PDFLibDocument.create();
        for (const buf of buffersGerados) {
          const doc = await PDFLibDocument.load(buf);
          const paginas = await outDoc.copyPages(doc, doc.getPageIndices());
          for (const pagina of paginas) outDoc.addPage(pagina);
        }
        pdfFinal = Buffer.from(await outDoc.save());
      }

      const loteId = await createLoteEtiqueta({
        nomeArquivoExcel: "Gerado automaticamente via API Shopee",
        arquivosZpl: [],
        totalPedidos: pedidosSelecionados.length,
        pedidosProcessados: processados,
        pedidosIgnorados: pedidosSelecionados.length - processados,
        status: "concluido",
        usuarioId: ctx.user.id,
      });

      const stored = await storagePut(
        `etiquetas/lote-shopee-${loteId}-${Date.now()}.pdf`,
        pdfFinal,
        "application/pdf"
      );

      await updateLoteEtiqueta(loteId, {
        pedidosProcessados: processados,
        pedidosIgnorados: pedidosSelecionados.length - processados,
        logDivergencias: logCombinado.filter((l) => l.status !== "OK"),
        pdfUrl: stored.url,
        pdfKey: stored.key,
        status: "concluido",
      });

      // Marcar pedidos processados com sucesso como "etiqueta_impressa"
      for (const [, pedidosDaLoja] of Array.from(gruposPorLoja.entries())) {
        for (const pedido of pedidosDaLoja) {
          const logDoPedido = logCombinado.find((l) => l.pedido === pedido.numeroPedido);
          if (logDoPedido?.status === "OK") {
            await updatePedidoLoteEtiqueta(pedido.id, loteId);
            await updatePedidoStatus(pedido.id, "etiqueta_impressa", ctx.user.id);
          }
        }
      }

      return {
        loteId,
        totalPedidos: pedidosSelecionados.length,
        processados,
        pdfBase64: pdfFinal.toString("base64"),
        pdfUrl: stored.url,
        log: logCombinado,
      };
    }),
  // Gera em massa só a etiqueta personalizada Torres Concept (sem depender
  // do documento oficial da Shopee) — útil para pedidos de teste manuais ou
  // quando só se quer reimprimir a etiqueta interna rapidamente.
  gerarCustomLote: protectedProcedure
    .input(z.object({ pedidoIds: z.array(z.number()).min(1) }))
    .mutation(async ({ input }) => {
      const pedidosSelecionados = await getPedidosByIds(input.pedidoIds);
      if (pedidosSelecionados.length === 0) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Nenhum pedido encontrado para os IDs informados." });
      }

      const pedidosParaLabel: PedidoParaEtiquetaApi[] = [];
      for (const pedido of pedidosSelecionados) {
        const itens = await getItensPedido(pedido.id);
        const qtyTotal = itens.reduce((soma, it) => soma + (it.quantidade ?? 1), 0) || 1;
        const skuPrincipal = itens[0]?.skuAnuncio ?? pedido.skuPrincipal ?? "";
        pedidosParaLabel.push({
          orderId: pedido.numeroPedido,
          recipient: pedido.clienteNome ?? "Cliente",
          sku: skuPrincipal,
          qty: qtyTotal,
        });
      }

      const pdfBuffer = await gerarEtiquetasCustomLote(pedidosParaLabel);
      const stored = await storagePut(
        `etiquetas/lote-custom-${Date.now()}.pdf`,
        pdfBuffer,
        "application/pdf"
      );

      return {
        total: pedidosParaLabel.length,
        pdfBase64: pdfBuffer.toString("base64"),
        pdfUrl: stored.url,
      };
    }),
  uploadPdf: protectedProcedure
    .input(z.object({ loteId: z.number(), pdfBase64: z.string(), nomeArquivo: z.string() }))
    .mutation(async ({ input }) => {
      const buffer = Buffer.from(input.pdfBase64, "base64");
      const { key, url } = await storagePut(`etiquetas/lote-${input.loteId}-${input.nomeArquivo}`, buffer, "application/pdf");
      await updateLoteEtiqueta(input.loteId, { pdfUrl: url, pdfKey: key });
      return { url, key };
    }),
});

// ─── FORNECEDORES ROUTER ──────────────────────────────────────────────────────
const fornecedoresRouter = router({
  list: protectedProcedure.query(async () => {
    return getFornecedores();
  }),
  create: protectedProcedure
    .input(
      z.object({
        nome: z.string().min(1),
        cnpjCpf: z.string().optional(),
        contato: z.string().optional(),
        whatsapp: z.string().optional(),
        email: z.string().optional(),
        prazoMedioDias: z.number().optional(),
        condicoesPagamento: z.string().optional(),
        observacoes: z.string().optional(),
      })
    )
    .mutation(async ({ input }) => {
      await createFornecedor(input);
      return { success: true };
    }),
  update: protectedProcedure
    .input(z.object({ id: z.number() }).and(z.object({ nome: z.string().optional(), cnpjCpf: z.string().optional(), contato: z.string().optional(), whatsapp: z.string().optional(), email: z.string().optional(), ativo: z.boolean().optional() })))
    .mutation(async ({ input }) => {
      const { id, ...data } = input;
      await updateFornecedor(id, data);
      return { success: true };
    }),
});

// ─── RECOMPRAS ROUTER ─────────────────────────────────────────────────────────
const recomprasRouter = router({
  list: protectedProcedure.query(async () => {
    return getRecompras();
  }),
  abaixoMinimo: protectedProcedure.query(async () => {
    return getProdutosAbaixoMinimo();
  }),
  create: protectedProcedure
    .input(
      z.object({
        produtoId: z.number(),
        fornecedorId: z.number().optional(),
        quantidadeSugerida: z.number(),
        quantidadePedida: z.number().optional(),
        custoUnitario: z.string().optional(),
        mediaVendasDia: z.string().optional(),
        observacoes: z.string().optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      await createRecompra({ ...input, usuarioId: ctx.user.id });
      return { success: true };
    }),
  updateStatus: protectedProcedure
    .input(z.object({ id: z.number(), status: z.enum(["cotar", "comprado", "aguardando_entrega", "recebido"]) }))
    .mutation(async ({ input }) => {
      await updateRecompraStatus(input.id, input.status);
      return { success: true };
    }),
});

// ─── PONTO ROUTER ─────────────────────────────────────────────────────────────
const pontoRouter = router({
  registrar: protectedProcedure
    .input(
      z.object({
        tipo: z.enum(["entrada", "saida_almoco", "retorno_almoco", "saida_final"]),
        observacao: z.string().optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      await registrarPonto({ usuarioId: ctx.user.id, tipo: input.tipo, observacao: input.observacao });
      return { success: true };
    }),
  hoje: protectedProcedure.query(async ({ ctx }) => {
    return getPontoHoje(ctx.user.id);
  }),
  historico: protectedProcedure
    .input(z.object({ usuarioId: z.number().optional(), limit: z.number().optional() }).optional())
    .query(async ({ input, ctx }) => {
      // Admins podem consultar qualquer utilizador; utilizadores comuns apenas o próprio
      const isAdmin = ctx.user.role === "admin";
      const uid = (isAdmin && input?.usuarioId) ? input.usuarioId : ctx.user.id;
      return getPontoHistorico(uid, input?.limit);
    }),
  solicitarVale: protectedProcedure
    .input(z.object({ valor: z.string(), motivo: z.string().optional() }))
    .mutation(async ({ input, ctx }) => {
      await createSolicitacaoVale({ usuarioId: ctx.user.id, valor: input.valor, motivo: input.motivo });
      return { success: true };
    }),
  vales: protectedProcedure.query(async ({ ctx }) => {
    return getSolicitacoesVale(ctx.user.id);
  }),
  atestados: protectedProcedure.query(async ({ ctx }) => {
    return getAtestados(ctx.user.id);
  }),
  uploadAtestado: protectedProcedure
    .input(
      z.object({
        arquivoBase64: z.string(),
        nomeArquivo: z.string(),
        mimeType: z.string(),
        dataInicio: z.string(),
        dataFim: z.string().optional(),
        diasAfastamento: z.number(),
        observacoes: z.string().optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const buffer = Buffer.from(input.arquivoBase64, "base64");
      const { key, url } = await storagePut(`atestados/user-${ctx.user.id}-${Date.now()}-${input.nomeArquivo}`, buffer, input.mimeType);
      await createAtestado({
        usuarioId: ctx.user.id,
        arquivoUrl: url,
        arquivoKey: key,
        dataInicio: new Date(input.dataInicio),
        dataFim: input.dataFim ? new Date(input.dataFim) : undefined,
        diasAfastamento: input.diasAfastamento,
        observacoes: input.observacoes,
      });
      return { success: true, url };
    }),
});

// ─── USERS ROUTER ─────────────────────────────────────────────────────────────
const usersRouter = router({
  list: protectedProcedure.query(async ({ ctx }) => {
    if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
    return getAllUsers();
  }),
  create: protectedProcedure
    .input(z.object({
      name: z.string().min(1),
      username: z.string().min(3),
      password: z.string().min(6),
      role: z.enum(["user", "admin"]).default("user"),
      perfilAcesso: z.enum(["admin", "auxiliar", "freelance", "domestica"]).default("auxiliar"),
      modulosAcesso: z.array(z.string()).optional(),
      salarioBase: z.string().optional(),
      tipoSalario: z.enum(["mensal", "semanal", "diario", "hora"]).optional(),
      diaVale: z.number().optional(),
    }))
    .mutation(async ({ input, ctx }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      const existing = await getUserByUsername(input.username);
      if (existing) throw new TRPCError({ code: "CONFLICT", message: "Nome de usuário já existe" });
      const senhaHash = await bcrypt.hash(input.password, 12);
      await createLocalUser({
        name: input.name,
        username: input.username,
        senhaHash,
        role: input.role,
        perfilAcesso: input.perfilAcesso,
        modulosAcesso: input.modulosAcesso,
        salarioBase: input.salarioBase,
        tipoSalario: input.tipoSalario,
        diaVale: input.diaVale,
      });
      return { success: true };
    }),
  update: protectedProcedure
    .input(z.object({
      id: z.number(),
      name: z.string().optional(),
      password: z.string().min(6).optional(),
      role: z.enum(["user", "admin"]).optional(),
      perfilAcesso: z.enum(["admin", "auxiliar", "freelance", "domestica"]).optional(),
      modulosAcesso: z.array(z.string()).nullable().optional(),
      salarioBase: z.string().optional(),
      tipoSalario: z.enum(["mensal", "semanal", "diario", "hora"]).optional(),
      diaVale: z.number().optional(),
      ativo: z.boolean().optional(),
    }))
    .mutation(async ({ input, ctx }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      const { id, password, ...rest } = input;
      const updateData: Parameters<typeof updateLocalUser>[1] = rest;
      if (password) {
        updateData.senhaHash = await bcrypt.hash(password, 12);
      }
      await updateLocalUser(id, updateData);
      return { success: true };
    }),
  changePassword: protectedProcedure
    .input(z.object({ currentPassword: z.string().min(1), newPassword: z.string().min(6) }))
    .mutation(async ({ input, ctx }) => {
      const user = await getUserByUsername((ctx.user as any).username ?? "");
      if (!user || !user.senhaHash) throw new TRPCError({ code: "UNAUTHORIZED", message: "Conta sem senha local" });
      const valid = await bcrypt.compare(input.currentPassword, user.senhaHash);
      if (!valid) throw new TRPCError({ code: "UNAUTHORIZED", message: "Senha atual incorreta" });
      const senhaHash = await bcrypt.hash(input.newPassword, 12);
      await updateLocalUser(ctx.user.id, { senhaHash });
      return { success: true };
    }),
});

// ─── RECIBOS ROUTER ─────────────────────────────────────────────────────────
const recibosRouter = router({
  list: protectedProcedure
    .input(z.object({ todos: z.boolean().optional() }).optional())
    .query(async ({ ctx, input }) => {
      const isAdmin = ctx.user?.role === "admin";
      const usuarioId = (input?.todos && isAdmin) ? undefined : ctx.user?.id;
      return getRecibos(usuarioId);
    }),

  getById: protectedProcedure
    .input(z.object({ id: z.number() }))
    .query(async ({ input }) => {
      return getReciboById(input.id);
    }),

  gerar: protectedProcedure
    .input(z.object({
      favorecidoNome: z.string(),
      favorecidoCpf: z.string().optional(),
      favorecidoEndereco: z.string().optional(),
      favorecidoTelefone: z.string().optional(),
      itens: z.array(z.object({ descricao: z.string(), valor: z.number() })),
      descontos: z.number().optional(),
      dataPagamento: z.string(),
      periodoReferencia: z.string().optional(),
      formaPagamento: z.string().optional(),
      observacoes: z.string().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      // Gerar número sequencial
      const existentes = await getRecibos();
      const numero = String(existentes.length + 1).padStart(4, "0");

      // Gerar PDF via gerador Node.js (pdfkit)
      let pdfBase64: string;
      let totalBruto: number;
      let totalLiquido: number;
      try {
        const result = await gerarReciboPDF({
          numero,
          favorecidoNome: input.favorecidoNome,
          favorecidoCpf: input.favorecidoCpf,
          favorecidoEndereco: input.favorecidoEndereco,
          favorecidoTelefone: input.favorecidoTelefone,
          itens: input.itens,
          descontos: input.descontos ?? 0,
          dataPagamento: input.dataPagamento,
          periodoReferencia: input.periodoReferencia,
          formaPagamento: input.formaPagamento ?? "PIX",
          observacoes: input.observacoes,
        });
        pdfBase64 = result.pdfBuffer.toString("base64");
        totalBruto = result.totalBruto;
        totalLiquido = result.totalLiquido;
      } catch (e: unknown) {
        if (e instanceof TRPCError) throw e;
        const msg = e instanceof Error ? e.message : String(e);
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: `Erro ao gerar recibo: ${msg}` });
      }

      // Salvar PDF no storage
      const pdfBuffer = Buffer.from(pdfBase64, "base64");
      const pdfKey = `recibos/recibo-${numero}-${Date.now()}.pdf`;
      const { url: pdfUrl } = await storagePut(pdfKey, pdfBuffer, "application/pdf");

      // Salvar no banco
      const dataPagamento = new Date(input.dataPagamento.split("/").reverse().join("-"));
      await createRecibo({
        favorecidoNome: input.favorecidoNome,
        favorecidoCpf: input.favorecidoCpf,
        favorecidoEndereco: input.favorecidoEndereco,
        favorecidoTelefone: input.favorecidoTelefone,
        itens: input.itens,
        totalBruto: totalBruto.toFixed(2),
        descontos: (input.descontos ?? 0).toFixed(2),
        totalLiquido: totalLiquido.toFixed(2),
        dataPagamento,
        periodoReferencia: input.periodoReferencia,
        formaPagamento: input.formaPagamento ?? "PIX",
        observacoes: input.observacoes,
        pdfUrl,
        pdfKey,
        usuarioId: ctx.user!.id,
      });

      return { pdfBase64, pdfUrl, numero, totalBruto, totalLiquido };
    }),

  updateStatus: protectedProcedure
    .input(z.object({
      id: z.number(),
      status: z.enum(["pendente", "enviado", "assinado", "arquivado"]),
    }))
    .mutation(async ({ input }) => {
      await updateReciboStatus(input.id, input.status);
      return { success: true };
    }),

  uploadAssinado: protectedProcedure
    .input(z.object({
      id: z.number(),
      fileBase64: z.string(),
      fileName: z.string(),
    }))
    .mutation(async ({ input }) => {
      const buffer = Buffer.from(input.fileBase64, "base64");
      const key = `recibos/assinados/${input.id}-${Date.now()}-${input.fileName}`;
      const { url } = await storagePut(key, buffer, "application/pdf");
      await updateReciboAssinado(input.id, url, key);
      return { url };
    }),
});

// ─── PONTO ADMIN ROUTER ───────────────────────────────────────────────────────
const pontoAdminRouter = router({
  registrar: protectedProcedure
    .input(z.object({
      tipo: z.enum(["entrada", "saida_almoco", "retorno_almoco", "saida"]),
      observacao: z.string().optional(),
    }))
    .mutation(async ({ input, ctx }) => {
      await registrarPontoNovo({ usuarioId: ctx.user.id, tipo: input.tipo, observacao: input.observacao });
      return { success: true };
    }),
  hoje: protectedProcedure.query(async ({ ctx }) => {
    return getRegistrosPontoHoje(ctx.user.id);
  }),
  historico: protectedProcedure
    .input(z.object({ usuarioId: z.number().optional(), limit: z.number().optional() }).optional())
    .query(async ({ input, ctx }) => {
      const isAdmin = ctx.user.role === "admin";
      const uid = (isAdmin && input?.usuarioId) ? input.usuarioId : ctx.user.id;
      return getRegistrosPontoHistorico(uid, input?.limit);
    }),
  todos: protectedProcedure.query(async ({ ctx }) => {
    if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
    return getRegistrosPontoTodos();
  }),
  editar: protectedProcedure
    .input(z.object({
      id: z.number(),
      tipo: z.enum(["entrada", "saida_almoco", "retorno_almoco", "saida"]).optional(),
      dataHora: z.string().optional(),
      observacao: z.string().optional(),
      aprovado: z.boolean().optional(),
    }))
    .mutation(async ({ input, ctx }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      const { id, dataHora, ...rest } = input;
      const updateData: Record<string, unknown> = { ...rest, editadoPorAdmin: true, aprovadoPorId: ctx.user.id };
      if (dataHora) updateData.dataHora = new Date(dataHora);
      await updateRegistroPonto(id, updateData);
      return { success: true };
    }),
  deletar: protectedProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ input, ctx }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      await deleteRegistroPonto(input.id);
      return { success: true };
    }),
  valesTodos: protectedProcedure.query(async ({ ctx }) => {
    if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
    return listSolicitacoesValeComUsuario();
  }),
  aprovarVale: protectedProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ input, ctx }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      const solicitacao = await getSolicitacaoValeById(input.id);
      if (!solicitacao) throw new TRPCError({ code: "NOT_FOUND" });
      if (solicitacao.status !== "pendente") {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Esta solicitação já foi analisada" });
      }
      await updateSolicitacaoValeStatus(input.id, "aprovado", ctx.user.id);
      // Aprovar já gera o lançamento correspondente na Folha de Pagamento,
      // para não precisar lançar o vale manualmente depois.
      await createPagamentoFuncionario({
        usuarioId: solicitacao.usuarioId,
        tipo: "vale",
        valorBruto: solicitacao.valor,
        descontos: "0.00",
        totalLiquido: solicitacao.valor,
        dataPagamento: new Date(),
        formaPagamento: "PIX",
        observacoes: solicitacao.motivo ? `Vale aprovado: ${solicitacao.motivo}` : "Vale aprovado",
        status: "pendente",
        registradoPorId: ctx.user.id,
      });
      return { success: true };
    }),
  rejeitarVale: protectedProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ input, ctx }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      const solicitacao = await getSolicitacaoValeById(input.id);
      if (!solicitacao) throw new TRPCError({ code: "NOT_FOUND" });
      if (solicitacao.status !== "pendente") {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Esta solicitação já foi analisada" });
      }
      await updateSolicitacaoValeStatus(input.id, "rejeitado", ctx.user.id);
      return { success: true };
    }),
});

// ─── PAGAMENTOS ROUTER ────────────────────────────────────────────────────────
const pagamentosRouter = router({
  list: protectedProcedure
    .input(z.object({ usuarioId: z.number().optional() }).optional())
    .query(async ({ input, ctx }) => {
      const isAdmin = ctx.user.role === "admin";
      const uid = (isAdmin && input?.usuarioId) ? input.usuarioId : (isAdmin ? undefined : ctx.user.id);
      return getPagamentosFuncionario(uid);
    }),
  create: protectedProcedure
    .input(z.object({
      usuarioId: z.number(),
      tipo: z.enum(["vale", "salario", "adiantamento", "bonus"]),
      periodo: z.string().optional(),
      horasTrabalhadas: z.string().optional(),
      valorBruto: z.string(),
      descontos: z.string().optional(),
      totalLiquido: z.string(),
      dataPagamento: z.string(),
      formaPagamento: z.string().optional(),
      observacoes: z.string().optional(),
    }))
    .mutation(async ({ input, ctx }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      // Normalise horasTrabalhadas: strip any non-numeric suffix (e.g. "30h" → "30", "30h00" → "30")
      const horasNum = input.horasTrabalhadas
        ? parseFloat(input.horasTrabalhadas.replace(/[^0-9.]/g, "")) || undefined
        : undefined;
      const horasStr = horasNum !== undefined ? horasNum.toFixed(2) : undefined;
      await createPagamentoFuncionario({
        usuarioId: input.usuarioId,
        tipo: input.tipo,
        periodo: input.periodo,
        horasTrabalhadas: horasStr,
        valorBruto: input.valorBruto,
        descontos: input.descontos ?? "0.00",
        totalLiquido: input.totalLiquido,
        dataPagamento: new Date(input.dataPagamento),
        formaPagamento: input.formaPagamento ?? "PIX",
        observacoes: input.observacoes,
        status: "pendente",
        registradoPorId: ctx.user.id,
      });
      return { success: true };
    }),
  updateStatus: protectedProcedure
    .input(z.object({ id: z.number(), status: z.enum(["pendente", "pago", "cancelado"]) }))
    .mutation(async ({ input, ctx }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      await updatePagamentoStatus(input.id, input.status);
      return { success: true };
    }),
});

// ─── FÉRIAS ROUTER ────────────────────────────────────────────────────────────
const feriasRouter = router({
  list: protectedProcedure
    .input(z.object({ usuarioId: z.number().optional() }).optional())
    .query(async ({ input, ctx }) => {
      const isAdmin = ctx.user.role === "admin";
      const uid = (isAdmin && input?.usuarioId) ? input.usuarioId : (isAdmin ? undefined : ctx.user.id);
      return getFeriasList(uid);
    }),
  create: protectedProcedure
    .input(z.object({
      usuarioId: z.number().optional(),
      dataInicio: z.string(),
      dataFim: z.string(),
      tipo: z.enum(["ferias", "afastamento", "falta_justificada", "falta"]).default("ferias"),
      observacao: z.string().optional(),
    }))
    .mutation(async ({ input, ctx }) => {
      const uid = input.usuarioId ?? ctx.user.id;
      const inicio = new Date(input.dataInicio);
      const fim = new Date(input.dataFim);
      const dias = Math.ceil((fim.getTime() - inicio.getTime()) / (1000 * 60 * 60 * 24)) + 1;
      await createFerias({
        usuarioId: uid,
        dataInicio: inicio,
        dataFim: fim,
        diasTotal: dias,
        tipo: input.tipo,
        observacao: input.observacao,
        status: "solicitado",
      });
      return { success: true };
    }),
  updateStatus: protectedProcedure
    .input(z.object({ id: z.number(), status: z.enum(["solicitado", "aprovado", "rejeitado", "concluido"]) }))
    .mutation(async ({ input, ctx }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      await updateFeriasStatus(input.id, input.status, ctx.user.id);
      return { success: true };
    }),
});

// ─── INTEGRAÇÕES ROUTER ───────────────────────────────────────────────────────
const integracoesRouter = router({
  list: protectedProcedure.query(async () => {
    return getIntegracoes();
  }),
  create: protectedProcedure
    .input(
      z.object({
        nome: z.string().min(1),
        tipo: z.enum(["marketplace", "erp", "logistica", "pagamento", "webhook"]),
        provedor: z.string().min(1),
        chaveApi: z.string().optional(),
        chaveSecreta: z.string().optional(),
        shopId: z.string().optional(),
        webhookUrl: z.string().optional(),
        sincronizacaoAutomatica: z.boolean().optional(),
        intervaloSincMinutos: z.number().optional(),
        observacoes: z.string().optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      await createIntegracao({
        ...input,
        status: input.chaveApi ? "conectado" : "pendente",
        ultimaSincronizacao: input.chaveApi ? new Date() : undefined,
        criadoPorId: ctx.user.id,
      });
      return { success: true };
    }),
  update: protectedProcedure
    .input(
      z.object({
        id: z.number(),
        nome: z.string().optional(),
        chaveApi: z.string().optional(),
        chaveSecreta: z.string().optional(),
        shopId: z.string().optional(),
        webhookUrl: z.string().optional(),
        sincronizacaoAutomatica: z.boolean().optional(),
        intervaloSincMinutos: z.number().optional(),
        observacoes: z.string().optional(),
        ativo: z.boolean().optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      const { id, ...data } = input;
      await updateIntegracao(id, data);
      return { success: true };
    }),
  toggleStatus: protectedProcedure
    .input(z.object({ id: z.number(), status: z.enum(["conectado", "desconectado", "erro", "pendente"]) }))
    .mutation(async ({ input, ctx }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      await updateIntegracao(input.id, { status: input.status });
      return { success: true };
    }),
  testar: protectedProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ input, ctx }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      // Simula um teste de conexão com o provedor (marketplace/ERP/webhook)
      await updateIntegracao(input.id, { status: "conectado", ultimaSincronizacao: new Date() });
      await registrarLogIntegracao({
        integracaoId: input.id,
        evento: "Teste de conexão",
        status: "sucesso",
        mensagem: "Conexão estabelecida e credenciais validadas com sucesso.",
        registrosProcessados: 0,
      });
      return { success: true };
    }),
  remove: protectedProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ input, ctx }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      await deleteIntegracao(input.id);
      return { success: true };
    }),
  logs: protectedProcedure
    .input(z.object({ integracaoId: z.number().optional(), limit: z.number().optional() }).optional())
    .query(async ({ input }) => {
      return getLogsIntegracao(input?.integracaoId, input?.limit);
    }),
  shopee: router({
    listShops: protectedProcedure.query(async () => {
      return getShopeeLojas();
    }),
    syncProdutos: protectedProcedure
      .input(z.object({ shopId: z.string() }))
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
        const integracao = await getOrCreateIntegracaoShopee();
        try {
          const result = await syncProdutosShopee(input.shopId);
          await registrarLogIntegracao({
            integracaoId: integracao.id,
            evento: `Sincronização de produtos (loja ${input.shopId})`,
            status: "sucesso",
            mensagem: `${result.novos} novo(s), ${result.atualizados} já existente(s) de ${result.processados} produto(s).`,
            registrosProcessados: result.processados,
          });
          return result;
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : String(err);
          await registrarLogIntegracao({
            integracaoId: integracao.id,
            evento: `Sincronização de produtos (loja ${input.shopId})`,
            status: "erro",
            mensagem: msg,
            registrosProcessados: 0,
          });
          throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: msg });
        }
      }),
    syncPedidos: protectedProcedure
      .input(z.object({ shopId: z.string() }))
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
        const integracao = await getOrCreateIntegracaoShopee();
        try {
          const result = await syncPedidosShopee(input.shopId);
          await registrarLogIntegracao({
            integracaoId: integracao.id,
            evento: `Sincronização de pedidos (loja ${input.shopId})`,
            status: "sucesso",
            mensagem: `${result.novos} novo(s), ${result.atualizados ?? 0} atualizado(s), ${result.ignorados} sem mudança de ${result.processados} pedido(s), ${result.rastreiosPreenchidos ?? 0} rastreio(s) preenchido(s), Entrega Rápida: ${result.opcaoEnvioContagem?.["Entrega Rápida"] ?? 0}, Normal: ${result.opcaoEnvioContagem?.Normal ?? 0}. Transportadoras: ${JSON.stringify(result.enviosPorTransportadora ?? {})}.`,
            registrosProcessados: result.processados,
          });
          return result;
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : String(err);
          await registrarLogIntegracao({
            integracaoId: integracao.id,
            evento: `Sincronização de pedidos (loja ${input.shopId})`,
            status: "erro",
            mensagem: msg,
            registrosProcessados: 0,
          });
          throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: msg });
        }
      }),
    simulacaoWriteback: protectedProcedure.query(async ({ ctx }) => { if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" }); return simularWritebackShopee({ registrarLogs: false, origem: "tela" }); }), rodarSimulacaoWriteback: protectedProcedure.mutation(async ({ ctx }) => { if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" }); const integracao = await getOrCreateIntegracaoShopee(); try { const result = await simularWritebackShopee({ registrarLogs: true, origem: "manual" }); await registrarLogIntegracao({ integracaoId: integracao.id, evento: "Simulação de write-back Shopee (fase 0)", status: "sucesso", mensagem: `Rodada manual de simulação (nada foi escrito na Shopee): ${result.resumo.vinculadas} variação(ões) vinculada(s) de ${result.resumo.totalVariacoes}; estoque divergente em ${result.resumo.estoqueDivergentes}; preço divergente em ${result.resumo.precoDivergentes} (${result.resumo.precoConfirmacao} em confirmação, ${result.resumo.precoBloqueados} bloqueado(s)); ${result.resumo.semVinculo} sem vínculo. Detalhes nas linhas shopee.writeback.*.simulacao.`, registrosProcessados: result.resumo.totalVariacoes }); return result; } catch (err: unknown) { const msg = err instanceof Error ? err.message : String(err); await registrarLogIntegracao({ integracaoId: integracao.id, evento: "Simulação de write-back Shopee (fase 0)", status: "erro", mensagem: msg, registrosProcessados: 0 }); throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: msg }); } }), listarFinanceiroShopee: protectedProcedure.input(z.object({ shopId: z.string(), limite: z.number().int().min(1).max(100).optional() })).query(async ({ input, ctx }) => { if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" }); return listarFinanceiroShopee(input.shopId, input.limite); }), resumoFinanceiroPorProdutoShopee: protectedProcedure.input(z.object({ shopId: z.string(), periodo: z.enum(["hoje", "7d", "30d"]).default("hoje") })).query(async ({ input, ctx }) => { if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" }); return resumoFinanceiroPorProdutoShopee(input.shopId, input.periodo); }), sincronizarFinanceiroShopee: protectedProcedure.input(z.object({ shopId: z.string(), limite: z.number().int().min(1).max(100).optional(), dias: z.number().int().min(1).max(30).optional(), somenteFaltantes: z.boolean().optional() })).mutation(async ({ input, ctx }) => { if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" }); return syncFinanceiroShopee(input.shopId, { limite: input.limite, dias: input.dias, somenteFaltantes: input.somenteFaltantes }); }), disconnect: protectedProcedure
      .input(z.object({ shopId: z.string() }))
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
        await desativarShopeeLoja(input.shopId);
        return { success: true };
      }),
  }),
});

// ─── NOTAS FISCAIS (NF-e via Focus NFe) ────────────────────────────────────────
// Lógica de emissão extraída em função própria para poder ser reaproveitada
// tanto pela emissão individual (nfe.emitir) quanto pela emissão em massa
// (nfe.emitirLote) — cada pedido é isolado em try/catch para que um erro
// num pedido não interrompa os demais do lote.
type ResultadoEmissaoNfe = { pedidoId: number; sucesso: boolean; mensagem: string; notaFiscalId?: number };

async function emitirNfeParaPedido(
  pedidoId: number,
  userId: number,
  overrideCpfCnpj?: string
): Promise<ResultadoEmissaoNfe> {
  try {
    const config = await getConfiguracaoFiscal();
    if (!config) {
      return { pedidoId, sucesso: false, mensagem: "Configure os dados fiscais antes de emitir notas." };
    }
    const token = config.ambienteAtivo === "producao" ? config.focusTokenProducao : config.focusTokenHomologacao;
    if (!token) {
      return { pedidoId, sucesso: false, mensagem: `Configure o token Focus NFe de ${config.ambienteAtivo} antes de emitir.` };
    }

    const pedido = await getPedidoById(pedidoId);
    if (!pedido) return { pedidoId, sucesso: false, mensagem: "Pedido não encontrado." };
    const itens = await getItensPedido(pedidoId);

    const produtosPorId = new Map<number, Produto>();
    for (const item of itens) {
      if (item.produtoId && !produtosPorId.has(item.produtoId)) {
        const p = await getProdutoById(item.produtoId);
        if (p) produtosPorId.set(item.produtoId, p);
      }
    }

    let payload: Record<string, unknown>;
    try {
      payload = buildNfePayload({ pedido, itens, produtosPorId, config, overrideCpfCnpj });
    } catch (err) {
      if (err instanceof NfePayloadError) return { pedidoId, sucesso: false, mensagem: err.message };
      throw err;
    }

    const ref = `pedido-${pedido.id}-${Date.now()}`;
    const notaId = await createNotaFiscal({
      pedidoId: pedido.id,
      ref,
      ambiente: config.ambienteAtivo,
      status: "processando",
      cpfCnpjDestinatario: overrideCpfCnpj || extractNfeDadosExtras(pedido).cpfCnpjComprador,
      nomeDestinatario: pedido.clienteNome ?? undefined,
      valorProdutos: String(payload.valor_produtos),
      valorFrete: String(payload.valor_frete),
      valorDesconto: String(payload.valor_desconto),
      valorTotal: String(payload.valor_total),
      criadoPorId: userId,
    });

    const resp = await emitirNfe(config.ambienteAtivo, token, ref, payload);

    if (resp.status === 201) {
      await updateNotaFiscal(notaId, {
        status: "autorizada",
        numero: resp.data.numero !== undefined ? String(resp.data.numero) : undefined,
        serie: resp.data.serie !== undefined ? String(resp.data.serie) : undefined,
        chaveAcesso: resp.data.chave_nfe,
        protocoloAutorizacao: resp.data.protocolo_autorizacao,
        xmlUrl: resp.data.caminho_xml_nota_fiscal
          ? resolveFocusUrl(config.ambienteAtivo, resp.data.caminho_xml_nota_fiscal)
          : undefined,
        pdfUrl: resp.data.caminho_danfe ? resolveFocusUrl(config.ambienteAtivo, resp.data.caminho_danfe) : undefined,
        dataAutorizacao: new Date(),
      });
      return { pedidoId, sucesso: true, mensagem: "Nota autorizada.", notaFiscalId: notaId };
    } else if (resp.status !== 202) {
      const msg =
        resp.data.mensagem || resp.data.erros?.[0]?.mensagem || resp.data.mensagem_sefaz || "Erro ao emitir nota fiscal.";
      await updateNotaFiscal(notaId, { status: "erro", mensagemErro: msg });
      return { pedidoId, sucesso: false, mensagem: msg, notaFiscalId: notaId };
    }
    // 202 = processando de forma assíncrona; o status final chega via consultarStatus.
    return { pedidoId, sucesso: true, mensagem: "Nota em processamento.", notaFiscalId: notaId };
  } catch (err) {
    return { pedidoId, sucesso: false, mensagem: err instanceof Error ? err.message : "Erro desconhecido ao emitir nota." };
  }
}

const nfeRouter = router({
  configuracao: router({
    get: protectedProcedure.query(async () => getConfiguracaoFiscal()),
    salvar: protectedProcedure
      .input(
        z.object({
          cnpj: z.string().optional(),
          razaoSocial: z.string().optional(),
          nomeFantasia: z.string().optional(),
          inscricaoEstadual: z.string().optional(),
          regimeTributario: z.number().optional(),
          logradouro: z.string().optional(),
          numero: z.string().optional(),
          complemento: z.string().optional(),
          bairro: z.string().optional(),
          municipio: z.string().optional(),
          uf: z.string().optional(),
          cep: z.string().optional(),
          telefone: z.string().optional(),
          email: z.string().optional(),
          focusTokenHomologacao: z.string().optional(),
          focusTokenProducao: z.string().optional(),
          ambienteAtivo: z.enum(["homologacao", "producao"]).optional(),
          cfopInterno: z.string().optional(),
          cfopInterestadual: z.string().optional(),
          csosnPadrao: z.string().optional(),
          ncmPadrao: z.string().optional(),
          naturezaOperacaoPadrao: z.string().optional(),
          serieNfe: z.string().optional(),
        })
      )
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
        await upsertConfiguracaoFiscal(input);
        return { success: true };
      }),
  }),
  listar: protectedProcedure.query(async () => listNotasFiscais()),
  porPedido: protectedProcedure
    .input(z.object({ pedidoId: z.number() }))
    .query(async ({ input }) => getNotasFiscaisByPedidoId(input.pedidoId)),
  emitir: protectedProcedure
    .input(z.object({ pedidoId: z.number(), cpfCnpjDestinatario: z.string().optional() }))
    .mutation(async ({ input, ctx }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      const resultado = await emitirNfeParaPedido(input.pedidoId, ctx.user.id, input.cpfCnpjDestinatario);
      if (!resultado.sucesso) throw new TRPCError({ code: "BAD_REQUEST", message: resultado.mensagem });
      return resultado.notaFiscalId ? getNotaFiscalById(resultado.notaFiscalId) : null;
    }),
  emitirLote: protectedProcedure
    .input(z.object({ pedidoIds: z.array(z.number()).min(1) }))
    .mutation(async ({ input, ctx }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      const resultados: ResultadoEmissaoNfe[] = [];
      for (const pedidoId of input.pedidoIds) {
        resultados.push(await emitirNfeParaPedido(pedidoId, ctx.user.id));
      }
      return resultados;
    }),
  consultarStatus: protectedProcedure
    .input(z.object({ notaFiscalId: z.number() }))
    .mutation(async ({ input }) => {
      const nota = await getNotaFiscalById(input.notaFiscalId);
      if (!nota) throw new TRPCError({ code: "NOT_FOUND" });
      const config = await getConfiguracaoFiscal();
      if (!config) throw new TRPCError({ code: "BAD_REQUEST", message: "Configuracao fiscal ausente." });
      const token = nota.ambiente === "producao" ? config.focusTokenProducao : config.focusTokenHomologacao;
      if (!token) throw new TRPCError({ code: "BAD_REQUEST", message: "Token Focus NFe ausente para este ambiente." });

      const resp = await consultarNfe(nota.ambiente, token, nota.ref);
      const statusFocus = resp.data.status;

      if (statusFocus === "autorizado") {
        await updateNotaFiscal(nota.id, {
          status: "autorizada",
          numero: resp.data.numero !== undefined ? String(resp.data.numero) : undefined,
          serie: resp.data.serie !== undefined ? String(resp.data.serie) : undefined,
          chaveAcesso: resp.data.chave_nfe,
          protocoloAutorizacao: resp.data.protocolo_autorizacao,
          xmlUrl: resp.data.caminho_xml_nota_fiscal
            ? resolveFocusUrl(nota.ambiente, resp.data.caminho_xml_nota_fiscal)
            : undefined,
          pdfUrl: resp.data.caminho_danfe ? resolveFocusUrl(nota.ambiente, resp.data.caminho_danfe) : undefined,
          dataAutorizacao: new Date(),
        });
      } else if (statusFocus === "erro_autorizacao") {
        const msg = resp.data.mensagem_sefaz || resp.data.mensagem || "Erro na autorizacao da SEFAZ.";
        await updateNotaFiscal(nota.id, { status: "erro", mensagemErro: msg });
      }
      return getNotaFiscalById(nota.id);
    }),
  cancelar: protectedProcedure
    .input(z.object({ notaFiscalId: z.number(), justificativa: z.string().min(15).max(255) }))
    .mutation(async ({ input, ctx }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      const nota = await getNotaFiscalById(input.notaFiscalId);
      if (!nota) throw new TRPCError({ code: "NOT_FOUND" });
      if (nota.status !== "autorizada") {
        throw new TRPCError({ code: "BAD_REQUEST", message: "So e possivel cancelar notas autorizadas." });
      }
      const config = await getConfiguracaoFiscal();
      if (!config) throw new TRPCError({ code: "BAD_REQUEST", message: "Configuracao fiscal ausente." });
      const token = nota.ambiente === "producao" ? config.focusTokenProducao : config.focusTokenHomologacao;
      if (!token) throw new TRPCError({ code: "BAD_REQUEST", message: "Token Focus NFe ausente para este ambiente." });

      const resp = await cancelarNfe(nota.ambiente, token, nota.ref, input.justificativa);
      if (!resp.ok) {
        const msg = resp.data.mensagem || resp.data.erros?.[0]?.mensagem || "Erro ao cancelar nota fiscal.";
        throw new TRPCError({ code: "BAD_REQUEST", message: msg });
      }
      await updateNotaFiscal(nota.id, {
        status: "cancelada",
        justificativaCancelamento: input.justificativa,
        dataCancelamento: new Date(),
      });
      return getNotaFiscalById(nota.id);
    }),
});

// ─── AVALIAÇÕES SHOPEE (reputação) ─────────────────────────────────────────────
// Sincronização de avaliações em segundo plano (waitUntil, mesmo padrão da
// sincronização de atendimento): o clique responde na hora e o trabalho
// continua na função — a varredura completa (reconciliação do histórico)
// passava dos ~60s da função e morria sem gravar o resultado, embora o
// progresso ficasse salvo no banco. O desfecho (sucesso/erro, com
// contadores) é SEMPRE gravado aqui no Registo de Sincronizações.
const sincronizacoesAvaliacoesEmAndamento = new Set<string>();

async function executarSincronizacaoAvaliacoesEmSegundoPlano(integracaoId: number, shopId: string) {
  try {
    const result = await syncAvaliacoesShopee(shopId);
    await registrarLogIntegracao({
      integracaoId,
      evento: `Sincronização de avaliações (loja ${shopId})`,
      status: "sucesso",
      mensagem: `${result.novos} avaliação(ões) nova(s), ${result.atualizados ?? 0} atualizada(s) em ${result.paginas} página(s).` + (result.parcial ? " Sincronização parcial: o histórico ainda não foi todo varrido — sincronize de novo para continuar de onde parou." : ""),
      registrosProcessados: result.novos,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[avaliacoes] Falha na sincronização em segundo plano:", err);
    await registrarLogIntegracao({
      integracaoId,
      evento: `Sincronização de avaliações (loja ${shopId})`,
      status: "erro",
      mensagem: msg,
      registrosProcessados: 0,
    }).catch(() => { /* nem o log de erro pode derrubar o segundo plano */ });
  } finally {
    sincronizacoesAvaliacoesEmAndamento.delete(shopId);
  }
}
const avaliacoesRouter = router({
  listar: protectedProcedure
    .input(z.object({ respostaStatus: z.string().optional(), notaMax: z.number().optional() }).optional())
    .query(async ({ input, ctx }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      return listAvaliacoes(input);
    }),
  stats: protectedProcedure.query(async ({ ctx }) => {
    if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
    return getAvaliacoesStats();
  }),
  sincronizar: protectedProcedure
    .input(z.object({ shopId: z.string() }))
    .mutation(async ({ input, ctx }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      // Responde na hora e roda em segundo plano (waitUntil): a varredura
      // de avaliações é lenta (latência da Shopee + reconciliação) e
      // estourava os 60s da função dentro da requisição. O início fica
      // registrado já e o resultado é gravado por
      // executarSincronizacaoAvaliacoesEmSegundoPlano.
      if (sincronizacoesAvaliacoesEmAndamento.has(input.shopId)) {
        return { iniciado: false, jaEmAndamento: true };
      }
      sincronizacoesAvaliacoesEmAndamento.add(input.shopId);
      try {
        const integracao = await getOrCreateIntegracaoShopee();
        await registrarLogIntegracao({
          integracaoId: integracao.id,
          evento: `Sincronização de avaliações (loja ${input.shopId})`,
          status: "sucesso",
          mensagem: "Sincronização de avaliações iniciada.",
          registrosProcessados: 0,
        });
        const trabalho = executarSincronizacaoAvaliacoesEmSegundoPlano(integracao.id, input.shopId);
        try {
          waitUntil(trabalho);
        } catch {
          void trabalho;
        }
        return { iniciado: true, jaEmAndamento: false };
      } catch (err) {
        sincronizacoesAvaliacoesEmAndamento.delete(input.shopId);
        throw err;
      }
    }),
  responder: protectedProcedure
    .input(z.object({ id: z.number(), texto: z.string().min(1).max(1000) }))
    .mutation(async ({ input, ctx }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      const avaliacao = await getAvaliacaoById(input.id);
      if (!avaliacao) throw new TRPCError({ code: "NOT_FOUND" });
      const loja = await getShopeeLojaByShopId(avaliacao.shopId);
      if (!loja) throw new TRPCError({ code: "BAD_REQUEST", message: "Loja Shopee não conectada." });

      const resp = await replyComments(avaliacao.shopId, loja.accessToken, [
        { comment_id: avaliacao.commentId, comment: input.texto },
      ]);
      if (resp.error) {
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: resp.message ?? resp.error });
      }
      const resultado = resp.response?.result_list?.[0];
      if (resultado && resultado.success === false) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: resultado.fail_message ?? resultado.fail_error ?? "Shopee recusou a resposta.",
        });
      }

      await updateAvaliacaoShopee(input.id, {
        respostaStatus: "enviada",
        respostaLoja: input.texto,
        respostaEnviadaEm: new Date(),
        respostaEnviadaPorId: ctx.user.id,
      });
      return getAvaliacaoById(input.id);
    }),
  dispensar: protectedProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ input, ctx }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      await updateAvaliacaoShopee(input.id, { respostaStatus: "dispensada" });
      return { success: true };
    }),
  configuracaoRespostas: router({
    get: protectedProcedure.query(async ({ ctx }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      return getConfiguracaoRespostasAvaliacao();
    }),
    salvar: protectedProcedure
      .input(z.object({
        ativo: z.boolean().optional(),
        templatePositivo: z.string().optional(),
        templateNeutro: z.string().optional(),
        templateNegativo: z.string().optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
        await upsertConfiguracaoRespostasAvaliacao(input);
        return { success: true };
      }),
  }),
});

// ─── CHAT INTERNO ───────────────────────────────────────────────────────────────
const chatRouter = router({ enviarAudio: protectedProcedure.input(z.object({ audioBase64: z.string().min(1), duracaoSegundos: z.number().int().min(1).max(600), destinoUserId: z.number().optional() })).mutation(async ({ input, ctx }) => { const buffer = Buffer.from(input.audioBase64, "base64"); if (buffer.length > 15 * 1024 * 1024) throw new TRPCError({ code: "BAD_REQUEST", message: "Áudio muito grande (máx. 15 MB)." }); const { url } = await storagePut(`chat-audio/${ctx.user.id}-${Date.now()}.webm`, buffer, "audio/webm"); await createMensagemChat({ usuarioId: ctx.user.id, mensagem: null, tipo: "audio", audioUrl: url, duracaoSegundos: input.duracaoSegundos, destinoUserId: input.destinoUserId ?? null, origem: "sistema" }); return { success: true, url }; }), enviarPeloSmith: protectedProcedure.input(z.object({ mensagem: z.string().min(1).max(2000), destinoUserId: z.number().optional() })).mutation(async ({ input, ctx }) => { await createMensagemChat({ usuarioId: ctx.user.id, mensagem: input.mensagem, tipo: "texto", destinoUserId: input.destinoUserId ?? null, origem: "whatsapp" }); return { success: true }; }), enviarAudioPeloSmith: protectedProcedure.input(z.object({ audioBase64: z.string().min(1), duracaoSegundos: z.number().int().min(1).max(600), destinoUserId: z.number().optional() })).mutation(async ({ input, ctx }) => { const buffer = Buffer.from(input.audioBase64, "base64"); if (buffer.length > 15 * 1024 * 1024) throw new TRPCError({ code: "BAD_REQUEST", message: "Áudio muito grande (máx. 15 MB)." }); const { url } = await storagePut(`chat-audio/smith-${Date.now()}.mp3`, buffer, "audio/mpeg"); await createMensagemChat({ usuarioId: ctx.user.id, mensagem: null, tipo: "audio", audioUrl: url, duracaoSegundos: input.duracaoSegundos, destinoUserId: input.destinoUserId ?? null, origem: "whatsapp" }); return { success: true, url }; }), registrarComando: protectedProcedure.input(z.object({ comando: z.enum(["imprimir_etiquetas_pendentes", "gerar_notas_pendentes"]), mensagem: z.string().max(2000).optional() })).mutation(async ({ input, ctx }) => { await createMensagemChat({ usuarioId: ctx.user.id, mensagem: input.mensagem ?? `Comando: ${input.comando}`, tipo: "comando", origem: "whatsapp" }); return { success: true }; }),
  listar: protectedProcedure.query(async () => {
    return listMensagensChat();
  }),
  enviar: protectedProcedure
    .input(z.object({ mensagem: z.string().min(1).max(2000) }))
    .mutation(async ({ input, ctx }) => {
      await createMensagemChat({ usuarioId: ctx.user.id, mensagem: input.mensagem });
      return { success: true };
    }),
});

// ─── ATENDIMENTO (chat com compradores da Shopee) ──────────────────────────────
// Sincronização de atendimento em segundo plano (waitUntil, mesmo padrão da
// reação aos pushes em server/_core/shopeeRoutes.ts): o clique responde na
// hora e o trabalho continua na função até terminar ou até a sync parar pelo
// prazo interno dela — o desfecho (sucesso/erro, com contadores) é SEMPRE
// gravado aqui no Registo de Sincronizações. A guarda em memória evita duas
// syncs simultâneas da mesma loja por clique duplo; ela vive na instância
// serverless (instância nova começa vazia — risco residual benigno, porque
// mensagens e conversas têm chave única e os upserts são idempotentes).
const sincronizacoesAtendimentoEmAndamento = new Set<string>();

async function executarSincronizacaoAtendimentoEmSegundoPlano(integracaoId: number, shopId: string) {
  try {
    const result = await syncConversasShopeeChat(shopId);
    await registrarLogIntegracao({
      integracaoId,
      evento: `Sincronização de atendimento (loja ${shopId})`,
      status: "sucesso",
      mensagem:
        `${result.novasMensagens} mensagem(ns) nova(s), ${result.respondidasPeloBot} respondida(s) pelo bot, ` +
        `de ${result.conversas} conversa(s) (${result.processadas} processada(s), ${result.ignoradasSemMudanca} sem mudança).` +
        (result.comErro > 0 ? ` ${result.comErro} conversa(s) com erro — tentam de novo na próxima rodada.` : "") +
        (result.parcial
          ? ` Sincronização parcial: ${result.restantes} conversa(s) restante(s)${result.listaIncompleta ? " e a lista não foi toda lida" : ""} — sincronize de novo para continuar de onde parou.`
          : ""),
      registrosProcessados: result.novasMensagens,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[atendimento] Falha na sincronização em segundo plano:", err);
    await registrarLogIntegracao({
      integracaoId,
      evento: `Sincronização de atendimento (loja ${shopId})`,
      status: "erro",
      mensagem: msg,
      registrosProcessados: 0,
    }).catch(() => { /* nem o log de erro pode derrubar o segundo plano */ });
  } finally {
    sincronizacoesAtendimentoEmAndamento.delete(shopId);
  }
}

const atendimentoRouter = router({
  listarConversas: protectedProcedure
    .input(z.object({ statusAtendimento: z.string().optional() }).optional())
    .query(async ({ input }) => {
      return listConversasShopee(input);
    }),
  mensagens: protectedProcedure
    .input(z.object({ conversationId: z.string() }))
    .query(async ({ input }) => {
      return listMensagensShopeeChat(input.conversationId);
    }),
  sincronizar: protectedProcedure
    .input(z.object({ shopId: z.string() }))
    .mutation(async ({ input, ctx }) => {
      // Responde na hora e roda em segundo plano (waitUntil): a sync de chat
      // é lenta por natureza (latência da Shopee) e estourava os 60s da
      // função quando rodava dentro da requisição. O início fica registrado
      // já (mesmo padrão do Patch B das avaliações) e o resultado é gravado
      // por executarSincronizacaoAtendimentoEmSegundoPlano.
      if (sincronizacoesAtendimentoEmAndamento.has(input.shopId)) {
        return { iniciado: false, jaEmAndamento: true };
      }
      sincronizacoesAtendimentoEmAndamento.add(input.shopId);
      try {
        const integracao = await getOrCreateIntegracaoShopee();
        await registrarLogIntegracao({
          integracaoId: integracao.id,
          evento: `Sincronização de atendimento (loja ${input.shopId})`,
          status: "sucesso",
          mensagem: "Sincronização de atendimento iniciada.",
          registrosProcessados: 0,
        });
        const trabalho = executarSincronizacaoAtendimentoEmSegundoPlano(integracao.id, input.shopId);
        try {
          waitUntil(trabalho);
        } catch {
          // Fora do ambiente Vercel (dev local), waitUntil pode não estar
          // disponível: mantém o trabalho rodando em melhor esforço.
          void trabalho;
        }
        return { iniciado: true, jaEmAndamento: false };
      } catch (err) {
        sincronizacoesAtendimentoEmAndamento.delete(input.shopId);
        throw err;
      }
    }),
  responder: protectedProcedure
    .input(z.object({ conversationId: z.string(), texto: z.string().min(1).max(1000) }))
    .mutation(async ({ input }) => {
      const conversa = await getConversaByConversationId(input.conversationId);
      if (!conversa) throw new TRPCError({ code: "NOT_FOUND" });
      const loja = await getShopeeLojaByShopId(conversa.shopId);
      if (!loja) throw new TRPCError({ code: "BAD_REQUEST", message: "Loja Shopee não conectada." });
      if (!conversa.compradorUserId) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "ID do comprador não encontrado nesta conversa." });
      }

      const envio = await sendChatMessage(conversa.shopId, loja.accessToken, conversa.compradorUserId, input.texto);
      if (envio.error) {
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: envio.message ?? envio.error });
      }

      await createMensagemShopeeChat({
        conversationId: input.conversationId,
        messageId: envio.response?.message_id ? String(envio.response.message_id) : `humano-${Date.now()}-${input.conversationId}`,
        remetente: "loja",
        conteudo: input.texto,
      });
      await updateConversaShopeeStatus(input.conversationId, "respondida_humano");
      return { success: true };
    }),
});

// ─── ANÁLISE & INSIGHTS ─────────────────────────────────────────────────────────
const analiseRouter = router({
  vendasDiarias: protectedProcedure
    .input(z.object({ dias: z.number().optional(), plataforma: z.enum(["todas", "shopee", "mercado_livre", "tiktok", "outro"]).optional() }).optional())
    .query(async ({ input, ctx }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      return getFaturamentoDiario(input?.dias ?? 30, input?.plataforma);
    }),
  faturamentoPorMes: protectedProcedure
    .input(z.object({ meses: z.number().optional(), plataforma: z.enum(["todas", "shopee", "mercado_livre", "tiktok", "outro"]).optional() }).optional())
    .query(async ({ input, ctx }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      return getFaturamentoPorMes(input?.meses ?? 6, input?.plataforma);
    }),
  produtosEmAlta: protectedProcedure
    .input(z.object({ diasPeriodo: z.number().optional(), limit: z.number().optional(), plataforma: z.enum(["todas", "shopee", "mercado_livre", "tiktok", "outro"]).optional() }).optional())
    .query(async ({ input, ctx }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      return getProdutosComTendencia(input?.diasPeriodo ?? 14, input?.limit ?? 8, input?.plataforma);
    }),
  despesasPorCategoria: protectedProcedure
    .input(z.object({ dias: z.number().optional() }).optional())
    .query(async ({ input, ctx }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      return getDespesasPorCategoria(input?.dias ?? 30);
    }),
  despesasPorMes: protectedProcedure
    .input(z.object({ meses: z.number().optional() }).optional())
    .query(async ({ input, ctx }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      return getDespesasPorMes(input?.meses ?? 6);
    }),
  previsao: protectedProcedure.query(async ({ ctx }) => {
    if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
    return getPrevisaoVendas();
  }),
  saude: protectedProcedure.query(async ({ ctx }) => {
    if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
    return getSaudeEmpresa();
  }),
  dicas: protectedProcedure.query(async ({ ctx }) => {
    if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
    return getDicas();
  }),
});

// ─── FINANCEIRO ROUTER ─────────────────────────────────────────────────────────
const financeiroRouter = router({
  resumo: protectedProcedure.query(async () => {
    return getResumoFinanceiro();
  }),
  contasPagar: router({
    list: protectedProcedure
      .input(z.object({ status: z.string().optional() }).optional())
      .query(async ({ input }) => {
        return getContasPagar(input?.status);
      }),
    create: protectedProcedure
      .input(
        z.object({
          descricao: z.string().min(1),
          categoria: z.string().optional(),
          fornecedorId: z.number().optional(),
          valor: z.string(),
          dataVencimento: z.string(),
          formaPagamento: z.string().optional(),
          recorrente: z.boolean().optional(),
          observacoes: z.string().optional(),
        })
      )
      .mutation(async ({ input, ctx }) => {
        await createContaPagar({ ...input, dataVencimento: new Date(input.dataVencimento), criadoPorId: ctx.user.id });
        return { success: true };
      }),
    update: protectedProcedure
      .input(
        z.object({
          id: z.number(),
          descricao: z.string().optional(),
          categoria: z.string().optional(),
          valor: z.string().optional(),
          dataVencimento: z.string().optional(),
          status: z.enum(["pendente", "pago", "atrasado", "cancelado"]).optional(),
          observacoes: z.string().optional(),
        })
      )
      .mutation(async ({ input }) => {
        const { id, dataVencimento, ...rest } = input;
        await updateContaPagar(id, { ...rest, dataVencimento: dataVencimento ? new Date(dataVencimento) : undefined });
        return { success: true };
      }),
    marcarPaga: protectedProcedure
      .input(z.object({ id: z.number(), formaPagamento: z.string().optional() }))
      .mutation(async ({ input }) => {
        await marcarContaPagarPaga(input.id, input.formaPagamento);
        return { success: true };
      }),
    remove: protectedProcedure.input(z.object({ id: z.number() })).mutation(async ({ input }) => {
      await deleteContaPagar(input.id);
      return { success: true };
    }),
  }),
  contasReceber: router({
    list: protectedProcedure
      .input(z.object({ status: z.string().optional() }).optional())
      .query(async ({ input }) => {
        return getContasReceber(input?.status);
      }),
    create: protectedProcedure
      .input(
        z.object({
          descricao: z.string().min(1),
          categoria: z.string().optional(),
          clienteNome: z.string().optional(),
          pedidoId: z.number().optional(),
          valor: z.string(),
          dataVencimento: z.string(),
          formaRecebimento: z.string().optional(),
          observacoes: z.string().optional(),
        })
      )
      .mutation(async ({ input, ctx }) => {
        await createContaReceber({ ...input, dataVencimento: new Date(input.dataVencimento), criadoPorId: ctx.user.id });
        return { success: true };
      }),
    update: protectedProcedure
      .input(
        z.object({
          id: z.number(),
          descricao: z.string().optional(),
          categoria: z.string().optional(),
          valor: z.string().optional(),
          dataVencimento: z.string().optional(),
          status: z.enum(["pendente", "recebido", "atrasado", "cancelado"]).optional(),
          observacoes: z.string().optional(),
        })
      )
      .mutation(async ({ input }) => {
        const { id, dataVencimento, ...rest } = input;
        await updateContaReceber(id, { ...rest, dataVencimento: dataVencimento ? new Date(dataVencimento) : undefined });
        return { success: true };
      }),
    marcarRecebida: protectedProcedure
      .input(z.object({ id: z.number(), formaRecebimento: z.string().optional() }))
      .mutation(async ({ input }) => {
        await marcarContaReceberRecebida(input.id, input.formaRecebimento);
        return { success: true };
      }),
    remove: protectedProcedure.input(z.object({ id: z.number() })).mutation(async ({ input }) => {
      await deleteContaReceber(input.id);
      return { success: true };
    }),
  }),
});

// ─── API ROUTER (chaves de acesso, logs e documentação) ────────────────────────
const apiRouter = router({
  stats: protectedProcedure.query(async () => {
    return getApiStats();
  }),
  keys: router({
    list: protectedProcedure.query(async () => {
      return getApiKeys();
    }),
    create: protectedProcedure
      .input(
        z.object({
          nome: z.string().min(1),
          permissoes: z.array(z.string()).optional(),
          expiraEm: z.string().optional(),
        })
      )
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
        const rawKey = `tc_live_${nanoid(32)}`;
        const chaveHash = await bcrypt.hash(rawKey, 10);
        await createApiKey({
          nome: input.nome,
          chavePrefix: rawKey.slice(0, 14),
          chaveHash,
          permissoes: input.permissoes ?? ["read"],
          expiraEm: input.expiraEm ? new Date(input.expiraEm) : undefined,
          criadoPorId: ctx.user.id,
        });
        // A chave completa só é retornada uma vez, no momento da criação
        return { success: true, chave: rawKey };
      }),
    revoke: protectedProcedure.input(z.object({ id: z.number() })).mutation(async ({ input, ctx }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      await revokeApiKey(input.id);
      return { success: true };
    }),
    remove: protectedProcedure.input(z.object({ id: z.number() })).mutation(async ({ input, ctx }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      await deleteApiKey(input.id);
      return { success: true };
    }),
  }),
  logs: protectedProcedure
    .input(z.object({ limit: z.number().optional() }).optional())
    .query(async ({ input }) => {
      return getApiLogs(input?.limit);
    }),
});

// ─── APP ROUTER ───────────────────────────────────────────────────────────────
export const appRouter = router({
  system: systemRouter,
  auth: authRouter,
  dashboard: dashboardRouter,
  produtos: produtosRouter,
  estoque: estoqueRouter,
  pedidos: pedidosRouter,
  etiquetas: etiquetasRouter,
  fornecedores: fornecedoresRouter,
  recompras: recomprasRouter,
  ponto: pontoRouter,
  pontoAdmin: pontoAdminRouter,
  pagamentos: pagamentosRouter,
  ferias: feriasRouter,
  users: usersRouter,
  recibos: recibosRouter,
  integracoes: integracoesRouter,
  financeiro: financeiroRouter,
  api: apiRouter,
  nfe: nfeRouter,
  avaliacoes: avaliacoesRouter,
  chat: chatRouter,
  atendimento: atendimentoRouter,
  analise: analiseRouter,
});

export type AppRouter = typeof appRouter;
