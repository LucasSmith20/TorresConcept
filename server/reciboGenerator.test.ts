/**
 * Testes para o gerador de recibo PDF em Node.js (reciboGenerator.ts)
 */
import { describe, it, expect } from "vitest";
import { gerarReciboPDF } from "./reciboGenerator";

describe("gerarReciboPDF", () => {
  it("deve gerar um buffer PDF válido com os totais corretos", async () => {
    const result = await gerarReciboPDF({
      numero: "0001",
      favorecidoNome: "João da Silva",
      favorecidoCpf: "123.456.789-00",
      favorecidoEndereco: "Rua Teste, 123",
      favorecidoTelefone: "(11) 99999-9999",
      itens: [
        { descricao: "Serviço de entrega", valor: 500.0 },
        { descricao: "Embalagem premium", valor: 150.0 },
      ],
      descontos: 50.0,
      dataPagamento: "16/05/2026",
      periodoReferencia: "Maio/2026",
      formaPagamento: "PIX",
      observacoes: "Pagamento referente ao mês de maio.",
    });

    // Verifica que o buffer foi gerado
    expect(result.pdfBuffer).toBeInstanceOf(Buffer);
    expect(result.pdfBuffer.length).toBeGreaterThan(1000);

    // Verifica que os primeiros bytes são de um PDF válido (%PDF-)
    const header = result.pdfBuffer.slice(0, 5).toString("ascii");
    expect(header).toBe("%PDF-");

    // Verifica os totais calculados
    expect(result.totalBruto).toBe(650.0);
    expect(result.totalLiquido).toBe(600.0);
  });

  it("deve calcular totais sem descontos corretamente", async () => {
    const result = await gerarReciboPDF({
      numero: "0002",
      favorecidoNome: "Maria Oliveira",
      itens: [
        { descricao: "Consultoria", valor: 1200.0 },
        { descricao: "Relatório", valor: 300.0 },
      ],
      dataPagamento: "16/05/2026",
    });

    expect(result.totalBruto).toBe(1500.0);
    expect(result.totalLiquido).toBe(1500.0);
    expect(result.pdfBuffer.length).toBeGreaterThan(1000);
  });

  it("deve gerar PDF com campos opcionais ausentes sem erros", async () => {
    const result = await gerarReciboPDF({
      numero: "0003",
      favorecidoNome: "Pedro Santos",
      itens: [{ descricao: "Serviço avulso", valor: 200.0 }],
      dataPagamento: "16/05/2026",
    });

    expect(result.pdfBuffer).toBeInstanceOf(Buffer);
    expect(result.totalBruto).toBe(200.0);
    expect(result.totalLiquido).toBe(200.0);
  });
});
