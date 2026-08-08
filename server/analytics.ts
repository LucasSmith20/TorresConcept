/**
 * Torres Concept – Análise & Insights
 *
 * Junta dados que já existem no sistema (vendas, estoque, financeiro,
 * reputação) e aplica lógica simples de negócio: previsão de faturamento,
 * uma nota de "saúde da empresa" e dicas automáticas.
 *
 * Importante: a previsão é uma extrapolação simples da tendência recente
 * (não é um modelo de machine learning), e o score de saúde é um indicador
 * heurístico — nenhum dos dois substitui uma análise contábil/financeira
 * de verdade. Isso é deixado claro também na interface.
 */
import {
  getFaturamentoPorMes,
  getResumoFinanceiro,
  getEstoqueCritico,
  getAvaliacoesStats,
  getProdutosComTendencia,
} from "./db";

export interface PrevisaoVendas {
  historico: { mes: string; faturamento: number; pedidos: number }[];
  previsaoProximoMes: number | null;
  tendenciaPercentual: number | null;
  confiavel: boolean;
}

export async function getPrevisaoVendas(): Promise<PrevisaoVendas> {
  const historico = await getFaturamentoPorMes(6);
  if (historico.length < 2) {
    return { historico, previsaoProximoMes: null, tendenciaPercentual: null, confiavel: false };
  }

  const taxas: number[] = [];
  for (let i = 1; i < historico.length; i++) {
    const anterior = historico[i - 1].faturamento;
    const atual = historico[i].faturamento;
    if (anterior > 0) taxas.push((atual - anterior) / anterior);
  }
  const taxaMedia = taxas.length > 0 ? taxas.reduce((a, b) => a + b, 0) / taxas.length : 0;
  const ultimoMes = historico[historico.length - 1].faturamento;
  const previsaoProximoMes = Math.max(0, ultimoMes * (1 + taxaMedia));

  return {
    historico,
    previsaoProximoMes,
    tendenciaPercentual: taxaMedia * 100,
    confiavel: historico.length >= 3 && taxas.length >= 2,
  };
}

export interface FatorSaude {
  label: string;
  pontos: number;
  descricao: string;
}

export interface SaudeEmpresa {
  score: number;
  fatores: FatorSaude[];
}

export async function getSaudeEmpresa(): Promise<SaudeEmpresa> {
  const fatores: FatorSaude[] = [];
  let score = 100;

  const [faturamentoMensal, resumoFinanceiro, estoqueCritico, avaliacoesStats] = await Promise.all([
    getFaturamentoPorMes(2),
    getResumoFinanceiro(),
    getEstoqueCritico(),
    getAvaliacoesStats(),
  ]);

  if (faturamentoMensal.length >= 2) {
    const [mesAnterior, mesAtual] = faturamentoMensal.slice(-2);
    if (mesAnterior.faturamento > 0) {
      const variacao = ((mesAtual.faturamento - mesAnterior.faturamento) / mesAnterior.faturamento) * 100;
      if (variacao >= 5) {
        fatores.push({ label: "Faturamento em alta", pontos: 10, descricao: `+${variacao.toFixed(0)}% vs mês anterior` });
        score += 10;
      } else if (variacao <= -10) {
        fatores.push({ label: "Faturamento em queda", pontos: -15, descricao: `${variacao.toFixed(0)}% vs mês anterior` });
        score -= 15;
      }
    }
  }

  const atrasadas = (resumoFinanceiro.contasAtrasadasPagar ?? 0) + (resumoFinanceiro.contasAtrasadasReceber ?? 0);
  if (atrasadas > 0) {
    const penalidade = Math.min(20, atrasadas * 4);
    fatores.push({ label: "Contas atrasadas", pontos: -penalidade, descricao: `${atrasadas} conta(s) em atraso` });
    score -= penalidade;
  }

  if (estoqueCritico.length > 0) {
    const penalidade = Math.min(15, estoqueCritico.length * 2);
    fatores.push({ label: "Estoque crítico", pontos: -penalidade, descricao: `${estoqueCritico.length} produto(s) abaixo do mínimo` });
    score -= penalidade;
  }

  if (avaliacoesStats.total > 0) {
    if (avaliacoesStats.media >= 4.5) {
      fatores.push({ label: "Ótima reputação", pontos: 10, descricao: `Nota média ${avaliacoesStats.media.toFixed(1)}` });
      score += 10;
    } else if (avaliacoesStats.media < 4) {
      fatores.push({ label: "Reputação em risco", pontos: -15, descricao: `Nota média ${avaliacoesStats.media.toFixed(1)}` });
      score -= 15;
    }
    if (avaliacoesStats.pendentesResposta > 3) {
      fatores.push({ label: "Avaliações sem resposta", pontos: -5, descricao: `${avaliacoesStats.pendentesResposta} pendente(s)` });
      score -= 5;
    }
  }

  score = Math.max(0, Math.min(100, Math.round(score)));
  return { score, fatores };
}

export async function getDicas(): Promise<string[]> {
  const dicas: string[] = [];

  const [tendencia, estoqueCritico, resumoFinanceiro, avaliacoesStats] = await Promise.all([
    getProdutosComTendencia(14, 20),
    getEstoqueCritico(),
    getResumoFinanceiro(),
    getAvaliacoesStats(),
  ]);

  const emQueda = tendencia.filter((p) => p.variacaoPercentual <= -30 && p.quantidadeAnterior >= 3);
  if (emQueda.length > 0) {
    dicas.push(`"${emQueda[0].nome}" vendeu ${Math.abs(emQueda[0].variacaoPercentual).toFixed(0)}% menos nos últimos 14 dias. Vale checar se o anúncio ou o preço mudaram.`);
  }

  const emAlta = tendencia.filter((p) => p.variacaoPercentual >= 50 && p.quantidade >= 3);
  if (emAlta.length > 0) {
    dicas.push(`"${emAlta[0].nome}" está em alta (+${emAlta[0].variacaoPercentual.toFixed(0)}%). Pode ser um bom momento para garantir estoque.`);
  }

  if (estoqueCritico.length > 0) {
    const nomes = estoqueCritico.slice(0, 3).map((e) => e.produto.nome).join(", ");
    dicas.push(`${estoqueCritico.length} produto(s) abaixo do estoque mínimo: ${nomes}${estoqueCritico.length > 3 ? "..." : ""}.`);
  }

  const atrasadas = (resumoFinanceiro.contasAtrasadasPagar ?? 0) + (resumoFinanceiro.contasAtrasadasReceber ?? 0);
  if (atrasadas > 0) {
    dicas.push(`Você tem ${atrasadas} conta(s) em atraso no Financeiro — vale dar uma olhada.`);
  }

  if (avaliacoesStats.pendentesResposta > 0) {
    dicas.push(`${avaliacoesStats.pendentesResposta} avaliação(ões) da Shopee aguardando sua resposta.`);
  }

  if (dicas.length === 0) {
    dicas.push("Tudo em ordem por aqui! Nenhum alerta importante no momento.");
  }

  return dicas;
}
