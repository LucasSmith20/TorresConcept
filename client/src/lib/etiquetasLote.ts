/**
 * Lote de etiquetas Shopee + Torres Concept — roda 100% no navegador.
 *
 * Fluxo (mesma lógica do App.py):
 *  1. Lê os ZIPs/TXT de ZPL da Shopee (Meus Relatórios) e a planilha exportada de pedidos
 *  2. Decodifica cada etiqueta ZPL (~DG ... :Z64:) para imagem e lê o rastreio pelo QR
 *  3. Vincula etiqueta ↔ pedido PELO RASTREIO (nunca pela ordem)
 *  4. Gera a etiqueta personalizada Torres (1 por item/SKU) — layout do App.py
 *  5. Monta 1 PDF por pedido (Torres..., Shopee) em 100x150 mm
 *
 * Tudo que é pesado (descompactar, desenhar, PDF) acontece aqui, no PC de quem sobe.
 * O servidor só guarda o PDF, vincula ao pedido e controla a impressão.
 */
import * as XLSX from "xlsx";
import jsQR from "jsqr";
import QRCode from "qrcode";
import * as bwipjs from "bwip-js/browser";
import { PDFDocument } from "pdf-lib";
import { SKU_MAP, SKUS_PRE_EMBALADOS, QR_AVALIACAO_SHOPEE } from "./skuMapEtiquetas";

// ───────────────────────────── tipos ─────────────────────────────
export interface ItemPlanilha {
  sku: string;
  quantidade: number;
  nome: string;
}
export interface PedidoPlanilha {
  numeroPedido: string;
  numeroRastreio: string;
  clienteNome: string;
  itens: ItemPlanilha[];
}
export interface EtiquetaOficial {
  arquivo: string;
  sequencia: number;
  rastreio: string; // normalizado
  canvas: HTMLCanvasElement; // tamanho nativo do ZPL
}
export interface PedidoComEtiqueta {
  numeroPedido: string;
  numeroRastreio: string;
  clienteNome: string;
  itens: ItemPlanilha[];
  pdfBase64: string;
  skusSemMapa: string[];
}
export interface ResultadoLote {
  pedidos: PedidoComEtiqueta[];
  etiquetasLidas: number;
  arquivosZpl: string[];
  /** etiquetas oficiais cujo rastreio não achou pedido (nem na planilha, nem no sistema) */
  sobras: { arquivo: string; sequencia: number; rastreio: string }[];
  /** etiquetas em que o QR não pôde ser lido */
  semRastreio: { arquivo: string; sequencia: number }[];
  /** pedidos da planilha (status A Enviar) que ficaram sem etiqueta oficial */
  pedidosSemEtiqueta: string[];
  skusSemMapa: string[];
}
export type BuscarNoSistema = (
  rastreios: string[]
) => Promise<PedidoPlanilha[]>;
export type Progresso = (msg: string, atual?: number, total?: number) => void;

// ───────────────────────────── utilitários ─────────────────────────────
const W = 800;
const H = 1200;

