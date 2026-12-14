import {
  anexarEtiquetaAoPedido,
  buscarPedidoPorNumeroOuRastreio,
  buscarPedidoPorRastreioPrefixo,
  criarLoteEtiquetas,
  getItensPedido,
  getPedidoById,
} from "./db";
import { extrairEtiquetasShopeeZpl, gerarEtiquetas } from "./labelGenerator";
import { storagePut } from "./storage";

type ArquivoZpl = { nomeArquivo: string; conteudo: string };

function extrairRastreiosMl(conteudo: string): string[] {
  const out: string[] = [];
  const re = /\^BC[^\n\r]*\^FD([^\^\s]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(conteudo)) !== null) {
    const t = m[1].replace(/\D/g, "");
    if (t) out.push(t);
  }
  return out;
}

function nomeSeguro(nome: string): string {
  return nome.replace(/[^a-zA-Z0-9._-]/g, "_");
}

export async function importarZplLote(
  input: { arquivos: ArquivoZpl[]; pedidoIdsSelecionados?: number[] },
  usuarioId: number
) {
  const pendentes: { pedidoId: number; numeroPedido: string; url: string; nomeArquivo: string }[] = [];
  const naoVinculados: string[] = [];
  const detalhes: any[] = [];
  type Grupo = { chave: string; pedidos: any[]; arquivos: ArquivoZpl[] };
  const grupos = new Map<string, Grupo>();
  const semMatch: ArquivoZpl[] = [];
  let totalEtiquetas = 0;

  for (let i = 0; i < input.arquivos.length; i++) {
    const arq = input.arquivos[i];
    const conteudo = arq.conteudo ?? "";
    if (Buffer.byteLength(conteudo, "utf-8") > 15 * 1024 * 1024) {
      naoVinculados.push(arq.nomeArquivo);
      continue;
    }
    let etiquetas: any[] = [];
    try {
      etiquetas = await extrairEtiquetasShopeeZpl([{ name: arq.nomeArquivo, content: conteudo }]);
    } catch {
      etiquetas = [];
    }
    const rastreios = new Set<string>();
    for (const e of etiquetas) if (e?.trackingNorm) rastreios.add(String(e.trackingNorm));
    for (const t of extrairRastreiosMl(conteudo)) rastreios.add(t);
    totalEtiquetas += Math.max(etiquetas.length, rastreios.size, 1);
    if (rastreios.size === 0) rastreios.add("");

    let matchedAny = false;
    for (const rastreio of rastreios) {
      let pedido: any = null;
      if (rastreio) {
        pedido = await buscarPedidoPorNumeroOuRastreio(rastreio);
        if (!pedido) pedido = await buscarPedidoPorRastreioPrefixo(rastreio);
      }
      if (!pedido) {
        const tokens = arq.nomeArquivo.match(/\d{4,}/g) ?? [];
        for (const t of tokens) {
          pedido = await buscarPedidoPorNumeroOuRastreio(t);
          if (pedido) break;
        }
      }
      if (!pedido && input.pedidoIdsSelecionados && input.pedidoIdsSelecionados.length === input.arquivos.length) {
        pedido = await getPedidoById(input.pedidoIdsSelecionados[i]);
      }
      if (pedido) {
        matchedAny = true;
        const chave = String(pedido.clienteNome || pedido.cpfCnpjComprador || `pedido-${pedido.id}`).trim().toLowerCase() || `pedido-${pedido.id}`;
        let g = grupos.get(chave);
        if (!g) {
          g = { chave, pedidos: [], arquivos: [] };
          grupos.set(chave, g);
        }
        if (!g.pedidos.some((p: any) => p.id === pedido.id)) g.pedidos.push(pedido);
        if (!g.arquivos.some((a) => a.nomeArquivo === arq.nomeArquivo)) g.arquivos.push(arq);
      }
    }
    if (!matchedAny) semMatch.push(arq);
  }

  for (const g of grupos.values()) {
    const orders: any[] = [];
    const rastreiosResolvidos: Record<string, string> = {};
    for (const pedido of g.pedidos) {
      const itens = await getItensPedido(pedido.id);
      if (itens.length === 0) {
        orders.push({ order_id: String(pedido.numeroPedido), recipient: pedido.clienteNome || "", sku: "", qty: 1, tracking: pedido.numeroRastreio || "" });
      } else {
        for (const item of itens) {
          orders.push({ order_id: String(pedido.numeroPedido), recipient: pedido.clienteNome || "", sku: item.skuAnuncio || "", qty: Number(item.quantidade || 1), tracking: pedido.numeroRastreio || "" });
        }
      }
      if (pedido.numeroRastreio) rastreiosResolvidos[String(pedido.numeroPedido)] = String(pedido.numeroRastreio);
    }
    const numeros = g.pedidos.map((p: any) => String(p.numeroPedido)).join("-");
    const nomePdf = `etiquetas/${Date.now()}-personalizada-${numeros}.pdf`.replace(/[^a-zA-Z0-9._/-]/g, "_");
    let url = "";
    let nomeArquivoFinal = g.arquivos[0]?.nomeArquivo ?? "etiqueta.zpl";
    try {
      const { pdfBuffer } = await gerarEtiquetas(
        orders,
        g.arquivos.map((a) => ({ name: a.nomeArquivo, content: a.conteudo })),
        rastreiosResolvidos
      );
      const stored = await storagePut(nomePdf, pdfBuffer, "application/pdf");
      url = stored.url;
      nomeArquivoFinal = nomePdf.split("/").pop() as string;
    } catch {
      const zplNome = nomeSeguro(g.arquivos[0]?.nomeArquivo ?? "etiqueta.zpl");
      const stored = await storagePut(
        `etiquetas/${Date.now()}-zpl-${zplNome}`,
        Buffer.from(g.arquivos.map((a) => a.conteudo).join("\n"), "utf-8"),
        "text/plain"
      );
      url = stored.url;
      nomeArquivoFinal = zplNome;
    }
    for (const pedido of g.pedidos) {
      pendentes.push({ pedidoId: pedido.id, numeroPedido: String(pedido.numeroPedido), url, nomeArquivo: nomeArquivoFinal });
    }
    detalhes.push({ comprador: g.chave, pedidoIds: g.pedidos.map((p: any) => p.id), arquivosZpl: g.arquivos.map((a) => a.nomeArquivo), url });
  }

  for (const s of semMatch) {
    try {
      await storagePut(`etiquetas/${Date.now()}-zpl-naovinculado-${nomeSeguro(s.nomeArquivo)}`, Buffer.from(s.conteudo, "utf-8"), "text/plain");
    } catch {
      // segue apenas listado como nao vinculado
    }
    naoVinculados.push(s.nomeArquivo);
  }

  const lote = await criarLoteEtiquetas({
    nomeArquivoExcel: input.arquivos[0]?.nomeArquivo ?? null,
    arquivos: [...pendentes, ...detalhes] as any,
    totalPedidos: totalEtiquetas,
    pedidosProcessados: pendentes.length,
    pedidosIgnorados: naoVinculados.length,
    status: "concluido",
    usuarioId,
  });
  for (const p of pendentes) await anexarEtiquetaAoPedido(p.pedidoId, p.url, p.nomeArquivo, lote.id);
  return { loteId: lote.id, vinculados: pendentes, naoVinculados, total: totalEtiquetas };
}
