import TorresLayout from "@/components/TorresLayout";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import {
  CheckCircle2,
  ChevronDown,
  DollarSign,
  Eye,
  FlaskConical,
  Layers,
  Loader2,
  MapPin,
  Package,
  Plus,
  Receipt,
  Search,
  Tag,
  Trash2,
  Truck,
  X,
  Upload,  Users,  Lightbulb, Printer, Lock, RotateCcw,} from "lucide-react";
import { useState, useRef, useEffect } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import EtiquetasLotePanel, { useImpressaoEtiquetas } from "@/components/EtiquetasLotePanel";

const STATUS_OPTIONS = [
  { value: "", label: "Todos" },
  { value: "em_separacao", label: "Em Separação" },
  { value: "etiqueta_gerada", label: "Etiqueta Gerada" },
  { value: "etiqueta_impressa", label: "Etiqueta Impressa" },
  { value: "separado", label: "Separado" },
  { value: "embalado", label: "Embalado" },
  { value: "despachado", label: "Despachado" },
];

const STATUS_FLOW = ["em_separacao", "etiqueta_gerada", "etiqueta_impressa", "separado", "embalado", "despachado"] as const;
type StatusType = typeof STATUS_FLOW[number];

const STATUS_LABELS: Record<StatusType, string> = {
  em_separacao: "Em Separação",
  etiqueta_gerada: "Etiqueta Gerada",
  etiqueta_impressa: "Etiqueta Impressa",
  separado: "Separado",
  embalado: "Embalado",
  despachado: "Despachado",
};
// status fora do fluxo da expedição (vêm da importação da Shopee)
const STATUS_LABELS_EXTRA: Record<string, string> = { nao_pago: "Não pago", cancelado: "Cancelado" };
// Etiqueta Gerada / Impressa são marcadas pelo sistema (upload e impressão); o botão manual pula essas etapas
const PROXIMO_STATUS: Partial<Record<StatusType, StatusType>> = {
  em_separacao: "separado",
  etiqueta_impressa: "separado",
  separado: "embalado",
  embalado: "despachado",
};

const STATUS_ICONS: Record<StatusType, React.ElementType> = {
  em_separacao: Package,
  etiqueta_gerada: Tag,
  etiqueta_impressa: Printer,
  separado: CheckCircle2,
  embalado: Package,
  despachado: Truck,
};

