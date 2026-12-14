/**
 * Etiquetas em lote (Shopee + Torres) — parte do servidor.
 *
 * O navegador já faz o trabalho pesado (decodifica o ZPL, gera a etiqueta Torres
 * e monta 1 PDF por pedido). Aqui o servidor:
 *   - salvarEtiquetasLote: cria/atualiza o pedido, guarda o PDF e vincula ao pedido
 *   - buscarParaEtiquetas: acha pedidos do sistema pelo rastreio (quando não vêm na planilha)
 *   - etiquetasStatus:     quais pedidos já tiveram a etiqueta impressa
 *   - imprimirEtiquetas:   junta os PDFs num só e TRAVA a impressão (1 vez por pedido;
 *                          reimpressão só para admin, com motivo)
 */
import { TRPCError } from "@trpc/server";
import { and, eq, inArray, like, or, sql } from "drizzle-orm";
import { PDFDocument } from "pdf-lib";
import { z } from "zod";
import { etiquetaImpressoes, itensPedido, pedidos, skuEtiquetas, users } from "../drizzle/schema";
import { adminProcedure, protectedProcedure } from "./_core/trpc";
import { anexarEtiquetaAoPedido, criarLoteEtiquetas, getDb, guardarEtiquetaOrfa, vincularEtiquetasOrfasPendentes } from "./db";
import { storageGetBytes, storagePut } from "./storage";

const MSG_TABELA =
  "Tabela etiqueta_impressoes não existe no banco. Rode o arquivo add-etiqueta-impressoes.sql no SQL Editor do Supabase.";

async function db() {
  const d = await getDb();
  if (!d) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Banco de dados indisponível" });
  return d;
}

function erroTabela(e: unknown): never {
  const msg = String((e as Error)?.message ?? e);
  if (msg.includes("etiqueta_impressoes")) throw new TRPCError({ code: "PRECONDITION_FAILED", message: MSG_TABELA });
  throw e;
}


type Db = Awaited<ReturnType<typeof db>>;
type StatusPedido = (typeof pedidos.status._.data);
/** Muda o status só dos pedidos que estão em um dos status de origem. Falha aqui não derruba o lote. */
async function mudarStatus(d: Db, ids: number[], para: string, de: string[], avisos: Set<string>) {
  const executar = (deLista: string[]) =>
    d
      .update(pedidos)
      .set({ status: para as StatusPedido, updatedAt: new Date() })
      .where(and(inArray(pedidos.id, ids), inArray(pedidos.status, deLista as StatusPedido[])));
  try {
    await executar(de);
  } catch (e) {
    const msg = String((e as Error)?.message ?? e) + String((e as { cause?: Error })?.cause?.message ?? "");
    if (msg.includes("etiqueta_gerada") || msg.includes("invalid input value for enum")) {
      avisos.add("Status 'Etiqueta Gerada' ainda não existe no banco: rode o arquivo add-status-etiqueta-gerada.sql no Supabase.");
      // sem o status novo no banco, ainda marca "Etiqueta Impressa" para quem está em separação
      if (para !== "etiqueta_gerada") await executar(de.filter((x) => x !== "etiqueta_gerada")).catch(() => undefined);
    } else {
      avisos.add(`Não foi possível mudar o status: ${msg.slice(0, 150)}`);
    }
  }
}

const MSG_TABELA_SKU = "Tabela sku_etiquetas não existe no banco. Rode o arquivo add-sku-etiquetas.sql no SQL Editor do Supabase.";
function erroTabelaSku(e: unknown): never {
  const msg = String((e as Error)?.message ?? e);
  if (msg.includes("sku_etiquetas")) throw new TRPCError({ code: "PRECONDITION_FAILED", message: MSG_TABELA_SKU });
  throw e;
}

/** Título curto a partir do nome do anúncio da Shopee (sem IA): corta no 1º separador e limita a ~45 caracteres. */
function tituloDoAnuncio(nome: string): string {
  const limpo = nome.replace(/\s+/g, " ").trim();
  const palavras = limpo.split(" ");
  let t = "";
  for (const p of palavras) {
    if ((t + " " + p).trim().length > 45) break;
    t = (t + " " + p).trim();
  }
  return t || limpo.slice(0, 45);
}

/**
 * Sugestão de título + dica de uso. Usa a API do Claude se ANTHROPIC_API_KEY estiver configurada no Render;
 * sem a chave, devolve um título tirado do anúncio e uma dica genérica para o admin completar.
 */
