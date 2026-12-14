import TorresLayout from "@/components/TorresLayout";
import { trpc } from "@/lib/trpc";import { usePlataforma } from "@/lib/plataforma";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/_core/hooks/useAuth";
import { useLocation } from "wouter";
import {
  LineChart, Line, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from "recharts";
import { TrendingUp, TrendingDown, XCircle, Sparkles, HeartPulse, Wallet, Receipt } from "lucide-react";

const CORES = ["#8b5cf6", "#3b82f6", "#14b8a6", "#f59e0b", "#ef4444", "#ec4899", "#22c55e", "#6366f1"];

function fmtMoney(val: number | null | undefined) {
  return (val ?? 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function mesLabel(mesISO: string) {
  const [ano, mes] = mesISO.split("-");
  const nomes = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
  return `${nomes[Number(mes) - 1] ?? mes}/${ano.slice(2)}`;
}

export default function Analise() {
  const { user: me } = useAuth();
  const [, navigate] = useLocation();

  const [plataforma] = usePlataforma();const { data: vendasDiarias } = trpc.analise.vendasDiarias.useQuery({ dias: 30, plataforma });
  const { data: faturamentoMensal } = trpc.analise.faturamentoPorMes.useQuery({ meses: 6, plataforma });
  const { data: produtosEmAlta } = trpc.analise.produtosEmAlta.useQuery({ diasPeriodo: 14, limit: 6, plataforma });
  const { data: despesasCategoria } = trpc.analise.despesasPorCategoria.useQuery({ dias: 30 });
  const { data: despesasMensal } = trpc.analise.despesasPorMes.useQuery({ meses: 6 });
  const { data: previsao } = trpc.analise.previsao.useQuery();
  const { data: saude } = trpc.analise.saude.useQuery();
  const { data: dicas } = trpc.analise.dicas.useQuery();

  if (me?.role !== "admin") {
    return (
      <TorresLayout title="Acesso Negado">
        <div className="flex flex-col items-center justify-center h-64 gap-4">
          <XCircle size={48} className="text-destructive" />
          <p className="text-muted-foreground">Esta área é restrita a administradores.</p>
          <Button onClick={() => navigate("/dashboard")}>Voltar ao Dashboard</Button>
        </div>
      </TorresLayout>
    );
  }

  const mesAtual = faturamentoMensal?.[faturamentoMensal.length - 1];
  const mesAnterior = faturamentoMensal?.[faturamentoMensal.length - 2];
  const variacaoMensal = mesAnterior && mesAnterior.faturamento > 0
    ? ((( mesAtual?.faturamento ?? 0) - mesAnterior.faturamento) / mesAnterior.faturamento) * 100
    : null;
  const ticketMedio = mesAtual && mesAtual.pedidos > 0 ? mesAtual.faturamento / mesAtual.pedidos : 0;

  const scoreColor = (saude?.score ?? 0) >= 70 ? "text-green-500" : (saude?.score ?? 0) >= 40 ? "text-amber-500" : "text-red-500";
  const scoreBg = (saude?.score ?? 0) >= 70 ? "bg-green-50 dark:bg-green-900/20" : (saude?.score ?? 0) >= 40 ? "bg-amber-50 dark:bg-amber-900/20" : "bg-red-50 dark:bg-red-900/20";

  const vendasChartData = (vendasDiarias ?? []).map((d) => ({ ...d, diaLabel: d.dia.slice(5) }));
  const despesasCategoriaData = (despesasCategoria ?? []).map((d) => ({ name: d.categoria, value: d.total }));
  const despesasMensalData = (despesasMensal ?? []).map((d) => ({ ...d, mesLabel: mesLabel(d.mes) }));

  return (
    <TorresLayout title="Análise & Insights" subtitle="Vendas, produtos em alta, despesas, previsão e saúde do negócio">
      <div className="space-y-6">
        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="card-premium p-4">
            <div className="flex items-center gap-2">
              <Wallet size={16} className="text-blue-500" />
              <p className="text-xs text-muted-foreground">Faturamento do mês</p>
            </div>
            <p className="text-xl font-serif font-bold text-foreground mt-1">{fmtMoney(mesAtual?.faturamento)}</p>
            {variacaoMensal !== null && (
              <p className={cn("text-xs flex items-center gap-1 mt-0.5", variacaoMensal >= 0 ? "text-green-600" : "text-red-600")}>
                {variacaoMensal >= 0 ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
                {variacaoMensal >= 0 ? "+" : ""}{variacaoMensal.toFixed(0)}% vs mês anterior
              </p>
            )}
          </div>

          <div className="card-premium p-4">
            <div className="flex items-center gap-2">
              <Receipt size={16} className="text-teal-500" />
              <p className="text-xs text-muted-foreground">Ticket médio</p>
            </div>
            <p className="text-xl font-serif font-bold text-foreground mt-1">{fmtMoney(ticketMedio)}</p>
            <p className="text-xs text-muted-foreground mt-0.5">{mesAtual?.pedidos ?? 0} pedido(s) este mês</p>
          </div>

          <div className="card-premium p-4">
            <div className="flex items-center gap-2">
              <HeartPulse size={16} className={scoreColor} />
              <p className="text-xs text-muted-foreground">Saúde da empresa</p><span className="ml-2 text-[10px] font-sans font-medium px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">consolidado</span>
            </div>
            <div className={cn("inline-flex items-center gap-2 mt-1 px-2 py-0.5 rounded-lg", scoreBg)}>
              <p className={cn("text-xl font-serif font-bold", scoreColor)}>{saude?.score ?? "—"}</p>
              <span className="text-xs text-muted-foreground">/100</span>
            </div>
          </div>

          <div className="card-premium p-4">
            <div className="flex items-center gap-2">
              <Sparkles size={16} className="text-purple-500" />
              <p className="text-xs text-muted-foreground">Previsão próximo mês</p><span className="ml-2 text-[10px] font-sans font-medium px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">consolidado</span>
            </div>
            {previsao?.confiavel ? (
              <>
                <p className="text-xl font-serif font-bold text-foreground mt-1">{fmtMoney(previsao.previsaoProximoMes)}</p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Tendência: {(previsao.tendenciaPercentual ?? 0) >= 0 ? "+" : ""}{(previsao.tendenciaPercentual ?? 0).toFixed(0)}%/mês
                </p>
              </>
            ) : (
              <p className="text-xs text-muted-foreground mt-2">Ainda sem histórico suficiente pra estimar.</p>
            )}
          </div>
        </div>

        {/* Dicas */}
        {dicas && dicas.length > 0 && (
          <div className="card-premium p-4">
            <div className="flex items-center gap-2 mb-3">
              <Sparkles size={16} className="text-primary" />
              <h3 className="font-serif font-semibold text-sm text-foreground">Dicas</h3><span className="ml-2 text-[10px] font-sans font-medium px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">consolidado</span>
            </div>
            <div className="space-y-2">
              {dicas.map((d, i) => (
                <p key={i} className="text-sm text-foreground bg-muted/40 rounded-lg p-2.5">{d}</p>
              ))}
            </div>
          </div>
        )}

        {/* Gráfico de vendas diárias */}
        <div className="card-premium p-4">
          <h3 className="font-serif font-semibold text-sm text-foreground mb-3">Faturamento diário (últimos 30 dias)</h3>
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={vendasChartData}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
              <XAxis dataKey="diaLabel" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `R$${Math.round(v / 1000)}k`} />
              <Tooltip formatter={(v: number) => fmtMoney(v)} />
              <Line type="monotone" dataKey="faturamento" stroke="#8b5cf6" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Produtos em alta */}
          <div className="card-premium p-4">
            <h3 className="font-serif font-semibold text-sm text-foreground mb-3">Produtos em Alta (14 dias)</h3>
            {!produtosEmAlta || produtosEmAlta.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-8">Sem dados de vendas suficientes ainda.</p>
            ) : (
              <div className="space-y-2">
                {produtosEmAlta.map((p) => (
                  <div key={p.nome} className="flex items-center justify-between text-sm p-2 rounded-lg bg-muted/40">
                    <div className="min-w-0">
                      <p className="text-foreground truncate">{p.nome}</p>
                      <p className="text-xs text-muted-foreground">{p.quantidade} un. · {fmtMoney(p.receita)}</p>
                    </div>
                    <span className={cn(
                      "text-xs font-medium shrink-0 ml-2 flex items-center gap-1",
                      p.variacaoPercentual >= 0 ? "text-green-600" : "text-red-600"
                    )}>
                      {p.variacaoPercentual >= 0 ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
                      {p.variacaoPercentual >= 0 ? "+" : ""}{p.variacaoPercentual.toFixed(0)}%
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Despesas por categoria */}
          <div className="card-premium p-4">
            <h3 className="font-serif font-semibold text-sm text-foreground mb-3">Despesas por Categoria (30 dias) <span className="ml-2 align-middle text-[10px] font-sans font-medium px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">consolidado</span></h3>
            {despesasCategoriaData.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-8">Nenhuma despesa paga neste período.</p>
            ) : (
              <ResponsiveContainer width="100%" height={220}>
                <PieChart>
                  <Pie data={despesasCategoriaData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={75} label={(e) => e.name}>
                    {despesasCategoriaData.map((_, i) => (
                      <Cell key={i} fill={CORES[i % CORES.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v: number) => fmtMoney(v)} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Despesas mensais */}
        <div className="card-premium p-4">
          <h3 className="font-serif font-semibold text-sm text-foreground mb-3">Despesas por Mês (últimos 6 meses) <span className="ml-2 align-middle text-[10px] font-sans font-medium px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">consolidado</span></h3>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={despesasMensalData}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
              <XAxis dataKey="mesLabel" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `R$${Math.round(v / 1000)}k`} />
              <Tooltip formatter={(v: number) => fmtMoney(v)} />
              <Bar dataKey="total" fill="#f59e0b" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Fatores de saúde */}
        {saude && saude.fatores.length > 0 && (
          <div className="card-premium p-4">
            <h3 className="font-serif font-semibold text-sm text-foreground mb-3">O que está pesando na Saúde da Empresa</h3>
            <div className="space-y-1.5">
              {saude.fatores.map((f, i) => (
                <div key={i} className="flex items-center justify-between text-sm p-2 rounded-lg bg-muted/40">
                  <div>
                    <p className="text-foreground">{f.label}</p>
                    <p className="text-xs text-muted-foreground">{f.descricao}</p>
                  </div>
                  <span className={cn("text-xs font-semibold", f.pontos >= 0 ? "text-green-600" : "text-red-600")}>
                    {f.pontos >= 0 ? "+" : ""}{f.pontos}
                  </span>
                </div>
              ))}
            </div>
            <p className="text-[11px] text-muted-foreground mt-3">
              Indicador simplificado calculado a partir dos dados do sistema — não substitui uma análise contábil.
            </p>
          </div>
        )}
      </div>
    </TorresLayout>
  );
}