export function normalizarRastreio(valor: unknown): string {
  const v = String(valor ?? "").trim();
  if (!v || ["nan", "none", "-"].includes(v.toLowerCase())) return "";
  return v.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
}
function normalizarPedido(valor: unknown): string {
  return String(valor ?? "").trim().replace(/[^A-Za-z0-9]/g, "").toUpperCase();
}
function chaveColuna(txt: unknown): string {
  return String(txt ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
}
const STOPWORDS_NOME = new Set(["sr", "sra", "srta", "senhor", "senhora", "dona", "dr", "dra", "de", "da", "do", "das", "dos", "e"]);
function nomeFormatado(nome: string): string {
  const n = String(nome ?? "").trim().toLowerCase().replace(/\s+/g, " ");
  if (!n || n === "nan" || n === "none") return "Cliente";
  return n
    .split(" ")
    .map((p) => (STOPWORDS_NOME.has(p) ? p : p.charAt(0).toUpperCase() + p.slice(1)))
    .join(" ");
}
function primeiroNome(nome: string): string {
  const n = nomeFormatado(nome);
  return n.toLowerCase() === "cliente" ? "Cliente" : n.split(" ")[0];
}
function limparSku(sku: unknown): string {
  const s = String(sku ?? "").replace(/\s+/g, "");
  return ["nan", "none"].includes(s.toLowerCase()) ? "" : s;
}
function toBase64(bytes: Uint8Array): string {
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + chunk)));
  }
  return btoa(bin);
}
function novoCanvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);
  return { c, ctx };
}
function canvasParaPng(c: HTMLCanvasElement): Promise<Uint8Array> {
  return new Promise((resolve, reject) =>
    c.toBlob(async (b) => (b ? resolve(new Uint8Array(await b.arrayBuffer())) : reject(new Error("Falha ao gerar PNG"))), "image/png")
  );
}
const esperar = () => new Promise((r) => setTimeout(r, 0)); // deixa a tela respirar entre etiquetas

// ───────────────────────────── 1. leitura de arquivos ─────────────────────────────
/** Expande ZIPs (inclusive ZIP dentro de ZIP) e devolve os textos ZPL encontrados. */
export async function lerArquivosZpl(files: File[]): Promise<{ nome: string; conteudo: string }[]> {
  const saida: { nome: string; conteudo: string }[] = [];
  const decoder = new TextDecoder("utf-8");

  const lerZip = (nomeZip: string, bytes: Uint8Array) => {
    const cfb = XLSX.CFB.read(bytes, { type: "array" });
    cfb.FileIndex.forEach((entry: any, i: number) => {
      if (!entry || entry.type !== 2 || !entry.content) return; // 2 = arquivo
      const nome = String(cfb.FullPaths[i] ?? entry.name).split("/").pop() || entry.name;
      const conteudo = entry.content instanceof Uint8Array ? entry.content : new Uint8Array(entry.content);
      if (/\.zip$/i.test(nome)) lerZip(nome, conteudo);
      else if (/\.(txt|zpl)$/i.test(nome) || decoder.decode(conteudo.subarray(0, 200)).includes("^XA") || decoder.decode(conteudo.subarray(0, 200)).includes("~DG"))
        saida.push({ nome: `${nomeZip}/${nome}`, conteudo: decoder.decode(conteudo) });
    });
  };

  for (const f of files) {
    const bytes = new Uint8Array(await f.arrayBuffer());
    if (/\.zip$/i.test(f.name)) lerZip(f.name, bytes);
    else saida.push({ nome: f.name, conteudo: decoder.decode(bytes) });
  }
  return saida;
}