async function sugerirTexto(sku: string, nomeShopee: string): Promise<{ titulo: string; dica: string; origem: "ia" | "automatica" }> {
  const chave = process.env.ANTHROPIC_API_KEY;
  if (chave && nomeShopee) {
    try {
      const resp = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "content-type": "application/json", "x-api-key": chave, "anthropic-version": "2023-06-01" },
        body: JSON.stringify({
          model: process.env.SKU_IA_MODEL || "claude-haiku-5-5",
          max_tokens: 400,
          messages: [
            {
              role: "user",
              content:
                `Você escreve textos da etiqueta que vai dentro do pacote da loja Torres Concept (cosméticos/beleza, Shopee).\n` +
                `Produto (título do anúncio na Shopee): "${nomeShopee}"\nSKU: ${sku}\n\n` +
                `Responda SÓ um JSON: {"titulo": "...", "dica": "..."}\n` +
                `- titulo: nome curto e bonito do produto para a etiqueta, até 45 caracteres, com marca e tamanho se houver (ex.: "Máscara Argan Premium Maycrene 500g"). A equipe usa esse título para saber qual produto separar.\n` +
                `- dica: 1 dica prática de uso que ajude o cliente a ter melhor resultado, em português do Brasil, até 190 caracteres, tom acolhedor, sem prometer cura nem resultado médico.`,
            },
          ],
        }),
      });
      if (resp.ok) {
        const data = (await resp.json()) as { content?: { type: string; text?: string }[] };
        const texto = data.content?.find((c) => c.type === "text")?.text ?? "";
        const json = JSON.parse(texto.slice(texto.indexOf("{"), texto.lastIndexOf("}") + 1));
        if (json.titulo && json.dica) return { titulo: String(json.titulo).slice(0, 120), dica: String(json.dica), origem: "ia" };
      }
    } catch {
      /* cai no texto automático */
    }
  }
  return {
    titulo: tituloDoAnuncio(nomeShopee || sku),
    dica: "Siga as instruções da embalagem e use com regularidade para melhores resultados. Qualquer dúvida, fale com a gente pelo chat!",
    origem: "automatica",
  };
}

const itemSchema = z.object({
  sku: z.string().max(100).default(""),
  quantidade: z.number().int().min(1).max(999).default(1),
  nome: z.string().max(255).optional(),
});

