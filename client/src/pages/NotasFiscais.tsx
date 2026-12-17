import { useState } from "react";
import TorresLayout from "@/components/TorresLayout";
import { Paginacao, usePaginacao } from "../components/Paginacao";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { useAuth } from "@/_core/hooks/useAuth";
import { useLocation } from "wouter";
import {
  Receipt,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Clock,
  Settings2,
  FileDown,
  Ban,
  RefreshCw,
} from "lucide-react";

const STATUS_CONFIG: Record<string, { label: string; className: string; icon: typeof CheckCircle2 }> = {
  processando: { label: "Processando", className: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400", icon: Clock },
  autorizada: { label: "Autorizada", className: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400", icon: CheckCircle2 },
  erro: { label: "Erro", className: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400", icon: AlertTriangle },
  cancelada: { label: "Cancelada", className: "bg-muted text-muted-foreground", icon: XCircle },
};

function fmtMoney(val: string | number | null | undefined) {
  const n = Number(val ?? 0);
  return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export default function NotasFiscais() {
  const { user: me } = useAuth();
  const [, navigate] = useLocation();
  const [tab, setTab] = useState<"notas" | "configuracao">("notas");
  const [cancelDialogId, setCancelDialogId] = useState<number | null>(null);
  const [justificativa, setJustificativa] = useState("");

  const utils = trpc.useUtils();
  const { data: notas, isLoading } = trpc.nfe.listar.useQuery();
  const pag = usePaginacao(notas ?? [], { resetKey: tab });

  const { data: config, isLoading: configLoading } = trpc.nfe.configuracao.get.useQuery();

  const [form, setForm] = useState<Record<string, string | number>>({});
  const activeConfig = { ...config, ...form } as Record<string, string | number | undefined>;

  const salvarConfigMutation = trpc.nfe.configuracao.salvar.useMutation({
    onSuccess: () => {
      toast.success("Configuração fiscal salva.");
      utils.nfe.configuracao.get.invalidate();
      setForm({});
    },
    onError: (e) => toast.error(e.message),
  });

  const consultarMutation = trpc.nfe.consultarStatus.useMutation({
    onSuccess: () => {
      toast.success("Status atualizado.");
      utils.nfe.listar.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });

  const cancelarMutation = trpc.nfe.cancelar.useMutation({
    onSuccess: () => {
      toast.success("Nota fiscal cancelada.");
      utils.nfe.listar.invalidate();
      setCancelDialogId(null);
      setJustificativa("");
    },
    onError: (e) => toast.error(e.message),
  });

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

  const total = notas?.length ?? 0;
  const autorizadas = notas?.filter((n) => n.status === "autorizada").length ?? 0;
  const processando = notas?.filter((n) => n.status === "processando").length ?? 0;
  const comErro = notas?.filter((n) => n.status === "erro").length ?? 0;

  const setField = (key: string, value: string | number) => setForm((f) => ({ ...f, [key]: value }));

  const handleSalvarConfig = () => {
    salvarConfigMutation.mutate({
      cnpj: String(activeConfig.cnpj ?? ""),
      razaoSocial: String(activeConfig.razaoSocial ?? ""),
      nomeFantasia: String(activeConfig.nomeFantasia ?? ""),
      inscricaoEstadual: String(activeConfig.inscricaoEstadual ?? ""),
      regimeTributario: Number(activeConfig.regimeTributario ?? 1),
      logradouro: String(activeConfig.logradouro ?? ""),
      numero: String(activeConfig.numero ?? ""),
      complemento: String(activeConfig.complemento ?? ""),
      bairro: String(activeConfig.bairro ?? ""),
      municipio: String(activeConfig.municipio ?? ""),
      uf: String(activeConfig.uf ?? ""),
      cep: String(activeConfig.cep ?? ""),
      telefone: String(activeConfig.telefone ?? ""),
      email: String(activeConfig.email ?? ""),
      focusTokenHomologacao: String(activeConfig.focusTokenHomologacao ?? ""),
      focusTokenProducao: String(activeConfig.focusTokenProducao ?? ""),
      ambienteAtivo: (activeConfig.ambienteAtivo as "homologacao" | "producao") ?? "homologacao",
      cfopInterno: String(activeConfig.cfopInterno ?? "5102"),
      cfopInterestadual: String(activeConfig.cfopInterestadual ?? "6102"),
      csosnPadrao: String(activeConfig.csosnPadrao ?? "102"),
      ncmPadrao: String(activeConfig.ncmPadrao ?? ""),
      naturezaOperacaoPadrao: String(activeConfig.naturezaOperacaoPadrao ?? "Venda de mercadoria"),
      serieNfe: String(activeConfig.serieNfe ?? "1"),
    });
  };

  return (
    <TorresLayout filtroLoja="compartilhado" title="Notas Fiscais" subtitle="Emissão de NF-e via Focus NFe, XML/DANFE e cancelamentos · consolidado de todas as lojas">
      <div className="space-y-6">
        {/* Tabs */}
        <div className="flex items-center gap-1 border-b border-border">
          {[
            { id: "notas" as const, label: "Notas Emitidas" },
            { id: "configuracao" as const, label: "Configuração Fiscal" },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={cn(
                "px-4 py-2.5 text-sm font-medium border-b-2 transition-colors -mb-px",
                tab === t.id ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === "notas" && (
          <>
            {/* Stats */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {[
                { label: "Total de Notas", value: total, icon: Receipt, color: "text-blue-500", bg: "bg-blue-50 dark:bg-blue-900/20" },
                { label: "Autorizadas", value: autorizadas, icon: CheckCircle2, color: "text-green-500", bg: "bg-green-50 dark:bg-green-900/20" },
                { label: "Processando", value: processando, icon: Clock, color: "text-amber-500", bg: "bg-amber-50 dark:bg-amber-900/20" },
                { label: "Com Erro", value: comErro, icon: AlertTriangle, color: "text-red-500", bg: "bg-red-50 dark:bg-red-900/20" },
              ].map((card) => {
                const Icon = card.icon;
                return (
                  <div key={card.label} className="card-premium p-4 flex items-center gap-3">
                    <div className={cn("w-10 h-10 rounded-lg flex items-center justify-center shrink-0", card.bg)}>
                      <Icon size={18} className={card.color} />
                    </div>
                    <div>
                      <p className="text-xl font-serif font-bold text-foreground">{card.value}</p>
                      <p className="text-xs text-muted-foreground">{card.label}</p>
                    </div>
                  </div>
                );
              })}
            </div>

            {!config?.cnpj && !configLoading && (
              <div className="card-premium p-4 border-amber-300 bg-amber-50 dark:bg-amber-900/10 flex items-start gap-3">
                <AlertTriangle size={16} className="text-amber-600 shrink-0 mt-0.5" />
                <p className="text-xs text-amber-800 dark:text-amber-300">
                  Configuração fiscal ainda não preenchida. Vá na aba "Configuração Fiscal" para informar CNPJ, regime tributário e o token da Focus NFe antes de emitir notas.
                </p>
              </div>
            )}

            <div className="card-premium overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border bg-muted/50">
                      <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Pedido</th>
                      <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider hidden md:table-cell">Destinatário</th>
                      <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Nº / Série</th>
                      <th className="text-right px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Valor</th>
                      <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Status</th>
                      <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider hidden lg:table-cell">Emissão</th>
                      <th className="text-right px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {isLoading ? (
                      <tr><td colSpan={7} className="text-center py-12 text-muted-foreground text-sm">Carregando...</td></tr>
                    ) : !notas?.length ? (
                      <tr><td colSpan={7} className="text-center py-12 text-muted-foreground text-sm">Nenhuma nota fiscal emitida ainda. Emita pela tela de Expedição.</td></tr>
                    ) : (
                      pag.itensPagina.map((nota) => {
                        const statusConf = STATUS_CONFIG[nota.status] ?? STATUS_CONFIG.processando;
                        const StatusIcon = statusConf.icon;
                        return (
                          <tr key={nota.id} className="hover:bg-muted/30 transition-colors">
                            <td className="px-4 py-3">
                              <p className="font-mono text-xs font-medium text-foreground">{nota.numeroPedido ?? "—"}</p>
                            </td>
                            <td className="px-4 py-3 hidden md:table-cell">
                              <p className="text-xs text-foreground truncate max-w-[160px]">{nota.nomeDestinatario ?? "—"}</p>
                            </td>
                            <td className="px-4 py-3">
                              <p className="text-xs text-muted-foreground">{nota.numero ? `${nota.numero} / ${nota.serie}` : "—"}</p>
                            </td>
                            <td className="px-4 py-3 text-right">
                              <p className="text-xs font-semibold text-foreground">{fmtMoney(nota.valorTotal)}</p>
                            </td>
                            <td className="px-4 py-3">
                              <span className={cn("inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold", statusConf.className)}>
                                <StatusIcon size={10} />
                                {statusConf.label}
                              </span>
                              {nota.status === "erro" && nota.mensagemErro && (
                                <p className="text-[10px] text-red-600 mt-1 max-w-[200px] truncate" title={nota.mensagemErro}>{nota.mensagemErro}</p>
                              )}
                            </td>
                            <td className="px-4 py-3 hidden lg:table-cell">
                              <p className="text-xs text-muted-foreground">{new Date(nota.dataEmissao).toLocaleString("pt-BR")}</p>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center justify-end gap-1.5">
                                {nota.status === "processando" && (
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    className="gap-1.5"
                                    disabled={consultarMutation.isPending}
                                    onClick={() => consultarMutation.mutate({ notaFiscalId: nota.id })}
                                  >
                                    <RefreshCw size={13} className={consultarMutation.isPending ? "animate-spin" : ""} />
                                    Atualizar
                                  </Button>
                                )}
                                {nota.xmlUrl && (
                                  <a href={nota.xmlUrl} target="_blank" rel="noreferrer" title="Baixar XML" className="p-1.5 rounded-lg text-primary hover:bg-primary/10 transition-all">
                                    <FileDown size={14} />
                                  </a>
                                )}
                                {nota.pdfUrl && (
                                  <a href={nota.pdfUrl} target="_blank" rel="noreferrer" title="Baixar DANFE (PDF)" className="p-1.5 rounded-lg text-primary hover:bg-primary/10 transition-all">
                                    <Receipt size={14} />
                                  </a>
                                )}
                                {nota.status === "autorizada" && (
                                  <button
                                    onClick={() => setCancelDialogId(nota.id)}
                                    title="Cancelar nota"
                                    className="p-1.5 rounded-lg text-destructive hover:bg-destructive/10 transition-all"
                                  >
                                    <Ban size={14} />
                                  </button>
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
            </div>
    <Paginacao pagina={pag.pagina} totalPaginas={pag.totalPaginas} onPaginaChange={pag.setPagina} porPagina={pag.porPagina} onPorPaginaChange={pag.setPorPagina} inicio={pag.inicio} fim={pag.fim} total={pag.total} />
          </>
        )}

        {tab === "configuracao" && (
          <div className="card-premium p-5 space-y-5 max-w-3xl">
            <div className="flex items-center gap-2">
              <Settings2 size={16} className="text-primary" />
              <h3 className="font-serif font-semibold text-sm text-foreground">Dados do Emitente e Credenciais Focus NFe</h3>
            </div>

            {configLoading ? (
              <div className="flex items-center justify-center py-8">
                <div className="w-5 h-5 border-2 border-primary border-t-transparent rounded-full animate-spin" />
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label>CNPJ</Label>
                    <Input placeholder="00.000.000/0000-00" value={String(activeConfig.cnpj ?? "")} onChange={(e) => setField("cnpj", e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Inscrição Estadual</Label>
                    <Input value={String(activeConfig.inscricaoEstadual ?? "")} onChange={(e) => setField("inscricaoEstadual", e.target.value)} />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label>Razão Social</Label>
                    <Input value={String(activeConfig.razaoSocial ?? "")} onChange={(e) => setField("razaoSocial", e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Nome Fantasia</Label>
                    <Input value={String(activeConfig.nomeFantasia ?? "")} onChange={(e) => setField("nomeFantasia", e.target.value)} />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label>Regime Tributário</Label>
                  <Select value={String(activeConfig.regimeTributario ?? 1)} onValueChange={(v) => setField("regimeTributario", Number(v))}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="1">Simples Nacional</SelectItem>
                      <SelectItem value="2">Simples Nacional – excesso de sublimite</SelectItem>
                      <SelectItem value="3">Regime Normal</SelectItem>
                      <SelectItem value="4">Simples Nacional – MEI</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid grid-cols-3 gap-4">
                  <div className="space-y-1.5 col-span-2">
                    <Label>Logradouro</Label>
                    <Input value={String(activeConfig.logradouro ?? "")} onChange={(e) => setField("logradouro", e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Número</Label>
                    <Input value={String(activeConfig.numero ?? "")} onChange={(e) => setField("numero", e.target.value)} />
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-4">
                  <div className="space-y-1.5 col-span-2">
                    <Label>Bairro</Label>
                    <Input value={String(activeConfig.bairro ?? "")} onChange={(e) => setField("bairro", e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Município</Label>
                    <Input value={String(activeConfig.municipio ?? "")} onChange={(e) => setField("municipio", e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>UF</Label>
                    <Input maxLength={2} placeholder="SP" value={String(activeConfig.uf ?? "")} onChange={(e) => setField("uf", e.target.value.toUpperCase())} />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <Label>CEP</Label>
                    <Input value={String(activeConfig.cep ?? "")} onChange={(e) => setField("cep", e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Telefone</Label>
                    <Input value={String(activeConfig.telefone ?? "")} onChange={(e) => setField("telefone", e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>E-mail</Label>
                    <Input value={String(activeConfig.email ?? "")} onChange={(e) => setField("email", e.target.value)} />
                  </div>
                </div>

                <div className="border-t border-border pt-4 space-y-4">
                  <p className="text-xs text-muted-foreground">
                    O certificado digital A1 é cadastrado diretamente no painel da Focus NFe (<a href="https://app.focusnfe.com.br" target="_blank" rel="noreferrer" className="text-primary underline">app.focusnfe.com.br</a>) — aqui você só cola o token de acesso gerado lá para cada ambiente.
                  </p>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label>Token Homologação</Label>
                      <Input type="password" value={String(activeConfig.focusTokenHomologacao ?? "")} onChange={(e) => setField("focusTokenHomologacao", e.target.value)} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Token Produção</Label>
                      <Input type="password" value={String(activeConfig.focusTokenProducao ?? "")} onChange={(e) => setField("focusTokenProducao", e.target.value)} />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Ambiente ativo (usado ao emitir)</Label>
                    <Select value={String(activeConfig.ambienteAtivo ?? "homologacao")} onValueChange={(v) => setField("ambienteAtivo", v)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="homologacao">Homologação (teste, sem validade fiscal)</SelectItem>
                        <SelectItem value="producao">Produção (nota válida)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="border-t border-border pt-4 space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label>CFOP – Venda dentro do estado</Label>
                      <Input value={String(activeConfig.cfopInterno ?? "5102")} onChange={(e) => setField("cfopInterno", e.target.value)} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>CFOP – Venda interestadual</Label>
                      <Input value={String(activeConfig.cfopInterestadual ?? "6102")} onChange={(e) => setField("cfopInterestadual", e.target.value)} />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label>CSOSN padrão (Simples Nacional)</Label>
                      <Input value={String(activeConfig.csosnPadrao ?? "102")} onChange={(e) => setField("csosnPadrao", e.target.value)} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>NCM padrão (fallback se o produto não tiver)</Label>
                      <Input value={String(activeConfig.ncmPadrao ?? "")} onChange={(e) => setField("ncmPadrao", e.target.value)} />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Natureza da Operação</Label>
                    <Input value={String(activeConfig.naturezaOperacaoPadrao ?? "Venda de mercadoria")} onChange={(e) => setField("naturezaOperacaoPadrao", e.target.value)} />
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <Button onClick={handleSalvarConfig} disabled={salvarConfigMutation.isPending}>
                    Salvar Configuração
                  </Button>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Cancel dialog (simple, no extra shadcn Dialog import needed) */}
      {cancelDialogId !== null && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={() => setCancelDialogId(null)}>
          <div className="bg-background rounded-2xl shadow-2xl max-w-sm w-full p-5 space-y-4" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-serif font-semibold text-base text-foreground">Cancelar Nota Fiscal</h3>
            <p className="text-xs text-muted-foreground">
              Só é possível cancelar dentro do prazo definido pela SEFAZ do seu estado (normalmente até 24h após a emissão). Informe a justificativa (15 a 255 caracteres).
            </p>
            <Input
              placeholder="Ex: Cancelamento por desistência do comprador"
              value={justificativa}
              onChange={(e) => setJustificativa(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setCancelDialogId(null)}>Voltar</Button>
              <Button
                variant="destructive"
                disabled={justificativa.trim().length < 15 || cancelarMutation.isPending}
                onClick={() => cancelDialogId !== null && cancelarMutation.mutate({ notaFiscalId: cancelDialogId, justificativa })}
              >
                Confirmar Cancelamento
              </Button>
            </div>
          </div>
        </div>
      )}
    </TorresLayout>
  );
}