/** Lê a planilha exportada da Shopee (Meus Pedidos › Exportar). Mesmas colunas aceitas pelo App.py. */
export async function lerPlanilhaShopee(file: File): Promise<PedidoPlanilha[]> {
  const wb = XLSX.read(new Uint8Array(await file.arrayBuffer()), { type: "array" });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const linhas: unknown[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "", raw: false });

  // acha a linha do cabeçalho (às vezes não é a primeira)
  let header = 0;
  for (let i = 0; i < Math.min(12, linhas.length); i++) {
    const chaves = new Set((linhas[i] ?? []).map(chaveColuna));
    if ((chaves.has("iddopedido") || chaves.has("ndopedido") || chaves.has("numerodopedido")) && (chaves.has("numerodereferenciasku") || chaves.has("sellersku") || chaves.has("ndereferenciadoskuprincipal"))) {
      header = i;
      break;
    }
  }
  const cab = (linhas[header] ?? []).map(chaveColuna);
  const col = (...nomes: string[]) => {
    for (const n of nomes) {
      const i = cab.indexOf(chaveColuna(n));
      if (i >= 0) return i;
    }
    return -1;
  };
  const cPedido = col("ID do pedido", "N.º do pedido", "Nº do pedido", "Número do pedido", "Order ID");
  const cNome = col("Nome do destinatário", "Destinatário", "Nome do comprador", "Comprador", "Buyer Name");
  const cSku = col("Número de referência SKU", "Nº de referência do SKU principal", "Número de referência do SKU principal", "SKU", "Seller SKU");
  const cQtd = col("Quantidade", "Quantity", "Qtd");
  const cRastreio = col("Número de rastreamento", "Numero de rastreamento", "Código de rastreamento", "Tracking Number");
  const cProduto = col("Nome do Produto", "Produto", "Product Name");
  const cEnvio = col("Opção de envio", "Shipping Option", "Canal de envio");
  const cFbs = col("Pedido FBS", "FBS");
  if (cPedido < 0 || cSku < 0) throw new Error("Planilha não reconhecida: faltam as colunas 'ID do pedido' e/ou 'Número de referência SKU'. Use a planilha exportada em Meus Pedidos › Exportar.");

  const mapa = new Map<string, PedidoPlanilha>();
  for (const l of linhas.slice(header + 1)) {
    const numero = normalizarPedido(l[cPedido]);
    if (!numero) continue;
    // mesmo filtro do App.py: Full / FBS não passam pela expedição da loja
    if (cEnvio >= 0 && String(l[cEnvio]).trim().toLowerCase() === "full") continue;
    if (cFbs >= 0 && String(l[cFbs]).trim().toLowerCase() === "yes") continue;
    const sku = limparSku(l[cSku]);
    const qtd = Math.max(1, parseInt(String(l[cQtd] ?? "1").replace(",", "."), 10) || 1);
    let p = mapa.get(numero);
    if (!p) {
      p = {
        numeroPedido: numero,
        numeroRastreio: cRastreio >= 0 ? normalizarRastreio(l[cRastreio]) : "",
        clienteNome: cNome >= 0 ? nomeFormatado(String(l[cNome])) : "",
        itens: [],
      };
      mapa.set(numero, p);
    }
    if (sku || cProduto >= 0) p.itens.push({ sku, quantidade: qtd, nome: cProduto >= 0 ? String(l[cProduto]) : "" });
  }
  return Array.from(mapa.values());
}

// ───────────────────────────── 2. ZPL → imagem + rastreio ─────────────────────────────
const ZPL_PATTERN = /~DG[^,]+,(\d+),(\d+),:Z64:([A-Za-z0-9+/=\r\n]+):[A-Fa-f0-9]{4}/g;

