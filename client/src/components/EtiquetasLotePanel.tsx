/**
 * Painel de etiquetas da Expedição.
 *  - Subir: ZIPs/TXT de ZPL da Shopee + planilha de pedidos (Meus Pedidos › Exportar)
 *    → o navegador decodifica, gera a etiqueta Torres, monta 1 PDF por pedido e envia em lotes.
 *  - Imprimir: junta os PDFs num arquivo só e trava cada etiqueta (1 impressão por pedido).
 *    Reimpressão só para admin, com motivo.
 */
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, FileSpreadsheet, Loader2, Lock, Printer, RotateCcw, Upload, AlertTriangle, PackageCheck } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Pedido = { id: number; numeroPedido: string; clienteNome?: string | null; etiquetaUrl?: string | null; status?: string };

type Resumo = {
  salvos: number;
  criados: number;
  jaImpressos: string[];
  erros: { numeroPedido: string; erro: string }[];
  etiquetasLidas: number;
  porNumero: number;
  sobras: { arquivo: string; sequencia: number; rastreio: string; pedidoLido: string }[];
  semRastreio: { arquivo: string; sequencia: number }[];
  pedidosSemEtiqueta: string[];
  skusSemMapa: string[];
};

const LOTE_ENVIO = 20; // pedidos por chamada ao servidor
const LOTE_IMPRESSAO = 40; // pedidos por chamada de impressão

