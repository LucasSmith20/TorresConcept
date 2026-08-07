/**
 * Torres Concept – Gerador de Recibo de Pagamento em Node.js
 * Utiliza pdfkit para gerar o PDF profissional sem depender do microserviço Python.
 *
 * Replica fielmente o layout do endpoint /recibo do label_service.py:
 *  - Logo Torres Concept (topo esquerdo) + dados da empresa (topo direito)
 *  - Linha dourada separadora
 *  - Título "RECIBO DE PAGAMENTO" centralizado
 *  - Número, data e período de referência
 *  - Seção FAVORECIDO (nome, CPF, endereço, telefone)
 *  - Tabela de itens com zebra-striping
 *  - Totais (bruto, descontos, líquido)
 *  - Forma de pagamento + observações
 *  - Declaração de quitação
 *  - Dois campos de assinatura (favorecido + empresa)
 *  - Rodapé dourado
 */

import PDFDocument from "pdfkit";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ─── CORES ────────────────────────────────────────────────────────────────────
const GOLD = "#b4783c";
const DARK = "#1e1e1e";
const GRAY = "#6e6e6e";
const LIGHT_GRAY = "#e6e6e6";
const RED = "#c83232";
const WHITE = "#ffffff";
const TABLE_STRIPE = "#faf8f5";

// ─── DIMENSÕES (A4 em pontos: 595 × 842) ─────────────────────────────────────
const PAGE_W = 595;
const PAGE_H = 842;
const MARGIN = 45;
const CONTENT_W = PAGE_W - MARGIN * 2;

// ─── CAMINHOS DE ASSETS ───────────────────────────────────────────────────────
// O logo é carregado do diretório do projeto (copiado do webdev-static-assets)
const LOGO_PATH = path.resolve(__dirname, "../LogoLoja_Termica.png");
const FALLBACK_LOGO_PATH = "/home/ubuntu/webdev-static-assets/LogoLoja_Termica.png";

// ─── TIPOS ────────────────────────────────────────────────────────────────────
export interface ItemRecibo {
  descricao: string;
  valor: number;
}

export interface ReciboInput {
  numero: string;
  favorecidoNome: string;
  favorecidoCpf?: string;
  favorecidoEndereco?: string;
  favorecidoTelefone?: string;
  itens: ItemRecibo[];
  descontos?: number;
  dataPagamento: string;       // formato "DD/MM/AAAA"
  periodoReferencia?: string;
  formaPagamento?: string;
  observacoes?: string;
  empresaNome?: string;
  empresaCnpj?: string;
  empresaRazao?: string;
  empresaRegime?: string;
  empresaEndereco?: string;
}

export interface ReciboOutput {
  pdfBuffer: Buffer;
  totalBruto: number;
  totalLiquido: number;
}

