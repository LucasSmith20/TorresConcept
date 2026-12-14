/**
 * Painel de etiquetas da Expedição.
 *  - Subir: ZIPs/TXT de ZPL da Shopee + planilha de pedidos (Meus Pedidos › Exportar)
 *    → o navegador decodifica, gera a etiqueta Torres, monta 1 PDF por pedido e envia em lotes.
 *  - Imprimir: junta os PDFs num arquivo só e trava cada etiqueta (1 impressão por pedido).
 *    Reimpressão só para admin, com motivo.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, FileSpreadsheet, Loader2, Upload, AlertTriangle, PackageCheck, X, Sparkles, Check, Eye, Wand2 } from "lucide-react";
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
  sobras: { arquivo: string; sequencia: number; rastreio: string; pedidoLido: string; pdfBase64?: string; nomeLido?: string }[];
  semRastreio: { arquivo: string; sequencia: number }[];
  pedidosSemEtiqueta: string[];
  skusSemMapa: string[]; orfasGuardadas: number; orfasVinculadas: number;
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
        window.dispatchEvent(new Event("etiquetas:impressas"));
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
  const textosQuery = trpc.pedidos.skuEtiquetasListar.useQuery(undefined, { retry: false });
  const registrarSkusMut = trpc.pedidos.skuEtiquetasRegistrarPendentes.useMutation(); const guardarOrfasMut = trpc.pedidos.guardarEtiquetasOrfas.useMutation(); const vincularOrfasMut = trpc.pedidos.vincularEtiquetasOrfas.useMutation();
  void impressoes;

  // depois de imprimir, o resumo do lote some (não fica eternamente na tela)
  useEffect(() => {
    const limpar = () => {
      setResumo(null);
      setAlertasDup([]);
    };
    const abrir = () => inputRef.current?.click(); // botão "Subir etiquetas" da barra de etapas
    window.addEventListener("etiquetas:impressas", limpar);
    window.addEventListener("etiquetas:abrir-upload", abrir);
    return () => {
      window.removeEventListener("etiquetas:impressas", limpar);
      window.removeEventListener("etiquetas:abrir-upload", abrir);
    };
  }, []);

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
      // textos de etiqueta aprovados no sistema entram antes do mapa fixo
      const aprovados: Record<string, [string, string]> = {};
      for (const t of textosQuery.data ?? []) if (t.status === "aprovado") aprovados[t.sku] = [t.titulo, t.dica];
      lib.definirTextosAprovados(aprovados);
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
      if (r.skusSemMapaDetalhe.length) {
        setProgresso({ msg: "Criando sugestão de título e dica para produtos novos" });
        await registrarSkusMut.mutateAsync({ itens: r.skusSemMapaDetalhe.slice(0, 50).map((x) => ({ sku: x.sku, nomeShopee: x.nome })) }).catch((e) => toast.error(e.message));
        textosQuery.refetch();
      }
      let orfasGuardadas = 0; try { const itensOrfa = r.sobras.filter((s) => s.pdfBase64).map((s) => ({ numeroPedido: s.pedidoLido || undefined, numeroRastreio: s.rastreio || undefined, clienteNome: s.nomeLido || undefined, nomeArquivo: s.arquivo, pdfBase64: s.pdfBase64 as string })); for (let i = 0; i < itensOrfa.length; i += 25) { const g = await guardarOrfasMut.mutateAsync({ itens: itensOrfa.slice(i, i + 25) }); orfasGuardadas += g.guardadas; } } catch { /* fila de órfãs é best-effort */ } let orfasVinculadas = 0; try { const v = await vincularOrfasMut.mutateAsync(); orfasVinculadas = v.vinculadas; } catch { /* idem */ } setResumo({ salvos, criados, jaImpressos, erros, etiquetasLidas: r.etiquetasLidas, porNumero: r.vinculadosPorNumero, sobras: r.sobras, semRastreio: r.semRastreio, pedidosSemEtiqueta: r.pedidosSemEtiqueta, skusSemMapa: r.skusSemMapa, orfasGuardadas, orfasVinculadas });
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
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-semibold"><CheckCircle2 size={16} className="text-emerald-600" />Lote processado</div>
            <button onClick={() => { setResumo(null); setAlertasDup([]); }} className="p-1 rounded-lg text-muted-foreground hover:bg-muted" title="Fechar"><X size={15} /></button>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            <Kpi titulo="Etiquetas lidas" valor={resumo.etiquetasLidas} />
            <Kpi titulo="Vinculadas a pedidos" valor={resumo.salvos} destaque sub={`${resumo.porNumero} pelo nº do pedido`} />
            <Kpi titulo="Pedidos novos criados" valor={resumo.criados} />
            <Kpi titulo="Já impressas (puladas)" valor={resumo.jaImpressos.length} />
          </div>
          <Alerta titulo="Etiquetas sem pedido no sistema" dica={resumo.orfasGuardadas > 0 ? resumo.orfasGuardadas + " guardada(s) na fila — vinculam automaticamente quando o pedido entrar no sistema" + (resumo.orfasVinculadas ? "; " + resumo.orfasVinculadas + " já vinculada(s) nesta rodada" : "") : undefined} itens={resumo.sobras.map((s) => `${s.pedidoLido || "nº ilegível"} · ${s.rastreio || "sem rastreio"} (${s.arquivo.split("/").pop()} #${s.sequencia})`)} dica="O pedido ainda não foi importado no sistema (ou o nº não pôde ser lido). Importe os pedidos, ou suba junto a planilha exportada da Shopee, e envie estas etiquetas de novo." />
          <Alerta titulo="Etiquetas ilegíveis (sem QR e sem nº do pedido)" itens={resumo.semRastreio.map((s) => `${s.arquivo.split("/").pop()} #${s.sequencia}`)} />
          <Alerta titulo="Pedidos da planilha sem etiqueta" itens={resumo.pedidosSemEtiqueta} dica="Faltou gerar/baixar o ZPL desses pedidos na Shopee. Baixe e suba só eles." />
          <Alerta titulo="Produtos novos sem texto de etiqueta (sugestão criada — aprove no quadro abaixo)" itens={resumo.skusSemMapa} />
          <Alerta titulo="Erros ao salvar" itens={resumo.erros.map((e) => `${e.numeroPedido}: ${e.erro}`)} />
        </div>
      )}

      <AprovacaoTextosEtiqueta textos={textosQuery.data ?? []} erro={textosQuery.error?.message} onSalvo={() => textosQuery.refetch()} />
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

