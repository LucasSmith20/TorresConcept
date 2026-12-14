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
import { createWorker, type Worker as OcrWorker } from "tesseract.js";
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
  pedidoLido?: string; // nº do pedido lido (OCR) no bloco DESTINATÁRIO
  nomeLido?: string; // nome do destinatário lido (OCR)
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
  /** etiquetas que não acharam pedido (nem pelo nº do pedido, nem pelo rastreio) */
  sobras: { arquivo: string; sequencia: number; rastreio: string; pedidoLido: string; pdfBase64: string; nomeLido: string }[];
  /** etiquetas em que nem o QR nem o nº do pedido puderam ser lidos */
  semRastreio: { arquivo: string; sequencia: number }[];
  /** quantos pedidos foram achados pelo nº do pedido impresso na etiqueta */
  vinculadosPorNumero: number;
  /** pedidos da planilha (status A Enviar) que ficaram sem etiqueta oficial */
  pedidosSemEtiqueta: string[];
  skusSemMapa: string[];
  /** SKUs sem texto + nome do anúncio, para criar a sugestão de título/dica */
  skusSemMapaDetalhe: { sku: string; nome: string }[];
}
export type BuscarNoSistema = (q: { rastreios?: string[]; numeros?: string[] }) => Promise<PedidoPlanilha[]>;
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
// ───────────────────────────── 3. leitura do nº do pedido e do nome (OCR) ─────────────────────────────
// A etiqueta da Shopee traz o nº do pedido e o nome do destinatário só como imagem
// (os QR codes têm apenas o rastreio). Lemos o bloco DESTINATÁRIO com OCR.
let ocr: Promise<OcrWorker> | null = null;
function ocrWorker() {
  if (!ocr) {
    ocr = (async () => {
      const w = await createWorker("por");
      await w.setParameters({ tessedit_pageseg_mode: "6" as never });
      return w;
    })();
  }
  return ocr;
}
async function encerrarOcr() {
  if (ocr) {
    const w = await ocr.catch(() => null);
    ocr = null;
    await w?.terminate().catch(() => undefined);
  }
}

