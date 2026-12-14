import TorresLayout from "@/components/TorresLayout";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import {
  Clock,
  Coffee,
  History,
  LogIn,
  LogOut,
  Plus,
  Upload,
  FileText,
} from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

type TipoPonto = "entrada" | "saida_almoco" | "retorno_almoco" | "saida";

const TIPO_LABELS: Record<TipoPonto, string> = {
  entrada: "Entrada",
  saida_almoco: "Saída Almoço",
  retorno_almoco: "Retorno Almoço",
  saida: "Saída Final",
};

const TIPO_ICONS: Record<TipoPonto, React.ElementType> = {
  entrada: LogIn,
  saida_almoco: Coffee,
  retorno_almoco: Coffee,
  saida: LogOut,
};

const TIPO_COLORS: Record<TipoPonto, string> = {
  entrada: "bg-green-500/15 text-green-400 border-green-500/30",
  saida_almoco: "bg-amber-500/15 text-amber-400 border-amber-500/30",
  retorno_almoco: "bg-blue-500/15 text-blue-400 border-blue-500/30",
  saida: "bg-red-500/15 text-red-400 border-red-500/30",
};

function calcHoras(registros: { tipo: string; dataHora: Date | string }[]) {
  const sorted = [...registros].sort((a, b) => new Date(a.dataHora).getTime() - new Date(b.dataHora).getTime());
  let total = 0;
  let entrada: Date | null = null;

  for (const r of sorted) {
    const dt = new Date(r.dataHora);
    if (r.tipo === "entrada" || r.tipo === "retorno_almoco") {
      entrada = dt;
    } else if ((r.tipo === "saida_almoco" || r.tipo === "saida") && entrada) {
      total += dt.getTime() - entrada.getTime();
      entrada = null;
    }
  }
  if (entrada) total += Date.now() - entrada.getTime();

  if (total === 0) return "—";
  const h = Math.floor(total / 3600000);
  const m = Math.floor((total % 3600000) / 60000);
  return `${h}h${m.toString().padStart(2, "0")}`;
}

