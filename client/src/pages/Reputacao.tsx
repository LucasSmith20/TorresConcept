import { useState } from "react";
import TorresLayout from "@/components/TorresLayout";
import { Paginacao, usePaginacao } from "../components/Paginacao";
import { trpc } from "@/lib/trpc";import { usePlataforma, infoPlataforma } from "@/lib/plataforma";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { useAuth } from "@/_core/hooks/useAuth";
import { useLocation } from "wouter";
import { Star, RefreshCw, Send, X, MessageSquareOff, XCircle, ThumbsUp, Store } from "lucide-react";

function Estrelas({ nota }: { nota: number }) {
  return (
    <div className="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} size={13} className={n <= nota ? "fill-amber-400 text-amber-400" : "text-muted-foreground/30"} />
      ))}
    </div>
  );
}

export default function Reputacao() {
  const [plataforma] = usePlataforma();const { user: me } = useAuth();
  const [, navigate] = useLocation();
  const [tab, setTab] = useState<"avaliacoes" | "modelos">("avaliacoes");
  const [filtro, setFiltro] = useState<"pendentes" | "todas">("pendentes");
  const [respostas, setRespostas] = useState<Record<number, string>>({});

  const utils = trpc.useUtils();
  const { data: lojas } = trpc.integracoes.shopee.listShops.useQuery();
  const { data: stats } = trpc.avaliacoes.stats.useQuery();
  const { data: avaliacoes, isLoading } = trpc.avaliacoes.listar.useQuery(
    filtro === "pendentes" ? { respostaStatus: "pendente" } : undefined
  );
  const pag = usePaginacao(avaliacoes ?? [], { resetKey: `${tab}|${filtro}` });

  const { data: config } = trpc.avaliacoes.configuracaoRespostas.get.useQuery();
  const [formConfig, setFormConfig] = useState<Record<string, string | boolean>>({});
  const activeConfig = { ...config, ...formConfig } as Record<string, string | boolean | undefined>;

  const sincronizarMutation = trpc.avaliacoes.sincronizar.useMutation({
    onSuccess: (data) => {
      if (data.jaEmAndamento) {
      toast.info("Já há uma sincronização de avaliações em andamento.");
    } else {
      toast.success("Sincronização iniciada em segundo plano. As avaliações aparecem aqui conforme chegam; o resultado fica no Registo de Sincronizações.");
    }
      utils.avaliacoes.listar.invalidate();
      utils.avaliacoes.stats.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });

  const responderMutation = trpc.avaliacoes.responder.useMutation({
    onSuccess: () => {
      toast.success("Resposta publicada na Shopee!");
      utils.avaliacoes.listar.invalidate();
      utils.avaliacoes.stats.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });

  const dispensarMutation = trpc.avaliacoes.dispensar.useMutation({
    onSuccess: () => {
      utils.avaliacoes.listar.invalidate();
      utils.avaliacoes.stats.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });

  const salvarConfigMutation = trpc.avaliacoes.configuracaoRespostas.salvar.useMutation({
    onSuccess: () => {
      toast.success("Modelos de resposta salvos.");
      utils.avaliacoes.configuracaoRespostas.get.invalidate();
      setFormConfig({});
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

  const media = stats?.media ?? 0;
  const total = stats?.total ?? 0;
  const distribuicao = stats?.distribuicao ?? {};
  const maxDistribuicao = Math.max(1, ...Object.values(distribuicao) as number[]);

  const textoResposta = (id: number, sugestao: string | null) => respostas[id] ?? sugestao ?? "";if (plataforma === "mercado_livre" || plataforma === "tiktok") { return (<TorresLayout title="Reputação" subtitle="Avaliações e reputação da loja"><div className="rounded-3xl border border-[#e9e2cf] bg-white p-10 text-center shadow-sm"><div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-amber-100 text-amber-700"><Store size={28}/></div><h2 className="font-serif text-xl font-semibold text-foreground">Nenhuma loja conectada ainda</h2><p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">A {infoPlataforma(plataforma).label} ainda não está conectada. Conecte a loja em Integrações para ver as avaliações e a reputação aqui.</p><Button className="mt-6" onClick={() => navigate("/integracoes")}>Conectar em Integrações</Button></div></TorresLayout>); }

  return (
    <TorresLayout title="Reputação" subtitle="Avaliações da Shopee e respostas automáticas com revisão">
      <div className="space-y-6">
        {/* Tabs */}
        <div className="flex items-center justify-between border-b border-border">
          <div className="flex items-center gap-1">
            {[
              { id: "avaliacoes" as const, label: "Avaliações" },
              { id: "modelos" as const, label: "Modelos de Resposta" },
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
          {lojas && lojas.length > 0 && (
            <Button
              size="sm"
              variant="outline"
              disabled={sincronizarMutation.isPending}
              onClick={() => sincronizarMutation.mutate({ shopId: lojas[0].shopId })}
              className="gap-2 mb-2"
            >
              <RefreshCw size={14} className={sincronizarMutation.isPending ? "animate-spin" : ""} />
              Sincronizar avaliações
            </Button>
          )}
        </div>

        {tab === "avaliacoes" && (
          <>
            {(!lojas || lojas.length === 0) && (
              <div className="card-premium p-4 text-sm text-muted-foreground text-center">
                Conecte uma loja Shopee na tela de Integrações para sincronizar avaliações.
              </div>
            )}

            {/* Stats */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="card-premium p-4">
                <div className="flex items-center gap-2">
                  <p className="text-2xl font-serif font-bold text-foreground">{media.toFixed(1)}</p>
                  <Estrelas nota={Math.round(media)} />
                </div>
                <p className="text-xs text-muted-foreground mt-1">Nota média ({total} avaliações)</p>
              </div>
              <div className="card-premium p-4 col-span-2 sm:col-span-2">
                <div className="space-y-1">
                  {[5, 4, 3, 2, 1].map((estrela) => (
                    <div key={estrela} className="flex items-center gap-2 text-xs">
                      <span className="w-3 text-muted-foreground">{estrela}</span>
                      <Star size={10} className="fill-amber-400 text-amber-400 shrink-0" />
                      <div className="flex-1 h-2 rounded-full bg-muted overflow-hidden">
                        <div
                          className="h-full bg-amber-400"
                          style={{ width: `${((distribuicao[estrela] ?? 0) / maxDistribuicao) * 100}%` }}
                        />
                      </div>
                      <span className="w-6 text-right text-muted-foreground">{distribuicao[estrela] ?? 0}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="card-premium p-4 flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-amber-50 dark:bg-amber-900/20 flex items-center justify-center shrink-0">
                  <MessageSquareOff size={18} className="text-amber-500" />
                </div>
                <div>
                  <p className="text-xl font-serif font-bold text-foreground">{stats?.pendentesResposta ?? 0}</p>
                  <p className="text-xs text-muted-foreground">Aguardando resposta</p>
                </div>
              </div>
            </div>

            {/* Filtro */}
            <div className="flex items-center gap-2">
              {[
                { id: "pendentes" as const, label: "Pendentes de resposta" },
                { id: "todas" as const, label: "Todas" },
              ].map((f) => (
                <button
                  key={f.id}
                  onClick={() => setFiltro(f.id)}
                  className={cn(
                    "px-3 py-1.5 rounded-full text-xs font-medium transition-colors",
                    filtro === f.id ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:text-foreground"
                  )}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {/* Lista */}
            <div className="space-y-3">
              {isLoading ? (
                <div className="card-premium p-8 text-center text-muted-foreground text-sm">Carregando...</div>
              ) : !avaliacoes || avaliacoes.length === 0 ? (
                <div className="card-premium p-8 text-center text-muted-foreground text-sm">
                  <ThumbsUp size={24} className="mx-auto mb-2 opacity-30" />
                  Nenhuma avaliação {filtro === "pendentes" ? "pendente de resposta" : "encontrada"}.
                </div>
              ) : (
                pag.itensPagina.map((av) => (
                  <div key={av.id} className="card-premium p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <Estrelas nota={av.nota} />
                          <span className="text-xs text-muted-foreground">{av.compradorUsername ?? "Comprador"}</span>
                        </div>
                        <p className="text-xs text-muted-foreground mt-0.5">{av.nomeProduto}</p>
                      </div>
                      <span className={cn(
                        "text-[10px] px-2 py-0.5 rounded-full font-medium shrink-0",
                        av.respostaStatus === "enviada" ? "bg-green-100 text-green-700" :
                        av.respostaStatus === "pendente" ? "bg-amber-100 text-amber-700" :
                        av.respostaStatus === "dispensada" ? "bg-muted text-muted-foreground" :
                        "bg-blue-100 text-blue-700"
                      )}>
                        {av.respostaStatus === "enviada" ? "Respondida" :
                         av.respostaStatus === "pendente" ? "Aguardando revisão" :
                         av.respostaStatus === "dispensada" ? "Dispensada" : "Sem resposta"}
                      </span>
                    </div>

                    {av.comentario && (
                      <p className="text-sm text-foreground bg-muted/40 rounded-lg p-3">{av.comentario}</p>
                    )}

                    {((av.imagens?.length ?? 0) > 0 || (av.videos?.length ?? 0) > 0) && (
                      <div className="flex flex-wrap gap-2">
                        {(av.imagens ?? []).map((url) => (
                          <a key={url} href={url} target="_blank" rel="noreferrer" title="Foto do cliente — clique para ampliar">
                            <img
                              src={url}
                              alt="Foto enviada pelo cliente"
                              loading="lazy"
                              className="h-16 w-16 rounded-lg object-cover border border-border hover:opacity-80 transition-opacity"
                            />
                          </a>
                        ))}
                        {(av.videos ?? []).map((url) => (
                          <video
                            key={url}
                            src={url}
                            controls
                            preload="metadata"
                            className="h-28 max-w-[220px] rounded-lg border border-border bg-black"
                          />
                        ))}
                      </div>
                    )}
                    {av.respostaStatus === "enviada" ? (
                      <p className="text-xs text-muted-foreground border-l-2 border-green-400 pl-3">
                        <span className="font-medium text-foreground">Sua resposta: </span>{av.respostaLoja}
                      </p>
                    ) : av.respostaStatus === "dispensada" ? null : (
                      <div className="space-y-2">
                        <Textarea
                          value={textoResposta(av.id, av.respostaSugerida)}
                          onChange={(e) => setRespostas((prev) => ({ ...prev, [av.id]: e.target.value }))}
                          rows={3}
                          className="text-sm"
                          placeholder="Escreva a resposta para esta avaliação..."
                        />
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            disabled={responderMutation.isPending || !textoResposta(av.id, av.respostaSugerida).trim()}
                            onClick={() => responderMutation.mutate({ id: av.id, texto: textoResposta(av.id, av.respostaSugerida) })}
                            className="gap-1.5"
                          >
                            <Send size={13} /> Enviar Resposta
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={dispensarMutation.isPending}
                            onClick={() => dispensarMutation.mutate({ id: av.id })}
                            className="gap-1.5"
                          >
                            <X size={13} /> Dispensar
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
    <Paginacao pagina={pag.pagina} totalPaginas={pag.totalPaginas} onPaginaChange={pag.setPagina} porPagina={pag.porPagina} onPorPaginaChange={pag.setPorPagina} inicio={pag.inicio} fim={pag.fim} total={pag.total} />
          </>
        )}

        {tab === "modelos" && (
          <div className="card-premium p-6 space-y-5 max-w-2xl">
            <div className="flex items-center justify-between rounded-lg border border-border p-3">
              <div>
                <p className="text-sm font-medium">Gerar sugestões automaticamente</p>
                <p className="text-xs text-muted-foreground">Toda avaliação sem resposta ganha um rascunho pronto pra você revisar — nunca publica sozinho.</p>
              </div>
              <Switch
                checked={Boolean(activeConfig.ativo ?? true)}
                onCheckedChange={(v) => setFormConfig((f) => ({ ...f, ativo: v }))}
              />
            </div>

            <p className="text-xs text-muted-foreground">
              Use <code className="bg-muted px-1 rounded">{"{cliente}"}</code> e <code className="bg-muted px-1 rounded">{"{produto}"}</code> nos modelos abaixo — são substituídos automaticamente.
            </p>

            <div className="space-y-1.5">
              <Label>Avaliações positivas (4-5 estrelas)</Label>
              <Textarea
                rows={3}
                value={String(activeConfig.templatePositivo ?? "")}
                onChange={(e) => setFormConfig((f) => ({ ...f, templatePositivo: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Avaliações neutras (3 estrelas)</Label>
              <Textarea
                rows={3}
                value={String(activeConfig.templateNeutro ?? "")}
                onChange={(e) => setFormConfig((f) => ({ ...f, templateNeutro: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Avaliações negativas (1-2 estrelas)</Label>
              <Textarea
                rows={3}
                value={String(activeConfig.templateNegativo ?? "")}
                onChange={(e) => setFormConfig((f) => ({ ...f, templateNegativo: e.target.value }))}
              />
            </div>

            <Button
              onClick={() =>
                salvarConfigMutation.mutate({
                  ativo: Boolean(activeConfig.ativo ?? true),
                  templatePositivo: String(activeConfig.templatePositivo ?? ""),
                  templateNeutro: String(activeConfig.templateNeutro ?? ""),
                  templateNegativo: String(activeConfig.templateNegativo ?? ""),
                })
              }
              disabled={salvarConfigMutation.isPending}
            >
              Salvar Modelos
            </Button>
          </div>
        )}
      </div>
    </TorresLayout>
  );
}
