/**
 * Testes unitários para o gerador de etiquetas Node.js (labelGenerator.ts)
 */

import { describe, it, expect } from "vitest";
import { normalizarRastreio, extrairEtiquetasShopeeZpl, gerarEtiquetas } from "./labelGenerator";

describe("normalizarRastreio", () => {
  it("remove caracteres especiais e converte para maiúsculas", () => {
    expect(normalizarRastreio("BR123456789BR")).toBe("BR123456789BR");
    expect(normalizarRastreio("br-123 456")).toBe("BR123456");
    expect(normalizarRastreio("  BR987654321BR  ")).toBe("BR987654321BR");
  });

  it("retorna string vazia para valores inválidos", () => {
    expect(normalizarRastreio("")).toBe("");
    expect(normalizarRastreio("nan")).toBe("");
    expect(normalizarRastreio("none")).toBe("");
  });
});

describe("extrairEtiquetasShopeeZpl", () => {
  it("retorna array vazio para ZPL sem padrão Z64", async () => {
    const resultado = await extrairEtiquetasShopeeZpl([
      { nome: "test.txt", conteudo: "^XA^FO50,50^ADN,36,20^FDHello World^FS^XZ" },
    ]);
    expect(resultado).toHaveLength(0);
  });

  it("retorna array vazio para lista vazia", async () => {
    const resultado = await extrairEtiquetasShopeeZpl([]);
    expect(resultado).toHaveLength(0);
  });
});

describe("gerarEtiquetas", () => {
  it("gera PDF com pedidos sem arquivos ZPL (todos sem etiqueta Shopee)", async () => {
    const orders = [
      { order_id: "12345", recipient: "João Silva", sku: "DLUST-MINOXI-120ML", qty: 1, tracking: "BR123456789BR" },
      { order_id: "67890", recipient: "Maria Santos", sku: "API-MASC-MALDADE-200", qty: 2, tracking: "BR987654321BR" },
    ];

    const result = await gerarEtiquetas(orders, []);

    expect(result.pdfBuffer).toBeInstanceOf(Buffer);
    expect(result.pdfBuffer.length).toBeGreaterThan(1000);
    expect(result.totalPedidos).toBe(2);
    expect(result.processados).toBe(0); // sem ZPL, nenhum vinculado
    expect(result.semEtiqueta).toBe(2);
    expect(result.log).toHaveLength(2);
    expect(result.log[0].pedido).toBe("12345");
    expect(result.log[0].status).toBe("SEM_ETIQUETA_SHOPEE_PARA_O_RASTREIO");
  }, 30000);

  it("o PDF gerado começa com o header PDF correto", async () => {
    const orders = [
      { order_id: "TEST001", recipient: "Teste Cliente", sku: "TC-SKIN-MANUAL-AZ", qty: 1, tracking: "" },
    ];

    const result = await gerarEtiquetas(orders, []);
    const header = result.pdfBuffer.subarray(0, 4).toString("ascii");
    expect(header).toBe("%PDF");
  }, 30000);

  it("lida com SKU desconhecido sem lançar erro", async () => {
    const orders = [
      { order_id: "99999", recipient: "Cliente Teste", sku: "SKU-DESCONHECIDO-XYZ", qty: 3, tracking: "BR111222333BR" },
    ];

    const result = await gerarEtiquetas(orders, []);
    expect(result.pdfBuffer.length).toBeGreaterThan(0);
    expect(result.log[0].sku).toBe("SKU-DESCONHECIDO-XYZ");
  }, 30000);
});
