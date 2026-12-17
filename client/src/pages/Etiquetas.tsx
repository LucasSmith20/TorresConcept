import TorresLayout from "@/components/TorresLayout";
import { Paginacao, usePaginacao } from "../components/Paginacao";
import { trpc } from "@/lib/trpc";import { usePlataforma } from "@/lib/plataforma";
import { cn } from "@/lib/utils";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  FileSpreadsheet,
  FileText,
  History,
  Loader2,
  Plus,
  Printer,
  Sparkles,
  Tag,
  X,
} from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import * as XLSX from "xlsx";

function baixarOuAbrirPdf(opts: { pdfUrl?: string; pdfBase64?: string; nomeArquivo: string; abrirEmNovaAba?: boolean }) {
  if (opts.pdfUrl) {
    window.open(opts.pdfUrl, "_blank", opts.abrirEmNovaAba ? "noopener,noreferrer" : undefined);
    return;
  }
  if (opts.pdfBase64) {
    const byteChars = atob(opts.pdfBase64);
    const byteArray = new Uint8Array(byteChars.length);
    for (let i = 0; i < byteChars.length; i++) byteArray[i] = byteChars.charCodeAt(i);
    const blob = new Blob([byteArray], { type: "application/pdf" });
    const url = URL.createObjectURL(blob);
    if (opts.abrirEmNovaAba) {
      window.open(url, "_blank", "noopener,noreferrer");
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } else {
      const a = document.createElement("a");
      a.href = url;
      a.download = opts.nomeArquivo;
      a.click();
      URL.revokeObjectURL(url);
    }
  }
}

type LoteStatus = "idle" | "processing" | "done" | "error";

interface PedidoExcel {
  numeroPedido: string;
  numeroRastreio?: string;
  clienteNome?: string;
  clienteEndereco?: string;
  sku?: string;
  quantidade?: number;
}

interface ArquivoZpl {
  nome: string;
  conteudo: string;
}

interface ResultadoLote {
  loteId: number;
  processados: number;
  ignorados: number;
  divergencias: { pedido: string; motivo: string }[];
  pdfBase64?: string;
  pdfUrl?: string;
  log?: Array<{
    posicao: number;
    pedido: string;
    cliente: string;
    sku: string;
    tracking_excel: string;
    status: string;
    origem_vinculo: string;
    tracking_detectado_zpl: string;
    arquivo_zpl: string;
  }>;
}

// Normaliza string: remove acentos (NFD), caracteres especiais e converte para minúsculas
function normKey(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // remove diacritics
    .replace(/[^a-z0-9]/gi, "")
    .toLowerCase();
}

// Mapeamento heurístico de colunas do Excel da Shopee
function encontrarChave(keys: string[], patterns: string[]): string | undefined {
  return keys.find((k) => patterns.some((p) => normKey(k).includes(normKey(p))));
}

interface ResultadoApi {
  loteId: number;
  totalPedidos: number;
  processados: number;
  pdfBase64?: string;
  pdfUrl?: string;
  log: Array<{ pedido: string; cliente: string; sku: string; status: string }>;
}

