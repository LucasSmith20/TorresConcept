import { useState } from "react";
import TorresLayout from "@/components/TorresLayout";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { useAuth } from "@/_core/hooks/useAuth";
import { useLocation } from "wouter";
import {
  Code2,
  Plus,
  KeyRound,
  Copy,
  Trash2,
  Ban,
  Activity,
  Clock,
  AlertCircle,
  XCircle,
  ChevronDown,
  ChevronUp,
} from "lucide-react";

type Endpoint = { method: string; path: string; description: string };

const ENDPOINT_GROUPS: { group: string; endpoints: Endpoint[] }[] = [
  {
    group: "Produtos",
    endpoints: [
      { method: "GET", path: "/api/trpc/produtos.list", description: "Lista todos os produtos do catálogo" },
      { method: "GET", path: "/api/trpc/produtos.byId", description: "Consulta produto por ID" },
      { method: "POST", path: "/api/trpc/produtos.create", description: "Cadastra um novo produto" },
      { method: "POST", path: "/api/trpc/produtos.update", description: "Atualiza dados de um produto" },
    ],
  },
  {
    group: "Estoque",
    endpoints: [
      { method: "GET", path: "/api/trpc/estoque.list", description: "Lista posição atual de estoque" },
      { method: "GET", path: "/api/trpc/estoque.critico", description: "Itens abaixo do estoque mínimo" },
      { method: "GET", path: "/api/trpc/estoque.valorizado", description: "Valor total do estoque" },
      { method: "POST", path: "/api/trpc/estoque.ajustar", description: "Registra entrada, saída ou ajuste" },
    ],
  },
  {
    group: "Pedidos & Expedição",
    endpoints: [
      { method: "GET", path: "/api/trpc/pedidos.list", description: "Lista pedidos por status/busca" },
      { method: "POST", path: "/api/trpc/pedidos.updateStatus", description: "Atualiza status do pedido" },
      { method: "POST", path: "/api/trpc/etiquetas.processarLote", description: "Processa lote de etiquetas Shopee" },
    ],
  },
  {
    group: "Financeiro",
    endpoints: [
      { method: "GET", path: "/api/trpc/financeiro.resumo", description: "Resumo financeiro e fluxo de caixa" },
      { method: "GET", path: "/api/trpc/financeiro.contasPagar.list", description: "Lista contas a pagar" },
      { method: "GET", path: "/api/trpc/financeiro.contasReceber.list", description: "Lista contas a receber" },
      { method: "POST", path: "/api/trpc/financeiro.contasPagar.marcarPaga", description: "Marca conta como paga" },
    ],
  },
  {
    group: "Integrações",
    endpoints: [
      { method: "GET", path: "/api/trpc/integracoes.list", description: "Lista integrações conectadas" },
      { method: "POST", path: "/api/trpc/integracoes.testar", description: "Testa conexão de uma integração" },
      { method: "GET", path: "/api/trpc/integracoes.logs", description: "Histórico de sincronizações" },
    ],
  },
];

const METHOD_COLORS: Record<string, string> = {
  GET: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400",
  POST: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400",
  PUT: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400",
  DELETE: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400",
};