async function inflar(dados: Uint8Array, formato: "deflate" | "deflate-raw"): Promise<Uint8Array> {
  const stream = new Blob([dados as BlobPart]).stream().pipeThrough(new DecompressionStream(formato));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
async function decodificarZ64(b64: string): Promise<Uint8Array> {
  const bin = atob(b64.replace(/[\r\n\s]/g, ""));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  try {
    return await inflar(bytes, "deflate");
  } catch {
    return await inflar(bytes, "deflate-raw");
  }
}
function lerQr(rgba: Uint8ClampedArray, w: number, h: number): string {
  const tentar = (x: number, y: number, cw: number, ch: number) => {
    const crop = new Uint8ClampedArray(cw * ch * 4);
    for (let row = 0; row < ch; row++) crop.set(rgba.subarray(((y + row) * w + x) * 4, ((y + row) * w + x + cw) * 4), row * cw * 4);
    const r = jsQR(crop, cw, ch, { inversionAttempts: "dontInvert" });
    return r?.data ? normalizarRastreio(r.data) : "";
  };
  // a etiqueta Shopee tem 3 QR iguais (topo direito, meio esquerdo, rodapé) — todos com o rastreio
  return (
    tentar(Math.floor(w * 0.68), 0, w - Math.floor(w * 0.68), Math.floor(h * 0.26)) ||
    tentar(0, Math.floor(h * 0.22), Math.floor(w * 0.45), Math.floor(h * 0.25)) ||
    tentar(Math.floor(w * 0.55), Math.floor(h * 0.62), Math.floor(w * 0.35), Math.floor(h * 0.22)) ||
    tentar(0, 0, w, h)
  );
}

export async function extrairEtiquetasOficiais(arquivos: { nome: string; conteudo: string }[], progresso?: Progresso): Promise<EtiquetaOficial[]> {
  const blocos: { arquivo: string; total: number; bpl: number; z64: string }[] = [];
  for (const a of arquivos) {
    ZPL_PATTERN.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = ZPL_PATTERN.exec(a.conteudo)) !== null) blocos.push({ arquivo: a.nome, total: +m[1], bpl: +m[2], z64: m[3] });
  }
  const saida: EtiquetaOficial[] = [];
  for (let i = 0; i < blocos.length; i++) {
    const b = blocos[i];
    progresso?.("Decodificando etiquetas da Shopee", i + 1, blocos.length);
    const bytes = await decodificarZ64(b.z64);
    const w = b.bpl * 8;
    const h = Math.floor(b.total / b.bpl);
    const rgba = new Uint8ClampedArray(w * h * 4).fill(255);
    for (let y = 0; y < h; y++) {
      for (let xb = 0; xb < b.bpl; xb++) {
        const byte = bytes[y * b.bpl + xb] ?? 0;
        if (!byte) continue;
        for (let bit = 0; bit < 8; bit++) {
          if (byte & (0x80 >> bit)) {
            const idx = (y * w + xb * 8 + bit) * 4;
            rgba[idx] = rgba[idx + 1] = rgba[idx + 2] = 0;
          }
        }
      }
    }
    const { c, ctx } = novoCanvas(w, h);
    ctx.putImageData(new ImageData(rgba, w, h), 0, 0);
    saida.push({ arquivo: b.arquivo, sequencia: i + 1, rastreio: lerQr(rgba, w, h), canvas: c });
    await esperar();
  }
  return saida;
}