// ───────────────────────── aprovação dos textos da etiqueta por SKU ─────────────────────────
type TextoSku = { sku: string; titulo: string; dica: string; status: string; nomeShopee: string | null; origem: string };

function AprovacaoTextosEtiqueta({ textos, erro, onSalvo }: { textos: TextoSku[]; erro?: string; onSalvo: () => void }) {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const pendentes = textos.filter((t) => t.status === "pendente");
  if (erro) return <div className="text-xs bg-red-50 border border-red-200 text-red-800 rounded-lg px-3 py-2">{erro}</div>;
  if (!pendentes.length) return null;
  return (
    <div className="rounded-2xl border border-violet-200 bg-gradient-to-br from-violet-50 to-white p-4 shadow-sm space-y-3">
      <div className="flex items-center gap-2">
        <span className="w-8 h-8 rounded-xl bg-violet-600 text-white flex items-center justify-center"><Sparkles size={15} /></span>
        <div>
          <div className="text-sm font-semibold">Produtos novos aguardando aprovação ({pendentes.length})</div>
          <div className="text-[11px] text-muted-foreground">
            {isAdmin ? "Confira o título (é o que a equipe usa para separar) e a dica de uso. Aprovado, passa a sair nas próximas etiquetas." : "Aguardando aprovação do administrador."}
          </div>
        </div>
      </div>
      <div className="space-y-2">
        {pendentes.map((t) => (
          <LinhaTexto key={t.sku} t={t} podeEditar={isAdmin} onSalvo={onSalvo} />
        ))}
      </div>
    </div>
  );
}

