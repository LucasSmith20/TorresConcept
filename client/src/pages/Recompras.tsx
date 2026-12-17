import TorresLayout from "@/components/TorresLayout";
import { Paginacao, usePaginacao } from "../components/Paginacao";
import { trpc } from "@/lib/trpc";import { usePlataforma } from "@/lib/plataforma";
import { cn } from "@/lib/utils";
import {
  AlertTriangle,
  ChevronDown,
  Package,
  Plus,
  RefreshCw,
  ShoppingCart,
  TrendingUp,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

type StatusRecompra = "cotar" | "comprado" | "aguardando_entrega" | "recebido";

const STATUS_LABELS: Record<StatusRecompra, string> = {
  cotar: "Cotar",
  comprado: "Comprado",
  aguardando_entrega: "Aguardando Entrega",
  recebido: "Recebido",
};

const STATUS_COLORS: Record<StatusRecompra, string> = {
  cotar: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400",
  comprado: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400",
  aguardando_entrega: "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400",
  recebido: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400",
};

const STATUS_FLOW: StatusRecompra[] = ["cotar", "comprado", "aguardando_entrega", "recebido"];

export default function Recompras() {
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ produtoId: 0, fornecedorId: 0, quantidadeSugerida: 0, quantidadePedida: 0, custoUnitario: "", observacoes: "" });
  const [statusFilter, setStatusFilter] = useState<string>("");

  const { data: recompras, refetch } = trpc.recompras.list.useQuery();const [plataforma] = usePlataforma();const { data: anunciosRecompras } = trpc.produtos.anuncios.useQuery();const idsProdutosLojaRecompras = new Set<number>((plataforma === "todas" ? (anunciosRecompras || []) : (anunciosRecompras || []).filter((a: any) => a.plataforma === plataforma)).flatMap((a: any) => (a.variacoes || []).map((v: any) => v.produtoId).filter(Boolean)));
  const { data: abaixoMinimo } = trpc.recompras.abaixoMinimo.useQuery();
  const { data: fornecedores } = trpc.fornecedores.list.useQuery();
  const { data: produtos } = trpc.produtos.list.useQuery({});

  const createMutation = trpc.recompras.create.useMutation({
    onSuccess: () => { refetch(); setShowForm(false); toast.success("Recompra criada!"); },
    onError: (err) => toast.error("Erro: " + err.message),
  });
  const updateStatusMutation = trpc.recompras.updateStatus.useMutation({
    onSuccess: () => { refetch(); toast.success("Status atualizado!"); },
    onError: (err) => toast.error("Erro: " + err.message),
  });

  const filtered = recompras?.filter((r) => (plataforma === "todas" || idsProdutosLojaRecompras.has(r.produtoId)) && (!statusFilter || r.status === statusFilter)) ?? [];

  const pag = usePaginacao(filtered, { resetKey: `${statusFilter}|${plataforma}` });

  const getNextStatus = (current: StatusRecompra): StatusRecompra | null => {
    const idx = STATUS_FLOW.indexOf(current);
    return idx < STATUS_FLOW.length - 1 ? STATUS_FLOW[idx + 1] : null;
  };

  return (
    <TorresLayout title="Recompras" subtitle="Gestão de compras e reposição de estoque · estoque físico compartilhado entre lojas">
      <div className="space-y-5">
        {/* Summary */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {STATUS_FLOW.map((s) => (
            <button
              key={s}
              onClick={() => setStatusFilter(statusFilter === s ? "" : s)}
              className={cn(
                "card-premium p-4 text-left transition-all hover:border-primary/30",
                statusFilter === s && "border-primary bg-primary/5"
              )}
            >
              <p className="text-2xl font-serif font-bold text-foreground">
                {recompras?.filter((r) => r.status === s).length ?? 0}
              </p>
              <p className="text-xs text-muted-foreground mt-1">{STATUS_LABELS[s]}</p>
            </button>
          ))}
        </div>

        {/* Sugestões Automáticas */}
        {abaixoMinimo && abaixoMinimo.length > 0 && (
          <div className="card-premium p-4">
            <div className="flex items-center gap-2 mb-3">
              <AlertTriangle size={16} className="text-amber-500" />
              <h3 className="font-serif font-semibold text-sm text-foreground">Sugestões Automáticas</h3>
              <span className="text-xs text-muted-foreground">({abaixoMinimo.length} produto(s) abaixo do mínimo)</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {abaixoMinimo.slice(0, 6).map((item: any) => (
                <div key={item.id} className="flex items-center justify-between p-3 rounded-xl bg-amber-50 dark:bg-amber-900/10 border border-amber-200 dark:border-amber-800">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-foreground truncate">{item.produto?.nome ?? "Produto"}</p>
                    <p className="text-[10px] text-muted-foreground">
                      Atual: <span className="text-red-600 font-bold">{item.quantidadeDisponivel}</span> · Mín: {item.quantidadeMinima}
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      setForm((p) => ({ ...p, produtoId: item.produtoId, quantidadeSugerida: Math.max(item.quantidadeMinima * 2, 10) }));
                      setShowForm(true);
                    }}
                    className="ml-2 text-xs px-2 py-1 bg-amber-500 text-white rounded-lg hover:bg-amber-600 transition-colors shrink-0"
                  >
                    <Plus size={12} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Actions */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="appearance-none pl-4 pr-10 py-2.5 text-sm border border-border rounded-xl bg-background focus:outline-none focus:ring-2 focus:ring-ring cursor-pointer"
            >
              <option value="">Todos os status</option>
              {STATUS_FLOW.map((s) => (
                <option key={s} value={s}>{STATUS_LABELS[s]}</option>
              ))}
            </select>
            <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
          </div>
          <button
            onClick={() => setShowForm(!showForm)}
            className="flex items-center gap-2 px-4 py-2.5 bg-primary text-primary-foreground rounded-xl text-sm font-semibold hover:opacity-90 transition-all shadow-md shadow-primary/20"
          >
            <Plus size={16} /> Nova Recompra
          </button>
        </div>

        {/* Form */}
        {showForm && (
          <div className="card-premium p-6">
            <h3 className="font-serif font-semibold text-foreground mb-4">Nova Recompra</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Produto *</label>
                <div className="relative mt-1">
                  <select
                    value={form.produtoId}
                    onChange={(e) => setForm((p) => ({ ...p, produtoId: Number(e.target.value) }))}
                    className="appearance-none w-full pl-3 pr-8 py-2 text-sm border border-border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
                  >
                    <option value={0}>Selecionar produto</option>
                    {produtos?.map((p) => <option key={p.id} value={p.id}>{p.nome} ({p.codigoInterno})</option>)}
                  </select>
                  <ChevronDown size={12} className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                </div>
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Fornecedor</label>
                <div className="relative mt-1">
                  <select
                    value={form.fornecedorId}
                    onChange={(e) => setForm((p) => ({ ...p, fornecedorId: Number(e.target.value) }))}
                    className="appearance-none w-full pl-3 pr-8 py-2 text-sm border border-border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
                  >
                    <option value={0}>Selecionar fornecedor</option>
                    {fornecedores?.map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}
                  </select>
                  <ChevronDown size={12} className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                </div>
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Qtd Sugerida</label>
                <input type="number" min={1} value={form.quantidadeSugerida}
                  onChange={(e) => setForm((p) => ({ ...p, quantidadeSugerida: Number(e.target.value) }))}
                  className="mt-1 w-full px-3 py-2 text-sm border border-border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring" />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Qtd Pedida</label>
                <input type="number" min={1} value={form.quantidadePedida}
                  onChange={(e) => setForm((p) => ({ ...p, quantidadePedida: Number(e.target.value) }))}
                  className="mt-1 w-full px-3 py-2 text-sm border border-border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring" />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Custo Unitário (R$)</label>
                <input type="text" placeholder="0.00" value={form.custoUnitario}
                  onChange={(e) => setForm((p) => ({ ...p, custoUnitario: e.target.value }))}
                  className="mt-1 w-full px-3 py-2 text-sm border border-border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring" />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Observações</label>
                <input type="text" placeholder="Notas adicionais..." value={form.observacoes}
                  onChange={(e) => setForm((p) => ({ ...p, observacoes: e.target.value }))}
                  className="mt-1 w-full px-3 py-2 text-sm border border-border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring" />
              </div>
            </div>
            <div className="flex gap-3 mt-4">
              <button
                onClick={() => createMutation.mutate({ produtoId: form.produtoId, fornecedorId: form.fornecedorId || undefined, quantidadeSugerida: form.quantidadeSugerida, quantidadePedida: form.quantidadePedida || undefined, custoUnitario: form.custoUnitario || undefined, observacoes: form.observacoes || undefined })}
                disabled={!form.produtoId || createMutation.isPending}
                className="px-6 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-semibold hover:opacity-90 disabled:opacity-50 transition-all"
              >
                {createMutation.isPending ? "Salvando..." : "Criar Recompra"}
              </button>
              <button onClick={() => setShowForm(false)}
                className="px-4 py-2 border border-border rounded-lg text-sm text-muted-foreground hover:text-foreground hover:bg-muted transition-all">
                Cancelar
              </button>
            </div>
          </div>
        )}

        {/* Recompras Table */}
        <div className="card-premium overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/50">
                  <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Produto</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider hidden sm:table-cell">Fornecedor</th>
                  <th className="text-center px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Qtd</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Status</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider hidden md:table-cell">Data</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Avançar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="text-center py-12 text-muted-foreground text-sm">
                      Nenhuma recompra registrada
                    </td>
                  </tr>
                ) : (
                  pag.itensPagina.map((r) => {
                    const currentStatus = r.status as StatusRecompra;
                    const nextStatus = getNextStatus(currentStatus);
                    return (
                      <tr key={r.id} className="hover:bg-muted/30 transition-colors">
                        <td className="px-4 py-3">
                          <p className="text-xs font-medium text-foreground">{(r as any).produto?.nome ?? `Produto #${r.produtoId}`}</p>
                          <p className="text-[10px] font-mono text-muted-foreground">{(r as any).produto?.codigoInterno}</p>
                        </td>
                        <td className="px-4 py-3 hidden sm:table-cell">
                          <p className="text-xs text-muted-foreground">{(r as any).fornecedor?.nome ?? "—"}</p>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <p className="text-sm font-bold text-foreground">{r.quantidadePedida ?? r.quantidadeSugerida}</p>
                          {r.custoUnitario && (
                            <p className="text-[10px] text-muted-foreground">R$ {r.custoUnitario}</p>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span className={cn("inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold", STATUS_COLORS[currentStatus])}>
                            {STATUS_LABELS[currentStatus]}
                          </span>
                        </td>
                        <td className="px-4 py-3 hidden md:table-cell">
                          <p className="text-xs text-muted-foreground">{new Date(r.createdAt).toLocaleDateString("pt-BR")}</p>
                        </td>
                        <td className="px-4 py-3 text-right">
                          {nextStatus ? (
                            <button
                              onClick={() => updateStatusMutation.mutate({ id: r.id, status: nextStatus })}
                              disabled={updateStatusMutation.isPending}
                              className="text-xs px-3 py-1.5 bg-primary/10 text-primary rounded-lg hover:bg-primary hover:text-primary-foreground transition-all font-medium"
                            >
                              → {STATUS_LABELS[nextStatus]}
                            </button>
                          ) : (
                            <span className="text-xs text-green-600 font-medium">✓ Recebido</span>
                          )}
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
      </div>
    </TorresLayout>
  );
}