// ───────────────────────────── 3. etiqueta Torres (layout do App.py) ─────────────────────────────
let recursos: Promise<{ logoTorres: HTMLImageElement | null; logoShopee: HTMLImageElement | null; qr: HTMLCanvasElement }> | null = null;
function carregarImagem(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}
function carregarRecursos() {
  if (!recursos) {
    recursos = (async () => {
      try {
        const fonte = new FontFace("Corinthia", "url(/Corinthia-Bold.ttf)", { weight: "700" });
        document.fonts.add(await fonte.load());
      } catch {
        /* sem a fonte cursiva, usa serif itálico */
      }
      const [logoTorres, logoShopee] = await Promise.all([carregarImagem("/LogoLoja_Termica.png"), carregarImagem("/LogoShope.png")]);
      const qr = await QRCode.toCanvas(QR_AVALIACAO_SHOPEE, { errorCorrectionLevel: "M", margin: 1, width: 130 });
      return { logoTorres, logoShopee, qr };
    })();
  }
  return recursos;
}
const ARIAL = "Arial, Helvetica, sans-serif";
function colarCentro(ctx: CanvasRenderingContext2D, img: HTMLImageElement | null, cx: number, y: number, maxW: number, maxH: number) {
  if (!img) return;
  const s = Math.min(1, maxW / img.width, maxH / img.height);
  ctx.drawImage(img, cx - (img.width * s) / 2, y, img.width * s, img.height * s);
}
function linha(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, lw = 2, cor = "#000") {
  ctx.strokeStyle = cor;
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}
function caixa(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, r: number, lw = 2) {
  ctx.strokeStyle = "#000";
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.roundRect(x1, y1, x2 - x1, y2 - y1, r);
  ctx.stroke();
}
function texto(ctx: CanvasRenderingContext2D, t: string, x: number, y: number, fonte: string, align: CanvasTextAlign = "center") {
  ctx.font = fonte;
  ctx.fillStyle = "#000";
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillText(t, x, y);
}
function multilinha(ctx: CanvasRenderingContext2D, linhas: string[], x: number, yCentro: number, fonte: string, alturaLinha: number, align: CanvasTextAlign = "center") {
  const y0 = yCentro - ((linhas.length - 1) * alturaLinha) / 2;
  linhas.forEach((l, i) => texto(ctx, l, x, y0 + i * alturaLinha, fonte, align));
}
function ajustarFonte(ctx: CanvasRenderingContext2D, t: string, peso: string, inicio: number, maxW: number, min = 12) {
  for (let s = inicio; s >= min; s--) {
    ctx.font = `${peso} ${s}px ${ARIAL}`;
    if (ctx.measureText(t).width <= maxW) return ctx.font;
  }
  return `${peso} ${min}px ${ARIAL}`;
}
function quebrarPorLargura(ctx: CanvasRenderingContext2D, t: string, maxW: number): string[] {
  const out: string[] = [];
  let atual = "";
  for (const p of t.split(/\s+/).filter(Boolean)) {
    const teste = atual ? `${atual} ${p}` : p;
    if (ctx.measureText(teste).width <= maxW || !atual) atual = teste;
    else {
      out.push(atual);
      atual = p;
    }
  }
  if (atual) out.push(atual);
  return out;
}
function quebrarPorCaracteres(t: string, largura: number): string[] {
  const out: string[] = [];
  for (const parte of t.split("\n")) {
    let atual = "";
    for (const p of parte.split(/\s+/).filter(Boolean)) {
      if ((atual + " " + p).trim().length <= largura) atual = (atual + " " + p).trim();
      else {
        if (atual) out.push(atual);
        atual = p;
      }
    }
    out.push(atual);
  }
  return out;
}
/** Dica em até 3 linhas: reduz a fonte de 18 até 13; se ainda não couber, corta com "..." (igual App.py) */
function dicaEmTresLinhas(ctx: CanvasRenderingContext2D, dica: string, maxW: number): { linhas: string[]; fonte: string } {
  const t = dica.replace(/\n/g, " ").replace(/\s+/g, " ").trim();
  for (let s = 18; s >= 13; s--) {
    ctx.font = `${s}px ${ARIAL}`;
    const ls = quebrarPorLargura(ctx, t, maxW);
    if (ls.length <= 3) return { linhas: ls, fonte: ctx.font };
  }
  ctx.font = `13px ${ARIAL}`;
  const ls = quebrarPorLargura(ctx, t, maxW).slice(0, 3);
  let ultima = ls[2];
  while (ctx.measureText(ultima + "...").width > maxW && ultima.length > 5) ultima = ultima.slice(0, -1).trimEnd();
  ls[2] = ultima + "...";
  return { linhas: ls, fonte: ctx.font };
}