function LinhaTexto({ t, podeEditar, onSalvo }: { t: TextoSku; podeEditar: boolean; onSalvo: () => void }) {
  const [titulo, setTitulo] = useState(t.titulo);
  const [dica, setDica] = useState(t.dica);
  const [previa, setPrevia] = useState<string | null>(null);
  const salvarMut = trpc.pedidos.skuEtiquetasSalvar.useMutation({ onSuccess: () => { toast.success(`${t.sku} salvo`); onSalvo(); }, onError: (e) => toast.error(e.message) });
  const sugerirMut = trpc.pedidos.skuEtiquetasSugerir.useMutation({ onSuccess: (r) => { setTitulo(r.titulo); setDica(r.dica); if (r.origem !== "ia") toast.message("Sugestão automática (configure ANTHROPIC_API_KEY no Render para sugestões com IA)."); }, onError: (e) => toast.error(e.message) });

  async function verPrevia() {
    const lib = await import("@/lib/etiquetasLote");
    lib.definirTextosAprovados({ [t.sku]: [titulo, dica] });
    const c = await lib.desenharEtiquetaTorres("Cliente", [{ sku: t.sku, quantidade: 1 }]);
    lib.definirTextosAprovados({});
    setPrevia(c.toDataURL("image/png"));
  }

  return (
    <div className="rounded-xl border border-violet-100 bg-white p-3 grid md:grid-cols-[1fr_auto] gap-3">
      <div className="space-y-1.5 min-w-0">
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span className="font-mono font-semibold bg-violet-100 text-violet-800 rounded px-1.5 py-0.5">{t.sku}</span>
          {t.origem === "ia" && <span className="inline-flex items-center gap-1 text-violet-700"><Wand2 size={11} />sugerido por IA</span>}
          {t.nomeShopee && <span className="text-muted-foreground truncate" title={t.nomeShopee}>Shopee: {t.nomeShopee}</span>}
        </div>
        <input disabled={!podeEditar} value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={120} className="w-full text-sm font-semibold border border-border rounded-lg px-2.5 py-1.5 bg-background" placeholder="Título na etiqueta" />
        <textarea disabled={!podeEditar} value={dica} onChange={(e) => setDica(e.target.value)} rows={2} maxLength={400} className="w-full text-xs border border-border rounded-lg px-2.5 py-1.5 bg-background resize-none" placeholder="Dica de uso" />
        {previa && <img src={previa} alt="Prévia da etiqueta" className="w-44 border rounded-lg shadow-sm mt-1" />}
      </div>
      <div className="flex md:flex-col gap-1.5 md:w-36">
        <Button size="sm" variant="outline" className="gap-1" onClick={verPrevia}><Eye size={13} />Prévia</Button>
        {podeEditar && (
          <>
            <Button size="sm" variant="outline" className="gap-1" disabled={sugerirMut.isPending} onClick={() => sugerirMut.mutate({ sku: t.sku })}>
              {sugerirMut.isPending ? <Loader2 size={13} className="animate-spin" /> : <Wand2 size={13} />}Sugerir de novo
            </Button>
            <Button size="sm" className="gap-1 bg-emerald-600 hover:bg-emerald-700 text-white" disabled={salvarMut.isPending} onClick={() => salvarMut.mutate({ sku: t.sku, titulo, dica, status: "aprovado" })}>
              <Check size={13} />Aprovar
            </Button>
            <Button size="sm" variant="ghost" className="gap-1 text-muted-foreground" disabled={salvarMut.isPending} onClick={() => salvarMut.mutate({ sku: t.sku, titulo, dica, status: "rejeitado" })}>
              <X size={13} />Rejeitar
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
