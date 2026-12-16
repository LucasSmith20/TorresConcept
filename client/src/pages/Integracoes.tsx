import { useEffect, useState } from "react";
import TorresLayout from "@/components/TorresLayout";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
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
  Plug,
  Plus,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Clock,
  RefreshCw,
  Trash2,
  Settings2,
  History,
  ShoppingBag,
  Boxes,
  Truck,
  CreditCard,
  Webhook,
  Store,
  Link2,
  Package,
  ClipboardList,
  Unplug,
} from "lucide-react";

const SHOPEE_API_BASE_URL = (import.meta.env.VITE_API_URL ?? "").replace(/\/+$/, "");

const TIPO_LABELS: Record<string, string> = {
  marketplace: "Marketplace",
  erp: "ERP",
  logistica: "Logística",
  pagamento: "Pagamento",
  webhook: "Webhook",
};

const TIPO_ICONS: Record<string, typeof Plug> = {
  marketplace: ShoppingBag,
  erp: Boxes,
  logistica: Truck,
  pagamento: CreditCard,
  webhook: Webhook,
};

const STATUS_CONFIG: Record<string, { label: string; className: string; icon: typeof CheckCircle2 }> = {
  conectado: { label: "Conectado", className: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400", icon: CheckCircle2 },
  desconectado: { label: "Desconectado", className: "bg-muted text-muted-foreground", icon: XCircle },
  erro: { label: "Erro", className: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400", icon: AlertTriangle },
  pendente: { label: "Pendente", className: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400", icon: Clock },
};

type IntegracaoForm = {
  nome: string;
  tipo: "marketplace" | "erp" | "logistica" | "pagamento" | "webhook";
  provedor: string;
  chaveApi: string;
  chaveSecreta: string;
  shopId: string;
  webhookUrl: string;
  sincronizacaoAutomatica: boolean;
  observacoes: string;
};

const defaultForm: IntegracaoForm = {
  nome: "",
  tipo: "marketplace",
  provedor: "",
  chaveApi: "",
  chaveSecreta: "",
  shopId: "",
  webhookUrl: "",
  sincronizacaoAutomatica: true,
  observacoes: "",
};

export default function Integracoes() {
  const { user: me } = useAuth();
  const [, navigate] = useLocation();
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<IntegracaoForm>(defaultForm);

  const utils = trpc.useUtils();
  const { data: integracoes, isLoading } = trpc.integracoes.list.useQuery();
  const { data: logs } = trpc.integracoes.logs.useQuery({ limit: 20 });

  const createMutation = trpc.integracoes.create.useMutation({
    onSuccess: () => {
      toast.success("Integração criada com sucesso!");
      utils.integracoes.list.invalidate();
      setModalOpen(false);
      setForm(defaultForm);
    },
    onError: (e) => toast.error(e.message),
  });

  const testarMutation = trpc.integracoes.testar.useMutation({
    onSuccess: () => {
      toast.success("Conexão testada com sucesso!");
      utils.integracoes.list.invalidate();
      utils.integracoes.logs.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });

  const toggleMutation = trpc.integracoes.toggleStatus.useMutation({
    onSuccess: () => { utils.integracoes.list.invalidate(); },
    onError: (e) => toast.error(e.message),
  });

  const removeMutation = trpc.integracoes.remove.useMutation({
    onSuccess: () => {
      toast.success("Integração removida.");
      utils.integracoes.list.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });

  const { data: shopeeLojas, isLoading: shopeeLoading } = trpc.integracoes.shopee.listShops.useQuery();

  const syncProdutosShopeeMutation = trpc.integracoes.shopee.syncProdutos.useMutation({
    onSuccess: (r) => {
      toast.success(`Produtos sincronizados: ${r.novos} novo(s), ${r.atualizados} já existente(s).`);
      utils.integracoes.shopee.listShops.invalidate();
      utils.integracoes.logs.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });

  const syncPedidosShopeeMutation = trpc.integracoes.shopee.syncPedidos.useMutation({
    onSuccess: (r) => {
      toast.success(`Pedidos sincronizados: ${r.novos} novo(s), ${r.atualizados ?? 0} atualizado(s), ${r.ignorados} sem mudança, ${r.rastreiosPreenchidos ?? 0} rastreio(s) preenchido(s).`);
      utils.integracoes.shopee.listShops.invalidate();
      utils.integracoes.logs.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });

  const disconnectShopeeMutation = trpc.integracoes.shopee.disconnect.useMutation({
    onSuccess: () => {
      toast.success("Loja Shopee desconectada.");
      utils.integracoes.shopee.listShops.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });

  // Feedback pós-redirecionamento do OAuth da Shopee (?shopee=conectado / ?shopee_erro=...)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const conectado = params.get("shopee");
    const erro = params.get("shopee_erro");
    if (conectado === "conectado") {
      toast.success("Loja Shopee conectada com sucesso!");
      utils.integracoes.shopee.listShops.invalidate();
    } else if (erro) {
      toast.error(`Falha ao conectar loja Shopee: ${decodeURIComponent(erro)}`);
    }
    if (conectado || erro) {
      const url = new URL(window.location.href);
      url.searchParams.delete("shopee");
      url.searchParams.delete("shopee_erro");
      window.history.replaceState({}, "", url.toString());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

  const handleSubmit = () => {
    if (!form.nome.trim()) { toast.error("Informe o nome da integração"); return; }
    if (!form.provedor.trim()) { toast.error("Informe o provedor (ex: Shopee, Bling)"); return; }
    createMutation.mutate({
      nome: form.nome,
      tipo: form.tipo,
      provedor: form.provedor,
      chaveApi: form.chaveApi || undefined,
      chaveSecreta: form.chaveSecreta || undefined,
      shopId: form.shopId || undefined,
      webhookUrl: form.webhookUrl || undefined,
      sincronizacaoAutomatica: form.sincronizacaoAutomatica,
      observacoes: form.observacoes || undefined,
    });
  };

  const total = integracoes?.length ?? 0;
  const conectadas = integracoes?.filter((i) => i.status === "conectado").length ?? 0;
  const comErro = integracoes?.filter((i) => i.status === "erro").length ?? 0;
  const pendentes = integracoes?.filter((i) => i.status === "pendente").length ?? 0;

  return (
    <TorresLayout filtroLoja="compartilhado" title="Integrações" subtitle="Marketplaces, ERPs, logística e webhooks conectados">
      <div className="space-y-6"><div className="grid gap-4 md:grid-cols-2"><div className="card-premium p-5 flex items-center justify-between gap-3"><div className="flex items-center gap-3"><div className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0" style={{background:"#FFE600"}}><Store size={18} className="text-[#2D3277]"/></div><div><p className="text-sm font-semibold text-foreground">Mercado Livre</p><p className="text-[11px] text-muted-foreground">Vendas e pedidos do marketplace</p></div></div><span className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-amber-100 text-amber-800">em breve</span></div><div className="card-premium p-5 flex items-center justify-between gap-3"><div className="flex items-center gap-3"><div className="w-10 h-10 rounded-lg bg-black flex items-center justify-center shrink-0"><Store size={18} className="text-white"/></div><div><p className="text-sm font-semibold text-foreground">TikTok Shop</p><p className="text-[11px] text-muted-foreground">Vendas e pedidos do marketplace</p></div></div><span className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-amber-100 text-amber-800">em breve</span></div></div>
        {/* Header */}
        <div className="flex items-center justify-between">
          <div />
          <Button onClick={() => { setForm(defaultForm); setModalOpen(true); }} className="gap-2">
            <Plus size={16} />
            Nova Integração
          </Button>
        </div>

        {/* Shopee Open Platform (OAuth oficial) */}
        <div className="card-premium p-5 space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-orange-500/10 flex items-center justify-center shrink-0">
                <Store size={18} className="text-orange-500" />
              </div>
              <div>
                <p className="text-sm font-semibold text-foreground">Shopee Open Platform</p>
                <p className="text-[11px] text-muted-foreground">Conexão oficial via OAuth — suporta múltiplas lojas</p>
              </div>
            </div>
            <Button
              className="gap-2 bg-orange-500 hover:bg-orange-600 text-white"
              onClick={() => {
                window.location.href = `${SHOPEE_API_BASE_URL}/api/shopee/connect`;
              }}
            >
              <Link2 size={16} />
              Conectar Loja Shopee
            </Button>
          </div>

          {shopeeLoading ? (
            <div className="flex items-center justify-center py-8">
              <div className="w-5 h-5 border-2 border-primary border-t-transparent rounded-full animate-spin" />
            </div>
          ) : !shopeeLojas?.length ? (
            <p className="text-xs text-muted-foreground border-t border-border pt-4">
              Nenhuma loja Shopee conectada ainda. Clique em "Conectar Loja Shopee" para autorizar o acesso via OAuth oficial.
            </p>
          ) : (
            <div className="border-t border-border pt-4 space-y-3">
              {shopeeLojas.map((loja) => (
                <div key={loja.id} className="flex items-center justify-between flex-wrap gap-3 rounded-lg border border-border px-3 py-2.5">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground">
                      Loja {loja.shopId}
                      <span className="ml-2 inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-muted text-muted-foreground uppercase">
                        {loja.ambiente}
                      </span>
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Produtos: {loja.ultimaSincProdutos ? new Date(loja.ultimaSincProdutos).toLocaleString("pt-BR") : "nunca sincronizado"}
                      {" · "}
                      Pedidos: {loja.ultimaSincPedidos ? new Date(loja.ultimaSincPedidos).toLocaleString("pt-BR") : "nunca sincronizado"}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-1.5"
                      disabled={syncProdutosShopeeMutation.isPending}
                      onClick={() => syncProdutosShopeeMutation.mutate({ shopId: loja.shopId })}
                    >
                      <Package size={13} className={syncProdutosShopeeMutation.isPending ? "animate-pulse" : ""} />
                      Sincronizar Produtos
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-1.5"
                      disabled={syncPedidosShopeeMutation.isPending}
                      onClick={() => syncPedidosShopeeMutation.mutate({ shopId: loja.shopId })}
                    >
                      <ClipboardList size={13} className={syncPedidosShopeeMutation.isPending ? "animate-pulse" : ""} />
                      Sincronizar Pedidos
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-destructive hover:text-destructive hover:bg-destructive/10"
                      onClick={() => {
                        if (confirm(`Desconectar a loja ${loja.shopId}?`)) {
                          disconnectShopeeMutation.mutate({ shopId: loja.shopId });
                        }
                      }}
                    >
                      <Unplug size={14} />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {[
            { label: "Total de Integrações", value: total, icon: Plug, color: "text-blue-500", bg: "bg-blue-50 dark:bg-blue-900/20" },
            { label: "Conectadas", value: conectadas, icon: CheckCircle2, color: "text-green-500", bg: "bg-green-50 dark:bg-green-900/20" },
            { label: "Pendentes", value: pendentes, icon: Clock, color: "text-amber-500", bg: "bg-amber-50 dark:bg-amber-900/20" },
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

        {/* Integration Cards */}
        {isLoading ? (
          <div className="flex items-center justify-center py-16">
            <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          </div>
        ) : !integracoes?.length ? (
          <div className="card-premium p-12 flex flex-col items-center text-center gap-3">
            <Plug size={36} className="text-muted-foreground/40" />
            <p className="text-sm font-medium text-foreground">Nenhuma integração configurada</p>
            <p className="text-xs text-muted-foreground max-w-sm">
              Conecte marketplaces (Shopee, TikTok Shop), sistemas de ERP, transportadoras ou webhooks personalizados para automatizar a sua operação.
            </p>
            <Button onClick={() => { setForm(defaultForm); setModalOpen(true); }} className="gap-2 mt-2">
              <Plus size={16} /> Conectar Integração
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {integracoes.map((integ) => {
              const TipoIcon = TIPO_ICONS[integ.tipo] ?? Plug;
              const statusConf = STATUS_CONFIG[integ.status] ?? STATUS_CONFIG.pendente;
              const StatusIcon = statusConf.icon;
              return (
                <div key={integ.id} className="card-premium p-5 flex flex-col gap-4">
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                        <TipoIcon size={18} className="text-primary" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-foreground truncate">{integ.nome}</p>
                        <p className="text-[11px] text-muted-foreground">{integ.provedor} · {TIPO_LABELS[integ.tipo]}</p>
                      </div>
                    </div>
                    <span className={cn("inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0", statusConf.className)}>
                      <StatusIcon size={10} />
                      {statusConf.label}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-xs text-muted-foreground border-t border-border pt-3">
                    <span>Última sincronização</span>
                    <span className="font-medium text-foreground">
                      {integ.ultimaSincronizacao ? new Date(integ.ultimaSincronizacao).toLocaleString("pt-BR") : "Nunca"}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>Sincronização automática</span>
                    <Switch
                      checked={integ.sincronizacaoAutomatica}
                      onCheckedChange={(checked) =>
                        toggleMutation.mutate({ id: integ.id, status: checked ? "conectado" : "desconectado" })
                      }
                    />
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <Button
                      variant="outline"
                      size="sm"
                      className="flex-1 gap-1.5"
                      onClick={() => testarMutation.mutate({ id: integ.id })}
                      disabled={testarMutation.isPending}
                    >
                      <RefreshCw size={13} className={testarMutation.isPending ? "animate-spin" : ""} />
                      Testar Conexão
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-destructive hover:text-destructive hover:bg-destructive/10"
                      onClick={() => {
                        if (confirm(`Remover a integração "${integ.nome}"?`)) removeMutation.mutate({ id: integ.id });
                      }}
                    >
                      <Trash2 size={14} />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Logs */}
        <div className="card-premium overflow-hidden">
          <div className="flex items-center gap-2 p-4 border-b border-border">
            <History size={16} className="text-muted-foreground" />
            <h3 className="font-serif font-semibold text-sm text-foreground">Registo de Sincronizações</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/50">
                  <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Evento</th>
                  <th className="text-center px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Status</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider hidden sm:table-cell">Mensagem</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider hidden md:table-cell">Data</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {!logs?.length ? (
                  <tr>
                    <td colSpan={4} className="text-center py-10 text-muted-foreground text-sm">
                      Nenhum registo de sincronização ainda.
                    </td>
                  </tr>
                ) : (
                  logs.map((log) => (
                    <tr key={log.id} className="hover:bg-muted/30 transition-colors">
                      <td className="px-4 py-3 text-xs font-medium text-foreground">{log.evento}</td>
                      <td className="px-4 py-3 text-center">
                        <span className={cn(
                          "inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold",
                          log.status === "sucesso" ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400" :
                          log.status === "erro" ? "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400" :
                          "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400"
                        )}>
                          {log.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground hidden sm:table-cell">{log.mensagem ?? "—"}</td>
                      <td className="px-4 py-3 text-xs text-muted-foreground hidden md:table-cell">
                        {new Date(log.createdAt).toLocaleString("pt-BR")}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Settings2 size={16} /> Nova Integração
            </DialogTitle>
            <DialogDescription>
              Conecte a Torres Concept a marketplaces, ERPs, transportadoras ou webhooks externos.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>Nome *</Label>
                <Input placeholder="Shopee - Loja Principal" value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Tipo</Label>
                <Select value={form.tipo} onValueChange={(v) => setForm({ ...form, tipo: v as IntegracaoForm["tipo"] })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(TIPO_LABELS).map(([v, l]) => (
                      <SelectItem key={v} value={v}>{l}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Provedor *</Label>
              <Input placeholder="Shopee, TikTok Shop, Bling, Correios..." value={form.provedor} onChange={(e) => setForm({ ...form, provedor: e.target.value })} />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>Chave de API</Label>
                <Input type="password" placeholder="••••••••••" value={form.chaveApi} onChange={(e) => setForm({ ...form, chaveApi: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Chave Secreta</Label>
                <Input type="password" placeholder="••••••••••" value={form.chaveSecreta} onChange={(e) => setForm({ ...form, chaveSecreta: e.target.value })} />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>Shop ID / Loja</Label>
                <Input placeholder="Opcional" value={form.shopId} onChange={(e) => setForm({ ...form, shopId: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Webhook URL</Label>
                <Input placeholder="https://..." value={form.webhookUrl} onChange={(e) => setForm({ ...form, webhookUrl: e.target.value })} />
              </div>
            </div>

            <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2.5">
              <div>
                <p className="text-sm font-medium text-foreground">Sincronização automática</p>
                <p className="text-xs text-muted-foreground">Sincroniza pedidos e estoque periodicamente</p>
              </div>
              <Switch checked={form.sincronizacaoAutomatica} onCheckedChange={(v) => setForm({ ...form, sincronizacaoAutomatica: v })} />
            </div>

            <div className="space-y-1.5">
              <Label>Observações</Label>
              <Input placeholder="Opcional" value={form.observacoes} onChange={(e) => setForm({ ...form, observacoes: e.target.value })} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setModalOpen(false)}>Cancelar</Button>
            <Button onClick={handleSubmit} disabled={createMutation.isPending}>
              Salvar Integração
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </TorresLayout>
  );
}
