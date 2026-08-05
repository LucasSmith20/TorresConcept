/**
 * Extractor de QR codes de ficheiros ZPL/TXT da Shopee — roda no browser.
 *
 * Estratégia:
 *  1. Encontrar blocos Z64 no conteúdo ZPL (mesmo padrão do servidor)
 *  2. Decodificar Z64 → GRF bitmap → ImageData RGBA
 *  3. Ler QR code com jsQR (sem canvas nativo — usa OffscreenCanvas ou ImageData directo)
 *  4. Retornar mapa: sequência → rastreio normalizado
 */

import jsQR from "jsqr";

// Padrão Z64 idêntico ao servidor
const ZPL_PATTERN = /~DG[^,]+,(\d+),(\d+),:Z64:([A-Za-z0-9+/=\r\n]+):[A-Fa-f0-9]{4}/g;

export interface EtiquetaExtraida {
  sequencia: number;
  arquivo: string;
  trackingNorm: string;
  largura: number;
  altura: number;
}

/** Normaliza rastreio: remove tudo que não seja alfanumérico, uppercase */
export function normalizarRastreio(valor: string): string {
  if (!valor) return "";
  valor = String(valor).trim();
  if (valor.toLowerCase() === "nan" || valor.toLowerCase() === "none") return "";
  return valor.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
}

/** Decodifica base64 Z64 (deflate) → Uint8Array */
async function decodificarZ64(dadosZ64: string): Promise<Uint8Array> {
  const cleaned = dadosZ64.replace(/[\r\n\s]/g, "");
  // Decode base64 → binary
  const binaryStr = atob(cleaned);
  const compressed = new Uint8Array(binaryStr.length);
  for (let i = 0; i < binaryStr.length; i++) {
    compressed[i] = binaryStr.charCodeAt(i);
  }
  // Decompress using DecompressionStream (available in modern browsers)
  try {
    const ds = new DecompressionStream("deflate");
    const writer = ds.writable.getWriter();
    const reader = ds.readable.getReader();
    writer.write(compressed);
    writer.close();
    const chunks: Uint8Array[] = [];
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
    }
    const total = chunks.reduce((s, c) => s + c.length, 0);
    const result = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      result.set(chunk, offset);
      offset += chunk.length;
    }
    return result;
  } catch {
    // Fallback: deflate-raw
    const ds = new DecompressionStream("deflate-raw");
    const writer = ds.writable.getWriter();
    const reader = ds.readable.getReader();
    writer.write(compressed);
    writer.close();
    const chunks: Uint8Array[] = [];
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
    }
    const total = chunks.reduce((s, c) => s + c.length, 0);
    const result = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      result.set(chunk, offset);
      offset += chunk.length;
    }
    return result;
  }
}

/** Converte GRF bitmap para RGBA Uint8ClampedArray */
function grfParaRgba(
  bytesImagem: Uint8Array,
  bytesPorLinha: number,
  totalBytes: number
): { rgba: Uint8ClampedArray; largura: number; altura: number } {
  const altura = Math.floor(totalBytes / bytesPorLinha);
  const largura = bytesPorLinha * 8;
  const rgba = new Uint8ClampedArray(largura * altura * 4);
  // Fundo branco
  for (let i = 0; i < rgba.length; i += 4) {
    rgba[i] = 255; rgba[i + 1] = 255; rgba[i + 2] = 255; rgba[i + 3] = 255;
  }
  // Pixels pretos
  for (let y = 0; y < altura; y++) {
    const inicio = y * bytesPorLinha;
    for (let xByte = 0; xByte < bytesPorLinha; xByte++) {
      const byte = bytesImagem[inicio + xByte] ?? 0;
      for (let bit = 0; bit < 8; bit++) {
        const x = xByte * 8 + bit;
        if (x < largura && (byte & (0x80 >> bit)) !== 0) {
          const idx = (y * largura + x) * 4;
          rgba[idx] = 0; rgba[idx + 1] = 0; rgba[idx + 2] = 0; rgba[idx + 3] = 255;
        }
      }
    }
  }
  return { rgba, largura, altura };
}