export default function Api() {
  const { user: me } = useAuth();
  const [, navigate] = useLocation();
  const [modalOpen, setModalOpen] = useState(false);
  const [novaChaveNome, setNovaChaveNome] = useState("");
  const [chaveGerada, setChaveGerada] = useState<string | null>(null);
  const [docsOpen, setDocsOpen] = useState(true);

  const utils = trpc.useUtils();
  const { data: stats } = trpc.api.stats.useQuery();
  const { data: keys, isLoading: loadingKeys } = trpc.api.keys.list.useQuery();
  const { data: logs } = trpc.api.logs.useQuery({ limit: 20 });

  const createKeyMutation = trpc.api.keys.create.useMutation({
    onSuccess: (data) => {
      setChaveGerada(data.chave);
      utils.api.keys.list.invalidate();
      toast.success("Chave de API gerada!");
    },
    onError: (e) => toast.error(e.message),
  });

  const revokeMutation = trpc.api.keys.revoke.useMutation({
    onSuccess: () => { toast.success("Chave revogada."); utils.api.keys.list.invalidate(); },
    onError: (e) => toast.error(e.message),
  });

  const removeMutation = trpc.api.keys.remove.useMutation({
    onSuccess: () => { utils.api.keys.list.invalidate(); },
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

  const handleCreate = () => {
    if (!novaChaveNome.trim()) { toast.error("Dê um nome à chave (ex: Integração Bling)"); return; }
    createKeyMutation.mutate({ nome: novaChaveNome, permissoes: ["read", "write"] });
  };

  const copyKey = (key: string) => {
    navigator.clipboard?.writeText(key);
    toast.success("Chave copiada para a área de transferência");
  };

  return (
    <TorresLayout filtroLoja="compartilhado" title="API" subtitle="Chaves de acesso, documentação e logs de requisições">
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div />
          <Button onClick={() => { setNovaChaveNome(""); setChaveGerada(null); setModalOpen(true); }} className="gap-2">
            <Plus size={16} />
            Gerar Chave de API
          </Button>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
          {[
            { label: "Chaves Ativas", value: stats?.chavesAtivas ?? 0, icon: KeyRound, color: "text-primary", bg: "bg-primary/10" },
            { label: "Requisições Hoje", value: stats?.requestsHoje ?? 0, icon: Activity, color: "text-blue-500", bg: "bg-blue-50 dark:bg-blue-900/20" },
            { label: "Total de Requisições", value: stats?.totalRequests ?? 0, icon: Code2, color: "text-teal-500", bg: "bg-teal-50 dark:bg-teal-900/20" },
            { label: "Tempo Médio (ms)", value: stats?.tempoMedioMs ?? 0, icon: Clock, color: "text-amber-500", bg: "bg-amber-50 dark:bg-amber-900/20" },
            { label: "Taxa de Erro", value: `${stats?.taxaErro ?? 0}%`, icon: AlertCircle, color: "text-red-500", bg: "bg-red-50 dark:bg-red-900/20" },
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

        {/* API Keys Table */}
        <div className="card-premium overflow-hidden">
          <div className="flex items-center gap-2 p-4 border-b border-border">
            <KeyRound size={16} className="text-muted-foreground" />
            <h3 className="font-serif font-semibold text-sm text-foreground">Chaves de API</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/50">
                  <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Nome</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Chave</th>
                  <th className="text-center px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider hidden sm:table-cell">Status</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider hidden md:table-cell">Criada em</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {loadingKeys ? (
                  <tr><td colSpan={5} className="text-center py-10"><div className="w-6 h-6 mx-auto border-2 border-primary border-t-transparent rounded-full animate-spin" /></td></tr>
                ) : !keys?.length ? (
                  <tr><td colSpan={5} className="text-center py-10 text-muted-foreground text-sm">Nenhuma chave de API gerada ainda</td></tr>
                ) : (
                  keys.map((k) => (
                    <tr key={k.id} className="hover:bg-muted/30 transition-colors">
                      <td className="px-4 py-3 text-xs font-medium text-foreground">{k.nome}</td>
                      <td className="px-4 py-3 text-xs font-mono text-muted-foreground">{k.chavePrefix}••••••••••••••••</td>
                      <td className="px-4 py-3 text-center hidden sm:table-cell">
                        <span className={cn(
                          "inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold",
                          k.status === "ativa" ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400" : "bg-muted text-muted-foreground"
                        )}>
                          {k.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground hidden md:table-cell">{new Date(k.createdAt).toLocaleDateString("pt-BR")}</td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          {k.status === "ativa" && (
                            <Button variant="ghost" size="sm" className="h-7 text-amber-600 hover:text-amber-600 hover:bg-amber-500/10"
                              onClick={() => revokeMutation.mutate({ id: k.id })}>
                              <Ban size={13} className="mr-1" /> Revogar
                            </Button>
                          )}
                          <Button variant="ghost" size="sm" className="h-7 text-destructive hover:text-destructive hover:bg-destructive/10"
                            onClick={() => { if (confirm("Remover esta chave permanentemente?")) removeMutation.mutate({ id: k.id }); }}>
                            <Trash2 size={13} />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Documentation */}
        <div className="card-premium overflow-hidden">
          <button
            onClick={() => setDocsOpen((v) => !v)}
            className="w-full flex items-center justify-between gap-2 p-4 border-b border-border"
          >
            <div className="flex items-center gap-2">
              <Code2 size={16} className="text-muted-foreground" />
              <h3 className="font-serif font-semibold text-sm text-foreground">Documentação de Endpoints</h3>
            </div>
            {docsOpen ? <ChevronUp size={16} className="text-muted-foreground" /> : <ChevronDown size={16} className="text-muted-foreground" />}
          </button>
          {docsOpen && (
            <div className="divide-y divide-border">
              {ENDPOINT_GROUPS.map((g) => (
                <div key={g.group} className="p-4">
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">{g.group}</p>
                  <div className="space-y-1.5">
                    {g.endpoints.map((e) => (
                      <div key={e.path} className="flex items-start gap-3 py-1.5">
                        <span className={cn("shrink-0 px-2 py-0.5 rounded text-[10px] font-bold font-mono", METHOD_COLORS[e.method])}>{e.method}</span>
                        <div className="min-w-0">
                          <p className="text-xs font-mono text-foreground truncate">{e.path}</p>
                          <p className="text-[11px] text-muted-foreground">{e.description}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Request Logs */}
        <div className="card-premium overflow-hidden">
          <div className="flex items-center gap-2 p-4 border-b border-border">
            <Activity size={16} className="text-muted-foreground" />
            <h3 className="font-serif font-semibold text-sm text-foreground">Logs de Requisições Recentes</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/50">
                  <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Endpoint</th>
                  <th className="text-center px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider hidden sm:table-cell">Método</th>
                  <th className="text-center px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Status</th>
                  <th className="text-center px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider hidden md:table-cell">Tempo</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider hidden lg:table-cell">Data</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {!logs?.length ? (
                  <tr><td colSpan={5} className="text-center py-10 text-muted-foreground text-sm">Nenhuma requisição registada ainda.</td></tr>
                ) : (
                  logs.map((log) => (
                    <tr key={log.id} className="hover:bg-muted/30 transition-colors">
                      <td className="px-4 py-3 text-xs font-mono text-foreground">{log.endpoint}</td>
                      <td className="px-4 py-3 text-center hidden sm:table-cell">
                        <span className={cn("px-2 py-0.5 rounded text-[10px] font-bold font-mono", METHOD_COLORS[log.metodo] ?? "bg-muted text-muted-foreground")}>{log.metodo}</span>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className={cn("text-xs font-semibold", log.statusCode >= 400 ? "text-red-500" : "text-green-600")}>{log.statusCode}</span>
                      </td>
                      <td className="px-4 py-3 text-center text-xs text-muted-foreground hidden md:table-cell">{log.tempoRespostaMs}ms</td>
                      <td className="px-4 py-3 text-xs text-muted-foreground hidden lg:table-cell">{new Date(log.createdAt).toLocaleString("pt-BR")}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Modal: Gerar chave */}
      <Dialog open={modalOpen} onOpenChange={(open) => { setModalOpen(open); if (!open) setChaveGerada(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Gerar Chave de API</DialogTitle>
            {!chaveGerada && (
              <DialogDescription>A chave completa é exibida apenas uma vez. Guarde-a em local seguro.</DialogDescription>
            )}
          </DialogHeader>

          {chaveGerada ? (
            <div className="space-y-4 py-2">
              <div className="p-3 rounded-lg bg-muted border border-border">
                <p className="text-xs font-mono break-all text-foreground">{chaveGerada}</p>
              </div>
              <Button variant="outline" className="w-full gap-2" onClick={() => copyKey(chaveGerada)}>
                <Copy size={14} /> Copiar Chave
              </Button>
              <p className="text-xs text-muted-foreground">
                Esta é a única vez que a chave completa será exibida. Após fechar, apenas o prefixo ficará visível.
              </p>
            </div>
          ) : (
            <div className="space-y-4 py-2">
              <div className="space-y-1.5">
                <Label>Nome da Chave *</Label>
                <Input placeholder="Ex: Integração Bling, App Mobile..." value={novaChaveNome} onChange={(e) => setNovaChaveNome(e.target.value)} />
              </div>
            </div>
          )}

          <DialogFooter>
            {chaveGerada ? (
              <Button onClick={() => setModalOpen(false)}>Concluído</Button>
            ) : (
              <>
                <Button variant="outline" onClick={() => setModalOpen(false)}>Cancelar</Button>
                <Button onClick={handleCreate} disabled={createKeyMutation.isPending}>Gerar Chave</Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </TorresLayout>
  );
}