// ─── UTILITÁRIOS ──────────────────────────────────────────────────────────────
function formatBRL(value: number): string {
  return "R$ " + value.toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

function getLogoPath(): string | null {
  if (fs.existsSync(LOGO_PATH)) return LOGO_PATH;
  if (fs.existsSync(FALLBACK_LOGO_PATH)) return FALLBACK_LOGO_PATH;
  return null;
}

// ─── FUNÇÃO PRINCIPAL ─────────────────────────────────────────────────────────
export async function gerarReciboPDF(input: ReciboInput): Promise<ReciboOutput> {
  const {
    numero,
    favorecidoNome,
    favorecidoCpf = "",
    favorecidoEndereco = "",
    favorecidoTelefone = "",
    itens,
    descontos = 0,
    dataPagamento,
    periodoReferencia = "",
    formaPagamento = "PIX",
    observacoes = "",
    empresaNome = "64.734.846 Lucas Cardoso Torres",
    empresaCnpj = "64.734.846/0001-38",
    empresaRazao = "Torres Concept Beauty & Beyond",
    empresaRegime = "Simples Nacional",
    empresaEndereco = "Brasil",
  } = input;

  // Calcular totais
  const totalBruto = itens.reduce((sum, item) => sum + item.valor, 0);
  const totalLiquido = totalBruto - descontos;

  // Criar documento PDF
  const doc = new PDFDocument({
    size: "A4",
    margin: 0,
    info: {
      Title: `Recibo de Pagamento Nº ${numero}`,
      Author: "Torres Concept Beauty & Beyond",
      Subject: "Recibo de Pagamento",
    },
  });

  const chunks: Buffer[] = [];
  doc.on("data", (chunk: Buffer) => chunks.push(chunk));

  const pdfBuffer = await new Promise<Buffer>((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    let y = MARGIN;

    // ── CABEÇALHO: Logo + Dados da Empresa ──────────────────────────────────
    const logoPath = getLogoPath();
    const logoW = 100;
    const logoH = 60;

    if (logoPath) {
      try {
        doc.image(logoPath, MARGIN, y, { width: logoW, height: logoH, fit: [logoW, logoH] });
      } catch {
        // se o logo falhar, continua sem ele
      }
    }

    // Dados empresa (ao lado do logo)
    const exX = MARGIN + logoW + 20;
    doc
      .font("Helvetica-Bold")
      .fontSize(13)
      .fillColor(DARK)
      .text(empresaRazao, exX, y + 2, { width: CONTENT_W - logoW - 20 });

    doc
      .font("Helvetica")
      .fontSize(9)
      .fillColor(GRAY)
      .text(`CNPJ: ${empresaCnpj}`, exX, y + 20, { width: CONTENT_W - logoW - 20 })
      .text(empresaRegime, exX, y + 32, { width: CONTENT_W - logoW - 20 })
      .text(empresaEndereco, exX, y + 44, { width: CONTENT_W - logoW - 20 });

    y += Math.max(logoH, 65) + 12;

    // ── LINHA DOURADA ────────────────────────────────────────────────────────
    doc.rect(MARGIN, y, CONTENT_W, 2).fill(GOLD);
    y += 10;

    // ── TÍTULO ───────────────────────────────────────────────────────────────
    doc
      .font("Helvetica-Bold")
      .fontSize(18)
      .fillColor(DARK);
    const titulo = "RECIBO DE PAGAMENTO";
    const tituloW = doc.widthOfString(titulo);
    doc.text(titulo, (PAGE_W - tituloW) / 2, y);
    y += 28;

    // ── NÚMERO E DATA ────────────────────────────────────────────────────────
    doc
      .font("Helvetica-Bold")
      .fontSize(10)
      .fillColor(GOLD)
      .text(`Nº ${numero}`, MARGIN, y);

    const dataStr = `Data: ${dataPagamento}`;
    const dataW = doc.widthOfString(dataStr);
    doc
      .font("Helvetica")
      .fontSize(10)
      .fillColor(GRAY)
      .text(dataStr, PAGE_W - MARGIN - dataW, y);
    y += 16;

    if (periodoReferencia) {
      doc
        .font("Helvetica")
        .fontSize(9)
        .fillColor(GRAY)
        .text(`Período de referência: ${periodoReferencia}`, MARGIN, y);
      y += 14;
    }

    y += 6;

    // ── SEPARADOR ────────────────────────────────────────────────────────────
    doc.rect(MARGIN, y, CONTENT_W, 0.5).fill(LIGHT_GRAY);
    y += 10;

    // ── SEÇÃO FAVORECIDO ─────────────────────────────────────────────────────
    doc
      .font("Helvetica-Bold")
      .fontSize(11)
      .fillColor(GOLD)
      .text("FAVORECIDO", MARGIN, y);
    y += 16;

    doc
      .font("Helvetica-Bold")
      .fontSize(10)
      .fillColor(DARK)
      .text(favorecidoNome, MARGIN, y);
    y += 14;

    if (favorecidoCpf) {
      doc
        .font("Helvetica")
        .fontSize(9)
        .fillColor(GRAY)
        .text(`CPF: ${favorecidoCpf}`, MARGIN, y);
      y += 12;
    }
    if (favorecidoEndereco) {
      doc
        .font("Helvetica")
        .fontSize(9)
        .fillColor(GRAY)
        .text(`Endereço: ${favorecidoEndereco}`, MARGIN, y, { width: CONTENT_W });
      y += 12;
    }
    if (favorecidoTelefone) {
      doc
        .font("Helvetica")
        .fontSize(9)
        .fillColor(GRAY)
        .text(`Telefone: ${favorecidoTelefone}`, MARGIN, y);
      y += 12;
    }

    y += 6;
    doc.rect(MARGIN, y, CONTENT_W, 0.5).fill(LIGHT_GRAY);
    y += 10;

    // ── TABELA DE ITENS ───────────────────────────────────────────────────────
    doc
      .font("Helvetica-Bold")
      .fontSize(11)
      .fillColor(GOLD)
      .text("DESCRIÇÃO DOS SERVIÇOS / VALORES", MARGIN, y);
    y += 18;

    // Cabeçalho da tabela
    const COL_DESC_X = MARGIN;
    const COL_VAL_W = 90;
    const COL_VAL_X = PAGE_W - MARGIN - COL_VAL_W;
    const ROW_H = 20;

    doc.rect(MARGIN, y, CONTENT_W, ROW_H).fill("#f5f0eb");
    doc
      .font("Helvetica-Bold")
      .fontSize(9)
      .fillColor(DARK)
      .text("Descrição", COL_DESC_X + 5, y + 6, { width: COL_VAL_X - COL_DESC_X - 10 })
      .text("Valor (R$)", COL_VAL_X, y + 6, { width: COL_VAL_W, align: "right" });
    y += ROW_H;

    // Linhas de itens
    for (let i = 0; i < itens.length; i++) {
      const item = itens[i];
      const bgColor = i % 2 === 0 ? TABLE_STRIPE : WHITE;
      doc.rect(MARGIN, y, CONTENT_W, ROW_H).fill(bgColor);

      const descTruncated = item.descricao.length > 80 ? item.descricao.slice(0, 77) + "..." : item.descricao;
      doc
        .font("Helvetica")
        .fontSize(9)
        .fillColor(DARK)
        .text(descTruncated, COL_DESC_X + 5, y + 6, { width: COL_VAL_X - COL_DESC_X - 10 });

      const valStr = formatBRL(item.valor);
      doc
        .font("Helvetica")
        .fontSize(9)
        .fillColor(DARK)
        .text(valStr, COL_VAL_X, y + 6, { width: COL_VAL_W, align: "right" });
      y += ROW_H;
    }

    // Linha dourada após itens
    doc.rect(MARGIN, y, CONTENT_W, 1.5).fill(GOLD);
    y += 10;

    // ── TOTAIS ────────────────────────────────────────────────────────────────
    const TOTAL_LABEL_X = PAGE_W - MARGIN - COL_VAL_W - 130;

    if (descontos > 0) {
      doc
        .font("Helvetica")
        .fontSize(9)
        .fillColor(DARK)
        .text("Subtotal:", TOTAL_LABEL_X, y, { width: 120, align: "right" })
        .text(formatBRL(totalBruto), COL_VAL_X, y, { width: COL_VAL_W, align: "right" });
      y += 14;

      doc
        .font("Helvetica")
        .fontSize(9)
        .fillColor(RED)
        .text("Descontos:", TOTAL_LABEL_X, y, { width: 120, align: "right" })
        .text(`- ${formatBRL(descontos)}`, COL_VAL_X, y, { width: COL_VAL_W, align: "right" });
      y += 14;
    }

    doc
      .font("Helvetica-Bold")
      .fontSize(11)
      .fillColor(GOLD)
      .text("TOTAL LÍQUIDO:", TOTAL_LABEL_X, y, { width: 120, align: "right" })
      .text(formatBRL(totalLiquido), COL_VAL_X, y, { width: COL_VAL_W, align: "right" });
    y += 18;

    // Forma de pagamento
    doc
      .font("Helvetica")
      .fontSize(9)
      .fillColor(GRAY)
      .text(`Forma de pagamento: ${formaPagamento}`, MARGIN, y);
    y += 14;

    // Observações
    if (observacoes) {
      doc.rect(MARGIN, y, CONTENT_W, 0.5).fill(LIGHT_GRAY);
      y += 8;
      doc
        .font("Helvetica-Bold")
        .fontSize(9)
        .fillColor(GRAY)
        .text("Observações:", MARGIN, y);
      y += 12;
      doc
        .font("Helvetica")
        .fontSize(8)
        .fillColor(GRAY)
        .text(observacoes, MARGIN, y, { width: CONTENT_W });
      y += doc.heightOfString(observacoes, { width: CONTENT_W }) + 8;
    }

    // ── DECLARAÇÃO DE QUITAÇÃO ────────────────────────────────────────────────
    // Posicionar a declaração a pelo menos 60px abaixo do conteúdo, mas acima das assinaturas
    const SIG_Y = PAGE_H - 130;
    const DECL_Y = Math.max(y + 20, SIG_Y - 90);

    doc.rect(MARGIN, DECL_Y - 8, CONTENT_W, 0.5).fill(LIGHT_GRAY);

    const totalExt = formatBRL(totalLiquido);
    const declaracao =
      `Declaro que recebi de ${empresaRazao} (CNPJ: ${empresaCnpj}) ` +
      `a importância de ${totalExt} (${formaPagamento}), ` +
      `referente aos serviços prestados conforme descrição acima, ` +
      `dando plena quitação do presente recibo.`;

    doc
      .font("Helvetica")
      .fontSize(8)
      .fillColor(GRAY)
      .text(declaracao, MARGIN, DECL_Y, { width: CONTENT_W, align: "justify" });

    // ── ASSINATURAS ───────────────────────────────────────────────────────────
    const midX = PAGE_W / 2;
    const sigLineY = SIG_Y;

    // Linha esquerda (favorecido)
    doc.moveTo(MARGIN, sigLineY).lineTo(midX - 30, sigLineY).stroke(DARK);
    const nomeSig = favorecidoNome.length > 40 ? favorecidoNome.slice(0, 37) + "..." : favorecidoNome;
    const nomeSigW = doc.widthOfString(nomeSig);
    const cx1 = MARGIN + (midX - 30 - MARGIN - nomeSigW) / 2;
    doc
      .font("Helvetica")
      .fontSize(8)
      .fillColor(DARK)
      .text(nomeSig, cx1, sigLineY + 5);

    const cpfSig = favorecidoCpf ? `CPF: ${favorecidoCpf}` : "Favorecido";
    const cpfSigW = doc.widthOfString(cpfSig);
    const cx1b = MARGIN + (midX - 30 - MARGIN - cpfSigW) / 2;
    doc
      .font("Helvetica")
      .fontSize(8)
      .fillColor(GRAY)
      .text(cpfSig, cx1b, sigLineY + 16);

    // Linha direita (empresa)
    doc.moveTo(midX + 30, sigLineY).lineTo(PAGE_W - MARGIN, sigLineY).stroke(DARK);
    const empSig = "Torres Concept";
    const empSigW = doc.widthOfString(empSig);
    const cx2 = midX + 30 + (PAGE_W - MARGIN - midX - 30 - empSigW) / 2;
    doc
      .font("Helvetica-Bold")
      .fontSize(8)
      .fillColor(DARK)
      .text(empSig, cx2, sigLineY + 5);

    const cnpjSig = `CNPJ: ${empresaCnpj}`;
    const cnpjSigW = doc.widthOfString(cnpjSig);
    const cx2b = midX + 30 + (PAGE_W - MARGIN - midX - 30 - cnpjSigW) / 2;
    doc
      .font("Helvetica")
      .fontSize(8)
      .fillColor(GRAY)
      .text(cnpjSig, cx2b, sigLineY + 16);

    // ── RODAPÉ ────────────────────────────────────────────────────────────────
    const footerY = PAGE_H - 35;
    doc.rect(MARGIN, footerY - 6, CONTENT_W, 1.5).fill(GOLD);

    const footerTxt = `Torres Concept Beauty & Beyond  |  CNPJ: ${empresaCnpj}  |  Emitido em ${dataPagamento}`;
    const footerW = doc.widthOfString(footerTxt);
    doc
      .font("Helvetica")
      .fontSize(7)
      .fillColor(GRAY)
      .text(footerTxt, (PAGE_W - footerW) / 2, footerY);

    doc.end();
  });

  return { pdfBuffer, totalBruto, totalLiquido };
}