export const etiquetasLoteProcedures = {
  // ─────────── textos da etiqueta por SKU (sugestão → aprovação) ───────────
  /** Todos os textos cadastrados (aprovados entram na etiqueta; pendentes aparecem para aprovação). */
  skuEtiquetasListar: protectedProcedure.query(async () => {
    const d = await db();
    return d.select().from(skuEtiquetas).catch(erroTabelaSku);
  }),

  /** Registra SKUs sem texto encontrados no lote e já cria a sugestão (IA, se configurada). */
  skuEtiquetasRegistrarPendentes: protectedProcedure
    .input(z.object({ itens: z.array(z.object({ sku: z.string().min(1).max(100), nomeShopee: z.string().max(500).default("") })).max(50) }))
    .mutation(async ({ input }) => {
      const d = await db();
      const existentes = new Set(
        (await d.select({ sku: skuEtiquetas.sku }).from(skuEtiquetas).catch(erroTabelaSku)).map((x) => x.sku)
      );
      const novos: string[] = [];
      for (const it of input.itens) {
        if (existentes.has(it.sku)) continue;
        const sug = await sugerirTexto(it.sku, it.nomeShopee);
        await d
          .insert(skuEtiquetas)
          .values({ sku: it.sku, titulo: sug.titulo, dica: sug.dica, status: "pendente", nomeShopee: it.nomeShopee || null, origem: sug.origem })
          .onConflictDoNothing();
        novos.push(it.sku);
      }
      return { novos };
    }),

  /** Gera uma nova sugestão para um SKU (botão "Sugerir de novo"). */
  skuEtiquetasSugerir: protectedProcedure.input(z.object({ sku: z.string().min(1).max(100) })).mutation(async ({ input }) => {
    const d = await db();
    const [atual] = await d.select().from(skuEtiquetas).where(eq(skuEtiquetas.sku, input.sku)).limit(1).catch(erroTabelaSku);
    const sug = await sugerirTexto(input.sku, atual?.nomeShopee ?? "");
    return sug;
  }),

  /** Aprovar / rejeitar / editar (só admin). */
  skuEtiquetasSalvar: adminProcedure
    .input(
      z.object({
        sku: z.string().min(1).max(100),
        titulo: z.string().min(3).max(120),
        dica: z.string().min(10).max(400),
        status: z.enum(["pendente", "aprovado", "rejeitado"]),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const d = await db();
      await d
        .insert(skuEtiquetas)
        .values({ ...input, origem: "manual", aprovadoPor: input.status === "aprovado" ? ctx.user.id : null })
        .onConflictDoUpdate({
          target: skuEtiquetas.sku,
          set: { titulo: input.titulo, dica: input.dica, status: input.status, aprovadoPor: input.status === "aprovado" ? ctx.user.id : null, updatedAt: new Date() },
        })
        .catch(erroTabelaSku);
      return { ok: true };
    }),

  /** Pedidos do sistema cujo rastreio bate com o da etiqueta (exato ou prefixo, nos dois sentidos). */
  buscarParaEtiquetas: protectedProcedure
    .input(
      z.object({
        rastreios: z.array(z.string().min(5).max(60)).max(200).optional(),
        numeros: z.array(z.string().min(5).max(100)).max(200).optional(),
      })
    )
    .mutation(async ({ input }) => {
      const d = await db();
      const rastreios = input.rastreios ?? [];
      const numeros = input.numeros ?? [];
      if (!rastreios.length && !numeros.length) return [];
      const conds = [
        ...(numeros.length ? [inArray(pedidos.numeroPedido, numeros)] : []),
        ...rastreios.flatMap((r) => [
          and(sql`coalesce(${pedidos.numeroRastreio}, '') <> ''`, like(pedidos.numeroRastreio, `${r}%`)),
          and(sql`coalesce(${pedidos.numeroRastreio}, '') <> ''`, sql`${r} like ${pedidos.numeroRastreio} || '%'`),
        ]),
      ];
      const achados = await d.select().from(pedidos).where(or(...conds)).limit(400);
      if (achados.length === 0) return [];
      const itens = await d.select().from(itensPedido).where(inArray(itensPedido.pedidoId, achados.map((p) => p.id)));
      return achados.map((p) => ({
        numeroPedido: p.numeroPedido,
        numeroRastreio: (p.numeroRastreio ?? "").replace(/[^A-Za-z0-9]/g, "").toUpperCase(),
        clienteNome: p.clienteNome ?? "",
        itens: itens
          .filter((i) => i.pedidoId === p.id)
          .map((i) => ({ sku: i.skuAnuncio ?? "", quantidade: i.quantidade ?? 1, nome: i.nomeProduto ?? "" })),
      }));
    }),

  /** Recebe até 25 pedidos por chamada, cada um com seu PDF (Torres + Shopee). */
  salvarEtiquetasLote: protectedProcedure
    .input(
      z.object({
        loteId: z.number().int().optional(),
        nomeLote: z.string().max(255).optional(),
        totalPrevisto: z.number().int().optional(),
        itens: z
          .array(
            z.object({
              numeroPedido: z.string().min(5).max(100),
              numeroRastreio: z.string().max(100).optional(),
              clienteNome: z.string().max(255).optional(),
              itens: z.array(itemSchema).max(50).default([]),
              pdfBase64: z.string().min(100).max(8_000_000),
            })
          )
          .min(1)
          .max(25),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const d = await db();

      let loteId = input.loteId;
      if (!loteId) {
        const lote = await criarLoteEtiquetas({
          nomeArquivoExcel: input.nomeLote ?? `Lote ZPL ${new Date().toISOString().slice(0, 16)}`,
          arquivos: [],
          totalPedidos: input.totalPrevisto ?? input.itens.length,
          status: "concluido",
          usuarioId: ctx.user.id,
        });
        loteId = lote.id;
      }

      const salvos: string[] = [];
      const criados: string[] = [];
      const jaImpressos: string[] = [];
      const erros: { numeroPedido: string; erro: string }[] = [];
      const avisos = new Set<string>();

      for (const it of input.itens) {
        try {
          const [existente] = await d.select().from(pedidos).where(eq(pedidos.numeroPedido, it.numeroPedido)).limit(1);
          let pedidoId: number;

          if (existente) {
            pedidoId = existente.id;
            // etiqueta já impressa não é trocada (evita imprimir 2 vezes com outro arquivo)
            const [imp] = await d.select().from(etiquetaImpressoes).where(eq(etiquetaImpressoes.pedidoId, pedidoId)).limit(1).catch(erroTabela);
            if (imp) {
              jaImpressos.push(it.numeroPedido);
              continue;
            }
            // grava o rastreio da etiqueta no pedido (amarração pedido ↔ rastreio) e o nome do cliente, se faltar
            const dados: Record<string, unknown> = {};
            if (it.numeroRastreio) dados.numeroRastreio = it.numeroRastreio;
            if (it.clienteNome && !existente.clienteNome) dados.clienteNome = it.clienteNome;
            if (Object.keys(dados).length) await d.update(pedidos).set(dados).where(eq(pedidos.id, pedidoId));
            if (it.itens.length && !(await d.select({ id: itensPedido.id }).from(itensPedido).where(eq(itensPedido.pedidoId, pedidoId)).limit(1)).length) {
              await d.insert(itensPedido).values(
                it.itens.map((i) => ({ pedidoId, skuAnuncio: i.sku || null, nomeProduto: i.nome?.slice(0, 255) || i.sku || null, quantidade: i.quantidade }))
              );
            }
          } else {
            const [novo] = await d
              .insert(pedidos)
              .values({
                numeroPedido: it.numeroPedido,
                numeroRastreio: it.numeroRastreio ?? null,
                clienteNome: it.clienteNome ?? null,
                plataforma: "shopee",
                status: "em_separacao",
                skuPrincipal: it.itens[0]?.sku || null,
                dadosExtras: { origemImport: "etiquetas-zpl" },
              })
              .onConflictDoUpdate({ target: pedidos.numeroPedido, set: { numeroRastreio: it.numeroRastreio ?? null, clienteNome: it.clienteNome ?? null, skuPrincipal: it.itens[0]?.sku || null } }).returning({ id: pedidos.id });
            pedidoId = novo.id;
            if (it.itens.length) {
              await d.insert(itensPedido).values(
                it.itens.map((i) => ({ pedidoId, skuAnuncio: i.sku || null, nomeProduto: i.nome?.slice(0, 255) || i.sku || null, quantidade: i.quantidade }))
              );
            }
            criados.push(it.numeroPedido);
          }

          const pdf = Buffer.from(it.pdfBase64, "base64");
          if (pdf.subarray(0, 4).toString() !== "%PDF") throw new Error("arquivo recebido não é PDF");
          const { key, url } = await storagePut(`etiquetas/pedidos/${it.numeroPedido}.pdf`, pdf, "application/pdf");
          // a chave do storage fica em etiquetaNomeArquivo: é por ela que a impressão busca o PDF
          await anexarEtiquetaAoPedido(pedidoId, url, key, loteId);
          // status: Em Separação / Não pago → Etiqueta Gerada (não mexe em pedido já adiante no fluxo)
          await mudarStatus(d, [pedidoId], "etiqueta_gerada", ["em_separacao", "nao_pago"], avisos);
          salvos.push(it.numeroPedido);
        } catch (e) {
          if (e instanceof TRPCError) throw e;
          erros.push({ numeroPedido: it.numeroPedido, erro: String((e as Error)?.message ?? e).slice(0, 200) });
        }
      }

      await vincularEtiquetasOrfasPendentes().catch(() => undefined); return { loteId, salvos, criados, jaImpressos, erros, avisos: Array.from(avisos) };
    }),

  /** Situação de impressão das etiquetas (para a tela de Expedição). */
  etiquetasStatus: protectedProcedure.query(async () => {
    const d = await db();
    const rows = await d
      .select({
        pedidoId: etiquetaImpressoes.pedidoId,
        impressaEm: etiquetaImpressoes.impressaEm,
        ultimaImpressaoEm: etiquetaImpressoes.ultimaImpressaoEm,
        vezes: etiquetaImpressoes.vezes,
        usuarioNome: users.name,
      })
      .from(etiquetaImpressoes)
      .leftJoin(users, eq(users.id, etiquetaImpressoes.usuarioId))
      .catch(erroTabela);
    return rows;
  }),

  /**
   * Junta os PDFs dos pedidos num arquivo só e marca como impresso.
   * A trava é gravada ANTES de montar o PDF (insert ... on conflict do nothing):
   * se duas pessoas clicarem juntas, só uma leva cada etiqueta.
   */
  imprimirEtiquetas: protectedProcedure
    .input(
      z.object({
        pedidoIds: z.array(z.number().int()).min(1).max(60),
        reimprimir: z.boolean().default(false),
        motivo: z.string().max(300).optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const d = await db();
      if (input.reimprimir) {
        if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN", message: "Só administrador pode reimprimir etiqueta." });
        if (!input.motivo?.trim()) throw new TRPCError({ code: "BAD_REQUEST", message: "Informe o motivo da reimpressão." });
      }

      const lista = await d.select().from(pedidos).where(inArray(pedidos.id, input.pedidoIds));
      const comEtiqueta = lista.filter((p) => p.etiquetaUrl);
      const semEtiqueta = lista.filter((p) => !p.etiquetaUrl).map((p) => p.numeroPedido);
      if (comEtiqueta.length === 0) return { pdfBase64: null, impressos: [], bloqueados: [], semEtiqueta, erros: [], avisos: [] as string[] };

      let liberados: number[];
      const bloqueados: { numeroPedido: string; impressaEm: Date | null }[] = [];
      const ids = comEtiqueta.map((p) => p.id);

      if (input.reimprimir) {
        await d
          .insert(etiquetaImpressoes)
          .values(ids.map((pedidoId) => ({ pedidoId, usuarioId: ctx.user.id, ultimoMotivo: input.motivo })))
          .onConflictDoUpdate({
            target: etiquetaImpressoes.pedidoId,
            set: { vezes: sql`${etiquetaImpressoes.vezes} + 1`, ultimaImpressaoEm: sql`now()`, ultimoMotivo: input.motivo ?? null, usuarioId: ctx.user.id },
          })
          .catch(erroTabela);
        liberados = ids;
      } else {
        const travados = await d
          .insert(etiquetaImpressoes)
          .values(ids.map((pedidoId) => ({ pedidoId, usuarioId: ctx.user.id })))
          .onConflictDoNothing()
          .returning({ pedidoId: etiquetaImpressoes.pedidoId })
          .catch(erroTabela);
        liberados = travados.map((t) => t.pedidoId);
        const jaFeitos = ids.filter((id) => !liberados.includes(id));
        if (jaFeitos.length) {
          const info = await d.select().from(etiquetaImpressoes).where(inArray(etiquetaImpressoes.pedidoId, jaFeitos));
          for (const id of jaFeitos) {
            bloqueados.push({
              numeroPedido: comEtiqueta.find((p) => p.id === id)!.numeroPedido,
              impressaEm: info.find((i) => i.pedidoId === id)?.impressaEm ?? null,
            });
          }
        }
      }

      const final = await PDFDocument.create();
      const impressos: string[] = [];
      const erros: { numeroPedido: string; erro: string }[] = [];
      for (const p of comEtiqueta.filter((x) => liberados.includes(x.id))) {
        try {
          let bytes: Uint8Array;
          const chave = p.etiquetaNomeArquivo ?? "";
          if (chave.startsWith("etiquetas/")) bytes = await storageGetBytes(chave);
          else if (/^https?:\/\//.test(p.etiquetaUrl!)) bytes = new Uint8Array(await (await fetch(p.etiquetaUrl!)).arrayBuffer());
          else throw new Error("etiqueta antiga sem arquivo no storage — suba de novo");
          const doc = await PDFDocument.load(bytes);
          const paginas = await final.copyPages(doc, doc.getPageIndices());
          paginas.forEach((pg) => final.addPage(pg));
          impressos.push(p.numeroPedido);
        } catch (e) {
          erros.push({ numeroPedido: p.numeroPedido, erro: String((e as Error)?.message ?? e).slice(0, 200) });
          // não conseguiu montar: destrava para poder tentar de novo
          if (!input.reimprimir) await d.delete(etiquetaImpressoes).where(eq(etiquetaImpressoes.pedidoId, p.id));
        }
      }

      // status: → Etiqueta Impressa (só quem ainda não passou dessa etapa)
      const avisos = new Set<string>();
      const idsImpressos = comEtiqueta.filter((p) => impressos.includes(p.numeroPedido)).map((p) => p.id);
      if (idsImpressos.length) await mudarStatus(d, idsImpressos, "etiqueta_impressa", ["em_separacao", "nao_pago", "etiqueta_gerada"], avisos);

      const pdfBase64 = impressos.length ? Buffer.from(await final.save()).toString("base64") : null;
      return { pdfBase64, impressos, bloqueados, semEtiqueta, erros, avisos: Array.from(avisos) };
    }),
};
