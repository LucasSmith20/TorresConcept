import { useState } from "react";
import TorresLayout from "@/components/TorresLayout";
import { Paginacao, usePaginacao } from "../components/Paginacao";
import { trpc } from "@/lib/trpc";import { usePlataforma, infoPlataforma } from "@/lib/plataforma";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { RefreshCw, Send, Bot, User, Inbox, MessageSquare, Store } from "lucide-react";

const STATUS_CONFIG: Record<string, { label: string; className: string }> = {
  aguardando_bot: { label: "Processando", className: "bg-blue-100 text-blue-700" },
  respondida_bot: { label: "Bot respondeu", className: "bg-purple-100 text-purple-700" },
  aguardando_humano: { label: "Aguardando você", className: "bg-amber-100 text-amber-700" },
  respondida_humano: { label: "Respondida", className: "bg-green-100 text-green-700" },
};

function formatarHora(data: string | Date | null | undefined) {
  if (!data) return "";
  return new Date(data).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

export default function Atendimento() {
  const [plataforma] = usePlataforma();const [conversaSelecionada, setConversaSelecionada] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<"aguardando_humano" | "todas">("aguardando_humano");
  const [texto, setTexto] = useState("");

  const utils = trpc.useUtils();
  const { data: lojas } = trpc.integracoes.shopee.listShops.useQuery();
  const { data: conversas } = trpc.atendimento.listarConversas.useQuery(
    filtro === "aguardando_humano" ? { statusAtendimento: "aguardando_humano" } : undefined
  );
  const pag = usePaginacao(conversas ?? []);

  const { data: mensagens } = trpc.atendimento.mensagens.useQuery(
    { conversationId: conversaSelecionada ?? "" },
    { enabled: !!conversaSelecionada }
  );
      const sincronizarMutation = trpc.atendimento.sincronizar.useMutation({
    onSuccess: (data) => {
      if (data.jaEmAndamento) {
        toast.info("Já há uma sincronização de atendimento em andamento.");
      } else {
        toast.success("Sincronização iniciada em segundo plano. As conversas aparecem aqui conforme chegam; o resultado fica no Registo de Sincronizações.");
      }
      utils.atendimento.listarConversas.invalidate();
      if (conversaSelecionada) utils.atendimento.mensagens.invalidate({ conversationId: conversaSelecionada });
    },
    onError: (e) => toast.error(e.message),
  });

  const responderMutation = trpc.atendimento.responder.useMutation({
    onSuccess: () => {
      setTexto("");
      utils.atendimento.listarConversas.invalidate();
      if (conversaSelecionada) utils.atendimento.mensagens.invalidate({ conversationId: conversaSelecionada });
    },
    onError: (e) => toast.error(e.message),
  });

  const conversaAtual = conversas?.find((c) => c.conversationId === conversaSelecionada);

  if (plataforma === "mercado_livre" || plataforma === "tiktok") { return (<TorresLayout title="Atendimento" subtitle="Chat com compradores da loja"><div className="rounded-3xl border border-[#e9e2cf] bg-white p-10 text-center shadow-sm"><div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-amber-100 text-amber-700"><Store size={28}/></div><h2 className="font-serif text-xl font-semibold text-foreground">Nenhuma loja conectada ainda</h2><p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">A {infoPlataforma(plataforma).label} ainda não está conectada. Conecte a loja em Integrações para atender os compradores aqui.</p><a href="/integracoes" className="mt-6 inline-flex items-center justify-center rounded-xl bg-gradient-to-r from-[#f6bd5c] via-[#e8a33d] to-[#dd7f1d] px-5 py-2.5 text-sm font-semibold text-[#17150f] shadow-sm transition hover:opacity-90">Conectar em Integrações</a></div></TorresLayout>); }const handleEnviar = () => {
    if (!conversaSelecionada || !texto.trim()) return;
    responderMutation.mutate({ conversationId: conversaSelecionada, texto: texto.trim() });
  };

  return (
    <TorresLayout title="Atendimento" subtitle="Chat com os compradores da Shopee, com respostas automáticas de rastreio/status">
      <div className="space-y-4 h-[calc(100vh-140px)] flex flex-col">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            {[
              { id: "aguardando_humano" as const, label: "Aguardando você" },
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
          {lojas && lojas.length > 0 && (
            <Button
              size="sm"
              variant="outline"
              disabled={sincronizarMutation.isPending}
              onClick={() => sincronizarMutation.mutate({ shopId: lojas[0].shopId })}
              className="gap-2"
            >
              <RefreshCw size={14} className={sincronizarMutation.isPending ? "animate-spin" : ""} />
              Sincronizar
            </Button>
          )}
        </div>

        {(!lojas || lojas.length === 0) && (
          <div className="card-premium p-4 text-sm text-muted-foreground text-center">
            Conecte uma loja Shopee na tela de Integrações para sincronizar o atendimento.
          </div>
        )}

        <div className="flex-1 grid grid-cols-1 md:grid-cols-[320px_1fr] gap-4 min-h-0">
          {/* Lista de conversas */}
          <div className="card-premium overflow-y-auto divide-y divide-border">
            {!conversas || conversas.length === 0 ? (
              <div className="p-8 text-center text-muted-foreground text-sm">
                <Inbox size={24} className="mx-auto mb-2 opacity-30" />
                Nenhuma conversa {filtro === "aguardando_humano" ? "aguardando resposta" : "encontrada"}.
              </div>
            ) : (
              pag.itensPagina.map((c) => {
                const status = STATUS_CONFIG[c.statusAtendimento] ?? STATUS_CONFIG.aguardando_humano;
                return (
                  <button
                    key={c.conversationId}
                    onClick={() => setConversaSelecionada(c.conversationId)}
                    className={cn(
                      "w-full text-left p-3 hover:bg-muted/50 transition-colors",
                      conversaSelecionada === c.conversationId && "bg-muted"
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-foreground truncate">{c.compradorUsername ?? "Comprador"}</span>
                      {c.naoLidas > 0 && (
                        <span className="text-[10px] bg-red-500 text-white rounded-full w-4 h-4 flex items-center justify-center shrink-0">
                          {c.naoLidas}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground truncate mt-0.5">{c.ultimaMensagem ?? "—"}</p>
                    <div className="flex items-center justify-between mt-1.5">
                      <span className={cn("text-[10px] px-1.5 py-0.5 rounded-full font-medium", status.className)}>{status.label}</span>
                      <span className="text-[10px] text-muted-foreground">{formatarHora(c.ultimaMensagemEm)}</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
      <Paginacao pagina={pag.pagina} totalPaginas={pag.totalPaginas} onPaginaChange={pag.setPagina} porPagina={pag.porPagina} onPorPaginaChange={pag.setPorPagina} inicio={pag.inicio} fim={pag.fim} total={pag.total} />

          {/* Thread */}
          <div className="card-premium flex flex-col min-h-0">
            {!conversaSelecionada || !conversaAtual ? (
              <div className="flex-1 flex flex-col items-center justify-center text-muted-foreground gap-2">
                <MessageSquare size={32} className="opacity-30" />
                <p className="text-sm">Selecione uma conversa para ver as mensagens.</p>
              </div>
            ) : (
              <>
                <div className="p-3 border-b border-border flex items-center justify-between">
                  <p className="text-sm font-semibold text-foreground">{conversaAtual.compradorUsername ?? "Comprador"}</p>
                  {conversaAtual.pedidoId && (
                    <span className="text-[10px] text-muted-foreground">Pedido vinculado #{conversaAtual.pedidoId}</span>
                  )}
                </div>
                <div className="flex-1 overflow-y-auto p-4 space-y-2">
                  {(mensagens ?? []).map((m) => (
                    <div key={m.id} className={cn("flex", m.remetente === "comprador" ? "justify-start" : "justify-end")}>
                      <div
                        className={cn(
                          "max-w-[75%] rounded-2xl px-3.5 py-2",
                          m.remetente === "comprador" ? "bg-muted text-foreground" :
                          m.remetente === "bot" ? "bg-purple-100 text-purple-900 dark:bg-purple-900/30 dark:text-purple-200" :
                          "bg-primary text-primary-foreground"
                        )}
                      >
                        {m.remetente === "bot" && (
                          <p className="text-[10px] font-semibold opacity-70 mb-0.5 flex items-center gap-1"><Bot size={10} /> Resposta automática</p>
                        )}
                        {m.remetente === "loja" && (
                          <p className="text-[10px] font-semibold opacity-70 mb-0.5 flex items-center gap-1"><User size={10} /> Você</p>
                        )}
                        <p className="text-sm whitespace-pre-wrap break-words">{m.conteudo}</p>
                        <p className="text-[10px] mt-1 opacity-60 text-right">{formatarHora(m.createdAt)}</p>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="p-3 border-t border-border flex items-end gap-2">
                  <textarea
                    value={texto}
                    onChange={(e) => setTexto(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        handleEnviar();
                      }
                    }}
                    rows={1}
                    placeholder="Responder ao comprador..."
                    className="flex-1 resize-none rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 max-h-28"
                  />
                  <Button onClick={handleEnviar} disabled={!texto.trim() || responderMutation.isPending} size="icon" className="shrink-0 rounded-xl h-10 w-10">
                    <Send size={16} />
                  </Button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </TorresLayout>
  );
}
