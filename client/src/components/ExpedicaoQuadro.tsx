/**
 * Quadro da Expedição — "bater o olho e saber o que fazer".
 *  - 2 cards de prazo (Entrega Rápida: NF 11h / despacho 12h · Normal: NF 15h / despacho 16h)
 *  - filtro de entrega em abas (Todas · Rápida · Normal)
 *  - etapas em abas, cada uma com a SUA ação principal:
 *      1 Aguardando etiqueta → 2 Imprimir → 3 Separar → 4 Embalar → 5 Despachar → Despachados hoje
 *    (Não pagos / cancelados ficam à parte)
 */
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, Ban, Boxes, CheckCircle2, Clock, FlaskConical, Loader2, PackageCheck, Printer, Search, Tag, Truck, Zap } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";

export type Etapa = "etiqueta" | "imprimir" | "separar" | "embalar" | "despachar" | "despachados" | "outros";
export type Entrega = "todos" | "rapida" | "normal";

type PedidoQ = { id: number; numeroPedido: string; status: string; etiquetaUrl?: string | null; createdAt: string | Date; updatedAt?: string | Date; dadosExtras?: unknown };

const TZ = "America/Sao_Paulo";
function diaSP(d: Date | string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(d));
}
function horaSP(agora: Date) {
  const p = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }).formatToParts(agora);
  const v = (t: string) => Number(p.find((x) => x.type === t)?.value ?? 0);
  return v("hour") * 3600 + v("minute") * 60 + v("second");
}
export function isEntregaRapida(p: { dadosExtras?: unknown }) {
  return ((p.dadosExtras as { opcaoEnvio?: string } | null)?.opcaoEnvio ?? "") === "Entrega Rápida";
}

/** Em que etapa o pedido está agora (o que falta fazer com ele). */
export function etapaDoPedido(p: PedidoQ, impressos: Set<number>): Etapa | null {
  if (p.status === "nao_pago" || p.status === "cancelado") return "outros";
  if (p.status === "despachado") return diaSP(p.updatedAt ?? p.createdAt) === diaSP(new Date()) ? "despachados" : null; // histórico sai da tela
  if (p.status === "embalado") return "despachar";
  if (p.status === "separado") return "embalar";
  if (p.status === "etiqueta_impressa" || impressos.has(p.id)) return "separar";
  if (p.etiquetaUrl) return "imprimir";
  return "etiqueta";
}

export const ETAPAS: { id: Etapa; n?: number; titulo: string; dica: string; icon: React.ElementType; cor: string }[] = [
  { id: "etiqueta", n: 1, titulo: "Aguardando etiqueta", dica: "Gere o ZPL na Shopee e suba aqui", icon: Tag, cor: "from-sky-500 to-blue-600" },
  { id: "imprimir", n: 2, titulo: "Imprimir", dica: "Etiqueta pronta, falta imprimir", icon: Printer, cor: "from-[#f6bd5c] to-[#e08a1e]" },
  { id: "separar", n: 3, titulo: "Separar", dica: "Etiqueta impressa, separar produtos", icon: Boxes, cor: "from-violet-500 to-purple-600" },
  { id: "embalar", n: 4, titulo: "Embalar", dica: "Separado, falta embalar", icon: PackageCheck, cor: "from-teal-500 to-emerald-600" },
  { id: "despachar", n: 5, titulo: "Despachar", dica: "Embalado, aguardando a coleta", icon: Truck, cor: "from-orange-500 to-red-500" },
  { id: "despachados", titulo: "Despachados hoje", dica: "Concluídos no dia", icon: CheckCircle2, cor: "from-emerald-500 to-green-600" },
  { id: "outros", titulo: "Não pagos / cancelados", dica: "Fora da expedição", icon: Ban, cor: "from-zinc-400 to-zinc-500" },
];

const PRAZOS = {
  rapida: { titulo: "Entrega Rápida", nf: 11, desp: 12, icon: Zap },
  normal: { titulo: "Entrega Normal", nf: 15, desp: 16, icon: Truck },
} as const;

