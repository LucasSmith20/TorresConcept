import TorresLayout from "@/components/TorresLayout";
import { Paginacao, usePaginacao } from "../components/Paginacao";
import { trpc } from "@/lib/trpc";import { usePlataforma } from "@/lib/plataforma";
import { cn } from "@/lib/utils";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BarChart3,
  ChevronDown,
  History,
  Minus,
  Plus,
  Search,
  Wallet,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

type TipoAjuste = "entrada" | "saida" | "ajuste";

function fmtMoney(v: number) {
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export default function Estoque() {
  const [search, setSearch] = useState("");
  const [showAjuste, setShowAjuste] = useState<number | null>(null);
  const [ajusteForm, setAjusteForm] = useState({ quantidade: 1, tipo: "entrada" as TipoAjuste, motivo: "" });
  const [activeTab, setActiveTab] = useState<"estoque" | "movimentacoes">("estoque");

  const { data: estoque, refetch } = trpc.estoque.list.useQuery();const [plataforma] = usePlataforma();const { data: anunciosEstoque } = trpc.produtos.anuncios.useQuery();const idsProdutosLojaEstoque = new Set<number>((plataforma === "todas" ? (anunciosEstoque || []) : (anunciosEstoque || []).filter((a: any) => a.plataforma === plataforma)).flatMap((a: any) => (a.variacoes || []).map((v: any) => v.produtoId).filter(Boolean)));
  const { data: movimentacoes } = trpc.estoque.movimentacoes.useQuery({ limit: 50 });
  const pagMov = usePaginacao(movimentacoes ?? [], { resetKey: activeTab });

  const { data: valorizado } = trpc.estoque.valorizado.useQuery();
  const ajustarMutation = trpc.estoque.ajustar.useMutation({
    onSuccess: () => {
      refetch();
      setShowAjuste(null);
      setAjusteForm({ quantidade: 1, tipo: "entrada", motivo: "" });
      toast.success("Estoque ajustado com sucesso!");
    },
    onError: (err) => toast.error("Erro: " + err.message),
  });

  const filtered = estoque?.filter((e) => {if (plataforma !== "todas" && !idsProdutosLojaEstoque.has(e.produtoId ?? e.produto?.id)) return false;
    if (!search) return true;
    const s = search.toLowerCase();
    return (
      (e.produto?.nome ?? "").toLowerCase().includes(s) ||
      (e.produto?.codigoInterno ?? "").toLowerCase().includes(s)
    );
  }) ?? [];

  const pagEst = usePaginacao(filtered, { resetKey: `${search}|${plataforma}` });

  const criticos = filtered.filter((e) => e.quantidadeDisponivel <= e.quantidadeMinima);
  const normais = filtered.filter((e) => e.quantidadeDisponivel > e.quantidadeMinima);

  return (
    <TorresLayout title="Controlo de Estoque" subtitle="Entradas, saídas e ajustes de inventário · estoque físico compartilhado entre lojas">
      <div className="space-y-5">
        {/* Summary Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {[
            { label: "Total de Itens", value: estoque?.length ?? 0, icon: BarChart3, color: "text-blue-500", bg: "bg-blue-50 dark:bg-blue-900/20" },
            { label: "Valor em Estoque", value: fmtMoney(valorizado?.valorTotal ?? 0), icon: Wallet, color: "text-primary", bg: "bg-primary/10" },
            { label: "Estoque Crítico", value: estoque?.filter((e) => e.quantidadeDisponivel <= e.quantidadeMinima).length ?? 0, icon: AlertTriangle, color: "text-red-500", bg: "bg-red-50 dark:bg-red-900/20" },
            { label: "Entradas Hoje", value: movimentacoes?.filter((m) => m.tipo === "entrada" && new Date(m.createdAt).toDateString() === new Date().toDateString()).length ?? 0, icon: ArrowUp, color: "text-green-500", bg: "bg-green-50 dark:bg-green-900/20" },
            { label: "Saídas Hoje", value: movimentacoes?.filter((m) => m.tipo === "saida" && new Date(m.createdAt).toDateString() === new Date().toDateString()).length ?? 0, icon: ArrowDown, color: "text-amber-500", bg: "bg-amber-50 dark:bg-amber-900/20" },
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

        {/* Tabs */}
        <div className="flex gap-1 p-1 bg-muted rounded-xl w-fit">
          {[
            { key: "estoque", label: "Estoque Atual" },
            { key: "movimentacoes", label: "Movimentações" },
          ].map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key as any)}
              className={cn(
                "px-4 py-2 rounded-lg text-sm font-medium transition-all",
                activeTab === tab.key ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {activeTab === "estoque" && (
          <>
            {/* Search */}
            <div className="relative">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                placeholder="Buscar produto..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-4 py-2.5 text-sm border border-border rounded-xl bg-background focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>

            {/* Critical Alert */}
            {criticos.length > 0 && (
              <div className="flex items-center gap-3 p-3 rounded-xl bg-red-50 dark:bg-red-900/10 border border-red-200 dark:border-red-800">
                <AlertTriangle size={16} className="text-red-500 shrink-0" />
                <p className="text-sm text-red-700 dark:text-red-400">
                  <strong>{criticos.length} produto(s)</strong> abaixo do estoque mínimo. Considere criar recompras.
                </p>
              </div>
            )}

            {/* Estoque Table */}
            <div className="card-premium overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border bg-muted/50">
                      <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Produto</th>
                      <th className="text-center px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Disponível</th>
                      <th className="text-center px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider hidden sm:table-cell">Mínimo</th>
                      <th className="text-center px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider hidden md:table-cell">Reservado</th>
                      <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider hidden lg:table-cell">Localização</th>
                      <th className="text-right px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Ajustar</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {filtered.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="text-center py-12 text-muted-foreground text-sm">
                          Nenhum item no estoque. Cadastre produtos e registre entradas.
                        </td>
                      </tr>
                    ) : (
                      pagEst.itensPagina.map((item) => {
                        const isCritico = item.quantidadeDisponivel <= item.quantidadeMinima;
                        return (
                          <>
                            <tr key={item.id} className={cn("hover:bg-muted/30 transition-colors", isCritico && "bg-red-50/50 dark:bg-red-900/5")}>
                              <td className="px-4 py-3">
                                <div className="flex items-center gap-2">
                                  {isCritico && <AlertTriangle size={12} className="text-red-500 shrink-0" />}
                                  <div>
                                    <p className="font-medium text-xs text-foreground">{item.produto?.nome ?? "—"}</p>
                                    <p className="text-[10px] font-mono text-muted-foreground">{item.produto?.codigoInterno}</p>
                                  </div>
                                </div>
                              </td>
                              <td className="px-4 py-3 text-center">
                                <span className={cn("text-sm font-bold", isCritico ? "text-red-500" : "text-foreground")}>
                                  {item.quantidadeDisponivel}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-center hidden sm:table-cell">
                                <span className="text-xs text-muted-foreground">{item.quantidadeMinima}</span>
                              </td>
                              <td className="px-4 py-3 text-center hidden md:table-cell">
                                <span className="text-xs text-muted-foreground">{item.quantidadeComprometida}</span>
                              </td>
                              <td className="px-4 py-3 hidden lg:table-cell">
                                <span className="text-xs text-muted-foreground">{item.produto?.localizacaoEstoque ?? "—"}</span>
                              </td>
                              <td className="px-4 py-3 text-right">
                                <button
                                  onClick={() => setShowAjuste(showAjuste === item.id ? null : item.id)}
                                  className="text-xs px-3 py-1.5 border border-border rounded-lg hover:bg-muted transition-colors text-muted-foreground hover:text-foreground"
                                >
                                  Ajustar
                                </button>
                              </td>
                            </tr>
                            {showAjuste === item.id && (
                              <tr key={`ajuste-${item.id}`}>
                                <td colSpan={6} className="px-4 py-3 bg-muted/30">
                                  <div className="flex flex-wrap items-end gap-3">
                                    <div>
                                      <label className="text-xs text-muted-foreground">Tipo</label>
                                      <div className="relative mt-1">
                                        <select
                                          value={ajusteForm.tipo}
                                          onChange={(e) => setAjusteForm((p) => ({ ...p, tipo: e.target.value as TipoAjuste }))}
                                          className="appearance-none pl-3 pr-8 py-1.5 text-xs border border-border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
                                        >
                                          <option value="entrada">Entrada</option>
                                          <option value="saida">Saída</option>
                                          <option value="ajuste">Ajuste</option>
                                        </select>
                                        <ChevronDown size={12} className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                                      </div>
                                    </div>
                                    <div>
                                      <label className="text-xs text-muted-foreground">Quantidade</label>
                                      <div className="flex items-center gap-1 mt-1">
                                        <button onClick={() => setAjusteForm((p) => ({ ...p, quantidade: Math.max(1, p.quantidade - 1) }))}
                                          className="w-7 h-7 rounded-lg border border-border flex items-center justify-center hover:bg-muted transition-colors">
                                          <Minus size={12} />
                                        </button>
                                        <input type="number" min={1} value={ajusteForm.quantidade}
                                          onChange={(e) => setAjusteForm((p) => ({ ...p, quantidade: Number(e.target.value) }))}
                                          className="w-16 text-center text-sm border border-border rounded-lg py-1 bg-background focus:outline-none focus:ring-2 focus:ring-ring" />
                                        <button onClick={() => setAjusteForm((p) => ({ ...p, quantidade: p.quantidade + 1 }))}
                                          className="w-7 h-7 rounded-lg border border-border flex items-center justify-center hover:bg-muted transition-colors">
                                          <Plus size={12} />
                                        </button>
                                      </div>
                                    </div>
                                    <div className="flex-1 min-w-[150px]">
                                      <label className="text-xs text-muted-foreground">Motivo (opcional)</label>
                                      <input type="text" placeholder="Ex: Recebimento NF 123"
                                        value={ajusteForm.motivo}
                                        onChange={(e) => setAjusteForm((p) => ({ ...p, motivo: e.target.value }))}
                                        className="mt-1 w-full px-3 py-1.5 text-xs border border-border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring" />
                                    </div>
                                    <button
                                      onClick={() => ajustarMutation.mutate({ produtoId: item.produtoId!, quantidade: ajusteForm.quantidade, tipo: ajusteForm.tipo, motivo: ajusteForm.motivo || undefined })}
                                      disabled={ajustarMutation.isPending}
                                      className="px-4 py-1.5 bg-primary text-primary-foreground rounded-lg text-xs font-semibold hover:opacity-90 disabled:opacity-50 transition-all"
                                    >
                                      Confirmar
                                    </button>
                                    <button onClick={() => setShowAjuste(null)}
                                      className="px-3 py-1.5 border border-border rounded-lg text-xs text-muted-foreground hover:text-foreground hover:bg-muted transition-all">
                                      Cancelar
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
    <Paginacao pagina={pagEst.pagina} totalPaginas={pagEst.totalPaginas} onPaginaChange={pagEst.setPagina} porPagina={pagEst.porPagina} onPorPaginaChange={pagEst.setPorPagina} inicio={pagEst.inicio} fim={pagEst.fim} total={pagEst.total} />
          </>
        )}

        {activeTab === "movimentacoes" && (<>
          <div className="card-premium overflow-hidden">
            <div className="flex items-center gap-2 p-4 border-b border-border">
              <History size={16} className="text-muted-foreground" />
              <h3 className="font-serif font-semibold text-sm text-foreground">Histórico de Movimentações</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/50">
                    <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Produto</th>
                    <th className="text-center px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Tipo</th>
                    <th className="text-center px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Qtd</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider hidden sm:table-cell">Motivo</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider hidden md:table-cell">Data</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {!movimentacoes || movimentacoes.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="text-center py-12 text-muted-foreground text-sm">
                        Nenhuma movimentação registrada
                      </td>
                    </tr>
                  ) : (
                    pagMov.itensPagina.map((mov) => (
                      <tr key={mov.id} className="hover:bg-muted/30 transition-colors">
                        <td className="px-4 py-3">
                          <p className="text-xs font-medium text-foreground">{(mov as any).produto?.nome ?? `Produto #${(mov as any).produtoId}`}</p>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span className={cn(
                            "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold",
                            mov.tipo === "entrada" ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400" :
                            mov.tipo === "saida" ? "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400" :
                            "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400"
                          )}>
                            {mov.tipo === "entrada" ? <ArrowUp size={10} /> : mov.tipo === "saida" ? <ArrowDown size={10} /> : null}
                            {mov.tipo}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span className={cn("text-sm font-bold", mov.tipo === "entrada" ? "text-green-600" : mov.tipo === "saida" ? "text-red-600" : "text-blue-600")}>
                            {mov.tipo === "saida" ? "-" : "+"}{mov.quantidade}
                          </span>
                        </td>
                        <td className="px-4 py-3 hidden sm:table-cell">
                          <p className="text-xs text-muted-foreground">{mov.motivo ?? "—"}</p>
                        </td>
                        <td className="px-4 py-3 hidden md:table-cell">
                          <p className="text-xs text-muted-foreground">{new Date(mov.dataHora).toLocaleString("pt-BR")}</p>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
    <Paginacao pagina={pagMov.pagina} totalPaginas={pagMov.totalPaginas} onPaginaChange={pagMov.setPagina} porPagina={pagMov.porPagina} onPorPaginaChange={pagMov.setPorPagina} inicio={pagMov.inicio} fim={pagMov.fim} total={pagMov.total} />
      </>
        )}
      </div>
    </TorresLayout>
  );
}