export async function desenharEtiquetaTorres(clienteNome: string, skuBruto: string, qtdBruta: number): Promise<HTMLCanvasElement> {
  const r = await carregarRecursos();
  const { c, ctx } = novoCanvas(W, H);
  const sku = limparSku(skuBruto);
  const qtd = Math.max(1, Number(qtdBruta) || 1);
  const [produto, dica] = SKU_MAP[sku] ?? [`Produto não mapeado\nSKU: ${sku}`, "Obrigado pela sua compra! Seu pedido foi separado com carinho pela nossa equipe."];
  const nome = primeiroNome(clienteNome);

  // topo: logos
  colarCentro(ctx, r.logoTorres, 190, 22, 265, 160);
  colarCentro(ctx, r.logoShopee, 610, 22, 265, 160);
  linha(ctx, 400, 30, 400, 170);

  // saudação
  const script = document.fonts.check("700 44px Corinthia") ? `700 44px Corinthia` : `italic 36px Georgia, serif`;
  multilinha(ctx, [`Olá, ${nome}!`, "Chegou tudo certinho?"], W / 2, 225, script, 46);
  linha(ctx, 65, 320, 735, 320);

  // produto + código de barras do SKU
  const titulo = (qtd > 1 ? `${qtd} ${produto}` : produto).replace(/\n/g, " ");
  ctx.font = ajustarFonte(ctx, titulo, "bold", 30, 700);
  texto(ctx, titulo, W / 2, 370, ctx.font);
  try {
    const bc = document.createElement("canvas");
    bwipjs.toCanvas(bc, { bcid: "code128", text: sku || "SEM-CODIGO", scale: 2, height: 12, includetext: false });
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(bc, (W - 420) / 2, 415, 420, 86);
    ctx.imageSmoothingEnabled = true;
  } catch {
    /* SKU com caractere inválido para code128: segue sem código */
  }
  linha(ctx, 65, 525, 735, 525);

  // box Cliente | Produto | Quantidade
  const by = 545;
  caixa(ctx, 50, by, 750, by + 108, 10);
  linha(ctx, 210, by + 10, 210, by + 98, 1);
  linha(ctx, 610, by + 10, 610, by + 98, 1);
  texto(ctx, "Cliente", 130, by + 28, `21px ${ARIAL}`);
  texto(ctx, nome.length <= 12 ? nome : nome.slice(0, 12) + "...", 130, by + 72, `bold 22px ${ARIAL}`);
  texto(ctx, "Produto", 410, by + 24, `21px ${ARIAL}`);
  multilinha(ctx, quebrarPorCaracteres(produto, 33).slice(0, 2), 410, by + 70, `bold 18px ${ARIAL}`, 21);
  texto(ctx, "Quantidade", 680, by + 28, `21px ${ARIAL}`);
  texto(ctx, String(qtd), 680, by + 72, `bold 22px ${ARIAL}`);

  // box dica
  const dy = 675;
  caixa(ctx, 50, dy, 750, dy + 125, 10);
  const bronze = "rgb(120,80,35)";
  ctx.strokeStyle = bronze;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(101, dy + 55, 21, 21, 0, 0, Math.PI * 2);
  ctx.stroke();
  linha(ctx, 101, dy + 76, 101, dy + 95, 3, bronze);
  linha(ctx, 90, dy + 95, 113, dy + 95, 3, bronze);
  linha(ctx, 94, dy + 102, 109, dy + 102, 2, bronze);
  texto(ctx, "Dica para melhores resultados:", 435, dy + 26, `bold 27px ${ARIAL}`);
  const d = dicaEmTresLinhas(ctx, dica, 560);
  const tam = parseInt(d.fonte, 10) || 16;
  multilinha(ctx, d.linhas, 435, dy + 80, d.fonte, tam + 5);

  // box avaliação
  const ay = 820;
  caixa(ctx, 50, ay, 750, ay + 190, 10);
  const tx = 170;
  texto(ctx, "☆", 95, ay + 38, `44px ${ARIAL}`);
  texto(ctx, "Gostou do produto?", tx, ay + 25, `bold 22px ${ARIAL}`, "left");
  texto(ctx, "Avalie com 5 estrelas e ajude nossa marca a crescer!", tx, ay + 53, `17px ${ARIAL}`, "left");
  ctx.strokeStyle = "#000";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(95, ay + 95, 22, 14, 0, 0, Math.PI * 2);
  ctx.stroke();
  linha(ctx, 85, ay + 106, 75, ay + 120);
  linha(ctx, 75, ay + 120, 93, ay + 110);
  texto(ctx, "Dúvidas ou problemas?", tx, ay + 85, `bold 22px ${ARIAL}`, "left");
  texto(ctx, "Fale com a gente no chat antes de avaliar.", tx, ay + 113, `17px ${ARIAL}`, "left");
  caixa(ctx, 75, ay + 133, 115, ay + 173, 6);
  linha(ctx, 85, ay + 153, 93, ay + 162, 3);
  linha(ctx, 93, ay + 162, 108, ay + 143, 3);
  texto(ctx, "Sua opinião faz diferença!", tx, ay + 140, `bold 22px ${ARIAL}`, "left");
  texto(ctx, "Seu feedback é muito importante para nós.", tx, ay + 168, `17px ${ARIAL}`, "left");

  // QR de avaliação
  const qy = 1035;
  caixa(ctx, 55, qy - 5, 195, qy + 135, 6);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(r.qr, 60, qy, 130, 130);
  ctx.imageSmoothingEnabled = true;
  linha(ctx, 245, qy, 245, qy + 130);
  multilinha(ctx, ["Aponte a câmera do celular", "para avaliar sua compra", "no Shopee."], 295, qy + 65, `21px ${ARIAL}`, 27, "left");

  // rodapé
  linha(ctx, 60, 1187, 300, 1187);
  linha(ctx, 500, 1187, 740, 1187);
  texto(ctx, "TORRES CONCEPT", W / 2, 1187, `bold 18px ${ARIAL}`);
  return c;
}