function fmt(val: string | null | undefined) {
  if (!val || val === "0.00") return null;
  return parseFloat(val).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function baixarOuAbrirPdf(opts: { pdfUrl?: string; pdfBase64?: string; nomeArquivo: string }) {
  if (opts.pdfUrl) {
    window.open(opts.pdfUrl, "_blank");
    return;
  }
  if (opts.pdfBase64) {
    const byteChars = atob(opts.pdfBase64);
    const byteArray = new Uint8Array(byteChars.length);
    for (let i = 0; i < byteChars.length; i++) byteArray[i] = byteChars.charCodeAt(i);
    const blob = new Blob([byteArray], { type: "application/pdf" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = opts.nomeArquivo;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
}

const novoPedidoTesteInicial = () => ({
  numeroPedido: `TESTE-${Date.now().toString().slice(-8)}`,
  clienteNome: "Cliente de Teste",
  itens: [{ produtoId: 0, quantidade: 1, precoUnitario: "" }],
  cpfCnpjComprador: "",
  telefoneComprador: "",
  cep: "",
  logradouro: "",
  numero: "",
  bairro: "",
  cidade: "",
  uf: "",
  valorFrete: "",
  valorDesconto: "",
});

export default function Expedicao() {
  const [statusFilter, setStatusFilter] = useState(""); const [entregaFilter, setEntregaFilter] = useState<"todos" | "rapida" | "normal">("todos");
  const [search, setSearch] = useState("");
  const [viewSku, setViewSku] = useState<string | null>(null);
  const [nfeDialogPedidoId, setNfeDialogPedidoId] = useState<number | null>(null);
  const [nfeCpf, setNfeCpf] = useState("");
  const [showPedidoTeste, setShowPedidoTeste] = useState(false);
  const [pedidoTeste, setPedidoTeste] = useState(novoPedidoTesteInicial());
  const [selecionados, setSelecionados] = useState<number[]>([]);
  const [nfeLoteResultado, setNfeLoteResultado] = useState<{ pedidoId: number; sucesso: boolean; mensagem: string }[] | null>(null);

  const { data: pedidos, refetch } = trpc.pedidos.list.useQuery({ status: statusFilter || undefined });
  const etq = useImpressaoEtiquetas(() => refetch());
  const { data: produtos } = trpc.produtos.list.useQuery({}); const gruposPorComprador = (() => { const mapa = new Map<string, { comprador: string; pedidos: number; itens: number }>(); (pedidos ?? []).filter((p: any) => selecionados.includes(p.id)).forEach((p: any) => { const chave = (p.clienteNome || p.cpfCnpjComprador || "Sem comprador").trim(); const atual = mapa.get(chave) ?? { comprador: chave, pedidos: 0, itens: 0 }; atual.pedidos += 1; atual.itens += ((p as any).itens?.length ?? 1); mapa.set(chave, atual); }); return Array.from(mapa.values()); })(); const produtosSemDica = (produtos ?? []).filter((p: any) => !(p.observacoesOperacionais ?? "").trim() && !(p.descricao ?? "").trim());
  const utils = trpc.useUtils();
  const updateStatusMutation = trpc.pedidos.updateStatus.useMutation({
    onSuccess: () => { refetch(); toast.success("Status atualizado!"); },
    onError: (err) => toast.error("Erro: " + err.message),
  });

  const criarManualMutation = trpc.pedidos.criarManual.useMutation({
    onSuccess: (res) => {
      toast.success(`Pedido de teste #${res.pedidoId} criado! Já aparece na lista abaixo.`);
      refetch();
      setShowPedidoTeste(false);
      setPedidoTeste(novoPedidoTesteInicial());
    },
    onError: (err) => toast.error("Erro: " + err.message),
  });

  const emitirNfeMutation = trpc.nfe.emitir.useMutation({
    onSuccess: (nota) => {
      if (nota?.status === "erro") {
        toast.error(nota.mensagemErro ?? "Erro ao emitir nota fiscal.");
      } else if (nota?.status === "autorizada") {
        toast.success(`NF-e ${nota.numero}/${nota.serie} autorizada!`);
      } else {
        toast.success("NF-e enviada para a SEFAZ — acompanhe o status em Notas Fiscais.");
      }
      utils.nfe.listar.invalidate();
      setNfeDialogPedidoId(null);
      setNfeCpf("");
    },
    onError: (err) => toast.error(err.message),
  });

  const registrarComandoMutation = trpc.chat.registrarComando.useMutation({ onSuccess: () => toast.success("Pedido enviado pro Smith!"), onError: (err) => toast.error("Erro: " + err.message) }); const emitirLoteMutation = trpc.nfe.emitirLote.useMutation({
    onSuccess: (resultados) => {
      const sucesso = resultados.filter((r) => r.sucesso).length;
      const erro = resultados.length - sucesso;
      if (erro === 0) toast.success(`${sucesso} nota(s) processada(s) com sucesso!`);
      else toast.warning(`${sucesso} com sucesso, ${erro} com erro — veja o detalhe abaixo.`);
      setNfeLoteResultado(resultados);
      utils.nfe.listar.invalidate();
      refetch();
    },
    onError: (err) => toast.error("Erro: " + err.message),
  });

  const gerarShopeeLoteMutation = trpc.etiquetas.gerarViaShopeeApi.useMutation({
    onSuccess: (data) => {
      baixarOuAbrirPdf({ pdfUrl: data.pdfUrl, pdfBase64: data.pdfBase64, nomeArquivo: `etiquetas-shopee-${data.loteId}.pdf` });
      const semSucesso = data.totalPedidos - data.processados;
      if (semSucesso > 0) toast.warning(`${data.processados} etiqueta(s) gerada(s), ${semSucesso} com problema — veja o lote em Etiquetas.`);
      else toast.success(`${data.processados} etiqueta(s) Shopee gerada(s)!`);
      refetch();
      setSelecionados([]);
    },
    onError: (err) => toast.error("Erro ao gerar etiquetas Shopee: " + err.message),
  });

  const gerarCustomLoteMutation = trpc.etiquetas.gerarCustomLote.useMutation({
    onSuccess: (data) => {
      baixarOuAbrirPdf({ pdfUrl: data.pdfUrl, pdfBase64: data.pdfBase64, nomeArquivo: `etiquetas-torres-concept-${Date.now()}.pdf` });
      toast.success(`${data.total} etiqueta(s) Torres Concept gerada(s)!`);
      setSelecionados([]);
    },
    onError: (err) => toast.error("Erro ao gerar etiquetas: " + err.message),
  });

  const toggleSelecionado = (id: number) => {
    setSelecionados((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const updatePedidoTesteItem = (idx: number, patch: Partial<{ produtoId: number; quantidade: number; precoUnitario: string }>) => {
    setPedidoTeste((p) => {
      const itens = [...p.itens];
      itens[idx] = { ...itens[idx], ...patch };
      return { ...p, itens };
    });
  };

  const addPedidoTesteItem = () => {
    setPedidoTeste((p) => ({ ...p, itens: [...p.itens, { produtoId: 0, quantidade: 1, precoUnitario: "" }] }));
  };

  const removePedidoTesteItem = (idx: number) => {
    setPedidoTeste((p) => ({ ...p, itens: p.itens.filter((_, i) => i !== idx) }));
  };

  const submitPedidoTeste = () => {
    const itensValidos = pedidoTeste.itens.filter((i) => i.produtoId > 0 && i.precoUnitario);
    if (itensValidos.length === 0) {
      toast.error("Selecione ao menos um produto com preço.");
      return;
    }
    criarManualMutation.mutate({
      numeroPedido: pedidoTeste.numeroPedido,
      clienteNome: pedidoTeste.clienteNome,
      itens: itensValidos.map((i) => ({ produtoId: i.produtoId, quantidade: i.quantidade, precoUnitario: i.precoUnitario })),
      cpfCnpjComprador: pedidoTeste.cpfCnpjComprador || undefined,
      telefoneComprador: pedidoTeste.telefoneComprador || undefined,
      cep: pedidoTeste.cep || undefined,
      logradouro: pedidoTeste.logradouro || undefined,
      numero: pedidoTeste.numero || undefined,
      bairro: pedidoTeste.bairro || undefined,
      cidade: pedidoTeste.cidade || undefined,
      uf: pedidoTeste.uf || undefined,
      valorFrete: pedidoTeste.valorFrete ? Number(pedidoTeste.valorFrete) : undefined,
      valorDesconto: pedidoTeste.valorDesconto ? Number(pedidoTeste.valorDesconto) : undefined,
    });
  };

  const isEntregaRapida = (p: any) => ((p.dadosExtras as { opcaoEnvio?: string } | null)?.opcaoEnvio ?? "") === "Entrega Rápida"; const countRapida = pedidos?.filter(isEntregaRapida).length ?? 0; const countNormal = (pedidos?.length ?? 0) - countRapida; const [agoraPrazos, setAgoraPrazos] = useState(() => new Date()); useEffect(() => { const t = setInterval(() => setAgoraPrazos(new Date()), 30000); return () => clearInterval(t); }, []); const partesSP = (d: Date) => { const m: Record<string, string> = {}; new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour12: false, weekday: "short", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(d).forEach((p) => { m[p.type] = p.value; }); return m; }; const proximoCorteUtil = (alvoHora: number) => { for (let add = 0; add < 4; add++) { const base = new Date(agoraPrazos.getTime() + add * 86400000); const p = partesSP(base); const wd = p.weekday ?? ""; if (wd.startsWith("sáb") || wd.startsWith("dom")) continue; const utc = Date.UTC(+p.year, +p.month - 1, +p.day, alvoHora + 3, 0, 0); if (utc > agoraPrazos.getTime()) return new Date(utc); } return new Date(agoraPrazos.getTime() + 86400000); }; const fmtCountdown = (alvo: Date) => { const s = Math.max(0, Math.floor((alvo.getTime() - agoraPrazos.getTime()) / 1000)); return Math.floor(s / 3600) + "h " + String(Math.floor((s % 3600) / 60)).padStart(2, "0") + "m " + String(s % 60).padStart(2, "0") + "s"; }; const corCountdown = (alvo: Date) => { const min = (alvo.getTime() - agoraPrazos.getTime()) / 60000; if (min <= 30) return "text-red-600 animate-pulse"; if (min <= 120) return "text-amber-600"; return "text-emerald-600"; }; const isHojeSP = (iso: string) => { const p = partesSP(new Date(iso)); const a = partesSP(agoraPrazos); return p.year === a.year && p.month === a.month && p.day === a.day; }; const hojeSP = (pedidos ?? []).filter((p: any) => p.createdAt && isHojeSP(p.createdAt)); const grupoPrazo = (rapida: boolean) => { const g = hojeSP.filter((p: any) => isEntregaRapida(p) === rapida); const ativos = g.filter((p: any) => !["despachado", "cancelado", "nao_pago"].includes(p.status)); const por = (sts: string[]) => ativos.filter((p: any) => sts.includes(p.status)).length; return { total: g.length, pendente: por(["em_separacao", "etiqueta_gerada", "etiqueta_impressa"]), separado: por(["separado"]), embalado: por(["embalado"]), despachado: g.filter((p: any) => p.status === "despachado").length, semEtiqueta: ativos.filter((p: any) => !p.etiquetaUrl).length, impressosNaoDespachados: por(["etiqueta_impressa", "separado", "embalado"]) }; }; const prazoRapida = grupoPrazo(true); const prazoNormal = grupoPrazo(false); const marcarEmLote = async (lista: any[], status: string, rotulo: string) => { if (!lista.length) return; if (!window.confirm("Marcar " + lista.length + " pedido(s) como " + rotulo + "?")) return; let ok = 0; for (const p of lista) { try { await updateStatusMutation.mutateAsync({ id: p.id, status: status as any }); ok++; } catch (e) {} } toast.success(ok + " pedido(s) marcado(s) como " + rotulo); refetch(); }; const filtered = pedidos?.filter((p) => { const rapida = isEntregaRapida(p); if (entregaFilter === "rapida" && !rapida) return false; if (entregaFilter === "normal" && rapida) return false;
    if (!search) return true;
    const s = search.toLowerCase();
    return (
      p.numeroPedido.toLowerCase().includes(s) ||
      (p.numeroRastreio ?? "").toLowerCase().includes(s) ||
      (p.clienteNome ?? "").toLowerCase().includes(s)
    );
  }) ?? [];

  const toggleSelecionarTodos = () => {
    if (selecionados.length === filtered.length && filtered.length > 0) setSelecionados([]);
    else setSelecionados(filtered.map((p) => p.id));
  };

  const getNextStatus = (current: StatusType): StatusType | null => PROXIMO_STATUS[current] ?? null;

  const countByStatus = (s: string) => pedidos?.filter((p) => p.status === s).length ?? 0;

  // Find product by SKU — try exact match first, then prefix match
  const findProdutoBySku = (sku: string | null | undefined) => {
    if (!sku || !produtos) return null;
    const skuNorm = sku.trim().toUpperCase();
    // Exact match
    let found = produtos.find((p) => (p.sku ?? "").toUpperCase() === skuNorm);
    if (found) return found;
    // Prefix match (remove variation suffix like (2))
    const base = skuNorm.replace(/\(\d+\)$/, "").trim();
    found = produtos.find((p) => (p.sku ?? "").toUpperCase().replace(/\(\d+\)$/, "").trim() === base);
    if (found) return found;
    // SKU starts with base
    found = produtos.find((p) => (p.sku ?? "").toUpperCase().startsWith(base));
    return found ?? null;
  };

  const viewProduto = viewSku ? findProdutoBySku(viewSku) : null;

  return (
    <TorresLayout title="Expedição" subtitle="Separação, embalagem e despacho de pedidos">
      <div className="space-y-5">
        {/* Status Summary */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {STATUS_FLOW.map((s) => {
            const Icon = STATUS_ICONS[s];
            return (
              <button
                key={s}
                onClick={() => setStatusFilter(statusFilter === s ? "" : s)}
                className={cn(
                  "card-premium p-3 flex flex-col items-center gap-1.5 transition-all",
                  statusFilter === s ? "border-primary bg-primary/5" : "hover:border-primary/30"
                )}
              >
                <div className={cn("w-8 h-8 rounded-lg flex items-center justify-center", `status-${s}`)}>
                  <Icon size={15} />
                </div>
                <p className="text-xl font-serif font-bold text-foreground">{countByStatus(s)}</p>
                <p className="text-[10px] text-muted-foreground text-center leading-tight">{STATUS_LABELS[s]}</p>
              </button>
            );
          })}
        </div>

        {/* Filters */}
        <div className="flex flex-col sm:flex-row gap-3"><div className="relative"><select value={entregaFilter} onChange={(e) => setEntregaFilter(e.target.value as "todos" | "rapida" | "normal")} className="appearance-none pl-4 pr-10 py-2.5 text-sm border border-border rounded-xl bg-background focus:outline-none focus:ring-2 focus:ring-ring cursor-pointer" title="Filtrar por tipo de entrega"><option value="todos">Todas as entregas ({pedidos?.length ?? 0})</option><option value="rapida">Entrega Rápida ({countRapida})</option><option value="normal">Normal ({countNormal})</option></select><ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" /></div>
          <div className="relative flex-1">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              placeholder="Buscar por pedido, rastreio ou cliente..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-2.5 text-sm border border-border rounded-xl bg-background focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
          <div className="relative">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="appearance-none pl-4 pr-10 py-2.5 text-sm border border-border rounded-xl bg-background focus:outline-none focus:ring-2 focus:ring-ring cursor-pointer"
            >
              {STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
            <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
          </div>
          <button
            onClick={() => setShowPedidoTeste(true)}
            className="flex items-center gap-2 px-4 py-2.5 border border-dashed border-primary/40 text-primary rounded-xl text-sm font-semibold hover:bg-primary/5 transition-all shrink-0"
            title="Criar um pedido fictício para testar etiqueta e NF-e sem depender do sandbox da Shopee"
          >
            <FlaskConical size={15} /> Pedido de Teste
          </button>
        </div>

        {/* Painel de prazos (Fase 3) */}<div className="grid md:grid-cols-2 gap-3 mb-3">{[{ titulo: "Entrega Rápida", g: prazoRapida, nf: 11, desp: 12, rapida: true }, { titulo: "Entrega Normal", g: prazoNormal, nf: 15, desp: 16, rapida: false }].map((c) => { const nfAlvo = proximoCorteUtil(c.nf); const despAlvo = proximoCorteUtil(c.desp); const pct = c.g.total > 0 ? Math.round((c.g.despachado / c.g.total) * 100) : 0; return (<div key={c.titulo} className="rounded-2xl border bg-card p-4 shadow-sm"><div className="flex items-center justify-between"><div className="font-bold">{c.titulo}<span className="text-xs font-normal text-muted-foreground"> — hoje: {c.g.total} pedido(s)</span></div><button className="text-xs underline" onClick={() => setEntregaFilter(c.rapida ? "rapida" : "normal")}>ver lista</button></div><div className="mt-2 text-sm space-y-1"><div>NF até {c.nf}:00 — faltam <span className={"font-mono font-bold " + corCountdown(nfAlvo)}>{fmtCountdown(nfAlvo)}</span></div><div>Despacho até {c.desp}:00 — faltam <span className={"font-mono font-bold " + corCountdown(despAlvo)}>{fmtCountdown(despAlvo)}</span></div></div><div className="mt-3 h-2 rounded bg-muted overflow-hidden"><div className="h-full bg-emerald-500" style={{ width: pct + "%" }} /></div><div className="mt-1 text-xs text-muted-foreground">{pct}% despachado</div><div className="mt-2 flex flex-wrap gap-2 text-xs"><span className="rounded bg-muted px-2 py-1">Pendente: {c.g.pendente}</span><span className="rounded bg-muted px-2 py-1">Separado: {c.g.separado}</span><span className="rounded bg-muted px-2 py-1">Embalado: {c.g.embalado}</span><span className="rounded bg-emerald-100 px-2 py-1">Despachado: {c.g.despachado}</span></div><div className="mt-2 text-xs">Pendências: <button className="underline" onClick={() => { setEntregaFilter(c.rapida ? "rapida" : "normal"); setStatusFilter(""); }}>{c.g.semEtiqueta} sem etiqueta</button>{" · "}<button className="underline" onClick={() => { setEntregaFilter(c.rapida ? "rapida" : "normal"); setStatusFilter("etiqueta_impressa"); }}>{c.g.impressosNaoDespachados} impressos não despachados</button></div></div>); })}</div><div className="flex flex-wrap gap-2 mb-3"><Button size="sm" variant="outline" onClick={() => document.getElementById("painel-etiquetas")?.scrollIntoView({ behavior: "smooth" })}>1) Subir etiquetas</Button><Button size="sm" variant="outline" onClick={() => document.getElementById("painel-etiquetas")?.scrollIntoView({ behavior: "smooth" })}>2) Imprimir pendentes (painel abaixo)</Button><Button size="sm" onClick={() => marcarEmLote(hojeSP.filter((p: any) => isEntregaRapida(p) && ["em_separacao", "etiqueta_gerada", "etiqueta_impressa"].includes(p.status)), "separado", "Separado")}>3) Marcar separados (rápida pendente)</Button><Button size="sm" onClick={() => marcarEmLote(hojeSP.filter((p: any) => p.status === "embalado"), "despachado", "Despachado")}>4) Marcar despachados (embalados)</Button></div><EtiquetasLotePanel pedidos={(pedidos ?? []) as any} selecionados={selecionados} onAtualizado={() => refetch()} />{/* Bulk Actions Toolbar */}
        {selecionados.length > 0 && (
          <div className="card-premium p-3 flex flex-wrap items-center gap-3 bg-primary/5 border-primary/20">
            <span className="text-sm font-semibold text-foreground px-1">
              {selecionados.length} pedido(s) selecionado(s)
            </span>
            <Button
              size="sm"
              variant="outline"
              disabled={emitirLoteMutation.isPending}
              onClick={() => { setNfeLoteResultado(null); emitirLoteMutation.mutate({ pedidoIds: selecionados }); }}
              className="gap-1.5"
            >
              {emitirLoteMutation.isPending ? <Loader2 size={14} className="animate-spin" /> : <Receipt size={14} />}
              Emitir NF-e em massa
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={gerarShopeeLoteMutation.isPending}
              onClick={() => gerarShopeeLoteMutation.mutate({ pedidoIds: selecionados })}
              className="gap-1.5"
            >
              {gerarShopeeLoteMutation.isPending ? <Loader2 size={14} className="animate-spin" /> : <Tag size={14} />}
              Gerar Etiquetas Shopee
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={gerarCustomLoteMutation.isPending}
              onClick={() => gerarCustomLoteMutation.mutate({ pedidoIds: selecionados })}
              className="gap-1.5"
            >
              {gerarCustomLoteMutation.isPending ? <Loader2 size={14} className="animate-spin" /> : <Layers size={14} />}
              Gerar Nossas Etiquetas</Button><Button size="sm" variant="outline" disabled={registrarComandoMutation.isPending} onClick={() => registrarComandoMutation.mutate({ comando: "gerar_notas_pendentes" })} className="gap-1.5 bg-gradient-to-b from-[#f6bd5c] to-[#e8a93d] text-[#17150f] border-0 shadow-md hover:shadow-lg hover:brightness-105">{registrarComandoMutation.isPending ? <Loader2 size={14} className="animate-spin" /> : <Receipt size={14} />}Pedir nota + etiqueta pro Smith</Button><Button size="sm" variant="outline" className="gap-1.5">
            </Button>
            <button
              onClick={() => { setSelecionados([]); setNfeLoteResultado(null); }}
              className="ml-auto text-xs text-muted-foreground hover:text-foreground transition-colors px-2"
            >
              Limpar seleção
            </button>
          </div>
        )}

        {/* Resultado NF-e em Massa */}
        {nfeLoteResultado && (
          <div className="card-premium p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-serif font-semibold text-sm text-foreground">Resultado da emissão em massa</h3>
              <button onClick={() => setNfeLoteResultado(null)} className="p-1 rounded-lg hover:bg-muted transition-colors">
                <X size={14} className="text-muted-foreground" />
              </button>
            </div>
            <div className="space-y-1.5 max-h-56 overflow-y-auto">
              {nfeLoteResultado.map((r) => {
                const pedido = pedidos?.find((p) => p.id === r.pedidoId);
                return (
                  <div
                    key={r.pedidoId}
                    className={cn(
                      "flex items-start gap-2 text-xs p-2 rounded-lg",
                      r.sucesso ? "bg-green-50 dark:bg-green-900/10" : "bg-red-50 dark:bg-red-900/10"
                    )}
                  >
                    {r.sucesso
                      ? <CheckCircle2 size={12} className="text-green-500 mt-0.5 shrink-0" />
                      : <X size={12} className="text-red-500 mt-0.5 shrink-0" />}
                    <span>
                      <span className="font-mono font-medium">{pedido?.numeroPedido ?? `#${r.pedidoId}`}</span>
                      {" — "}{r.mensagem}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Pedidos Table */}
        <div className="card-premium overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/50">
                  <th className="px-4 py-3 w-8">
                    <input
                      type="checkbox"
                      checked={filtered.length > 0 && selecionados.length === filtered.length}
                      onChange={toggleSelecionarTodos}
                      className="rounded border-border cursor-pointer"
                    />
                  </th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Pedido</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider hidden sm:table-cell">Rastreio</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider hidden md:table-cell">Cliente</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Status</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider hidden lg:table-cell">Data</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="text-center py-12 text-muted-foreground text-sm">
                      {pedidos?.length === 0 ? "Nenhum pedido importado ainda. Gere etiquetas para importar pedidos." : "Nenhum pedido encontrado com os filtros aplicados."}
                    </td>
                  </tr>
                ) : (
                  filtered.map((pedido) => {
                    const currentStatus = pedido.status as StatusType;
                    const nextStatus = getNextStatus(currentStatus);
                    const hasProduto = !!findProdutoBySku(pedido.skuPrincipal);
                    return (
                      <tr key={pedido.id} className={cn("hover:bg-muted/30 transition-colors", selecionados.includes(pedido.id) && "bg-primary/5")}>
                        <td className="px-4 py-3">
                          <input
                            type="checkbox"
                            checked={selecionados.includes(pedido.id)}
                            onChange={() => toggleSelecionado(pedido.id)}
                            className="rounded border-border cursor-pointer"
                          />
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-1.5">
                            <p className="font-mono text-xs font-medium text-foreground">{pedido.numeroPedido}</p>
                            {isEntregaRapida(pedido) && (<span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9px] font-semibold bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400"><Truck size={9} /> RÁPIDA</span>)} {(pedido.dadosExtras as { manual?: boolean } | null)?.manual && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9px] font-semibold bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400">
                                <FlaskConical size={9} /> TESTE
                              </span>
                            )}
                          </div>
                          <p className="text-[10px] text-muted-foreground capitalize">{pedido.plataforma}</p>
                        </td>
                        <td className="px-4 py-3 hidden sm:table-cell">
                          <p className="font-mono text-xs text-muted-foreground">{pedido.numeroRastreio ?? "—"}</p>
                        </td>
                        <td className="px-4 py-3 hidden md:table-cell">
                          <p className="text-xs text-foreground truncate max-w-[150px]">{pedido.clienteNome ?? "—"}</p>
                        </td>
                        <td className="px-4 py-3">
                          <span className={cn("inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-semibold", `status-${currentStatus}`)}>
                            {STATUS_LABELS[currentStatus] ?? STATUS_LABELS_EXTRA[currentStatus] ?? currentStatus}
                          </span>
                        </td>
                        <td className="px-4 py-3 hidden lg:table-cell">
                          <p className="text-xs text-muted-foreground">
                            {new Date(pedido.createdAt).toLocaleDateString("pt-BR")}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-2">
                            {/* Etiqueta (Torres + Shopee) vinculada ao pedido: imprime 1 vez; depois fica travada */}
                            {pedido.etiquetaUrl && (() => {
                              const imp = etq.impressoes.get(pedido.id);
                              if (!imp) {
                                return (
                                  <button
                                    onClick={() => etq.imprimir([pedido.id])}
                                    disabled={etq.imprimindo}
                                    title="Imprimir etiqueta (Torres + Shopee)"
                                    className="inline-flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg bg-[#f6bd5c]/25 text-[#8a5a12] hover:bg-[#f6bd5c] hover:text-[#17150f] font-semibold transition-all"
                                  >
                                    <Printer size={13} /> Etiqueta
                                  </button>
                                );
                              }
                              return (
                                <span className="inline-flex items-center gap-1">
                                  <span
                                    title={`Etiqueta impressa em ${new Date(imp.impressaEm).toLocaleString("pt-BR")}${imp.usuarioNome ? ` por ${imp.usuarioNome}` : ""}${imp.vezes > 1 ? ` (${imp.vezes}x)` : ""}`}
                                    className="inline-flex items-center gap-1 text-[10px] px-2 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-medium"
                                  >
                                    <Lock size={11} /> Impressa
                                  </span>
                                  {etq.isAdmin && (
                                    <button onClick={() => etq.imprimir([pedido.id], true)} disabled={etq.imprimindo} title="Reimprimir (admin, com motivo)" className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-all">
                                      <RotateCcw size={13} />
                                    </button>
                                  )}
                                </span>
                              );
                            })()}
                            {/* Eye button — always visible, shows product info or 'no SKU' message */}
                            <button
                              onClick={() => setViewSku(pedido.skuPrincipal ?? "__sem_sku__")}
                              title={hasProduto ? `Ver produto: ${pedido.skuPrincipal}` : pedido.skuPrincipal ? `SKU: ${pedido.skuPrincipal} (não cadastrado)` : "SKU não disponível (pedido antigo)"}
                              className={cn(
                                "p-1.5 rounded-lg transition-all",
                                hasProduto
                                  ? "text-primary hover:bg-primary/10"
                                  : "text-muted-foreground/40 hover:text-muted-foreground hover:bg-muted"
                              )}
                            >
                              <Eye size={14} />
                            </button>
                            <button
                              onClick={() => {
                                const extras = (pedido.dadosExtras as { nfe?: { cpfCnpjComprador?: string } } | null) ?? null;
                                setNfeCpf(extras?.nfe?.cpfCnpjComprador ?? "");
                                setNfeDialogPedidoId(pedido.id);
                              }}
                              title="Emitir NF-e"
                              className="p-1.5 rounded-lg text-primary hover:bg-primary/10 transition-all"
                            >
                              <Receipt size={14} />
                            </button>
                            {nextStatus && (
                              <button
                                onClick={() => updateStatusMutation.mutate({ id: pedido.id, status: nextStatus })}
                                disabled={updateStatusMutation.isPending}
                                className="text-xs px-3 py-1.5 bg-primary/10 text-primary rounded-lg hover:bg-primary hover:text-primary-foreground transition-all font-medium"
                              >
                                → {STATUS_LABELS[nextStatus]}
                              </button>
                            )}
                            {!nextStatus && (
                              <span className="text-xs text-green-600 font-medium flex items-center gap-1">
                                <CheckCircle2 size={12} /> Concluído
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          {filtered.length > 0 && (
            <div className="px-4 py-3 border-t border-border bg-muted/30 text-xs text-muted-foreground">
              {filtered.length} pedido(s) exibido(s)
            </div>
          )}
        </div>
      </div>

      {/* Product Preview Dialog */}
      {viewSku && (
        <div
          className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4"
          onClick={() => setViewSku(null)}
        >
          <div
            className="bg-background rounded-2xl shadow-2xl max-w-sm w-full overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {viewProduto ? (
              <>
                {/* Product image */}
                <div className="w-full aspect-video bg-muted flex items-center justify-center overflow-hidden">
                  {viewProduto.fotoUrl ? (
                    <img
                      src={viewProduto.fotoUrl}
                      alt={viewProduto.nome}
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-2 text-muted-foreground/40">
                      <Package size={48} />
                      <p className="text-xs">Sem imagem cadastrada</p>
                    </div>
                  )}
                </div>
                {/* Content */}
                <div className="p-5 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="font-serif font-semibold text-base text-foreground leading-tight">{viewProduto.nome}</h2>
                      <p className="text-xs text-muted-foreground mt-0.5">{viewProduto.codigoInterno}</p>
                      {viewProduto.sku && <p className="text-xs text-muted-foreground">SKU: {viewProduto.sku}</p>}
                    </div>
                    <button onClick={() => setViewSku(null)} className="p-1.5 rounded-lg hover:bg-muted transition-colors shrink-0">
                      <X size={16} className="text-muted-foreground" />
                    </button>
                  </div>

                  {viewProduto.observacoesOperacionais && (
                    <p className="text-sm text-muted-foreground bg-amber-50 dark:bg-amber-900/10 border border-amber-200 dark:border-amber-800/30 rounded-lg p-3 leading-relaxed">
                      {viewProduto.observacoesOperacionais}
                    </p>
                  )}

                  {viewProduto.localizacaoEstoque && (
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <MapPin size={13} className="text-primary shrink-0" />
                      <span className="font-medium">{viewProduto.localizacaoEstoque}</span>
                    </div>
                  )}

                  {viewProduto.embalagemRecomendada && (
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Package size={13} className="text-primary shrink-0" />
                      <span>{viewProduto.embalagemRecomendada}</span>
                    </div>
                  )}

                  {/* Pricing */}
                  {viewProduto.precoVenda && parseFloat(viewProduto.precoVenda) > 0 && (
                    <div className="flex items-center gap-2 text-sm">
                      <DollarSign size={13} className="text-primary shrink-0" />
                      <span className="font-semibold text-primary">{fmt(viewProduto.precoVenda)}</span>
                      {(() => {
                        const ct = parseFloat(viewProduto.custoProduto ?? "0") + parseFloat(viewProduto.custoInsumos ?? "0") + parseFloat(viewProduto.custoOutros ?? "0");
                        if (ct > 0) {
                          const margem = (((parseFloat(viewProduto.precoVenda) - ct) / parseFloat(viewProduto.precoVenda)) * 100).toFixed(1);
                          return <span className="text-xs text-muted-foreground">· Margem {margem}%</span>;
                        }
                        return null;
                      })()}
                    </div>
                  )}
                </div>
              </>
            ) : viewSku === "__sem_sku__" ? (
              /* Old order — no SKU stored */
              <div className="p-6 flex flex-col items-center gap-4 text-center">
                <div className="w-16 h-16 rounded-2xl bg-muted flex items-center justify-center">
                  <Package size={28} className="text-muted-foreground/40" />
                </div>
                <div>
                  <h3 className="font-semibold text-foreground">SKU não disponível</h3>
                  <p className="text-xs text-muted-foreground mt-2 leading-relaxed">Este pedido foi importado antes do registo de SKU ser activado. Processe um novo lote de etiquetas para que os pedidos futuros tenham o SKU associado automaticamente.</p>
                </div>
                <button
                  onClick={() => setViewSku(null)}
                  className="px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-medium hover:opacity-90 transition-all"
                >
                  Fechar
                </button>
              </div>
            ) : (
              /* SKU not registered in catalogue */
              <div className="p-6 flex flex-col items-center gap-4 text-center">
                <div className="w-16 h-16 rounded-2xl bg-muted flex items-center justify-center">
                  <Package size={28} className="text-muted-foreground/40" />
                </div>
                <div>
                  <h3 className="font-semibold text-foreground">Produto não cadastrado</h3>
                  <p className="text-sm text-muted-foreground mt-1">SKU: <span className="font-mono text-primary">{viewSku}</span></p>
                  <p className="text-xs text-muted-foreground mt-2">Acesse o Catálogo de Produtos para cadastrar este SKU com imagem e informações.</p>
                </div>
                <button
                  onClick={() => setViewSku(null)}
                  className="px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-medium hover:opacity-90 transition-all"
                >
                  Fechar
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Emitir NF-e Dialog */}
      {nfeDialogPedidoId !== null && (
        <div
          className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4"
          onClick={() => setNfeDialogPedidoId(null)}
        >
          <div className="bg-background rounded-2xl shadow-2xl max-w-sm w-full p-5 space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-2">
              <Receipt size={18} className="text-primary" />
              <h3 className="font-serif font-semibold text-base text-foreground">Emitir NF-e</h3>
            </div>
            <p className="text-xs text-muted-foreground">
              O valor da nota é calculado a partir dos itens e do valor pago sincronizados do pedido. Confirme (ou informe) o CPF/CNPJ do comprador — é obrigatório para emitir.
            </p>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">CPF ou CNPJ do comprador</label>
              <Input
                placeholder="Somente números"
                value={nfeCpf}
                onChange={(e) => setNfeCpf(e.target.value)}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setNfeDialogPedidoId(null)}>Cancelar</Button>
              <Button
                disabled={nfeCpf.replace(/\D/g, "").length < 11 || emitirNfeMutation.isPending}
                onClick={() =>
                  nfeDialogPedidoId !== null &&
                  emitirNfeMutation.mutate({ pedidoId: nfeDialogPedidoId, cpfCnpjDestinatario: nfeCpf })
                }
              >
                {emitirNfeMutation.isPending ? "Emitindo..." : "Emitir Nota"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Pedido de Teste Dialog */}
      {showPedidoTeste && (
        <div
          className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4"
          onClick={() => setShowPedidoTeste(false)}
        >
          <div
            className="bg-background rounded-2xl shadow-2xl max-w-lg w-full p-5 space-y-4 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FlaskConical size={18} className="text-primary" />
                <h3 className="font-serif font-semibold text-base text-foreground">Pedido de Teste</h3>
              </div>
              <button onClick={() => setShowPedidoTeste(false)} className="p-1.5 rounded-lg hover:bg-muted transition-colors">
                <X size={16} className="text-muted-foreground" />
              </button>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Cria um pedido fictício direto no sistema (não passa pela Shopee) para você testar etiqueta, expedição e emissão de NF-e em homologação enquanto o sandbox da Shopee não libera.
            </p>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-foreground">Número do pedido</label>
                <Input value={pedidoTeste.numeroPedido} onChange={(e) => setPedidoTeste((p) => ({ ...p, numeroPedido: e.target.value }))} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-foreground">Nome do cliente</label>
                <Input value={pedidoTeste.clienteNome} onChange={(e) => setPedidoTeste((p) => ({ ...p, clienteNome: e.target.value }))} />
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-medium text-foreground">Itens</label>
              {pedidoTeste.itens.map((item, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <select
                    value={item.produtoId}
                    onChange={(e) => {
                      const produtoId = Number(e.target.value);
                      const produto = produtos?.find((p) => p.id === produtoId);
                      updatePedidoTesteItem(idx, { produtoId, precoUnitario: produto?.precoVenda ?? item.precoUnitario });
                    }}
                    className="flex-1 appearance-none px-3 py-2 text-sm border border-border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
                  >
                    <option value={0}>Selecionar produto</option>
                    {produtos?.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
                  </select>
                  <input
                    type="number"
                    min={1}
                    value={item.quantidade}
                    onChange={(e) => updatePedidoTesteItem(idx, { quantidade: Number(e.target.value) })}
                    className="w-16 px-2 py-2 text-sm border border-border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                  <input
                    type="text"
                    placeholder="Preço"
                    value={item.precoUnitario}
                    onChange={(e) => updatePedidoTesteItem(idx, { precoUnitario: e.target.value })}
                    className="w-20 px-2 py-2 text-sm border border-border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                  {pedidoTeste.itens.length > 1 && (
                    <button onClick={() => removePedidoTesteItem(idx)} className="p-1.5 text-muted-foreground hover:text-destructive transition-colors">
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              ))}
              <button onClick={addPedidoTesteItem} className="flex items-center gap-1 text-xs text-primary hover:underline">
                <Plus size={12} /> Adicionar item
              </button>
            </div>

            <details className="text-xs">
              <summary className="cursor-pointer font-medium text-foreground select-none">
                Dados para NF-e (opcional, mas recomendado)
              </summary>
              <div className="grid grid-cols-2 gap-3 mt-3">
                <div className="space-y-1">
                  <label className="text-xs text-muted-foreground">CPF/CNPJ comprador</label>
                  <Input value={pedidoTeste.cpfCnpjComprador} onChange={(e) => setPedidoTeste((p) => ({ ...p, cpfCnpjComprador: e.target.value }))} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-muted-foreground">Telefone</label>
                  <Input value={pedidoTeste.telefoneComprador} onChange={(e) => setPedidoTeste((p) => ({ ...p, telefoneComprador: e.target.value }))} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-muted-foreground">CEP</label>
                  <Input value={pedidoTeste.cep} onChange={(e) => setPedidoTeste((p) => ({ ...p, cep: e.target.value }))} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-muted-foreground">UF</label>
                  <Input maxLength={2} value={pedidoTeste.uf} onChange={(e) => setPedidoTeste((p) => ({ ...p, uf: e.target.value.toUpperCase() }))} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-muted-foreground">Logradouro</label>
                  <Input value={pedidoTeste.logradouro} onChange={(e) => setPedidoTeste((p) => ({ ...p, logradouro: e.target.value }))} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-muted-foreground">Número</label>
                  <Input value={pedidoTeste.numero} onChange={(e) => setPedidoTeste((p) => ({ ...p, numero: e.target.value }))} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-muted-foreground">Bairro</label>
                  <Input value={pedidoTeste.bairro} onChange={(e) => setPedidoTeste((p) => ({ ...p, bairro: e.target.value }))} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-muted-foreground">Cidade</label>
                  <Input value={pedidoTeste.cidade} onChange={(e) => setPedidoTeste((p) => ({ ...p, cidade: e.target.value }))} />
                </div>
              </div>
            </details>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setShowPedidoTeste(false)}>Cancelar</Button>
              <Button disabled={criarManualMutation.isPending} onClick={submitPedidoTeste}>
                {criarManualMutation.isPending ? "Criando..." : "Criar Pedido de Teste"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </TorresLayout>
  );
}