export default function Etiquetas() {
  const [excelFile, setExcelFile] = useState<File | null>(null);
  const [excelData, setExcelData] = useState<PedidoExcel[]>([]);
  const [zplFiles, setZplFiles] = useState<ArquivoZpl[]>([]);
  const [status, setStatus] = useState<LoteStatus>("idle");
  const [resultado, setResultado] = useState<ResultadoLote | null>(null);
  const [expandedLote, setExpandedLote] = useState<number | null>(null);
  const [showFullLog, setShowFullLog] = useState(false);
  const [showManual, setShowManual] = useState(false);
  const [selecionados, setSelecionados] = useState<number[]>([]);
  const [resultadoApi, setResultadoApi] = useState<ResultadoApi | null>(null);

  const excelRef = useRef<HTMLInputElement>(null);
  const zplRef = useRef<HTMLInputElement>(null);

  const { data: lotes, refetch: refetchLotes } = trpc.etiquetas.lotes.useQuery();
  const [plataforma]=usePlataforma();const { data: pedidosPendentes, refetch: refetchPedidosPendentes } = trpc.pedidos.list.useQuery({ status: "em_separacao", plataforma });

  const pag = usePaginacao(pedidosPendentes ?? []);
  const pagLotes = usePaginacao(lotes ?? []);

  const gerarViaApiMutation = trpc.etiquetas.gerarViaShopeeApi.useMutation({
    onSuccess: (data) => {
      setResultadoApi(data as ResultadoApi);
      setSelecionados([]);
      refetchLotes();
      refetchPedidosPendentes();
      const semSucesso = data.totalPedidos - data.processados;
      if (semSucesso > 0) {
        toast.warning(`${data.processados} etiqueta(s) gerada(s), ${semSucesso} com problema — veja o log.`);
      } else {
        toast.success(`${data.processados} etiqueta(s) gerada(s) com sucesso!`);
      }
    },
    onError: (err) => {
      toast.error("Erro ao gerar etiquetas via Shopee: " + err.message);
    },
  });

  const toggleSelecionado = (id: number) => {
    setSelecionados((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const processarMutation = trpc.etiquetas.processarLote.useMutation({
    onSuccess: (data) => {
      setResultado(data as ResultadoLote);
      setStatus("done");
      refetchLotes();
      toast.success(`Lote processado: ${data.processados} etiquetas geradas, ${data.ignorados} sem etiqueta Shopee`);
    },
    onError: (err) => {
      setStatus("error");
      toast.error("Erro ao processar lote: " + err.message);
    },
  });

  const handleExcelUpload = async (file: File) => {
    setExcelFile(file);
    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer);
      const ws = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: "" });

      if (rows.length === 0) {
        toast.error("Planilha vazia ou formato inválido.");
        return;
      }

      const keys = Object.keys(rows[0]);

      // Colunas exactas do Excel da Shopee (PT-BR) — nomes normalizados (sem espaços, minúsculas, sem acentos)
      // Col 1: 'ID do pedido' -> 'iddopedido'
      const pedidoKey = encontrarChave(keys, ["iddopedido", "numerodopedido", "orderno", "pedido", "orderid"]);
      // Col 5: 'Número de rastreamento' -> 'numeroderastreamento'
      const rastreioKey = encontrarChave(keys, ["numeroderastreamento", "tracking", "rastreio", "rastreamento"]);
      // Col 54: 'Nome do destinatário' -> 'nomedodestinatario'
      const nomeKey = encontrarChave(keys, ["nomedodestinatario", "nomededestinatario", "destinatario", "recipient"]);
      // Col 56: 'Endereço de entrega' -> 'enderecodeentrega'
      const enderecoKey = encontrarChave(keys, ["enderecodeentrega", "enderecodoentreg", "address", "endereco", "entrega"]);
      // Col 16: 'Nº de referência do SKU principal' -> 'nºdereferenciadoskuprincipal' (º is U+00BA, not removed by NFD)
      const skuPrincipalKey = encontrarChave(keys, ["nºdereferenciadoskuprincipal", "ndereferenciadoskuprincipal", "ndereferenciado", "skuprincipal"]);
      // Col 18: 'Número de referência SKU' (variação) -> 'numerodereferenciasku'
      // Prioridade: SKU de variação (col 18) primeiro; SKU principal (col 16) como fallback
      const skuVariacaoKey = encontrarChave(keys, ["numerodereferenciasku", "referenciasku", "skuvariacao"]);
      const skuKey = skuVariacaoKey || skuPrincipalKey || encontrarChave(keys, ["sku", "codigodoproduto", "productsku"]);
      // Col 23: 'Quantidade' -> 'quantidade'
      const qtyKey = encontrarChave(keys, ["quantidade", "qty", "quantity", "qtd"]);
      // Col 15: 'Pedido FBS' -> 'pedidofbs'
      const fbsKey = encontrarChave(keys, ["pedidofbs", "fbs"]);
      // Col 6: 'Opção de envio' -> 'opcaodeenvio'
      const shippingKey = encontrarChave(keys, ["opcaodeenvio", "shippingoption", "envio"]);

      let ignoradosFbs = 0;

      // Agrupar por pedido (pode haver múltiplos itens por pedido)
      const pedidosMap = new Map<string, PedidoExcel>();

      for (const row of rows) {
        const numeroPedido = String(pedidoKey ? row[pedidoKey] : "").trim();
        if (!numeroPedido || numeroPedido === "nan" || numeroPedido === "undefined") continue;

        // Filtrar pedidos FBS e Full (gerenciados pela Shopee, não precisam de etiqueta)
        const fbsVal = String(fbsKey ? row[fbsKey] : "").trim().toLowerCase();
        const shippingVal = String(shippingKey ? row[shippingKey] : "").trim().toLowerCase();
        if (fbsVal === "yes" || fbsVal === "sim" || shippingVal === "full") {
          ignoradosFbs++;
          continue;
        }

        const sku = String(skuKey ? row[skuKey] : "").trim();
        const qty = qtyKey ? Number(row[qtyKey]) || 1 : 1;

        if (!pedidosMap.has(numeroPedido)) {
          pedidosMap.set(numeroPedido, {
            numeroPedido,
            numeroRastreio: rastreioKey ? String(row[rastreioKey]).trim() : undefined,
            clienteNome: nomeKey ? String(row[nomeKey]).trim() : undefined,
            clienteEndereco: enderecoKey ? String(row[enderecoKey]).trim() : undefined,
            sku: sku || undefined,
            quantidade: qty,
          });
        } else {
          // Se o pedido já existe, atualiza o SKU apenas se ainda não tiver
          const existing = pedidosMap.get(numeroPedido)!;
          if (!existing.sku && sku) {
            existing.sku = sku;
            existing.quantidade = qty;
          }
        }
      }

      const pedidos = Array.from(pedidosMap.values());
      setExcelData(pedidos);

      const msgs: string[] = [`${pedidos.length} pedidos encontrados`];
      if (ignoradosFbs > 0) msgs.push(`${ignoradosFbs} FBS/Full ignorados`);
      toast.success(`Excel carregado: ${msgs.join(" · ")}`);

      if (!rastreioKey) {
        toast.warning("Coluna de rastreio não encontrada. Verifique o arquivo Excel.");
      }
      if (!skuKey) {
        toast.warning("Coluna de SKU não encontrada. A dica do produto pode não aparecer.");
      }
      if (!nomeKey) {
        toast.warning("Coluna de destinatário não encontrada.");
      }
    } catch {
      toast.error("Erro ao ler o arquivo Excel. Verifique o formato.");
    }
  };

  const handleZplUpload = async (files: FileList) => {
    const novos: ArquivoZpl[] = [];
    for (const file of Array.from(files)) {
      const conteudo = await file.text();
      novos.push({ nome: file.name, conteudo });
    }
    setZplFiles((prev) => [...prev, ...novos]);
    toast.success(`${novos.length} arquivo(s) ZPL/TXT carregado(s)`);
  };

  const handleProcessar = async () => {
    if (!excelFile || excelData.length === 0) {
      toast.error("Carregue o arquivo Excel da Shopee primeiro");
      return;
    }
    if (zplFiles.length === 0) {
      toast.error("Carregue pelo menos um arquivo ZPL/TXT");
      return;
    }
    setStatus("processing");
    try {
      // Extrair QR codes no browser (evita dependência de canvas no servidor)
      const { extrairEtiquetasZpl } = await import("@/lib/zplQrExtractor");
      const etiquetasExtraidas = await extrairEtiquetasZpl(zplFiles);
      // Montar mapa "arquivo:seqGlobal" -> trackingNorm
      // A chave usa seqGlobal (sequencia global entre todos os ficheiros)
      // que é idêntica ao seqGlobal do servidor em extrairEtiquetasShopeeZpl
      const rastreiosResolvidos: Record<string, string> = {};
      for (const etq of etiquetasExtraidas) {
        // Chave: "nomeArquivo:seqGlobal" (ex: "2.txt:12")
        rastreiosResolvidos[`${etq.arquivo}:${etq.sequencia}`] = etq.trackingNorm;
      }
      const totalQrs = etiquetasExtraidas.filter(e => e.trackingNorm).length;
      console.log(`[Etiquetas] QR codes lidos no browser: ${totalQrs}/${etiquetasExtraidas.length}`);
      processarMutation.mutate({
        nomeArquivoExcel: excelFile.name,
        excelData,
        arquivosZpl: zplFiles,
        rastreiosResolvidos,
      });
    } catch (err) {
      console.error("[Etiquetas] Erro ao extrair QR codes no browser:", err);
      // Fallback: enviar sem rastreios resolvidos (servidor tenta ler QR)
      processarMutation.mutate({
        nomeArquivoExcel: excelFile.name,
        excelData,
        arquivosZpl: zplFiles,
      });
    }
  };

  const handleReset = () => {
    setExcelFile(null);
    setExcelData([]);
    setZplFiles([]);
    setStatus("idle");
    setResultado(null);
    setShowFullLog(false);
  };

  const handleDownloadPdf = () => {
    if (!resultado) return;
    if (resultado.pdfUrl) {
      window.open(resultado.pdfUrl, "_blank");
      return;
    }
    if (resultado.pdfBase64) {
      const byteChars = atob(resultado.pdfBase64);
      const byteArray = new Uint8Array(byteChars.length);
      for (let i = 0; i < byteChars.length; i++) {
        byteArray[i] = byteChars.charCodeAt(i);
      }
      const blob = new Blob([byteArray], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `etiquetas-lote-${resultado.loteId}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    }
  };

  const handleImprimirPdf = () => {
    if (!resultado) return;
    // Abre o PDF numa nova aba — o utilizador pode imprimir a partir do visualizador do browser
    // (evita o erro SecurityError de cross-origin iframe)
    if (resultado.pdfUrl) {
      window.open(resultado.pdfUrl, "_blank", "noopener,noreferrer");
      return;
    }
    if (resultado.pdfBase64) {
      const byteChars = atob(resultado.pdfBase64);
      const byteArray = new Uint8Array(byteChars.length);
      for (let i = 0; i < byteChars.length; i++) {
        byteArray[i] = byteChars.charCodeAt(i);
      }
      const blob = new Blob([byteArray], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank", "noopener,noreferrer");
      // Revogar o URL após 60s para liberar memória
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    }
  };

  const statusLabel: Record<string, string> = {
    processando: "Processando",
    concluido: "Concluído",
    erro: "Erro",
  };

  return (
    <TorresLayout title="Gerador de Etiquetas" subtitle="Etiqueta oficial da Shopee + etiqueta personalizada, direto pela API">
      <div className="space-y-6 max-w-5xl">

        {/* Fluxo automático via API Shopee (recomendado) */}
        <div className="card-premium p-6 space-y-4 border border-primary/20">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center">
              <Sparkles size={18} className="text-primary" />
            </div>
            <div>
              <h3 className="font-serif font-semibold text-foreground">Gerar via API Shopee</h3>
              <p className="text-xs text-muted-foreground">Busca a etiqueta oficial direto da Shopee — sem Excel, sem ZPL manual.</p>
            </div>
          </div>

          {!pedidosPendentes || pedidosPendentes.length === 0 ? (
            <div className="text-sm text-muted-foreground py-4 text-center">
              Nenhum pedido em separação no momento. Sincronize os pedidos da Shopee na tela de Integrações primeiro.
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between">
                <p className="text-xs text-muted-foreground">{pedidosPendentes.length} pedido(s) em separação</p>
                <button
                  onClick={() =>
                    setSelecionados(
                      selecionados.length === pedidosPendentes.length ? [] : pedidosPendentes.map((p) => p.id)
                    )
                  }
                  className="text-xs text-primary hover:underline"
                >
                  {selecionados.length === pedidosPendentes.length ? "Desmarcar todos" : "Selecionar todos"}
                </button>
              </div>
              <div className="max-h-64 overflow-y-auto border border-border rounded-xl divide-y divide-border">
                {pag.itensPagina.map((p) => (
                  <label key={p.id} className="flex items-center gap-3 px-3 py-2 text-xs hover:bg-muted/50 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selecionados.includes(p.id)}
                      onChange={() => toggleSelecionado(p.id)}
                      className="accent-primary"
                    />
                    <span className="font-mono text-foreground shrink-0">{p.numeroPedido}</span>
                    <span className="text-muted-foreground truncate">{p.clienteNome ?? "Cliente"}</span>
                    <span className="text-muted-foreground truncate font-mono ml-auto shrink-0">{p.skuPrincipal ?? "-"}</span>
                  </label>
                ))}
              </div>
      <Paginacao pagina={pag.pagina} totalPaginas={pag.totalPaginas} onPaginaChange={pag.setPagina} porPagina={pag.porPagina} onPorPaginaChange={pag.setPorPagina} inicio={pag.inicio} fim={pag.fim} total={pag.total} />
              <button
                onClick={() => gerarViaApiMutation.mutate({ pedidoIds: selecionados })}
                disabled={selecionados.length === 0 || gerarViaApiMutation.isPending}
                className="flex items-center gap-2 px-6 py-2.5 bg-primary text-primary-foreground rounded-xl font-semibold text-sm hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-md shadow-primary/20"
              >
                {gerarViaApiMutation.isPending ? (
                  <><Loader2 size={16} className="animate-spin" /> Buscando etiquetas na Shopee...</>
                ) : (
                  <><Sparkles size={16} /> Gerar {selecionados.length > 0 ? `(${selecionados.length})` : ""} etiquetas</>
                )}
              </button>
            </>
          )}

          {/* Resultado do fluxo automático */}
          {resultadoApi && (
            <div className="pt-2 border-t border-border space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="text-center p-4 rounded-xl bg-green-50 dark:bg-green-900/20">
                  <p className="text-2xl font-serif font-bold text-green-600">{resultadoApi.processados}</p>
                  <p className="text-xs text-muted-foreground mt-1">Etiquetas geradas</p>
                </div>
                <div className="text-center p-4 rounded-xl bg-amber-50 dark:bg-amber-900/20">
                  <p className="text-2xl font-serif font-bold text-amber-600">{resultadoApi.totalPedidos - resultadoApi.processados}</p>
                  <p className="text-xs text-muted-foreground mt-1">Com problema</p>
                </div>
              </div>
              {(resultadoApi.pdfBase64 || resultadoApi.pdfUrl) && (
                <div className="flex gap-3">
                  <button
                    onClick={() => baixarOuAbrirPdf({ pdfUrl: resultadoApi.pdfUrl, pdfBase64: resultadoApi.pdfBase64, nomeArquivo: `etiquetas-shopee-${resultadoApi.loteId}.pdf` })}
                    className="flex items-center gap-2 px-5 py-2.5 bg-primary text-primary-foreground rounded-xl font-semibold text-sm hover:opacity-90 transition-all shadow-md shadow-primary/20"
                  >
                    <Download size={16} /> Baixar PDF
                  </button>
                  <button
                    onClick={() => baixarOuAbrirPdf({ pdfUrl: resultadoApi.pdfUrl, pdfBase64: resultadoApi.pdfBase64, nomeArquivo: `etiquetas-shopee-${resultadoApi.loteId}.pdf`, abrirEmNovaAba: true })}
                    className="flex items-center gap-2 px-5 py-2.5 border border-border rounded-xl text-sm text-foreground hover:bg-muted transition-all"
                  >
                    <Printer size={16} /> Imprimir
                  </button>
                </div>
              )}
              <div className="space-y-1 max-h-48 overflow-y-auto">
                {resultadoApi.log.map((l, i) => (
                  <div key={i} className={cn(
                    "flex items-start gap-2 text-xs p-2 rounded-lg",
                    l.status === "OK" ? "bg-green-50 dark:bg-green-900/10" : "bg-red-50 dark:bg-red-900/10"
                  )}>
                    {l.status === "OK"
                      ? <CheckCircle2 size={12} className="text-green-500 mt-0.5 shrink-0" />
                      : <AlertCircle size={12} className="text-red-500 mt-0.5 shrink-0" />}
                    <span className="font-mono text-foreground shrink-0">{l.pedido}</span>
                    <span className="text-muted-foreground">{l.cliente}</span>
                    <span className={cn("ml-auto shrink-0 font-medium text-right", l.status === "OK" ? "text-green-600" : "text-red-600")}>
                      {l.status === "OK" ? "✓ OK" : l.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="text-center">
          <button onClick={() => setShowManual((v) => !v)} className="text-xs text-muted-foreground hover:text-foreground underline">
            {showManual ? "Ocultar método manual (Excel + ZPL)" : "Precisa fazer manualmente com Excel + ZPL? Clique aqui"}
          </button>
        </div>

        {/* Upload Area */}
        {showManual && (status === "idle" || status === "error") && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Excel Upload */}
            <div
              className={cn(
                "card-premium p-6 border-2 border-dashed cursor-pointer hover:border-primary/50 transition-all group",
                excelFile ? "border-green-400 bg-green-50/50 dark:bg-green-900/10" : "border-border"
              )}
              onClick={() => excelRef.current?.click()}
            >
              <input ref={excelRef} type="file" accept=".xlsx,.xls,.csv" className="hidden"
                onChange={(e) => e.target.files?.[0] && handleExcelUpload(e.target.files[0])} />
              <div className="flex flex-col items-center gap-3 text-center">
                {excelFile ? (
                  <>
                    <CheckCircle2 size={32} className="text-green-500" />
                    <div>
                      <p className="font-medium text-sm text-foreground">{excelFile.name}</p>
                      <p className="text-xs text-muted-foreground">{excelData.length} pedidos encontrados</p>
                    </div>
                    <button onClick={(e) => { e.stopPropagation(); setExcelFile(null); setExcelData([]); }}
                      className="text-xs text-muted-foreground hover:text-destructive flex items-center gap-1">
                      <X size={12} /> Remover
                    </button>
                  </>
                ) : (
                  <>
                    <div className="w-12 h-12 rounded-xl bg-green-50 dark:bg-green-900/20 flex items-center justify-center group-hover:scale-110 transition-transform">
                      <FileSpreadsheet size={24} className="text-green-600" />
                    </div>
                    <div>
                      <p className="font-semibold text-sm text-foreground">Excel Shopee</p>
                      <p className="text-xs text-muted-foreground mt-1">Arraste ou clique para selecionar<br />.xlsx, .xls, .csv</p>
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* ZPL Upload */}
            <div
              className={cn(
                "card-premium p-6 border-2 border-dashed cursor-pointer hover:border-primary/50 transition-all group",
                zplFiles.length > 0 ? "border-blue-400 bg-blue-50/50 dark:bg-blue-900/10" : "border-border"
              )}
              onClick={() => zplRef.current?.click()}
            >
              <input ref={zplRef} type="file" accept=".txt,.zpl" multiple className="hidden"
                onChange={(e) => e.target.files && handleZplUpload(e.target.files)} />
              <div className="flex flex-col items-center gap-3 text-center">
                {zplFiles.length > 0 ? (
                  <>
                    <CheckCircle2 size={32} className="text-blue-500" />
                    <div>
                      <p className="font-medium text-sm text-foreground">{zplFiles.length} arquivo(s) ZPL/TXT</p>
                      <p className="text-xs text-muted-foreground">Clique para adicionar mais</p>
                    </div>
                    <div className="w-full space-y-1 max-h-20 overflow-y-auto">
                      {zplFiles.map((f, i) => (
                        <div key={i} className="flex items-center justify-between text-xs bg-background rounded px-2 py-1">
                          <span className="truncate text-foreground">{f.nome}</span>
                          <button onClick={(e) => { e.stopPropagation(); setZplFiles((prev) => prev.filter((_, idx) => idx !== i)); }}
                            className="text-muted-foreground hover:text-destructive ml-2 shrink-0">
                            <X size={10} />
                          </button>
                        </div>
                      ))}
                    </div>
                  </>
                ) : (
                  <>
                    <div className="w-12 h-12 rounded-xl bg-blue-50 dark:bg-blue-900/20 flex items-center justify-center group-hover:scale-110 transition-transform">
                      <FileText size={24} className="text-blue-600" />
                    </div>
                    <div>
                      <p className="font-semibold text-sm text-foreground">Etiquetas ZPL/TXT</p>
                      <p className="text-xs text-muted-foreground mt-1">Múltiplos arquivos suportados<br />.txt, .zpl</p>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Pré-visualização */}
        {showManual && excelData.length > 0 && zplFiles.length > 0 && status === "idle" && (
          <div className="card-premium p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-serif font-semibold text-sm text-foreground">Pré-visualização</h3>
              <span className="text-xs text-muted-foreground">{excelData.length} pedidos · {zplFiles.length} arquivo(s) ZPL</span>
            </div>
            <div className="max-h-48 overflow-y-auto space-y-1">
              {excelData.slice(0, 10).map((p, i) => (
                <div key={i} className="grid grid-cols-4 gap-2 text-xs py-1.5 border-b border-border last:border-0">
                  <span className="font-mono text-foreground truncate">{p.numeroPedido}</span>
                  <span className="text-muted-foreground truncate">{p.numeroRastreio ?? "Sem rastreio"}</span>
                  <span className="text-muted-foreground truncate">{p.clienteNome ?? "-"}</span>
                  <span className="text-muted-foreground truncate font-mono">{p.sku ?? "-"}</span>
                </div>
              ))}
              {excelData.length > 10 && (
                <p className="text-xs text-muted-foreground text-center py-2">... e mais {excelData.length - 10} pedidos</p>
              )}
            </div>
          </div>
        )}

        {/* Botões de ação */}
        {showManual && status !== "done" && (
          <div className="flex gap-3">
            <button
              onClick={handleProcessar}
              disabled={!excelFile || zplFiles.length === 0 || status === "processing"}
              className="flex items-center gap-2 px-6 py-2.5 bg-primary text-primary-foreground rounded-xl font-semibold text-sm hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-md shadow-primary/20"
            >
              {status === "processing" ? (
                <><Loader2 size={16} className="animate-spin" /> Gerando etiquetas...</>
              ) : (
                <><Tag size={16} /> Processar Etiquetas</>
              )}
            </button>
            {(excelFile || zplFiles.length > 0) && status !== "processing" && (
              <button onClick={handleReset} className="flex items-center gap-2 px-4 py-2.5 border border-border rounded-xl text-sm text-muted-foreground hover:text-foreground hover:bg-muted transition-all">
                <X size={16} /> Limpar
              </button>
            )}
          </div>
        )}

        {/* Aviso de processamento */}
        {showManual && status === "processing" && (
          <div className="card-premium p-6 flex flex-col items-center gap-4">
            <Loader2 size={40} className="animate-spin text-primary" />
            <div className="text-center">
              <p className="font-semibold text-foreground">Gerando etiquetas personalizadas...</p>
              <p className="text-sm text-muted-foreground mt-1">
                Decodificando ZPL, detectando rastreios por QR code e montando o PDF intercalado.
                <br />Este processo pode levar alguns minutos dependendo da quantidade de pedidos.
              </p>
            </div>
          </div>
        )}

        {/* Resultado */}
        {showManual && status === "done" && resultado && (
          <div className="card-premium p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="font-serif font-semibold text-foreground">Resultado do Processamento</h3>
              <button onClick={handleReset} className="text-xs text-primary hover:underline flex items-center gap-1">
                <Plus size={12} /> Novo lote
              </button>
            </div>

            {/* Contadores */}
            <div className="grid grid-cols-3 gap-4">
              <div className="text-center p-4 rounded-xl bg-green-50 dark:bg-green-900/20">
                <p className="text-2xl font-serif font-bold text-green-600">{resultado.processados}</p>
                <p className="text-xs text-muted-foreground mt-1">Com etiqueta Shopee</p>
              </div>
              <div className="text-center p-4 rounded-xl bg-amber-50 dark:bg-amber-900/20">
                <p className="text-2xl font-serif font-bold text-amber-600">{resultado.ignorados}</p>
                <p className="text-xs text-muted-foreground mt-1">Sem etiqueta Shopee</p>
              </div>
              <div className="text-center p-4 rounded-xl bg-blue-50 dark:bg-blue-900/20">
                <p className="text-2xl font-serif font-bold text-blue-600">{resultado.processados + resultado.ignorados}</p>
                <p className="text-xs text-muted-foreground mt-1">Total no PDF</p>
              </div>
            </div>

            {/* Botões PDF */}
            {(resultado.pdfBase64 || resultado.pdfUrl) && (
              <div className="flex gap-3 pt-1">
                <button
                  onClick={handleDownloadPdf}
                  className="flex items-center gap-2 px-5 py-2.5 bg-primary text-primary-foreground rounded-xl font-semibold text-sm hover:opacity-90 transition-all shadow-md shadow-primary/20"
                >
                  <Download size={16} /> Baixar PDF
                </button>
                <button
                  onClick={handleImprimirPdf}
                  className="flex items-center gap-2 px-5 py-2.5 border border-border rounded-xl text-sm text-foreground hover:bg-muted transition-all"
                >
                  <Printer size={16} /> Imprimir
                </button>
              </div>
            )}

            {/* Log completo */}
            {resultado.log && resultado.log.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-foreground uppercase tracking-wider">Log de Validação</p>
                  <button onClick={() => setShowFullLog(!showFullLog)} className="text-xs text-primary hover:underline">
                    {showFullLog ? "Ocultar" : "Ver todos"}
                  </button>
                </div>
                <div className="max-h-60 overflow-y-auto space-y-1">
                  {(showFullLog ? resultado.log : resultado.log.filter(l => l.status !== "OK").slice(0, 10)).map((l, i) => (
                    <div key={i} className={cn(
                      "flex items-start gap-2 text-xs p-2 rounded-lg",
                      l.status === "OK" ? "bg-green-50 dark:bg-green-900/10" : "bg-red-50 dark:bg-red-900/10"
                    )}>
                      {l.status === "OK"
                        ? <CheckCircle2 size={12} className="text-green-500 mt-0.5 shrink-0" />
                        : <AlertCircle size={12} className="text-red-500 mt-0.5 shrink-0" />}
                      <span className="font-mono text-foreground shrink-0">{l.pedido}</span>
                      <span className="text-muted-foreground">{l.cliente}</span>
                      <span className={cn("ml-auto shrink-0 font-medium", l.status === "OK" ? "text-green-600" : "text-red-600")}>
                        {l.status === "OK" ? `✓ ${l.origem_vinculo}` : "Sem etiqueta"}
                      </span>
                    </div>
                  ))}
                  {!showFullLog && resultado.divergencias.length === 0 && (
                    <p className="text-xs text-green-600 text-center py-2">✓ Todos os pedidos foram vinculados com sucesso!</p>
                  )}
                </div>
              </div>
            )}

            {/* Divergências */}
            {resultado.divergencias.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-foreground uppercase tracking-wider">Pedidos sem Etiqueta Shopee</p>
                <div className="max-h-40 overflow-y-auto space-y-1">
                  {resultado.divergencias.map((d, i) => (
                    <div key={i} className="flex items-start gap-2 text-xs p-2 rounded-lg bg-red-50 dark:bg-red-900/10">
                      <AlertCircle size={12} className="text-red-500 mt-0.5 shrink-0" />
                      <span className="font-mono text-red-700 dark:text-red-400">{d.pedido}</span>
                      <span className="text-muted-foreground">— {d.motivo}</span>
                    </div>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground">
                  ⚠️ Estes pedidos tiveram a etiqueta personalizada incluída no PDF, mas sem a etiqueta oficial da Shopee correspondente.
                </p>
              </div>
            )}
          </div>
        )}

        {/* Histórico de Lotes */}
        <div className="card-premium">
          <div className="flex items-center gap-2 p-4 border-b border-border">
            <History size={16} className="text-muted-foreground" />
            <h3 className="font-serif font-semibold text-sm text-foreground">Histórico de Lotes</h3>
          </div>
          <div className="divide-y divide-border">
            {!lotes || lotes.length === 0 ? (
              <div className="p-8 text-center text-muted-foreground text-sm">
                Nenhum lote processado ainda
              </div>
            ) : (
              pagLotes.itensPagina.map((lote) => (
                <div key={lote.id}>
                  <div
                    className="flex items-center justify-between p-4 cursor-pointer hover:bg-muted/50 transition-colors"
                    onClick={() => setExpandedLote(expandedLote === lote.id ? null : lote.id)}
                  >
                    <div className="flex items-center gap-3">
                      <div className={cn("w-2 h-2 rounded-full", lote.status === "concluido" ? "bg-green-500" : lote.status === "erro" ? "bg-red-500" : "bg-amber-500")} />
                      <div>
                        <p className="text-sm font-medium text-foreground">{lote.nomeArquivoExcel ?? `Lote #${lote.id}`}</p>
                        <p className="text-xs text-muted-foreground">{new Date(lote.createdAt).toLocaleString("pt-BR")}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="hidden sm:flex gap-3 text-xs text-muted-foreground">
                        <span className="text-green-600 font-medium">{lote.pedidosProcessados} ok</span>
                        <span className="text-amber-600">{lote.pedidosIgnorados} sem etiqueta</span>
                      </div>
                      <span className={cn("text-xs px-2 py-0.5 rounded-full font-medium",
                        lote.status === "concluido" ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400" :
                        lote.status === "erro" ? "bg-red-100 text-red-700" :
                        "bg-amber-100 text-amber-700")}>
                        {statusLabel[lote.status] ?? lote.status}
                      </span>
                      {expandedLote === lote.id ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                    </div>
                  </div>
                  {expandedLote === lote.id && (
                    <div className="px-4 pb-4 bg-muted/30">
                      <div className="grid grid-cols-3 gap-3 pt-3">
                        <div className="text-center">
                          <p className="text-lg font-serif font-bold text-foreground">{lote.totalPedidos}</p>
                          <p className="text-xs text-muted-foreground">Total</p>
                        </div>
                        <div className="text-center">
                          <p className="text-lg font-serif font-bold text-green-600">{lote.pedidosProcessados}</p>
                          <p className="text-xs text-muted-foreground">Com etiqueta Shopee</p>
                        </div>
                        <div className="text-center">
                          <p className="text-lg font-serif font-bold text-amber-600">{lote.pedidosIgnorados}</p>
                          <p className="text-xs text-muted-foreground">Sem etiqueta Shopee</p>
                        </div>
                      </div>
                      {lote.pdfUrl && (
                        <a href={lote.pdfUrl} target="_blank" rel="noreferrer"
                          className="mt-3 flex items-center gap-2 text-xs text-primary hover:underline">
                          <Download size={12} /> Baixar PDF gerado
                        </a>
                      )}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
      <Paginacao pagina={pagLotes.pagina} totalPaginas={pagLotes.totalPaginas} onPaginaChange={pagLotes.setPagina} porPagina={pagLotes.porPagina} onPorPaginaChange={pagLotes.setPorPagina} inicio={pagLotes.inicio} fim={pagLotes.fim} total={pagLotes.total} />
        </div>
      </div>
    </TorresLayout>
  );
}