/** Item pré-embalado: não gera Torres; marca a etiqueta oficial com faixa no rodapé (igual App.py) */
function marcarPreEmbalado(oficial: HTMLCanvasElement, itens: { sku: string; quantidade: number }[]): HTMLCanvasElement {
  const { c, ctx } = novoCanvas(oficial.width, oficial.height);
  ctx.drawImage(oficial, 0, 0);
  ctx.save();
  ctx.scale(oficial.width / W, oficial.height / H);
  for (const it of itens.slice(0, 1)) {
    ctx.fillStyle = "#fff";
    ctx.fillRect(35, 1080, W - 70, 115);
    ctx.strokeStyle = "#000";
    ctx.lineWidth = 4;
    ctx.strokeRect(35, 1080, W - 70, 115);
    texto(ctx, "ITEM PRÉ-EMBALADO", W / 2, 1105, `bold 34px ${ARIAL}`);
    const t = `${SKUS_PRE_EMBALADOS[it.sku] ?? it.sku}  |  QTD: ${it.quantidade}`;
    texto(ctx, t, W / 2, 1148, ajustarFonte(ctx, t, "bold", 40, W - 100, 24));
    texto(ctx, `SKU: ${it.sku}`, W / 2, 1180, `18px ${ARIAL}`);
  }
  ctx.restore();
  return c;
}

// ───────────────────────────── 4. PDF por pedido ─────────────────────────────
const PAGINA = [283.46, 425.2] as const; // 100 x 150 mm em pontos
async function montarPdf(canvases: HTMLCanvasElement[]): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  for (const cv of canvases) {
    const png = await pdf.embedPng(await canvasParaPng(cv));
    const page = pdf.addPage([PAGINA[0], PAGINA[1]]);
    const s = Math.min(PAGINA[0] / png.width, PAGINA[1] / png.height);
    const w = png.width * s;
    const h = png.height * s;
    page.drawImage(png, { x: (PAGINA[0] - w) / 2, y: (PAGINA[1] - h) / 2, width: w, height: h });
  }
  return pdf.save();
}

// ───────────────────────────── 5. orquestração ─────────────────────────────
function casaRastreio(a: string, b: string) {
  return !!a && !!b && (a === b || a.startsWith(b) || b.startsWith(a));
}

