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
  sobras: { arquivo: string; sequencia: number; rastreio: string }[];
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

export default function EtiquetasLotePanel({ pedidos, selecionados, onAtualizado }: { pedidos: Pedido[]; selecionados: number[]; onAtualizado: () => void }) {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const inputRef = useRef<HTMLInputElement>(null);
  const [progresso, setProgresso] = useState<{ msg: string; atual?: number; total?: number } | null>(null);
  const [resumo, setResumo] = useState<Resumo | null>(null);
  const [imprimindo, setImprimindo] = useState(false);

  const statusQuery = trpc.pedidos.etiquetasStatus.useQuery(undefined, { retry: false });
  const buscarMut = trpc.pedidos.buscarParaEtiquetas.useMutation();
  const salvarMut = trpc.pedidos.salvarEtiquetasLote.useMutation();
  const imprimirMut = trpc.pedidos.imprimirEtiquetas.useMutation();
  const anexarPdfMut = trpc.pedidos.anexarEtiquetaLote.useMutation();

  const impressoes = useMemo(() => {
    const m = new Map<number, { impressaEm: any; ultimaImpressaoEm: any; vezes: number; usuarioNome: string | null }>();
    for (const r of statusQuery.data ?? []) m.set(r.pedidoId, r as any);
    return m;
  }, [statusQuery.data]);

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
      if (!planilha) toast.message("Sem planilha: vou vincular só pelos rastreios que já estão no sistema.", { description: "Para vincular todos, selecione os ZIPs + a planilha exportada da Shopee juntos." });

      setProgresso({ msg: "Carregando gerador de etiquetas" });
      const lib = await import("@/lib/etiquetasLote");
      const r = await lib.processarLoteEtiquetas(zpl, planilha, (rastreios) => buscarMut.mutateAsync({ rastreios }), (msg, atual, total) => setProgresso({ msg, atual, total }));

      const total = r.pedidos.length;
      let loteId: number | undefined;
      let salvos = 0;
      let criados = 0;
      const jaImpressos: string[] = [];
      const erros: Resumo["erros"] = [];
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
      }
      setResumo({ salvos, criados, jaImpressos, erros, etiquetasLidas: r.etiquetasLidas, sobras: r.sobras, semRastreio: r.semRastreio, pedidosSemEtiqueta: r.pedidosSemEtiqueta, skusSemMapa: r.skusSemMapa });
      toast.success(`${salvos} etiqueta(s) prontas e vinculadas aos pedidos`);
      onAtualizado();
      statusQuery.refetch();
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

  // ─────────── imprimir ───────────
  async function imprimir(ids: number[], reimprimir = false) {
    if (!ids.length) return toast.message("Nenhuma etiqueta pendente para imprimir.");
    let motivo: string | undefined;
    if (reimprimir) {
      motivo = window.prompt("Motivo da reimpressão (fica registrado):")?.trim();
      if (!motivo) return;
    } else if (!window.confirm(`Imprimir ${ids.length} etiqueta(s)?\n\nDepois de geradas, elas ficam travadas e não podem ser impressas de novo pela equipe.`)) return;

    const janela = window.open("", "_blank"); // abre já no clique, para o navegador não bloquear
    setImprimindo(true);
    try {
      const pdfs: string[] = [];
      const bloqueados: string[] = [];
      const erros: string[] = [];
      for (let i = 0; i < ids.length; i += LOTE_IMPRESSAO) {
        const res = await imprimirMut.mutateAsync({ pedidoIds: ids.slice(i, i + LOTE_IMPRESSAO), reimprimir, motivo });
        if (res.pdfBase64) pdfs.push(res.pdfBase64);
        bloqueados.push(...res.bloqueados.map((b) => b.numeroPedido));
        erros.push(...res.erros.map((e) => `${e.numeroPedido}: ${e.erro}`));
      }
      if (pdfs.length) {
        const { juntarPdfs } = await import("@/lib/etiquetasLote");
        const url = URL.createObjectURL(await juntarPdfs(pdfs));
        if (janela) janela.location.href = url;
        else window.open(url, "_blank");
      } else janela?.close();
      if (bloqueados.length) toast.error(`${bloqueados.length} etiqueta(s) já tinham sido impressas e foram puladas`);
      if (erros.length) toast.error(`Falha em ${erros.length}: ${erros.slice(0, 2).join(" · ")}`);
    } catch (e: any) {
      janela?.close();
      toast.error("Erro ao imprimir: " + (e?.message ?? String(e)));
    } finally {
      setImprimindo(false);
      statusQuery.refetch();
    }
  }

  const ocupado = !!progresso || imprimindo;
  const pct = progresso?.total ? Math.round(((progresso.atual ?? 0) / progresso.total) * 100) : null;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" disabled={ocupado} onClick={() => inputRef.current?.click()} className="gap-1.5 bg-gradient-to-b from-[#f6bd5c] to-[#e8a93d] text-[#17150f] border-0 shadow-md hover:shadow-lg hover:brightness-105">
          {progresso ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}Subir etiquetas
        </Button>
        <input ref={inputRef} type="file" multiple accept=".zip,.txt,.zpl,.xlsx,.xls,.csv,.pdf,.png,.jpg,.jpeg" className="hidden" onChange={(e) => { subir(e.target.files); e.target.value = ""; }} />
        <span className="text-xs text-muted-foreground inline-flex items-center gap-1"><FileSpreadsheet size={13} />Selecione juntos os ZIPs da Shopee + a planilha exportada dos pedidos</span>
      </div>

      {statusQuery.error && (
        <div className="text-xs bg-red-50 border border-red-200 text-red-800 rounded-lg px-3 py-2">{statusQuery.error.message}</div>
      )}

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

      {resumo && (
        <div className="bg-white border border-[#e8a93d]/40 rounded-xl p-4 shadow-sm space-y-3 text-sm">
          <div className="flex items-center gap-2 font-semibold"><CheckCircle2 size={16} className="text-emerald-600" />Lote processado</div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            <Kpi titulo="Etiquetas lidas" valor={resumo.etiquetasLidas} />
            <Kpi titulo="Vinculadas a pedidos" valor={resumo.salvos} destaque />
            <Kpi titulo="Pedidos novos criados" valor={resumo.criados} />
            <Kpi titulo="Já impressas (puladas)" valor={resumo.jaImpressos.length} />
          </div>
          <Alerta titulo="Etiquetas sem pedido correspondente" itens={resumo.sobras.map((s) => `${s.rastreio} (${s.arquivo.split("/").pop()} #${s.sequencia})`)} dica="Pedido fora da planilha (cancelado ou de outro lote). Exporte a planilha de novo com esses pedidos e suba outra vez." />
          <Alerta titulo="Etiquetas com QR ilegível" itens={resumo.semRastreio.map((s) => `${s.arquivo.split("/").pop()} #${s.sequencia}`)} />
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
          <div className="max-h-72 overflow-y-auto divide-y divide-[#f0e6cf] text-xs">
            {comEtiqueta.slice(0, 400).map((p) => {
              const imp = impressoes.get(p.id);
              return (
                <div key={p.id} className="flex items-center justify-between py-1.5 px-1">
                  <span className="truncate"><span className="font-mono">#{p.numeroPedido}</span>{p.clienteNome ? <span className="text-muted-foreground"> — {p.clienteNome}</span> : null}</span>
                  {imp ? (
                    <span className="inline-flex items-center gap-2 shrink-0">
                      <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200")}>
                        <Lock size={11} />Impressa {dataHora(imp.impressaEm)}{imp.usuarioNome ? ` · ${imp.usuarioNome}` : ""}{imp.vezes > 1 ? ` · ${imp.vezes}x` : ""}
                      </span>
                      {isAdmin && (
                        <button disabled={ocupado} onClick={() => imprimir([p.id], true)} className="inline-flex items-center gap-1 text-[#6b6552] hover:text-[#17150f]" title="Reimprimir (admin)"><RotateCcw size={12} />Reimprimir</button>
                      )}
                    </span>
                  ) : (
                    <button disabled={ocupado} onClick={() => imprimir([p.id])} className="inline-flex items-center gap-1 font-medium text-[#17150f] shrink-0"><Printer size={13} />Imprimir</button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function Kpi({ titulo, valor, destaque }: { titulo: string; valor: number; destaque?: boolean }) {
  return (
    <div className={cn("rounded-lg border px-3 py-2", destaque ? "border-[#e8a93d]/60 bg-[#fff8e8]" : "border-[#f0e6cf] bg-[#faf8f3]")}>
      <div className="text-[11px] text-muted-foreground">{titulo}</div>
      <div className="text-lg font-semibold tabular-nums inline-flex items-center gap-1">{destaque && <PackageCheck size={15} className="text-[#c56f14]" />}{valor}</div>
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