/** Lê "Nome do destinatário" e "Pedido: XXXXXXXX" do topo da etiqueta Shopee. */
export async function lerDestinatario(etq: HTMLCanvasElement): Promise<{ pedido: string; nome: string }> {
  const fx = etq.width / W;
  const fy = etq.height / H;
  // bloco DESTINATÁRIO: x 20–570, y 70–285 (em 800x1200)
  const sx = 20 * fx, sy = 70 * fy, sw = 550 * fx, sh = 215 * fy;
  const { c, ctx } = novoCanvas(Math.round(sw * 2), Math.round(sh * 2));
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(etq, sx, sy, sw, sh, 0, 0, c.width, c.height);
  const w = await ocrWorker();
  const { data } = await w.recognize(c);
  const texto = data.text ?? "";
  // pega o resto da linha "Pedido:" (o OCR às vezes põe espaço no meio) e corrige a parte da data (só dígitos)
  const m = texto.match(/Pedido\s*[:;.,]?\s*([^\n]{10,30})/i);
  let pedido = m ? normalizarPedido(m[1]) : "";
  if (pedido.length >= 6) {
    const digitos: Record<string, string> = { O: "0", D: "0", Q: "0", I: "1", L: "1", T: "1", Z: "2", S: "5", B: "8", G: "6" };
    pedido = pedido.slice(0, 6).replace(/[A-Z]/g, (ch) => digitos[ch] ?? ch) + pedido.slice(6);
  }
  const linhas = texto.split(/\n/).map((l) => l.trim()).filter(Boolean);
  const linhaNome = linhas.find((l) => /[A-Za-zÀ-ú]{2,}/.test(l) && !/destinat|pedido|bairro|cep/i.test(l)) ?? "";
  const nome = linhaNome.replace(/[^A-Za-zÀ-ú' .-]/g, " ").replace(/\s+/g, " ").trim();
  return { pedido, nome: nome.length >= 3 ? nomeFormatado(nome) : "" };
}

function distancia(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
/** Troca letras que o OCR confunde com números pelo "mesmo" caractere, para comparar sem esse ruído. */
function canonico(t: string): string {
  const mapa: Record<string, string> = { O: "0", Q: "0", D: "0", I: "1", L: "1", J: "1", T: "1", Z: "2", S: "5", B: "8", G: "6" };
  return t.replace(/[OQDILJTZSBG]/g, (c) => mapa[c]);
}
/** Acha o nº do pedido entre os conhecidos: exato, ou com até 2 diferenças (erro de leitura) e sem empate. */
export function resolverNumero(lido: string, conhecidos: string[]): string {
  if (!lido) return "";
  if (conhecidos.includes(lido)) return lido;
  const lidoC = canonico(lido);
  let melhor = "";
  let melhorD = 3;
  let empate = false;
  for (const k of conhecidos) {
    if (Math.abs(k.length - lido.length) > 2) continue;
    const dd = Math.min(distancia(lido, k), distancia(lidoC, canonico(k)));
    if (dd < melhorD) {
      melhor = k;
      melhorD = dd;
      empate = false;
    } else if (dd === melhorD) empate = true;
  }
  if (melhorD <= 2 && !empate) return melhor;
  // formato do nº Shopee (AAMMDD + 8 caracteres): manda para o sistema conferir
  return /^\d{6}[A-Z0-9]{8}$/.test(lido) ? lido : "";
}

// ───────────────────────────── 4. etiqueta Torres (layout do App.py) ─────────────────────────────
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
/** Texto em até N linhas: reduz a fonte de `inicio` até `min`; se ainda não couber, corta com "..." (igual App.py) */
function caberEmLinhas(ctx: CanvasRenderingContext2D, t0: string, maxW: number, maxLinhas = 3, inicio = 18, min = 13): { linhas: string[]; tamanho: number } {
  const t = t0.replace(/\n/g, " ").replace(/\s+/g, " ").trim();
  for (let s = inicio; s >= min; s--) {
    ctx.font = `${s}px ${ARIAL}`;
    const ls = quebrarPorLargura(ctx, t, maxW);
    if (ls.length <= maxLinhas) return { linhas: ls, tamanho: s };
  }
  ctx.font = `${min}px ${ARIAL}`;
  const ls = quebrarPorLargura(ctx, t, maxW).slice(0, maxLinhas);
  let ultima = ls[maxLinhas - 1];
  while (ctx.measureText(ultima + "...").width > maxW && ultima.length > 5) ultima = ultima.slice(0, -1).trimEnd();
  ls[maxLinhas - 1] = ultima + "...";
  return { linhas: ls, tamanho: min };
}

export interface ItemEtiqueta {
  sku: string;
  quantidade: number;
}
const DICA_PADRAO = "Obrigado pela sua compra! Seu pedido foi separado com carinho pela nossa equipe.";
// textos aprovados no sistema (tabela sku_etiquetas) — têm prioridade sobre o SKU_MAP do arquivo
let TEXTOS_APROVADOS: Record<string, [string, string]> = {};
export function definirTextosAprovados(m: Record<string, [string, string]>) {
  TEXTOS_APROVADOS = m;
}
export function temTexto(sku: string) {
  return !!(TEXTOS_APROVADOS[sku] || SKU_MAP[sku]);
}
function dadosSku(sku: string): { produto: string; dica: string; mapeado: boolean } {
  const m = TEXTOS_APROVADOS[sku] ?? SKU_MAP[sku];
  return m ? { produto: m[0], dica: m[1], mapeado: true } : { produto: `Produto não mapeado\nSKU: ${sku}`, dica: DICA_PADRAO, mapeado: false };
}

function desenharLampada(ctx: CanvasRenderingContext2D, dy: number) {
  const bronze = "rgb(120,80,35)";
  ctx.strokeStyle = bronze;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(101, dy + 55, 21, 21, 0, 0, Math.PI * 2);
  ctx.stroke();
  linha(ctx, 101, dy + 76, 101, dy + 95, 3, bronze);
  linha(ctx, 90, dy + 95, 113, dy + 95, 3, bronze);
  linha(ctx, 94, dy + 102, 109, dy + 102, 2, bronze);
}

/** Box de avaliação com até 3 linhas (estrela, balão, check), cada uma com 60 px de altura. */
function desenharAvaliacao(ctx: CanvasRenderingContext2D, ay: number, linhasCabem: number) {
  const n = Math.max(0, Math.min(3, linhasCabem));
  if (n === 0) return;
  caixa(ctx, 50, ay, 750, ay + n * 60 + 10, 10);
  const tx = 170;
  const blocos: [string, string, (y: number) => void][] = [
    ["Gostou do produto?", "Avalie com 5 estrelas e ajude nossa marca a crescer!", (y) => texto(ctx, "☆", 95, y + 13, `44px ${ARIAL}`)],
    ["Dúvidas ou problemas?", "Fale com a gente no chat antes de avaliar.", (y) => {
      ctx.strokeStyle = "#000";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(95, y + 10, 22, 14, 0, 0, Math.PI * 2);
      ctx.stroke();
      linha(ctx, 85, y + 21, 75, y + 35);
      linha(ctx, 75, y + 35, 93, y + 25);
    }],
    ["Sua opinião faz diferença!", "Seu feedback é muito importante para nós.", (y) => {
      caixa(ctx, 75, y - 7, 115, y + 33, 6);
      linha(ctx, 85, y + 13, 93, y + 22, 3);
      linha(ctx, 93, y + 22, 108, y + 3, 3);
    }],
  ];
  blocos.slice(0, n).forEach(([titulo, sub, icone], i) => {
    const y = ay + 25 + i * 60;
    icone(y);
    texto(ctx, titulo, tx, y, `bold 22px ${ARIAL}`, "left");
    texto(ctx, sub, tx, y + 28, `17px ${ARIAL}`, "left");
  });
}

/**
 * Etiqueta personalizada Torres — 1 por pedido.
 *  - 1 produto (mesmo SKU, qualquer quantidade): layout do App.py, com código de barras do SKU.
 *  - 2+ produtos: lista os itens; se as dicas forem iguais, mostra 1 dica; se forem diferentes, 1 dica por produto (até 3).
 */
export async function desenharEtiquetaTorres(clienteNome: string, itensBrutos: ItemEtiqueta[]): Promise<HTMLCanvasElement> {
  const r = await carregarRecursos();
  const { c, ctx } = novoCanvas(W, H);
  const nome = primeiroNome(clienteNome);

  // junta linhas repetidas do mesmo SKU
  const itens: ItemEtiqueta[] = [];
  for (const it of itensBrutos) {
    const sku = limparSku(it.sku);
    const q = Math.max(1, Number(it.quantidade) || 1);
    const ja = itens.find((x) => x.sku === sku);
    if (ja) ja.quantidade += q;
    else itens.push({ sku, quantidade: q });
  }
  if (itens.length === 0) itens.push({ sku: "", quantidade: 1 });
  const multi = itens.length > 1;
  const qtdTotal = itens.reduce((s, i) => s + i.quantidade, 0);

  // topo: logos + saudação (igual App.py)
  colarCentro(ctx, r.logoTorres, 190, 22, 265, 160);
  colarCentro(ctx, r.logoShopee, 610, 22, 265, 160);
  linha(ctx, 400, 30, 400, 170);
  const script = document.fonts.check("700 44px Corinthia") ? `700 44px Corinthia` : `italic 36px Georgia, serif`;
  multilinha(ctx, [`Olá, ${nome}!`, "Chegou tudo certinho?"], W / 2, 225, script, 46);
  linha(ctx, 65, 320, 735, 320);

  // bloco do produto
  if (!multi) {
    const { produto } = dadosSku(itens[0].sku);
    const titulo = (itens[0].quantidade > 1 ? `${itens[0].quantidade} ${produto}` : produto).replace(/\n/g, " ");
    ctx.font = ajustarFonte(ctx, titulo, "bold", 30, 700);
    texto(ctx, titulo, W / 2, 370, ctx.font);
    try {
      const bc = document.createElement("canvas");
      bwipjs.toCanvas(bc, { bcid: "code128", text: itens[0].sku || "SEM-CODIGO", scale: 2, height: 12, includetext: false });
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(bc, (W - 420) / 2, 415, 420, 86);
      ctx.imageSmoothingEnabled = true;
    } catch {
      /* SKU com caractere inválido para code128: segue sem código */
    }
  } else {
    const mostrar = itens.length > 4 ? itens.slice(0, 3) : itens;
    const nLinhas = mostrar.length + (itens.length > 4 ? 1 : 0);
    const yTitulo = 422 - (45 + (nLinhas - 1) * 34) / 2; // centraliza o bloco entre as linhas 320 e 525
    texto(ctx, `Seu pedido · ${itens.length} produtos`, W / 2, yTitulo, `bold 26px ${ARIAL}`);
    mostrar.forEach((it, i) => {
      const t = `${it.quantidade}x  ${dadosSku(it.sku).produto.replace(/\n/g, " ")}`;
      texto(ctx, t, W / 2, yTitulo + 45 + i * 34, ajustarFonte(ctx, t, "bold", 22, 700, 14));
    });
    if (itens.length > 4) texto(ctx, `+ ${itens.length - 3} outros produtos`, W / 2, yTitulo + 45 + 3 * 34, `italic 18px ${ARIAL}`);
  }
  linha(ctx, 65, 525, 735, 525);

  // box Cliente | Produto | Quantidade
  const by = 545;
  caixa(ctx, 50, by, 750, by + 108, 10);
  linha(ctx, 210, by + 10, 210, by + 98, 1);
  linha(ctx, 610, by + 10, 610, by + 98, 1);
  texto(ctx, "Cliente", 130, by + 28, `21px ${ARIAL}`);
  texto(ctx, nome.length <= 12 ? nome : nome.slice(0, 12) + "...", 130, by + 72, `bold 22px ${ARIAL}`);
  texto(ctx, multi ? "Produtos" : "Produto", 410, by + 24, `21px ${ARIAL}`);
  if (multi) texto(ctx, `${itens.length} produtos diferentes`, 410, by + 70, `bold 18px ${ARIAL}`);
  else multilinha(ctx, quebrarPorCaracteres(dadosSku(itens[0].sku).produto, 33).slice(0, 2), 410, by + 70, `bold 18px ${ARIAL}`, 21);
  texto(ctx, "Quantidade", 680, by + 28, `21px ${ARIAL}`);
  texto(ctx, String(multi ? qtdTotal : itens[0].quantidade), 680, by + 72, `bold 22px ${ARIAL}`);

  // dicas: iguais → 1 dica; diferentes → 1 por produto (até 3)
  const dicas: { produto: string; dica: string }[] = [];
  for (const it of itens) {
    const d = dadosSku(it.sku);
    if (!dicas.some((x) => x.dica === d.dica)) dicas.push({ produto: d.produto.split("\n")[0], dica: d.dica });
  }
  const dy = 675;
  let fimDicas: number;
  if (dicas.length === 1) {
    caixa(ctx, 50, dy, 750, dy + 125, 10);
    desenharLampada(ctx, dy);
    texto(ctx, "Dica para melhores resultados:", 435, dy + 26, `bold 27px ${ARIAL}`);
    const d = caberEmLinhas(ctx, dicas[0].dica, 560, 3, 18, 13);
    multilinha(ctx, d.linhas, 435, dy + 80, `${d.tamanho}px ${ARIAL}`, d.tamanho + 5);
    fimDicas = dy + 125;
  } else {
    const lista = dicas.slice(0, 3);
    const alturaBox = 44 + lista.length * 80;
    caixa(ctx, 50, dy, 750, dy + alturaBox, 10);
    desenharLampada(ctx, dy - 8);
    texto(ctx, "Dicas para melhores resultados:", 435, dy + 24, `bold 25px ${ARIAL}`);
    lista.forEach((d, i) => {
      const y = dy + 50 + i * 80;
      texto(ctx, d.produto, 435, y + 6, ajustarFonte(ctx, d.produto, "bold", 16, 560, 12));
      const t = caberEmLinhas(ctx, d.dica, 560, 3, 15, 12);
      t.linhas.forEach((l, k) => texto(ctx, l, 435, y + 26 + k * (t.tamanho + 3), `${t.tamanho}px ${ARIAL}`));
    });
    fimDicas = dy + alturaBox;
  }

  // avaliação: usa o espaço que sobrou até o QR (3 linhas no layout normal)
  const ay = fimDicas + 20;
  desenharAvaliacao(ctx, ay, Math.floor((1015 - ay - 10) / 60));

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

/** Item pré-embalado: não entra na Torres; marca a etiqueta oficial com faixa no rodapé (igual App.py) */
function marcarPreEmbalado(oficial: HTMLCanvasElement, itens: { sku: string; quantidade: number }[]): HTMLCanvasElement {
  const { c, ctx } = novoCanvas(oficial.width, oficial.height);
  ctx.drawImage(oficial, 0, 0);
  ctx.save();
  ctx.scale(oficial.width / W, oficial.height / H);
  const it = itens[0];
  ctx.fillStyle = "#fff";
  ctx.fillRect(35, 1080, W - 70, 115);
  ctx.strokeStyle = "#000";
  ctx.lineWidth = 4;
  ctx.strokeRect(35, 1080, W - 70, 115);
  texto(ctx, "ITEM PRÉ-EMBALADO", W / 2, 1105, `bold 34px ${ARIAL}`);
  const t = `${SKUS_PRE_EMBALADOS[it.sku] ?? it.sku}  |  QTD: ${it.quantidade}`;
  texto(ctx, t, W / 2, 1148, ajustarFonte(ctx, t, "bold", 40, W - 100, 24));
  texto(ctx, `SKU: ${it.sku}`, W / 2, 1180, `18px ${ARIAL}`);
  ctx.restore();
  return c;
}

// ───────────────────────────── 5. PDF por pedido ─────────────────────────────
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

// ───────────────────────────── 6. orquestração ─────────────────────────────
function casaRastreio(a: string, b: string) {
  return !!a && !!b && (a === b || a.startsWith(b) || b.startsWith(a));
}

/**
 * @param arquivosZpl        ZIPs/TXT de Meus Relatórios
 * @param planilha           opcional — planilha exportada (traz nome e SKUs); sem ela, usa o que está no sistema
 * @param numerosConhecidos  nºs dos pedidos que já estão no sistema (para corrigir erro de leitura do OCR)
 * @param buscarNoSistema    busca pedidos no sistema por nº do pedido ou por rastreio
 */
export async function processarLoteEtiquetas(
  arquivosZpl: File[],
  planilha: File | null,
  numerosConhecidos: string[],
  buscarNoSistema: BuscarNoSistema,
  progresso?: Progresso
): Promise<ResultadoLote> {
  progresso?.("Lendo arquivos");
  const textos = await lerArquivosZpl(arquivosZpl);
  if (textos.length === 0) throw new Error("Nenhum arquivo ZPL encontrado. Selecione os ZIPs/TXT baixados em Meus Relatórios.");
  const doPlanilha = planilha ? await lerPlanilhaShopee(planilha) : [];

  const oficiais = await extrairEtiquetasOficiais(textos, progresso);
  if (oficiais.length === 0) throw new Error("Os arquivos não têm etiquetas Shopee no formato ZPL (~DG/Z64). Confira se a impressora térmica está ligada nas Configurações de Envio da Shopee.");

  // 1) lê nº do pedido + nome de cada etiqueta
  try {
    for (let i = 0; i < oficiais.length; i++) {
      progresso?.("Lendo nº do pedido e nome do cliente nas etiquetas", i + 1, oficiais.length);
      const lido = await lerDestinatario(oficiais[i].canvas).catch(() => ({ pedido: "", nome: "" }));
      oficiais[i].pedidoLido = lido.pedido;
      oficiais[i].nomeLido = lido.nome;
    }
  } finally {
    await encerrarOcr();
  }

  // 2) resolve o pedido de cada etiqueta: nº do pedido (planilha + sistema) → rastreio (planilha + sistema)
  const conhecidos = Array.from(new Set([...doPlanilha.map((p) => p.numeroPedido), ...numerosConhecidos.map(normalizarPedido)]));
  const numeroDe = new Map<EtiquetaOficial, string>();
  let vinculadosPorNumero = 0;
  for (const e of oficiais) {
    const n = resolverNumero(e.pedidoLido ?? "", conhecidos);
    if (n) {
      numeroDe.set(e, n);
      vinculadosPorNumero++;
    } else if (e.rastreio) {
      const p = doPlanilha.find((x) => casaRastreio(x.numeroRastreio, e.rastreio));
      if (p) numeroDe.set(e, p.numeroPedido);
    }
  }

  // 3) dados dos pedidos que não vieram na planilha: busca no sistema (por nº e, se preciso, por rastreio)
  const porNumero = new Map<string, PedidoPlanilha>(doPlanilha.map((p) => [p.numeroPedido, p]));
  const doSistema = new Map<string, PedidoPlanilha>();
  const numerosFaltando = Array.from(new Set(Array.from(numeroDe.values()))).filter((n) => !porNumero.has(n));
  if (numerosFaltando.length) progresso?.("Buscando os pedidos no sistema");
  for (let i = 0; i < numerosFaltando.length; i += 200) {
    for (const p of await buscarNoSistema({ numeros: numerosFaltando.slice(i, i + 200) })) doSistema.set(p.numeroPedido, p);
  }
  const rastreiosFaltando = oficiais.filter((e) => !numeroDe.has(e) && e.rastreio).map((e) => e.rastreio);
  for (let i = 0; i < rastreiosFaltando.length; i += 200) {
    const achados = await buscarNoSistema({ rastreios: rastreiosFaltando.slice(i, i + 200) });
    for (const p of achados) doSistema.set(p.numeroPedido, p);
    for (const e of oficiais) {
      if (numeroDe.has(e) || !e.rastreio) continue;
      const p = achados.find((x) => casaRastreio(x.numeroRastreio, e.rastreio));
      if (p) numeroDe.set(e, p.numeroPedido);
    }
  }

  // 4) gera Torres + PDF por pedido
  const usados = new Set<string>();
  const pedidos: PedidoComEtiqueta[] = [];
  const sobras: ResultadoLote["sobras"] = [];
  const semRastreio: ResultadoLote["semRastreio"] = [];
  const skusSemMapaTodos = new Map<string, string>(); // sku → nome do anúncio

  for (let i = 0; i < oficiais.length; i++) {
    const e = oficiais[i];
    progresso?.("Gerando etiquetas personalizadas", i + 1, oficiais.length);
    const numero = numeroDe.get(e);
    if (!numero) {
      if (!e.rastreio && !e.pedidoLido) semRastreio.push({ arquivo: e.arquivo, sequencia: e.sequencia });
      else sobras.push({ arquivo: e.arquivo, sequencia: e.sequencia, rastreio: e.rastreio, pedidoLido: e.pedidoLido ?? "" });
      continue;
    }
    const daPlanilha = porNumero.get(numero);
    const doBanco = doSistema.get(numero);
    const itens = daPlanilha?.itens.length ? daPlanilha.itens : doBanco?.itens ?? [];
    if (!itens.length || usados.has(numero)) {
      sobras.push({ arquivo: e.arquivo, sequencia: e.sequencia, rastreio: e.rastreio, pedidoLido: numero });
      continue;
    }
    usados.add(numero);
    const clienteNome = daPlanilha?.clienteNome || e.nomeLido || doBanco?.clienteNome || "";

    const preEmbalados: ItemEtiqueta[] = [];
    const paraTorres: ItemEtiqueta[] = [];
    const skusSemMapa: string[] = [];
    for (const it of itens) {
      const sku = limparSku(it.sku);
      if (SKUS_PRE_EMBALADOS[sku]) preEmbalados.push({ sku, quantidade: it.quantidade });
      else {
        paraTorres.push({ sku, quantidade: it.quantidade });
        if (!temTexto(sku)) {
          skusSemMapa.push(sku || "(vazio)");
          if (sku && !skusSemMapaTodos.has(sku)) skusSemMapaTodos.set(sku, it.nome ?? "");
        }
      }
    }
    const paginas: HTMLCanvasElement[] = [];
    if (paraTorres.length) paginas.push(await desenharEtiquetaTorres(clienteNome, paraTorres));
    paginas.push(preEmbalados.length ? marcarPreEmbalado(e.canvas, preEmbalados) : e.canvas);

    pedidos.push({
      numeroPedido: numero,
      numeroRastreio: e.rastreio,
      clienteNome,
      itens,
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
    vinculadosPorNumero,
    pedidosSemEtiqueta: doPlanilha.filter((p) => !comEtiqueta.has(p.numeroPedido)).map((p) => p.numeroPedido),
    skusSemMapa: Array.from(skusSemMapaTodos.keys()),
    skusSemMapaDetalhe: Array.from(skusSemMapaTodos, ([sku, nome]) => ({ sku, nome })),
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
