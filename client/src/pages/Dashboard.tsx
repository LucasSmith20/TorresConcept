import TorresLayout from "@/components/TorresLayout";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { AlertTriangle, ArrowRight, Box, CheckCircle2, Clock, FileText, MessageSquare, Package, PackageCheck, PackageX, RefreshCw, ShoppingBag, Star, Tag, TrendingUp, Truck } from "lucide-react";
import { Link } from "wouter";
import { useEffect, useMemo, useState } from "react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from "recharts";

export default function Dashboard() {
  const { data: indicadores, isLoading } = trpc.dashboard.indicadores.useQuery();
  const { data: estoqueCritico } = trpc.dashboard.estoqueCritico.useQuery();
  const { data: pedidos } = trpc.pedidos.list.useQuery({});
  const [agora, setAgora] = useState(new Date());
  useEffect(() => { const t = setInterval(() => setAgora(new Date()), 1000); return () => clearInterval(t); }, []);
  const hora = agora.getHours();
  const saudacao = hora < 12 ? "Bom dia" : hora < 18 ? "Boa tarde" : "Boa noite";
  const relogio = agora.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  const dataHoje = agora.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
  const chartData = useMemo(() => [
    { status: "Em Separação", count: pedidos?.filter((p) => p.status === "em_separacao").length ?? 0, color: "#e8a33d" },
    { status: "Separado", count: pedidos?.filter((p) => p.status === "separado").length ?? 0, color: "#d97f1f" },
    { status: "Embalado", count: pedidos?.filter((p) => p.status === "embalado").length ?? 0, color: "#f6bd5c" },
    { status: "Impresso", count: pedidos?.filter((p) => p.status === "etiqueta_impressa").length ?? 0, color: "#b9a888" },
    { status: "Despachado", count: pedidos?.filter((p) => p.status === "despachado").length ?? 0, color: "#7a9e5f" },
  ], [pedidos]);
  const kpiCards = [
    { label: "Pedidos Hoje", value: indicadores?.vendasHoje ?? 0, icon: ShoppingBag, hint: "ver expedição", href: "/expedicao" },
    { label: "Pendentes", value: indicadores?.pedidosPendentes ?? 0, icon: Clock, hint: "começar por aqui", href: "/expedicao?status=em_separacao" },
    { label: "Embalados", value: indicadores?.pedidosEmbalados ?? 0, icon: PackageCheck, hint: "pronto pra despachar", href: "/expedicao?status=embalado" },
    { label: "Sem Etiqueta", value: indicadores?.pedidosSemEtiqueta ?? 0, icon: PackageX, hint: "gerar agora", href: "/etiquetas", alert: (indicadores?.pedidosSemEtiqueta ?? 0) > 0 },
    { label: "Estoque Crítico", value: indicadores?.estoqueCritico ?? 0, icon: AlertTriangle, hint: "olhar recompra", href: "/estoque", alert: (indicadores?.estoqueCritico ?? 0) > 0 },
  ];
  const alertas: { texto: string; href: string; label: string }[] = [];
  if ((indicadores?.pedidosSemEtiqueta ?? 0) > 0) alertas.push({ texto: `${indicadores?.pedidosSemEtiqueta} pedido(s) sem etiqueta — ninguém despacha sem isso.`, href: "/etiquetas", label: "Gerar etiquetas" });
  if ((indicadores?.estoqueCritico ?? 0) > 0) alertas.push({ texto: `${indicadores?.estoqueCritico} produto(s) abaixo do mínimo — recompra antes de faltar.`, href: "/recompras", label: "Ver recompra" });
  if ((indicadores?.pedidosPendentes ?? 0) > 0) alertas.push({ texto: `${indicadores?.pedidosPendentes} pedido(s) pendentes de separação hoje.`, href: "/expedicao?status=em_separacao", label: "Ir pra expedição" });
  const quickActions = [
    { href: "/etiquetas", icon: Tag, label: "Etiquetas", desc: "NF-e + ZPL + etiqueta personalizada", grad: "from-[#f6bd5c] to-[#dd7f1d]" },
    { href: "/expedicao", icon: Truck, label: "Expedição", desc: "Separar, embalar e despachar", grad: "from-[#e8a33d] to-[#c56f14]" },
    { href: "/atendimento", icon: MessageSquare, label: "Atendimento", desc: "Chats sem abrir a Shopee", grad: "from-[#f2b04a] to-[#dd7f1d]" },
    { href: "/reputacao", icon: Star, label: "Reputação", desc: "Avaliações e respostas", grad: "from-[#f6bd5c] to-[#e07b1f]" },
    { href: "/notas-fiscais", icon: FileText, label: "Notas Fiscais", desc: "Emitir sem sair do sistema", grad: "from-[#e8a33d] to-[#b95f0e]" },
    { href: "/estoque", icon: Package, label: "Estoque", desc: "Entradas, saídas e mínimo", grad: "from-[#f2b04a] to-[#c56f14]" },
    { href: "/recompras", icon: RefreshCw, label: "Recompras", desc: "Sugestão por giro de venda", grad: "from-[#f6bd5c] to-[#dd7f1d]" },
    { href: "/produtos", icon: Box, label: "Produtos", desc: "Catálogo e embalagem", grad: "from-[#e8a33d] to-[#e07b1f]" },
  ];
  return (
    <TorresLayout title="Dashboard" subtitle="Visão geral da operação">
      <div className="space-y-6" style={{ animation: "fadeInUp .5s cubic-bezier(.23,1,.32,1) both" }}>
        <section className="relative overflow-hidden rounded-3xl text-white bg-[#14110b] px-6 py-7 sm:px-8 shadow-[0_18px_40px_rgba(23,21,15,.25)]">
          <div className="absolute inset-0 opacity-90" style={{ background: "radial-gradient(800px 420px at 88% -20%, rgba(232,163,61,.38), transparent 60%), radial-gradient(600px 380px at -10% 120%, rgba(255,122,26,.22), transparent 60%), linear-gradient(140deg,#191510 0%,#241b0e 55%,#3a2a10 100%)" }} />
          <div className="relative flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="inline-flex items-center gap-2 rounded-full border border-[#f2b04a]/40 bg-[#f2b04a]/10 px-3 py-1 text-[11px] font-extrabold tracking-[.18em] text-[#f6bd5c]"><span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />LOJA ABERTA · {relogio}</p>
              <h2 className="mt-4 text-[30px] sm:text-[36px] font-black leading-none tracking-tight">{saudacao}, equipe <span className="bg-gradient-to-r from-[#f6bd5c] via-[#f09a2e] to-[#ff7a1a] bg-clip-text text-transparent">bora vender.</span></h2>
              <p className="mt-2 text-sm text-white/60 capitalize">{dataHoje} · tudo pelo sistema, sem abrir a Shopee</p>
            </div>
            <div className="flex items-center gap-2 rounded-full bg-white/5 border border-white/10 backdrop-blur px-3 py-1.5 text-xs font-semibold"><TrendingUp size={14} className="text-[#f6bd5c]" />{indicadores?.vendasHoje ?? 0} pedido(s) hoje</div>
          </div>
        </section>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {kpiCards.map((card, i) => { const Icon = card.icon; return (
            <Link key={card.label} href={card.href} className={cn("rounded-3xl bg-white border p-4 flex flex-col gap-3 cursor-pointer transition-all group hover:-translate-y-0.5", card.alert ? "border-red-200 shadow-[0_10px_28px_rgba(220,60,40,.12)]" : "border-[#e9e2cf] shadow-[0_4px_16px_rgba(23,21,15,.05)] hover:border-[#e8a33d]/50")} style={{ animation: `fadeInUp .5s cubic-bezier(.23,1,.32,1) ${i * 0.06}s both` }}>
              <div className="flex items-center justify-between">
                <div className={cn("w-10 h-10 rounded-2xl flex items-center justify-center", card.alert ? "bg-red-50 text-red-500" : "bg-gradient-to-br from-[#f6bd5c]/25 to-[#dd7f1d]/25 text-[#c56f14]")}><Icon size={19} /></div>
                <ArrowRight size={14} className="text-[#cbbfa3] group-hover:text-[#dd7f1d] group-hover:translate-x-0.5 transition-all" />
              </div>
              <div>
                {isLoading ? <div className="h-7 w-12 bg-[#f1ead8] animate-pulse rounded-lg" /> : <p className="text-[26px] font-black tracking-tight text-[#17150f] leading-none">{card.value}</p>}
                <p className="text-xs font-semibold text-[#8a8271] mt-1.5">{card.label}</p>
                <p className={cn("text-[11px] mt-0.5", card.alert ? "text-red-500 font-bold" : "text-[#b3aa95]")}>{card.hint}</p>
              </div>
            </Link> ); })}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="rounded-3xl bg-white border border-[#e9e2cf] shadow-[0_4px_16px_rgba(23,21,15,.05)] p-6">
            <h3 className="font-black tracking-tight text-[#17150f]">Atenção agora</h3>
            <p className="text-xs text-[#a39a86] mt-0.5">O que o Smith marcaria em vermelho</p>
            <div className="mt-4 space-y-3">
              {alertas.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-8 text-center"><CheckCircle2 size={32} className="text-emerald-500 mb-2" /><p className="text-sm font-semibold text-[#17150f]">Tudo em ordem!</p><p className="text-xs text-[#a39a86]">Nenhum alerta agora. Bora vender.</p></div>
              ) : alertas.map((a) => (
                <Link key={a.texto} href={a.href} className="flex items-center justify-between gap-3 rounded-2xl bg-[#fff7ea] border border-[#f6bd5c]/40 px-4 py-3 hover:border-[#e8a33d] transition-all group">
                  <p className="text-[13px] font-medium text-[#6b4d12] leading-snug">{a.texto}</p>
                  <span className="shrink-0 inline-flex items-center gap-1 text-xs font-extrabold text-[#c56f14] group-hover:gap-2 transition-all">{a.label} <ArrowRight size={12} /></span>
                </Link>
              ))}
            </div>
            <div className="mt-6 pt-5 border-t border-[#f1ead8]">
              <div className="flex items-center justify-between mb-3">
                <div><h4 className="font-black tracking-tight text-[#17150f] text-sm">Estoque crítico</h4><p className="text-[11px] text-[#a39a86]">Abaixo do mínimo — recompra antes de faltar</p></div>
                <Link href="/estoque" className="text-xs font-extrabold text-[#c56f14] hover:underline flex items-center gap-1">Ver <ArrowRight size={12} /></Link>
              </div>
              <div className="space-y-1">
                {!estoqueCritico || estoqueCritico.length === 0 ? <p className="text-xs text-[#a39a86] py-2">Nenhum produto crítico.</p> : estoqueCritico.slice(0, 5).map((item: any) => (
                  <div key={item.id} className="flex items-center justify-between py-2 border-b border-[#f6f1e3] last:border-0">
                    <div className="min-w-0"><p className="text-xs font-semibold text-[#17150f] truncate">{item.produto?.nome ?? "Produto"}</p><p className="text-[10px] text-[#b3aa95]">{item.produto?.codigoInterno}</p></div>
                    <div className="text-right shrink-0 ml-2"><p className="text-sm font-black text-red-500">{item.quantidadeDisponivel}</p><p className="text-[10px] text-[#b3aa95]">mín: {item.quantidadeMinima}</p></div>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div className="lg:col-span-2 rounded-3xl bg-white border border-[#e9e2cf] shadow-[0_4px_16px_rgba(23,21,15,.05)] p-6">
            <div className="flex items-center justify-between mb-6">
              <div><h3 className="font-black tracking-tight text-[#17150f]">Status dos Pedidos</h3><p className="text-xs text-[#a39a86] mt-0.5">Distribuição atual por status operacional</p></div>
              <Link href="/expedicao" className="text-xs font-extrabold text-[#c56f14] hover:underline flex items-center gap-1">Ver todos <ArrowRight size={12} /></Link>
            </div>
            <ResponsiveContainer width="100%" height={230}>
              <BarChart data={chartData} barSize={36}>
                <CartesianGrid strokeDasharray="3 3" stroke="#efe8d5" vertical={false} />
                <XAxis dataKey="status" tick={{ fontSize: 11, fill: "#8a8271" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: "#8a8271" }} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip contentStyle={{ background: "#17150f", border: "none", borderRadius: "12px", fontSize: 12, color: "#fff" }} cursor={{ fill: "#faf5e9" }} />
                <Bar dataKey="count" name="Pedidos" radius={[8, 8, 0, 0]}>{chartData.map((entry, index) => <Cell key={index} fill={entry.color} />)}</Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="rounded-3xl bg-white border border-[#e9e2cf] shadow-[0_4px_16px_rgba(23,21,15,.05)] p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1"><h3 className="font-black tracking-tight text-[#17150f]">Tudo pelo sistema</h3><span className="text-[11px] font-extrabold tracking-[.14em] text-[#c56f14]">SEM ABRIR A SHOPEE</span></div>
          <p className="text-xs text-[#a39a86] mb-4">Etiqueta, nota, chat, avaliação e estoque — num lugar só, com a nossa cara.</p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {quickActions.map((action) => { const Icon = action.icon; return (
              <Link key={action.href} href={action.href} className="flex items-center gap-3 p-4 rounded-2xl border border-[#ece4cf] hover:border-[#e8a33d]/60 hover:bg-[#fffaf0] hover:-translate-y-0.5 transition-all group">
                <div className={cn("w-10 h-10 rounded-2xl bg-gradient-to-br flex items-center justify-center shrink-0 text-[#17150f] shadow-[0_8px_18px_rgba(232,163,61,.35)]", action.grad)}><Icon size={18} /></div>
                <div className="min-w-0"><p className="text-sm font-extrabold text-[#17150f]">{action.label}</p><p className="text-[11px] text-[#a39a86] truncate">{action.desc}</p></div>
              </Link> ); })}
          </div>
        </div>
      </div>
      <style>{`@keyframes fadeInUp{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:translateY(0)}}`}</style>
    </TorresLayout>
  );
}
