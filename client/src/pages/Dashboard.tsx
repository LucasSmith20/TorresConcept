import TorresLayout from "@/components/TorresLayout";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import {
  AlertTriangle,
  ArrowRight,
  Box,
  CheckCircle2,
  Clock,
  Package,
  PackageX,
  ShoppingBag,
  Tag,
  TrendingUp,
  Truck,
} from "lucide-react";
import { Link } from "wouter";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from "recharts";

const statusLabels: Record<string, string> = {
  em_separacao: "Em Separação",
  separado: "Separado",
  embalado: "Embalado",
  etiqueta_impressa: "Etiqueta Impressa",
  despachado: "Despachado",
};

const statusColors: Record<string, string> = {
  em_separacao: "#3b82f6",
  separado: "#14b8a6",
  embalado: "#f59e0b",
  etiqueta_impressa: "#8b5cf6",
  despachado: "#22c55e",
};

export default function Dashboard() {
  const { data: indicadores, isLoading } = trpc.dashboard.indicadores.useQuery();
  const { data: estoqueCritico } = trpc.dashboard.estoqueCritico.useQuery();
  const { data: pedidos } = trpc.pedidos.list.useQuery({});

  const chartData = [
    { status: "Em Separação", count: pedidos?.filter((p) => p.status === "em_separacao").length ?? 0, color: "#3b82f6" },
    { status: "Separado", count: pedidos?.filter((p) => p.status === "separado").length ?? 0, color: "#14b8a6" },
    { status: "Embalado", count: pedidos?.filter((p) => p.status === "embalado").length ?? 0, color: "#f59e0b" },
    { status: "Impresso", count: pedidos?.filter((p) => p.status === "etiqueta_impressa").length ?? 0, color: "#8b5cf6" },
    { status: "Despachado", count: pedidos?.filter((p) => p.status === "despachado").length ?? 0, color: "#22c55e" },
  ];

  const kpiCards = [
    {
      label: "Pedidos Hoje",
      value: indicadores?.vendasHoje ?? 0,
      icon: ShoppingBag,
      color: "text-blue-500",
      bg: "bg-blue-50 dark:bg-blue-900/20",
      href: "/expedicao",
    },
    {
      label: "Pendentes",
      value: indicadores?.pedidosPendentes ?? 0,
      icon: Clock,
      color: "text-amber-500",
      bg: "bg-amber-50 dark:bg-amber-900/20",
      href: "/expedicao?status=em_separacao",
    },
    {
      label: "Embalados",
      value: indicadores?.pedidosEmbalados ?? 0,
      icon: Package,
      color: "text-teal-500",
      bg: "bg-teal-50 dark:bg-teal-900/20",
      href: "/expedicao?status=embalado",
    },
    {
      label: "Sem Etiqueta",
      value: indicadores?.pedidosSemEtiqueta ?? 0,
      icon: PackageX,
      color: "text-red-500",
      bg: "bg-red-50 dark:bg-red-900/20",
      href: "/etiquetas",
    },
    {
      label: "Estoque Crítico",
      value: indicadores?.estoqueCritico ?? 0,
      icon: AlertTriangle,
      color: "text-orange-500",
      bg: "bg-orange-50 dark:bg-orange-900/20",
      href: "/estoque",
    },
  ];

  return (
    <TorresLayout title="Dashboard" subtitle="Visão geral da operação">
      <div className="space-y-6">
        {/* KPI Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {kpiCards.map((card) => {
            const Icon = card.icon;
            return (
              <Link
                key={card.label}
                href={card.href}
                className="card-premium p-4 flex flex-col gap-3 cursor-pointer hover:border-primary/30 transition-all group"
              >
                <div className={cn("w-10 h-10 rounded-lg flex items-center justify-center", card.bg)}>
                  <Icon size={20} className={card.color} />
                </div>
                <div>
                  {isLoading ? (
                    <div className="h-7 w-12 bg-muted animate-pulse rounded" />
                  ) : (
                    <p className="text-2xl font-serif font-bold text-foreground">{card.value}</p>
                  )}
                  <p className="text-xs text-muted-foreground mt-0.5">{card.label}</p>
                </div>
                <ArrowRight size={14} className="text-muted-foreground/40 group-hover:text-primary transition-colors self-end" />
              </Link>
            );
          })}
        </div>

        {/* Charts + Alerts Row */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Status Chart */}
          <div className="lg:col-span-2 card-premium p-6">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h3 className="font-serif font-semibold text-foreground">Status dos Pedidos</h3>
                <p className="text-xs text-muted-foreground mt-0.5">Distribuição atual por status operacional</p>
              </div>
              <Link
                href="/expedicao"
                className="text-xs text-primary hover:underline flex items-center gap-1"
              >
                Ver todos <ArrowRight size={12} />
              </Link>
            </div>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={chartData} barSize={32}>
                <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.90 0.003 260)" vertical={false} />
                <XAxis dataKey="status" tick={{ fontSize: 11, fill: "oklch(0.50 0.008 260)" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: "oklch(0.50 0.008 260)" }} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip
                  contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: "8px", fontSize: 12 }}
                  cursor={{ fill: "oklch(0.96 0.002 260)" }}
                />
                <Bar dataKey="count" name="Pedidos" radius={[6, 6, 0, 0]}>
                  {chartData.map((entry, index) => (
                    <Cell key={index} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Estoque Crítico */}
          <div className="card-premium p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="font-serif font-semibold text-foreground">Estoque Crítico</h3>
                <p className="text-xs text-muted-foreground mt-0.5">Produtos abaixo do mínimo</p>
              </div>
              <Link
                href="/estoque"
                className="text-xs text-primary hover:underline flex items-center gap-1"
              >
                Ver <ArrowRight size={12} />
              </Link>
            </div>
            <div className="space-y-3">
              {!estoqueCritico || estoqueCritico.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-8 text-center">
                  <CheckCircle2 size={32} className="text-green-500 mb-2" />
                  <p className="text-sm font-medium text-foreground">Tudo em ordem!</p>
                  <p className="text-xs text-muted-foreground">Nenhum produto crítico</p>
                </div>
              ) : (
                estoqueCritico.slice(0, 6).map((item: any) => (
                  <div key={item.id} className="flex items-center justify-between py-2 border-b border-border last:border-0">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-foreground truncate">{item.produto?.nome ?? "Produto"}</p>
                      <p className="text-[10px] text-muted-foreground">{item.produto?.codigoInterno}</p>
                    </div>
                    <div className="text-right shrink-0 ml-2">
                      <p className="text-sm font-bold text-red-500">{item.quantidadeDisponivel}</p>
                      <p className="text-[10px] text-muted-foreground">mín: {item.quantidadeMinima}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Quick Actions */}
        <div className="card-premium p-6">
          <h3 className="font-serif font-semibold text-foreground mb-4">Ações Rápidas</h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { href: "/etiquetas", icon: Tag, label: "Gerar Etiquetas", desc: "Upload Excel + ZPL", color: "text-amber-500", bg: "bg-amber-50 dark:bg-amber-900/20" },
              { href: "/expedicao", icon: Truck, label: "Expedição", desc: "Gerir pedidos", color: "text-blue-500", bg: "bg-blue-50 dark:bg-blue-900/20" },
              { href: "/estoque", icon: Box, label: "Estoque", desc: "Entradas e saídas", color: "text-teal-500", bg: "bg-teal-50 dark:bg-teal-900/20" },
              { href: "/recompras", icon: TrendingUp, label: "Recompras", desc: "Sugestões automáticas", color: "text-purple-500", bg: "bg-purple-50 dark:bg-purple-900/20" },
            ].map((action) => {
              const Icon = action.icon;
              return (
                <Link
                  key={action.href}
                  href={action.href}
                  className="flex items-center gap-3 p-4 rounded-xl border border-border hover:border-primary/30 hover:bg-muted/50 transition-all group"
                >
                  <div className={cn("w-10 h-10 rounded-lg flex items-center justify-center shrink-0", action.bg)}>
                    <Icon size={18} className={action.color} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground">{action.label}</p>
                    <p className="text-xs text-muted-foreground truncate">{action.desc}</p>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </div>
    </TorresLayout>
  );
}