export default function Ponto() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<"registrar" | "historico" | "vales" | "atestados">("registrar");
  const [showValeForm, setShowValeForm] = useState(false);
  const [valeForm, setValeForm] = useState({ valor: "", motivo: "" });
  const [showAtestadoForm, setShowAtestadoForm] = useState(false);
  const [atestadoForm, setAtestadoForm] = useState({ dataInicio: "", dataFim: "", diasAfastamento: 1, observacoes: "" });
  const [atestadoFile, setAtestadoFile] = useState<File | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // New pontoAdmin queries
  const utils = trpc.useUtils();
  const { data: pontoHoje, refetch: refetchHoje } = trpc.pontoAdmin.hoje.useQuery();
  const { data: historico } = trpc.pontoAdmin.historico.useQuery({ limit: 60 });

  // Legacy ponto queries for vales/atestados
  const { data: vales } = trpc.ponto.vales.useQuery();
  const { data: atestados } = trpc.ponto.atestados.useQuery();

  const registrarMutation = trpc.pontoAdmin.registrar.useMutation({
    onSuccess: () => {
      refetchHoje();
      utils.pontoAdmin.historico.invalidate();
      toast.success("Ponto registrado!");
    },
    onError: (err) => toast.error("Erro: " + err.message),
  });

  const valeMutation = trpc.ponto.solicitarVale.useMutation({
    onSuccess: () => {
      setShowValeForm(false);
      setValeForm({ valor: "", motivo: "" });
      toast.success("Solicitação de vale enviada!");
    },
    onError: (err) => toast.error("Erro: " + err.message),
  });

  const atestadoMutation = trpc.ponto.uploadAtestado.useMutation({
    onSuccess: () => { setShowAtestadoForm(false); toast.success("Atestado enviado!"); },
    onError: (err) => toast.error("Erro: " + err.message),
  });

  const handleAtestadoSubmit = async () => {
    if (!atestadoFile || !atestadoForm.dataInicio) {
      toast.error("Selecione o arquivo e a data de início");
      return;
    }
    const buffer = await atestadoFile.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    let binary = "";
    for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
    const base64 = btoa(binary);
    atestadoMutation.mutate({
      arquivoBase64: base64,
      nomeArquivo: atestadoFile.name,
      mimeType: atestadoFile.type,
      dataInicio: atestadoForm.dataInicio,
      dataFim: atestadoForm.dataFim || undefined,
      diasAfastamento: atestadoForm.diasAfastamento,
      observacoes: atestadoForm.observacoes || undefined,
    });
  };

  const tiposDisponiveis: TipoPonto[] = ["entrada", "saida_almoco", "retorno_almoco", "saida"];
  const tiposRegistrados = pontoHoje?.map((p) => p.tipo as TipoPonto) ?? [];
  const proximoTipo = tiposDisponiveis.find((t) => !tiposRegistrados.includes(t));

  // Group historico by day
  const historicoByDay = (() => {
    if (!historico) return [];
    const map: Record<string, typeof historico> = {};
    for (const r of historico) {
      const d = new Date(r.dataHora).toISOString().slice(0, 10);
      if (!map[d]) map[d] = [];
      map[d].push(r);
    }
    return Object.entries(map)
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([date, regs]) => ({ date, regs }));
  })();

  return (
    <TorresLayout filtroLoja="compartilhado" title="Meu Ponto" subtitle="Registo de jornada, vales e atestados">
      <div className="space-y-5 max-w-4xl">
        {/* Today's Clock Card */}
        <div className="rounded-2xl border border-border bg-card p-6 shadow-sm">
          <div className="flex items-start justify-between mb-5">
            <div>
              <h3 className="font-serif font-semibold text-foreground text-lg">
                Olá, {user?.name?.split(" ")[0] ?? "colaborador"}
              </h3>
              <p className="text-sm text-muted-foreground mt-0.5 capitalize">
                {new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
              </p>
            </div>
            <div className="text-right">
              <p className="text-2xl font-bold text-primary">{calcHoras(pontoHoje ?? [])}</p>
              <p className="text-xs text-muted-foreground">trabalhadas hoje</p>
            </div>
          </div>

          {/* Timeline */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 mb-5">
            {tiposDisponiveis.map((tipo, idx) => {
              const registrado = tiposRegistrados.includes(tipo);
              const registro = pontoHoje?.find((r) => r.tipo === tipo);
              const Icon = TIPO_ICONS[tipo];
              return (
                <div key={tipo} className="flex items-center gap-2 shrink-0">
                  <div className={cn(
                    "flex flex-col items-center gap-1.5 p-3 rounded-xl border transition-all min-w-[90px]",
                    registrado
                      ? `${TIPO_COLORS[tipo]} bg-opacity-100`
                      : "bg-muted/30 border-border/50 opacity-40"
                  )}>
                    <div className={cn(
                      "w-8 h-8 rounded-lg flex items-center justify-center",
                      registrado ? "bg-current/20" : "bg-muted"
                    )}>
                      <Icon size={16} />
                    </div>
                    <p className="text-[10px] font-medium text-center leading-tight">{TIPO_LABELS[tipo]}</p>
                    {registro && (
                      <p className="text-[11px] font-mono font-bold">
                        {new Date(registro.dataHora).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
                      </p>
                    )}
                  </div>
                  {idx < tiposDisponiveis.length - 1 && (
                    <div className={cn(
                      "h-0.5 w-6 rounded",
                      registrado && tiposRegistrados.includes(tiposDisponiveis[idx + 1]) ? "bg-primary" : "bg-border"
                    )} />
                  )}
                </div>
              );
            })}
          </div>

          {/* Action button */}
          {proximoTipo ? (
            <Button
              onClick={() => registrarMutation.mutate({ tipo: proximoTipo })}
              disabled={registrarMutation.isPending}
              className="w-full h-12 text-base font-semibold gap-2 shadow-md shadow-primary/20"
            >
              {registrarMutation.isPending ? (
                <Clock size={18} className="animate-spin" />
              ) : (
                (() => { const Icon = TIPO_ICONS[proximoTipo]; return <Icon size={18} />; })()
              )}
              Registrar {TIPO_LABELS[proximoTipo]}
            </Button>
          ) : (
            <div className="flex items-center justify-center gap-2 h-12 rounded-xl bg-green-500/10 border border-green-500/20">
              <LogOut size={16} className="text-green-400" />
              <span className="text-sm font-medium text-green-400">Jornada concluída!</span>
            </div>
          )}
        </div>

        {/* Tabs */}
        <div className="flex gap-1 p-1 bg-muted rounded-xl w-fit">
          {[
            { key: "historico", label: "Histórico" },
            { key: "vales", label: "Vales" },
            { key: "atestados", label: "Atestados" },
          ].map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key as any)}
              className={cn(
                "px-4 py-2 rounded-lg text-sm font-medium transition-all",
                activeTab === tab.key
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Histórico */}
        {activeTab === "historico" && (
          <div className="space-y-3">
            {!historico || historico.length === 0 ? (
              <div className="rounded-xl border border-border bg-card p-8 text-center text-muted-foreground">
                <History size={32} className="mx-auto mb-2 opacity-30" />
                <p className="text-sm">Nenhum registo de ponto</p>
              </div>
            ) : (
              historicoByDay.map(({ date, regs }) => (
                <div key={date} className="rounded-xl border border-border bg-card overflow-hidden">
                  <div className="flex items-center justify-between px-4 py-3 bg-muted/30 border-b border-border">
                    <p className="text-sm font-medium capitalize">
                      {new Date(date + "T12:00:00").toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" })}
                    </p>
                    <span className="text-sm font-bold text-primary">{calcHoras(regs)}</span>
                  </div>
                  <div className="divide-y divide-border/50">
                    {regs.map((reg) => {
                      const Icon = TIPO_ICONS[reg.tipo as TipoPonto] ?? Clock;
                      return (
                        <div key={reg.id} className="flex items-center justify-between px-4 py-2.5">
                          <div className="flex items-center gap-3">
                            <div className={cn(
                              "w-7 h-7 rounded-lg flex items-center justify-center text-xs",
                              TIPO_COLORS[reg.tipo as TipoPonto] ?? "bg-muted text-muted-foreground"
                            )}>
                              <Icon size={13} />
                            </div>
                            <div>
                              <p className="text-xs font-medium">{TIPO_LABELS[reg.tipo as TipoPonto] ?? reg.tipo}</p>
                              {reg.observacao && <p className="text-[10px] text-muted-foreground">{reg.observacao}</p>}
                            </div>
                          </div>
                          <p className="text-xs font-mono text-muted-foreground">
                            {new Date(reg.dataHora).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* Vales */}
        {activeTab === "vales" && (
          <div className="space-y-4">
            <Button onClick={() => setShowValeForm(!showValeForm)} className="gap-2">
              <Plus size={16} />
              Solicitar Vale
            </Button>
            {showValeForm && (
              <div className="rounded-xl border border-border bg-card p-5 space-y-4">
                <h3 className="font-serif font-semibold">Solicitação de Vale</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Valor (R$) *</label>
                    <input
                      type="text"
                      placeholder="0.00"
                      value={valeForm.valor}
                      onChange={(e) => setValeForm((p) => ({ ...p, valor: e.target.value }))}
                      className="mt-1 w-full px-3 py-2 text-sm border border-border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Motivo</label>
                    <input
                      type="text"
                      placeholder="Motivo..."
                      value={valeForm.motivo}
                      onChange={(e) => setValeForm((p) => ({ ...p, motivo: e.target.value }))}
                      className="mt-1 w-full px-3 py-2 text-sm border border-border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                  </div>
                </div>
                <div className="flex gap-3">
                  <Button
                    onClick={() => valeMutation.mutate({ valor: valeForm.valor, motivo: valeForm.motivo || undefined })}
                    disabled={!valeForm.valor || valeMutation.isPending}
                    size="sm"
                  >
                    {valeMutation.isPending ? "Enviando..." : "Enviar Solicitação"}
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => setShowValeForm(false)}>Cancelar</Button>
                </div>
              </div>
            )}
            <div className="rounded-xl border border-border bg-card overflow-hidden">
              <div className="divide-y divide-border">
                {!vales || vales.length === 0 ? (
                  <div className="p-8 text-center text-muted-foreground text-sm">Nenhuma solicitação de vale</div>
                ) : (
                  vales.map((vale) => (
                    <div key={vale.id} className="flex items-center justify-between px-4 py-3">
                      <div>
                        <p className="text-sm font-semibold">R$ {vale.valor}</p>
                        {vale.motivo && <p className="text-xs text-muted-foreground">{vale.motivo}</p>}
                      </div>
                      <div className="text-right">
                        <span className={cn(
                          "text-xs px-2 py-0.5 rounded-full font-medium",
                          vale.status === "aprovado" ? "bg-green-500/15 text-green-400" :
                          vale.status === "rejeitado" ? "bg-red-500/15 text-red-400" :
                          "bg-amber-500/15 text-amber-400"
                        )}>
                          {vale.status === "pendente" ? "Pendente" : vale.status === "aprovado" ? "Aprovado" : "Rejeitado"}
                        </span>
                        <p className="text-[10px] text-muted-foreground mt-1">{new Date(vale.createdAt).toLocaleDateString("pt-BR")}</p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* Atestados */}
        {activeTab === "atestados" && (
          <div className="space-y-4">
            <Button onClick={() => setShowAtestadoForm(!showAtestadoForm)} className="gap-2">
              <Upload size={16} />
              Enviar Atestado
            </Button>
            {showAtestadoForm && (
              <div className="rounded-xl border border-border bg-card p-5 space-y-4">
                <h3 className="font-serif font-semibold">Envio de Atestado Médico</h3>
                <div
                  className={cn(
                    "border-2 border-dashed rounded-xl p-6 text-center cursor-pointer hover:border-primary/50 transition-all",
                    atestadoFile ? "border-green-400 bg-green-500/5" : "border-border"
                  )}
                  onClick={() => fileRef.current?.click()}
                >
                  <input
                    ref={fileRef}
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png"
                    className="hidden"
                    onChange={(e) => setAtestadoFile(e.target.files?.[0] ?? null)}
                  />
                  <FileText size={24} className={cn("mx-auto mb-2", atestadoFile ? "text-green-500" : "text-muted-foreground/40")} />
                  <p className="text-sm">{atestadoFile ? atestadoFile.name : "Clique para selecionar PDF ou imagem"}</p>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Data Início *</label>
                    <input
                      type="date"
                      value={atestadoForm.dataInicio}
                      onChange={(e) => setAtestadoForm((p) => ({ ...p, dataInicio: e.target.value }))}
                      className="mt-1 w-full px-3 py-2 text-sm border border-border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Data Fim</label>
                    <input
                      type="date"
                      value={atestadoForm.dataFim}
                      onChange={(e) => setAtestadoForm((p) => ({ ...p, dataFim: e.target.value }))}
                      className="mt-1 w-full px-3 py-2 text-sm border border-border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                  </div>
                </div>
                <div className="flex gap-3">
                  <Button onClick={handleAtestadoSubmit} disabled={atestadoMutation.isPending} size="sm">
                    {atestadoMutation.isPending ? "Enviando..." : "Enviar Atestado"}
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => setShowAtestadoForm(false)}>Cancelar</Button>
                </div>
              </div>
            )}
            <div className="rounded-xl border border-border bg-card overflow-hidden">
              <div className="divide-y divide-border">
                {!atestados || atestados.length === 0 ? (
                  <div className="p-8 text-center text-muted-foreground text-sm">Nenhum atestado enviado</div>
                ) : (
                  atestados.map((at) => (
                    <div key={at.id} className="flex items-center justify-between px-4 py-3">
                      <div>
                        <p className="text-sm font-medium">{at.diasAfastamento} dia(s) de afastamento</p>
                        <p className="text-xs text-muted-foreground">
                          {new Date(at.dataInicio).toLocaleDateString("pt-BR")}
                          {at.dataFim ? ` — ${new Date(at.dataFim).toLocaleDateString("pt-BR")}` : ""}
                        </p>
                      </div>
                      {at.arquivoUrl && (
                        <a
                          href={at.arquivoUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-primary hover:underline"
                        >
                          Ver arquivo
                        </a>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </TorresLayout>
  );
}