function fmtDur(seg: number) {
  const s = Math.max(0, Math.floor(seg));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h}h ${String(m).padStart(2, "0")}min` : `${m}min`;
}

export default function ExpedicaoQuadro({
  pedidos,
  impressos,
  entrega,
  setEntrega,
  etapa,
  setEtapa,
  search,
  setSearch,
  onPedidoTeste,
}: {
  pedidos: PedidoQ[];
  impressos: Set<number>;
  entrega: Entrega;
  setEntrega: (e: Entrega) => void;
  etapa: Etapa;
  setEtapa: (e: Etapa) => void;
  search: string;
  setSearch: (s: string) => void;
  onPedidoTeste: () => void;
}) {
  const [agora, setAgora] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setAgora(new Date()), 30000);
    return () => clearInterval(t);
  }, []);

  const porEntrega = (tipo: Entrega) => pedidos.filter((p) => tipo === "todos" || (tipo === "rapida") === isEntregaRapida(p));
  const contar = (lista: PedidoQ[]) => {
    const c: Record<Etapa, number> = { etiqueta: 0, imprimir: 0, separar: 0, embalar: 0, despachar: 0, despachados: 0, outros: 0 };
    for (const p of lista) {
      const e = etapaDoPedido(p, impressos);
      if (e) c[e]++;
    }
    return c;
  };
  const cont = useMemo(() => contar(porEntrega(entrega)), [pedidos, impressos, entrega]); // eslint-disable-line react-hooks/exhaustive-deps
  const contTipo = useMemo(() => ({ rapida: contar(porEntrega("rapida")), normal: contar(porEntrega("normal")) }), [pedidos, impressos]); // eslint-disable-line react-hooks/exhaustive-deps
  const pendentes = (c: Record<Etapa, number>) => c.etiqueta + c.imprimir + c.separar + c.embalar + c.despachar;

  return (
    <div className="space-y-4">
      {/* Prazos do dia */}
      <div className="grid md:grid-cols-2 gap-3">
        {(["rapida", "normal"] as const).map((tipo) => (
          <CardPrazo key={tipo} tipo={tipo} c={contTipo[tipo]} agora={agora} ativo={entrega === tipo} onClick={() => setEntrega(entrega === tipo ? "todos" : tipo)} />
        ))}
      </div>

      {/* Filtro de entrega + busca */}
      <div className="flex flex-col lg:flex-row gap-3 lg:items-center">
        <div className="inline-flex p-1 rounded-2xl bg-[#f3ede1] border border-[#eadfc8] shrink-0">
          {([
            ["todos", "Todas", null],
            ["rapida", "Rápida", Zap],
            ["normal", "Normal", Truck],
          ] as const).map(([id, rotulo, Icon]) => {
            const n = pendentes(id === "todos" ? contar(pedidos) : contTipo[id]);
            return (
              <button
                key={id}
                onClick={() => setEntrega(id)}
                className={cn(
                  "px-4 py-2 rounded-xl text-sm font-semibold inline-flex items-center gap-1.5 transition-all",
                  entrega === id ? "bg-white shadow-sm text-[#17150f]" : "text-[#6b6552] hover:text-[#17150f]"
                )}
              >
                {Icon && <Icon size={14} className={id === "rapida" ? "text-amber-500" : ""} />}
                {rotulo}
                <span className={cn("text-[11px] tabular-nums rounded-full px-1.5", entrega === id ? "bg-[#17150f] text-white" : "bg-white/70")}>{n}</span>
              </button>
            );
          })}
        </div>
        <div className="relative flex-1">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por pedido, rastreio ou cliente (busca em todas as etapas)…"
            className="w-full pl-9 pr-4 py-2.5 text-sm border border-border rounded-xl bg-background focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>
        <button onClick={onPedidoTeste} className="flex items-center gap-2 px-4 py-2.5 border border-dashed border-primary/40 text-primary rounded-xl text-sm font-semibold hover:bg-primary/5 transition-all shrink-0">
          <FlaskConical size={15} /> Pedido de Teste
        </button>
      </div>

      {/* Etapas */}
      <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-2">
        {ETAPAS.map((e) => {
          const ativo = etapa === e.id && !search;
          const n = cont[e.id];
          const Icon = e.icon;
          return (
            <button
              key={e.id}
              onClick={() => {
                setSearch("");
                setEtapa(e.id);
              }}
              className={cn(
                "relative text-left rounded-2xl p-3 border transition-all overflow-hidden group",
                ativo ? "border-transparent text-white shadow-lg scale-[1.02]" : "border-[#eadfc8] bg-white hover:shadow-md hover:-translate-y-0.5",
                e.id === "outros" && !ativo && "opacity-70"
              )}
            >
              {ativo && <div className={cn("absolute inset-0 bg-gradient-to-br", e.cor)} />}
              <div className="relative flex items-center justify-between">
                <span className={cn("w-8 h-8 rounded-xl flex items-center justify-center", ativo ? "bg-white/20" : cn("bg-gradient-to-br text-white", e.cor))}>
                  <Icon size={15} />
                </span>
                {e.n && <span className={cn("text-[10px] font-bold tracking-wider", ativo ? "text-white/80" : "text-muted-foreground")}>ETAPA {e.n}</span>}
              </div>
              <div className="relative mt-2 text-2xl font-serif font-bold tabular-nums inline-flex items-center gap-2">
                {n}
                {n > 0 && !ativo && e.n && <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" title="Tem pedido nesta etapa" />}
              </div>
              <div className={cn("relative text-xs font-semibold leading-tight", ativo ? "text-white" : "text-foreground")}>{e.titulo}</div>
              <div className={cn("relative text-[10px] leading-tight mt-0.5", ativo ? "text-white/80" : "text-muted-foreground")}>{e.dica}</div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function CardPrazo({ tipo, c, agora, ativo, onClick }: { tipo: "rapida" | "normal"; c: Record<Etapa, number>; agora: Date; ativo: boolean; onClick: () => void }) {
  const cfg = PRAZOS[tipo];
  const Icon = cfg.icon;
  const seg = horaSP(agora);
  const corteNf = cfg.nf * 3600;
  const corteDesp = cfg.desp * 3600;
  const faltaEtiqueta = c.etiqueta;
  const faltaDespachar = c.etiqueta + c.imprimir + c.separar + c.embalar + c.despachar;
  const total = faltaDespachar + c.despachados;
  const pct = total ? Math.round((c.despachados / total) * 100) : 0;

  let estado: "ok" | "atencao" | "atrasado" | "concluido";
  let titulo: string;
  let sub: string;
  if (faltaDespachar === 0) {
    estado = "concluido";
    titulo = total ? "Tudo despachado" : "Nenhum pedido";
    sub = total ? `${c.despachados} pedido(s) despachados hoje` : "Sem pedidos desta entrega agora";
  } else if (seg < corteNf) {
    estado = corteNf - seg <= 3600 ? "atencao" : "ok";
    titulo = `Corte da NF em ${fmtDur(corteNf - seg)}`;
    sub = `Pedidos e NF no sistema até ${cfg.nf}:00`;
  } else if (seg < corteDesp) {
    estado = "atencao";
    titulo = `Coleta em ${fmtDur(corteDesp - seg)}`;
    sub = `${faltaDespachar} pedido(s) ainda não despachados`;
  } else {
    estado = "atrasado";
    titulo = `Passou da coleta das ${cfg.desp}:00`;
    sub = `${faltaDespachar} pedido(s) ficaram para trás`;
  }
  const cores = {
    ok: "from-emerald-500 to-teal-600",
    atencao: "from-amber-400 to-orange-500",
    atrasado: "from-red-500 to-rose-600",
    concluido: "from-emerald-500 to-green-600",
  }[estado];

  const segmentos: [Etapa, string][] = [
    ["etiqueta", "bg-sky-500"],
    ["imprimir", "bg-amber-400"],
    ["separar", "bg-violet-500"],
    ["embalar", "bg-teal-500"],
    ["despachar", "bg-orange-500"],
    ["despachados", "bg-emerald-500"],
  ];

  return (
    <button onClick={onClick} className={cn("text-left rounded-3xl border bg-white p-4 shadow-sm transition-all hover:shadow-md", ativo ? "border-[#e8a93d] ring-2 ring-[#f6bd5c]/50" : "border-[#eadfc8]")}>
      <div className="flex items-start gap-3">
        <span className={cn("w-11 h-11 rounded-2xl flex items-center justify-center text-white bg-gradient-to-br shadow-sm shrink-0", cores)}>
          <Icon size={20} />
        </span>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <div className="font-serif text-lg font-bold">{cfg.titulo}</div>
            <div className="text-[11px] text-muted-foreground inline-flex items-center gap-1 shrink-0">
              <Clock size={12} /> NF {cfg.nf}:00 · Coleta {cfg.desp}:00
            </div>
          </div>
          <div className={cn("text-sm font-semibold mt-0.5", estado === "atrasado" ? "text-red-600" : estado === "atencao" ? "text-orange-600" : "text-emerald-700")}>
            {estado === "atrasado" && <AlertTriangle size={13} className="inline mr-1 -mt-0.5" />}
            {titulo}
          </div>
          <div className="text-xs text-muted-foreground">{sub}</div>
        </div>
      </div>

      <div className="mt-3 flex h-2.5 rounded-full overflow-hidden bg-[#f3ede1]">
        {total > 0 && segmentos.map(([e, cor]) => (c[e] ? <div key={e} className={cor} style={{ width: `${(c[e] / total) * 100}%` }} title={`${ETAPAS.find((x) => x.id === e)?.titulo}: ${c[e]}`} /> : null))}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
        <span className="font-semibold">{pct}% despachado</span>
        {faltaEtiqueta > 0 && <span className="text-sky-700">● {faltaEtiqueta} sem etiqueta</span>}
        {c.imprimir > 0 && <span className="text-amber-700">● {c.imprimir} para imprimir</span>}
        {c.separar + c.embalar > 0 && <span className="text-violet-700">● {c.separar + c.embalar} separando/embalando</span>}
        {c.despachar > 0 && <span className="text-orange-700">● {c.despachar} aguardando coleta</span>}
      </div>
    </button>
  );
}

/** Barra com a ação principal da etapa aberta (age nos selecionados ou em todos da etapa). */
export function BarraAcaoEtapa({
  etapa,
  lista,
  selecionados,
  imprimindo,
  onImprimir,
  onSubirEtiquetas,
  onAtualizado,
}: {
  etapa: Etapa;
  lista: PedidoQ[];
  selecionados: number[];
  imprimindo: boolean;
  onImprimir: (ids: number[]) => void;
  onSubirEtiquetas: () => void;
  onAtualizado: () => void;
}) {
  const statusMut = trpc.pedidos.updateStatus.useMutation();
  const [progresso, setProgresso] = useState<string | null>(null);
  const sel = lista.filter((p) => selecionados.includes(p.id));
  const alvo = sel.length ? sel : lista;
  const quem = sel.length ? `${sel.length} selecionado(s)` : `todos (${lista.length})`;
  const cfg = ETAPAS.find((e) => e.id === etapa)!;

  async function mover(para: "separado" | "embalado" | "despachado", rotulo: string) {
    if (!alvo.length) return;
    if (!window.confirm(`Marcar ${alvo.length} pedido(s) como ${rotulo}?`)) return;
    let ok = 0;
    for (let i = 0; i < alvo.length; i++) {
      setProgresso(`${i + 1}/${alvo.length}`);
      try {
        await statusMut.mutateAsync({ id: alvo[i].id, status: para });
        ok++;
      } catch {
        /* segue */
      }
    }
    setProgresso(null);
    toast.success(`${ok} pedido(s) marcados como ${rotulo}`);
    onAtualizado();
  }

  const acao: { rotulo: string; fazer: () => void; icon: React.ElementType } | null =
    etapa === "etiqueta"
      ? { rotulo: "Subir etiquetas ZPL da Shopee", fazer: onSubirEtiquetas, icon: Tag }
      : etapa === "imprimir"
        ? { rotulo: `Imprimir ${quem}`, fazer: () => onImprimir(alvo.map((p) => p.id)), icon: Printer }
        : etapa === "separar"
          ? { rotulo: `Marcar ${quem} como separados`, fazer: () => mover("separado", "Separado"), icon: Boxes }
          : etapa === "embalar"
            ? { rotulo: `Marcar ${quem} como embalados`, fazer: () => mover("embalado", "Embalado"), icon: PackageCheck }
            : etapa === "despachar"
              ? { rotulo: `Marcar ${quem} como despachados`, fazer: () => mover("despachado", "Despachado"), icon: Truck }
              : null;

  const ocupado = !!progresso || imprimindo;
  const Icon = cfg.icon;
  return (
    <div className="rounded-2xl border border-[#eadfc8] bg-white px-4 py-3 flex flex-wrap items-center gap-3 shadow-sm">
      <span className={cn("w-9 h-9 rounded-xl flex items-center justify-center text-white bg-gradient-to-br", cfg.cor)}>
        <Icon size={16} />
      </span>
      <div className="min-w-0">
        <div className="text-sm font-semibold">
          {cfg.n ? `Etapa ${cfg.n} · ` : ""}
          {cfg.titulo} <span className="text-muted-foreground font-normal">({lista.length})</span>
        </div>
        <div className="text-[11px] text-muted-foreground">{cfg.dica}{lista.length ? " · os mais antigos aparecem primeiro" : ""}</div>
      </div>
      {acao && (
        <button
          disabled={ocupado || (etapa !== "etiqueta" && !alvo.length)}
          onClick={acao.fazer}
          className={cn(
            "ml-auto inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-white shadow-md transition-all bg-gradient-to-r disabled:opacity-40 disabled:shadow-none hover:shadow-lg hover:brightness-105",
            cfg.cor,
            etapa === "imprimir" && "text-[#17150f]"
          )}
        >
          {ocupado ? <Loader2 size={15} className="animate-spin" /> : <acao.icon size={15} />}
          {progresso ? `Atualizando ${progresso}` : etapa !== "etiqueta" && !alvo.length ? "Nada pendente" : acao.rotulo}
        </button>
      )}
    </div>
  );
}