export async function processarLoteEtiquetas(
  arquivosZpl: File[],
  planilha: File | null,
  buscarNoSistema: BuscarNoSistema,
  progresso?: Progresso
): Promise<ResultadoLote> {
  progresso?.("Lendo arquivos");
  const textos = await lerArquivosZpl(arquivosZpl);
  if (textos.length === 0) throw new Error("Nenhum arquivo ZPL encontrado. Selecione os ZIPs/TXT baixados em Meus Relatórios.");
  const doPlanilha = planilha ? await lerPlanilhaShopee(planilha) : [];

  const oficiais = await extrairEtiquetasOficiais(textos, progresso);
  if (oficiais.length === 0) throw new Error("Os arquivos não têm etiquetas Shopee no formato ZPL (~DG/Z64). Confira se a impressora térmica está ligada nas Configurações de Envio da Shopee.");

  // índice de pedidos por rastreio: planilha primeiro, depois o que já está no sistema
  const pedidosPorRastreio: PedidoPlanilha[] = doPlanilha.filter((p) => p.numeroRastreio);
  const achar = (rastreio: string) => pedidosPorRastreio.find((p) => casaRastreio(p.numeroRastreio, rastreio));
  const faltando = oficiais.filter((e) => e.rastreio && !achar(e.rastreio)).map((e) => e.rastreio);
  if (faltando.length > 0) {
    progresso?.("Procurando no sistema os pedidos que não estão na planilha");
    for (let i = 0; i < faltando.length; i += 200) pedidosPorRastreio.push(...(await buscarNoSistema(faltando.slice(i, i + 200))));
  }

  const usados = new Set<string>();
  const pedidos: PedidoComEtiqueta[] = [];
  const sobras: ResultadoLote["sobras"] = [];
  const semRastreio: ResultadoLote["semRastreio"] = [];
  const skusSemMapaTodos = new Set<string>();

  for (let i = 0; i < oficiais.length; i++) {
    const e = oficiais[i];
    progresso?.("Gerando etiquetas personalizadas", i + 1, oficiais.length);
    if (!e.rastreio) {
      semRastreio.push({ arquivo: e.arquivo, sequencia: e.sequencia });
      continue;
    }
    const ped = achar(e.rastreio);
    if (!ped || usados.has(ped.numeroPedido)) {
      sobras.push({ arquivo: e.arquivo, sequencia: e.sequencia, rastreio: e.rastreio });
      continue;
    }
    usados.add(ped.numeroPedido);

    const paginas: HTMLCanvasElement[] = [];
    const preEmbalados: { sku: string; quantidade: number }[] = [];
    const skusSemMapa: string[] = [];
    for (const it of ped.itens.length ? ped.itens : [{ sku: "", quantidade: 1, nome: "" }]) {
      const sku = limparSku(it.sku);
      if (SKUS_PRE_EMBALADOS[sku]) {
        preEmbalados.push({ sku, quantidade: it.quantidade });
        continue;
      }
      if (!SKU_MAP[sku]) {
        skusSemMapa.push(sku || "(vazio)");
        skusSemMapaTodos.add(sku || "(vazio)");
      }
      paginas.push(await desenharEtiquetaTorres(ped.clienteNome, sku, it.quantidade));
    }
    paginas.push(preEmbalados.length ? marcarPreEmbalado(e.canvas, preEmbalados) : e.canvas);

    pedidos.push({
      numeroPedido: ped.numeroPedido,
      numeroRastreio: e.rastreio,
      clienteNome: ped.clienteNome,
      itens: ped.itens,
      pdfBase64: toBase64(await montarPdf(paginas)),
      skusSemMapa,
    });
    await esperar();
  }

  const comEtiqueta = new Set(pedidos.map((p) => p.numeroPedido));
  return {
    pedidos,
    etiquetasLidas: oficiais.length,
    arquivosZpl: textos.map((t) => t.nome),
    sobras,
    semRastreio,
    pedidosSemEtiqueta: doPlanilha.filter((p) => !comEtiqueta.has(p.numeroPedido)).map((p) => p.numeroPedido),
    skusSemMapa: Array.from(skusSemMapaTodos),
  };
}

/** Junta vários PDFs (base64) num só, para mandar para a térmica de uma vez. */
export async function juntarPdfs(base64s: string[]): Promise<Blob> {
  const final = await PDFDocument.create();
  for (const b64 of base64s) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const doc = await PDFDocument.load(bytes);
    const paginas = await final.copyPages(doc, doc.getPageIndices());
    paginas.forEach((p) => final.addPage(p));
  }
  return new Blob([(await final.save()) as BlobPart], { type: "application/pdf" });
}