function dataHora(d: string | Date | null | undefined) {
  if (!d) return "";
  const dt = new Date(d);
  return dt.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

/** Impressão com trava — usado pelo painel e pelo botão de etiqueta em cada linha da tabela. */
export function useImpressaoEtiquetas(onAtualizado?: () => void) {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const [imprimindo, setImprimindo] = useState(false);
  const statusQuery = trpc.pedidos.etiquetasStatus.useQuery(undefined, { retry: false });
  const imprimirMut = trpc.pedidos.imprimirEtiquetas.useMutation();

  const impressoes = useMemo(() => {
    const m = new Map<number, { impressaEm: any; ultimaImpressaoEm: any; vezes: number; usuarioNome: string | null }>();
    for (const r of statusQuery.data ?? []) m.set(r.pedidoId, r as any);
    return m;
  }, [statusQuery.data]);

  async function imprimir(ids: number[], reimprimir = false) {
    if (!ids.length) return toast.message("Nenhuma etiqueta pendente para imprimir.");
    let motivo: string | undefined;
    if (reimprimir) {
      motivo = window.prompt("Motivo da reimpressão (fica registrado):")?.trim();
      if (!motivo) return;
    } else if (ids.length > 1 && !window.confirm(`Imprimir ${ids.length} etiqueta(s)?\n\nDepois de geradas, elas ficam travadas e não podem ser impressas de novo pela equipe.`)) return;

    const janela = window.open("", "_blank"); // abre já no clique, para o navegador não bloquear
    setImprimindo(true);
    try {
      const pdfs: string[] = [];
      const bloqueados: string[] = [];
      const erros: string[] = [];
      const avisos = new Set<string>();
      for (let i = 0; i < ids.length; i += LOTE_IMPRESSAO) {
        const res = await imprimirMut.mutateAsync({ pedidoIds: ids.slice(i, i + LOTE_IMPRESSAO), reimprimir, motivo });
        if (res.pdfBase64) pdfs.push(res.pdfBase64);
        bloqueados.push(...res.bloqueados.map((b) => b.numeroPedido));
        erros.push(...res.erros.map((e) => `${e.numeroPedido}: ${e.erro}`));
        (res.avisos ?? []).forEach((a) => avisos.add(a));
      }
      if (pdfs.length) {
        const { juntarPdfs } = await import("@/lib/etiquetasLote");
        const url = URL.createObjectURL(await juntarPdfs(pdfs));
        if (janela) janela.location.href = url;
        else window.open(url, "_blank");
      } else janela?.close();
      if (bloqueados.length) toast.error(`${bloqueados.length} etiqueta(s) já tinham sido impressas e foram puladas`);
      if (erros.length) toast.error(`Falha em ${erros.length}: ${erros.slice(0, 2).join(" · ")}`);
      avisos.forEach((a) => toast.warning(a));
    } catch (e: any) {
      janela?.close();
      toast.error("Erro ao imprimir: " + (e?.message ?? String(e)));
    } finally {
      setImprimindo(false);
      statusQuery.refetch();
      onAtualizado?.();
    }
  }

  return { impressoes, imprimir, imprimindo, isAdmin, statusErro: statusQuery.error?.message, refetchStatus: statusQuery.refetch };
}

export default function EtiquetasLotePanel({ pedidos, selecionados, onAtualizado }: { pedidos: Pedido[]; selecionados: number[]; onAtualizado: () => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [progresso, setProgresso] = useState<{ msg: string; atual?: number; total?: number } | null>(null);
  const [resumo, setResumo] = useState<Resumo | null>(null); const [alertasDup, setAlertasDup] = useState<string[]>([]);
  const { impressoes, imprimir, imprimindo, statusErro, refetchStatus } = useImpressaoEtiquetas(onAtualizado);

  const buscarMut = trpc.pedidos.buscarParaEtiquetas.useMutation();
  const salvarMut = trpc.pedidos.salvarEtiquetasLote.useMutation();
  const anexarPdfMut = trpc.pedidos.anexarEtiquetaLote.useMutation();

  const comEtiqueta = pedidos.filter((p) => p.etiquetaUrl);
  const pendentes = comEtiqueta.filter((p) => !impressoes.has(p.id));
  const impressas = comEtiqueta.filter((p) => impressoes.has(p.id));
  const selecionadasPendentes = pendentes.filter((p) => selecionados.includes(p.id));

  // ─────────── subir ───────────
  async function subir(files: FileList | null) {
    if (!files?.length) return;
    const lista = Array.from(files);
    const zpl = lista.filter((f) => /\.(zip|txt|zpl)$/i.test(f.name));
    const planilha = lista.find((f) => /\.(xlsx|xls|csv)$/i.test(f.name)) ?? null;
    const pdfs = lista.filter((f) => /\.(pdf|png|jpe?g)$/i.test(f.name));
    setResumo(null);
    try {
      if (pdfs.length) await subirPdfsProntos(pdfs);
      if (!zpl.length) {
        if (planilha) toast.error("Selecione também os ZIPs/TXT das etiquetas junto com a planilha.");
        return;
      }

      setProgresso({ msg: "Carregando gerador de etiquetas" });
      const lib = await import("@/lib/etiquetasLote");
      const r = await lib.processarLoteEtiquetas(
        zpl,
        planilha,
        pedidos.map((p) => p.numeroPedido),
        (q) => buscarMut.mutateAsync(q),
        (msg, atual, total) => setProgresso({ msg, atual, total })
      );

      const total = r.pedidos.length; const alertasDupCalc: string[] = []; const vistosPedido = new Map<string, number>(); const vistosRastreio = new Map<string, number>(); for (const p of r.pedidos) { if (p.numeroPedido) vistosPedido.set(p.numeroPedido, (vistosPedido.get(p.numeroPedido) ?? 0) + 1); if (p.numeroRastreio) vistosRastreio.set(p.numeroRastreio, (vistosRastreio.get(p.numeroRastreio) ?? 0) + 1); } vistosPedido.forEach((n, num) => { if (n > 1) alertasDupCalc.push("Pedido " + num + " repetido " + n + "x neste envio"); }); vistosRastreio.forEach((n, cod) => { if (n > 1) alertasDupCalc.push("Rastreio " + cod + " repetido " + n + "x neste envio"); }); for (const p of r.pedidos) { const existente = pedidos.find((x) => x.numeroPedido === p.numeroPedido); if (existente?.etiquetaUrl) alertasDupCalc.push("Pedido " + p.numeroPedido + " já tinha etiqueta — será substituída"); if (existente && impressoes.has(existente.id)) alertasDupCalc.push("Pedido " + p.numeroPedido + " já foi IMPRESSO — reimpressão exige motivo (admin)"); } setAlertasDup(alertasDupCalc);
      let loteId: number | undefined;
      let salvos = 0;
      let criados = 0;
      const jaImpressos: string[] = [];
      const erros: Resumo["erros"] = [];
      const avisos = new Set<string>();
      for (let i = 0; i < total; i += LOTE_ENVIO) {
        setProgresso({ msg: "Enviando para o sistema", atual: Math.min(i + LOTE_ENVIO, total), total });
        const parte = r.pedidos.slice(i, i + LOTE_ENVIO);
        const res = await salvarMut.mutateAsync({
          loteId,
          nomeLote: `${planilha?.name ?? "ZPL"} · ${new Date().toLocaleString("pt-BR")}`,
          totalPrevisto: total,
          itens: parte.map((p) => ({ numeroPedido: p.numeroPedido, numeroRastreio: p.numeroRastreio, clienteNome: p.clienteNome || undefined, itens: p.itens, pdfBase64: p.pdfBase64 })),
        });
        loteId = res.loteId;
        salvos += res.salvos.length;
        criados += res.criados.length;
        jaImpressos.push(...res.jaImpressos);
        erros.push(...res.erros);
        (res.avisos ?? []).forEach((a) => avisos.add(a));
      }
      avisos.forEach((a) => toast.warning(a));
      setResumo({ salvos, criados, jaImpressos, erros, etiquetasLidas: r.etiquetasLidas, porNumero: r.vinculadosPorNumero, sobras: r.sobras, semRastreio: r.semRastreio, pedidosSemEtiqueta: r.pedidosSemEtiqueta, skusSemMapa: r.skusSemMapa });
      toast.success(`${salvos} etiqueta(s) prontas e vinculadas aos pedidos`);
      onAtualizado();
      refetchStatus();
    } catch (e: any) {
      toast.error("Erro ao processar etiquetas: " + (e?.message ?? String(e)));
    } finally {
      setProgresso(null);
    }
  }

  async function subirPdfsProntos(pdfs: File[]) {
    const arquivos = await Promise.all(
      pdfs.map(async (f) => {
        const base64 = await new Promise<string>((ok, erro) => {
          const rd = new FileReader();
          rd.onload = () => ok(String(rd.result).split(",")[1] ?? "");
          rd.onerror = () => erro(rd.error);
          rd.readAsDataURL(f);
        });
        return { nomeArquivo: f.name, base64, mime: f.type || "application/pdf" };
      })
    );
    const res = await anexarPdfMut.mutateAsync({ arquivos, pedidoIdsSelecionados: selecionados });
    if (res.vinculados.length) toast.success(`${res.vinculados.length} PDF(s) vinculado(s)`);
    if (res.naoVinculados.length) toast.error(`${res.naoVinculados.length} PDF(s) sem pedido: ${res.naoVinculados.slice(0, 3).join(", ")}`);
    onAtualizado();
  }

  const ocupado = !!progresso || imprimindo;
  const pct = progresso?.total ? Math.round(((progresso.atual ?? 0) / progresso.total) * 100) : null;

  return (
    <div id="painel-etiquetas" className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" disabled={ocupado} onClick={() => inputRef.current?.click()} className="gap-1.5 bg-gradient-to-b from-[#f6bd5c] to-[#e8a93d] text-[#17150f] border-0 shadow-md hover:shadow-lg hover:brightness-105">
          {progresso ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}Subir etiquetas
        </Button>
        <input ref={inputRef} type="file" multiple accept=".zip,.txt,.zpl,.xlsx,.xls,.csv,.pdf,.png,.jpg,.jpeg" className="hidden" onChange={(e) => { subir(e.target.files); e.target.value = ""; }} />
        <span className="text-xs text-muted-foreground inline-flex items-center gap-1"><FileSpreadsheet size={13} />Selecione os ZIPs/TXT da Shopee (a planilha de pedidos é opcional). O sistema lê o nº do pedido e o nome em cada etiqueta.</span>
      </div>

      {statusErro && <div className="text-xs bg-red-50 border border-red-200 text-red-800 rounded-lg px-3 py-2">{statusErro}</div>}

      {progresso && (
        <div className="bg-white border border-[#e8a93d]/40 rounded-xl p-4 shadow-sm space-y-2">
          <div className="flex items-center justify-between text-sm font-medium">
            <span className="inline-flex items-center gap-2"><Loader2 size={15} className="animate-spin text-[#c56f14]" />{progresso.msg}</span>
            {progresso.total ? <span className="tabular-nums text-muted-foreground">{progresso.atual}/{progresso.total}</span> : null}
          </div>
          <div className="h-2 rounded-full bg-[#f3ead6] overflow-hidden">
            <div className="h-full bg-gradient-to-r from-[#f6bd5c] to-[#e8a33d] transition-all" style={{ width: `${pct ?? 15}%` }} />
          </div>
          <p className="text-[11px] text-muted-foreground">Não feche esta aba até terminar.</p>
        </div>
      )}

      {alertasDup.length > 0 && (<div className="text-xs bg-red-100 border-2 border-red-500 text-red-900 rounded-lg px-3 py-2"><div className="font-bold">ATENÇÃO — duplicados/risco neste envio:</div><ul className="list-disc pl-4 mt-1">{alertasDup.map((a, i) => (<li key={i}>{a}</li>))}</ul></div>)}{resumo && (
        <div className="bg-white border border-[#e8a93d]/40 rounded-xl p-4 shadow-sm space-y-3 text-sm">
          <div className="flex items-center gap-2 font-semibold"><CheckCircle2 size={16} className="text-emerald-600" />Lote processado</div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            <Kpi titulo="Etiquetas lidas" valor={resumo.etiquetasLidas} />
            <Kpi titulo="Vinculadas a pedidos" valor={resumo.salvos} destaque sub={`${resumo.porNumero} pelo nº do pedido`} />
            <Kpi titulo="Pedidos novos criados" valor={resumo.criados} />
            <Kpi titulo="Já impressas (puladas)" valor={resumo.jaImpressos.length} />
          </div>
          <Alerta titulo="Etiquetas sem pedido no sistema" itens={resumo.sobras.map((s) => `${s.pedidoLido || "nº ilegível"} · ${s.rastreio || "sem rastreio"} (${s.arquivo.split("/").pop()} #${s.sequencia})`)} dica="O pedido ainda não foi importado no sistema (ou o nº não pôde ser lido). Importe os pedidos, ou suba junto a planilha exportada da Shopee, e envie estas etiquetas de novo." />
          <Alerta titulo="Etiquetas ilegíveis (sem QR e sem nº do pedido)" itens={resumo.semRastreio.map((s) => `${s.arquivo.split("/").pop()} #${s.sequencia}`)} />
          <Alerta titulo="Pedidos da planilha sem etiqueta" itens={resumo.pedidosSemEtiqueta} dica="Faltou gerar/baixar o ZPL desses pedidos na Shopee. Baixe e suba só eles." />
          <Alerta titulo="SKUs sem nome/dica no mapa (saem como 'Produto não mapeado')" itens={resumo.skusSemMapa} />
          <Alerta titulo="Erros ao salvar" itens={resumo.erros.map((e) => `${e.numeroPedido}: ${e.erro}`)} />
        </div>
      )}

      {comEtiqueta.length > 0 && (
        <div className="bg-white border border-[#e8a93d]/40 rounded-xl p-4 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-4 text-sm">
              <span className="inline-flex items-center gap-1.5 font-semibold"><Printer size={16} />Etiquetas</span>
              <span className="text-[#c56f14] font-semibold tabular-nums">{pendentes.length} para imprimir</span>
              <span className="text-muted-foreground tabular-nums">{impressas.length} já impressas</span>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" disabled={ocupado || !pendentes.length} onClick={() => imprimir(pendentes.map((p) => p.id))} className="gap-1.5">
                {imprimindo ? <Loader2 size={14} className="animate-spin" /> : <Printer size={14} />}Imprimir pendentes ({pendentes.length})
              </Button>
              <Button size="sm" variant="outline" disabled={ocupado || !selecionadasPendentes.length} onClick={() => imprimir(selecionadasPendentes.map((p) => p.id))} className="gap-1.5">
                <Printer size={14} />Imprimir selecionadas ({selecionadasPendentes.length})
              </Button>
            </div>
          </div>
          <p className="text-[11px] text-muted-foreground">Cada pedido da lista abaixo tem o seu botão de etiqueta. Depois de impressa, a etiqueta fica travada (só admin reimprime, com motivo).</p>
        </div>
      )}
    </div>
  );
}

function Kpi({ titulo, valor, destaque, sub }: { titulo: string; valor: number; destaque?: boolean; sub?: string }) {
  return (
    <div className={cn("rounded-lg border px-3 py-2", destaque ? "border-[#e8a93d]/60 bg-[#fff8e8]" : "border-[#f0e6cf] bg-[#faf8f3]")}>
      <div className="text-[11px] text-muted-foreground">{titulo}</div>
      <div className="text-lg font-semibold tabular-nums inline-flex items-center gap-1">{destaque && <PackageCheck size={15} className="text-[#c56f14]" />}{valor}</div>
      {sub && <div className="text-[10px] text-muted-foreground">{sub}</div>}
    </div>
  );
}

function Alerta({ titulo, itens, dica }: { titulo: string; itens: string[]; dica?: string }) {
  if (!itens.length) return null;
  return (
    <div className="text-xs bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 space-y-1">
      <div className="flex items-center gap-1.5 font-medium text-amber-800"><AlertTriangle size={13} />{titulo} ({itens.length})</div>
      <div className="text-amber-700 break-words">{itens.slice(0, 12).join(" · ")}{itens.length > 12 ? ` · +${itens.length - 12} mais` : ""}</div>
      {dica && <div className="text-amber-700/80">{dica}</div>}
    </div>
  );
}