/** Lê QR code de um bloco RGBA usando jsQR */
function lerQrCode(rgba: Uint8ClampedArray, largura: number, altura: number): string {
  // Tentativa 1: imagem completa
  const r1 = jsQR(rgba, largura, altura, { inversionAttempts: "attemptBoth" });
  if (r1?.data) return normalizarRastreio(r1.data);

  // Tentativa 2: crop superior direito (onde a Shopee coloca o QR)
  const cropW = Math.floor(largura * 0.5);
  const cropH = Math.floor(altura * 0.4);
  const cropX = Math.floor(largura * 0.5);
  const crop2 = new Uint8ClampedArray(cropW * cropH * 4);
  for (let y = 0; y < cropH; y++) {
    for (let x = 0; x < cropW; x++) {
      const srcIdx = ((y) * largura + (cropX + x)) * 4;
      const dstIdx = (y * cropW + x) * 4;
      crop2[dstIdx] = rgba[srcIdx];
      crop2[dstIdx + 1] = rgba[srcIdx + 1];
      crop2[dstIdx + 2] = rgba[srcIdx + 2];
      crop2[dstIdx + 3] = rgba[srcIdx + 3];
    }
  }
  const r2 = jsQR(crop2, cropW, cropH, { inversionAttempts: "attemptBoth" });
  if (r2?.data) return normalizarRastreio(r2.data);

  // Tentativa 3: crop superior esquerdo
  const crop3 = new Uint8ClampedArray(cropW * cropH * 4);
  for (let y = 0; y < cropH; y++) {
    for (let x = 0; x < cropW; x++) {
      const srcIdx = (y * largura + x) * 4;
      const dstIdx = (y * cropW + x) * 4;
      crop3[dstIdx] = rgba[srcIdx];
      crop3[dstIdx + 1] = rgba[srcIdx + 1];
      crop3[dstIdx + 2] = rgba[srcIdx + 2];
      crop3[dstIdx + 3] = rgba[srcIdx + 3];
    }
  }
  const r3 = jsQR(crop3, cropW, cropH, { inversionAttempts: "attemptBoth" });
  if (r3?.data) return normalizarRastreio(r3.data);

  return "";
}

/**
 * Extrai todas as etiquetas Shopee de um array de ficheiros ZPL/TXT.
 * Retorna array com sequência, arquivo e rastreio normalizado.
 */
export async function extrairEtiquetasZpl(
  arquivos: Array<{ nome: string; conteudo: string }>
): Promise<EtiquetaExtraida[]> {
  const etiquetas: EtiquetaExtraida[] = [];
  let seqGlobal = 0;

  for (const { nome, conteudo } of arquivos) {
    const matches: RegExpExecArray[] = [];
    let m: RegExpExecArray | null;
    ZPL_PATTERN.lastIndex = 0;
    while ((m = ZPL_PATTERN.exec(conteudo)) !== null) {
      matches.push(m);
    }

    for (const match of matches) {
      seqGlobal++;
      const totalBytes = parseInt(match[1], 10);
      const bytesPorLinha = parseInt(match[2], 10);
      const dadosZ64 = match[3];

      try {
        const bytesImagem = await decodificarZ64(dadosZ64);
        const { rgba, largura, altura } = grfParaRgba(bytesImagem, bytesPorLinha, totalBytes);
        const trackingNorm = lerQrCode(rgba, largura, altura);

        if (trackingNorm) {
          console.log(`[zplQrExtractor] Etiqueta ${seqGlobal} (${nome}): QR = ${trackingNorm}`);
        } else {
          console.warn(`[zplQrExtractor] Etiqueta ${seqGlobal} (${nome}): QR não detectado`);
        }

        etiquetas.push({ sequencia: seqGlobal, arquivo: nome, trackingNorm, largura, altura });
      } catch (e) {
        console.error(`[zplQrExtractor] Erro na etiqueta ${seqGlobal} de ${nome}:`, e);
        etiquetas.push({ sequencia: seqGlobal, arquivo: nome, trackingNorm: "", largura: 0, altura: 0 });
      }
    }
  }

  return etiquetas;
}
