import { useEffect, useRef, useState } from "react";
import TorresLayout from "@/components/TorresLayout";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useAuth } from "@/_core/hooks/useAuth";
import { Send, MessageCircle } from "lucide-react";

function formatarHora(data: string | Date) {
  return new Date(data).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

function formatarDia(data: string | Date) {
  const d = new Date(data);
  const hoje = new Date();
  const ontem = new Date();
  ontem.setDate(hoje.getDate() - 1);
  if (d.toDateString() === hoje.toDateString()) return "Hoje";
  if (d.toDateString() === ontem.toDateString()) return "Ontem";
  return d.toLocaleDateString("pt-BR");
}

export default function Chat() {
  const { user: me } = useAuth();
  const [texto, setTexto] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);
  const utils = trpc.useUtils();

  const { data: mensagens } = trpc.chat.listar.useQuery(undefined, {
    refetchInterval: 4000,
    refetchOnWindowFocus: true,
  });

  const enviarMutation = trpc.chat.enviar.useMutation({
    onSuccess: () => {
      setTexto("");
      utils.chat.listar.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [mensagens?.length]);

  const handleEnviar = () => {
    const conteudo = texto.trim();
    if (!conteudo) return;
    enviarMutation.mutate({ mensagem: conteudo });
  };

  let ultimoDia = "";

  return (
    <TorresLayout title="Chat da Equipa" subtitle="Um canal só, direto entre você e a expedição">
      <div className="flex flex-col h-[calc(100vh-140px)] max-w-3xl">
        <div className="flex-1 overflow-y-auto card-premium p-4 space-y-1">
          {!mensagens || mensagens.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-muted-foreground gap-2">
              <MessageCircle size={32} className="opacity-30" />
              <p className="text-sm">Nenhuma mensagem ainda. Comece a conversa!</p>
            </div>
          ) : (
            mensagens.map((m) => {
              const dia = formatarDia(m.createdAt);
              const mostrarDia = dia !== ultimoDia;
              ultimoDia = dia;
              const souEu = m.usuarioId === me?.id;
              return (
                <div key={m.id}>
                  {mostrarDia && (
                    <div className="flex justify-center my-3">
                      <span className="text-[10px] uppercase tracking-wider text-muted-foreground bg-muted px-2 py-0.5 rounded-full">
                        {dia}
                      </span>
                    </div>
                  )}
                  <div className={cn("flex", souEu ? "justify-end" : "justify-start")}>
                    <div className={cn("max-w-[75%] rounded-2xl px-3.5 py-2 mb-1.5", souEu ? "bg-primary text-primary-foreground" : "bg-muted text-foreground")}>
                      {!souEu && <p className="text-[10px] font-semibold opacity-70 mb-0.5">{m.usuarioNome ?? "Colaborador"}</p>}
                      <p className="text-sm whitespace-pre-wrap break-words">{m.mensagem}</p>
                      <p className={cn("text-[10px] mt-1 text-right", souEu ? "text-primary-foreground/60" : "text-muted-foreground")}>
                        {formatarHora(m.createdAt)}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        <div className="flex items-end gap-2 pt-3">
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
            placeholder="Escreva uma mensagem..."
            className="flex-1 resize-none rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 max-h-32"
          />
          <Button onClick={handleEnviar} disabled={!texto.trim() || enviarMutation.isPending} size="icon" className="shrink-0 rounded-xl h-10 w-10">
            <Send size={16} />
          </Button>
        </div>
      </div>
    </TorresLayout>
  );
}
