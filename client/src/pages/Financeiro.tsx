import { useState } from "react";
import TorresLayout from "@/components/TorresLayout";
import { Paginacao, usePaginacao } from "../components/Paginacao";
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
  Plus,
  Wallet,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Trash2,
  ArrowDownCircle,
  ArrowUpCircle,
} from "lucide-react";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from "recharts";

type ContaPagarForm = {
  descricao: string;
  categoria: string;
  valor: string;
  dataVencimento: string;
  observacoes: string;
};

type ContaReceberForm = {
  descricao: string;
  categoria: string;
  clienteNome: string;
  valor: string;
  dataVencimento: string;
  observacoes: string;
};

const defaultPagarForm: ContaPagarForm = {
  descricao: "",
  categoria: "Fornecedores",
  valor: "",
  dataVencimento: new Date().toISOString().slice(0, 10),
  observacoes: "",
};

const defaultReceberForm: ContaReceberForm = {
  descricao: "",
  categoria: "Vendas",
  clienteNome: "",
  valor: "",
  dataVencimento: new Date().toISOString().slice(0, 10),
  observacoes: "",
};

const STATUS_COLORS: Record<string, string> = {
  pendente: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400",
  pago: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400",
  recebido: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400",
  atrasado: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400",
  cancelado: "bg-muted text-muted-foreground",
};

function fmt(v: number) {
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export default function Financeiro() {
  const { user: me } = useAuth();
  const [, navigate] = useLocation();
  const [tab, setTab] = useState<"visao" | "pagar" | "receber">("visao");
  const [modalPagarOpen, setModalPagarOpen] = useState(false);
  const [modalReceberOpen, setModalReceberOpen] = useState(false);
  const [pagarForm, setPagarForm] = useState<ContaPagarForm>(defaultPagarForm);
  const [receberForm, setReceberForm] = useState<ContaReceberForm>(defaultReceberForm);

  const utils = trpc.useUtils();
  const { data: resumo, isLoading: loadingResumo } = trpc.financeiro.resumo.useQuery();
  const { data: contasPagar, isLoading: loadingPagar } = trpc.financeiro.contasPagar.list.useQuery();
  const { data: contasReceber, isLoading: loadingReceber } = trpc.financeiro.contasReceber.list.useQuery();

  const pagPagar = usePaginacao(contasPagar ?? [], { resetKey: tab });
  const pagReceber = usePaginacao(contasReceber ?? [], { resetKey: tab });

  const invalidateAll = () => {
    utils.financeiro.resumo.invalidate();
    utils.financeiro.contasPagar.list.invalidate();
    utils.financeiro.contasReceber.list.invalidate();
  };

  const createPagarMutation = trpc.financeiro.contasPagar.create.useMutation({
    onSuccess: () => { toast.success("Conta a pagar registada!"); invalidateAll(); setModalPagarOpen(false); setPagarForm(defaultPagarForm); },
    onError: (e) => toast.error(e.message),
  });
  const marcarPagaMutation = trpc.financeiro.contasPagar.marcarPaga.useMutation({
    onSuccess: () => { toast.success("Conta marcada como paga!"); invalidateAll(); },
    onError: (e) => toast.error(e.message),
  });
  const removePagarMutation = trpc.financeiro.contasPagar.remove.useMutation({
    onSuccess: () => { invalidateAll(); },
    onError: (e) => toast.error(e.message),
  });

  const createReceberMutation = trpc.financeiro.contasReceber.create.useMutation({
    onSuccess: () => { toast.success("Conta a receber registada!"); invalidateAll(); setModalReceberOpen(false); setReceberForm(defaultReceberForm); },
    onError: (e) => toast.error(e.message),
  });
  const marcarRecebidaMutation = trpc.financeiro.contasReceber.marcarRecebida.useMutation({
    onSuccess: () => { toast.success("Conta marcada como recebida!"); invalidateAll(); },
    onError: (e) => toast.error(e.message),
  });
  const removeReceberMutation = trpc.financeiro.contasReceber.remove.useMutation({
    onSuccess: () => { invalidateAll(); },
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

  const handleSubmitPagar = () => {
    if (!pagarForm.descricao.trim() || !pagarForm.valor) { toast.error("Preencha descrição e valor"); return; }
    createPagarMutation.mutate({
      descricao: pagarForm.descricao,
      categoria: pagarForm.categoria,
      valor: Number(pagarForm.valor).toFixed(2),
      dataVencimento: pagarForm.dataVencimento,
      observacoes: pagarForm.observacoes || undefined,
    });
  };

  const handleSubmitReceber = () => {
    if (!receberForm.descricao.trim() || !receberForm.valor) { toast.error("Preencha descrição e valor"); return; }
    createReceberMutation.mutate({
      descricao: receberForm.descricao,
      categoria: receberForm.categoria,
      clienteNome: receberForm.clienteNome || undefined,
      valor: Number(receberForm.valor).toFixed(2),
      dataVencimento: receberForm.dataVencimento,
      observacoes: receberForm.observacoes || undefined,
    });
  };

  return (
    <TorresLayout filtroLoja="compartilhado" title="Financeiro" subtitle="Contas a pagar, a receber e fluxo de caixa · consolidado de todas as lojas">
      <div className="space-y-6">
        {/* Tabs */}
        <div className="flex gap-1 p-1 bg-muted rounded-xl w-fit">
          {[
            { key: "visao", label: "Visão Geral" },
            { key: "pagar", label: "Contas a Pagar" },
            { key: "receber", label: "Contas a Receber" },
          ].map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key as any)}
              className={cn(
                "px-4 py-2 rounded-lg text-sm font-medium transition-all",
                tab === t.key ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === "visao" && (
          <>
            {/* Summary Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="card-premium p-4 flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-green-50 dark:bg-green-900/20 flex items-center justify-center shrink-0">
                  <ArrowUpCircle size={18} className="text-green-500" />
                </div>
                <div>
                  <p className="text-lg font-serif font-bold text-foreground">{fmt(resumo?.totalReceber ?? 0)}</p>
                  <p className="text-xs text-muted-foreground">A Receber</p>
                </div>
              </div>
              <div className="card-premium p-4 flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-red-50 dark:bg-red-900/20 flex items-center justify-center shrink-0">
                  <ArrowDownCircle size={18} className="text-red-500" />
                </div>
                <div>
                  <p className="text-lg font-serif font-bold text-foreground">{fmt(resumo?.totalPagar ?? 0)}</p>
                  <p className="text-xs text-muted-foreground">A Pagar</p>
                </div>
              </div>
              <div className="card-premium p-4 flex items-center gap-3">
                <div className={cn("w-10 h-10 rounded-lg flex items-center justify-center shrink-0", (resumo?.saldoProjetado ?? 0) >= 0 ? "bg-primary/10" : "bg-red-50 dark:bg-red-900/20")}>
                  <Wallet size={18} className={(resumo?.saldoProjetado ?? 0) >= 0 ? "text-primary" : "text-red-500"} />
                </div>
                <div>
                  <p className="text-lg font-serif font-bold text-foreground">{fmt(resumo?.saldoProjetado ?? 0)}</p>
                  <p className="text-xs text-muted-foreground">Saldo Projetado</p>
                </div>
              </div>
              <div className="card-premium p-4 flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-orange-50 dark:bg-orange-900/20 flex items-center justify-center shrink-0">
                  <AlertTriangle size={18} className="text-orange-500" />
                </div>
                <div>
                  <p className="text-lg font-serif font-bold text-foreground">
                    {(resumo?.contasAtrasadasPagar ?? 0) + (resumo?.contasAtrasadasReceber ?? 0)}
                  </p>
                  <p className="text-xs text-muted-foreground">Contas Atrasadas</p>
                </div>
              </div>
            </div>

            {/* Cash Flow Chart */}
            <div className="card-premium p-6">
              <div className="mb-4">
                <h3 className="font-serif font-semibold text-foreground">Fluxo de Caixa</h3>
                <p className="text-xs text-muted-foreground mt-0.5">Entradas e saídas realizadas nos últimos 6 meses</p>
              </div>
              <ResponsiveContainer width="100%" height={260}>
                <AreaChart data={resumo?.fluxoMensal ?? []}>
                  <defs>
                    <linearGradient id="colorEntradas" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#22c55e" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#22c55e" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="colorSaidas" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#ef4444" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#ef4444" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.90 0.003 260)" vertical={false} />
                  <XAxis dataKey="mes" tick={{ fontSize: 11, fill: "oklch(0.50 0.008 260)" }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: "oklch(0.50 0.008 260)" }} axisLine={false} tickLine={false} />
                  <Tooltip
                    formatter={(v: number) => fmt(v)}
                    contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: "8px", fontSize: 12 }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Area type="monotone" dataKey="entradas" name="Entradas" stroke="#22c55e" fillOpacity={1} fill="url(#colorEntradas)" strokeWidth={2} />
                  <Area type="monotone" dataKey="saidas" name="Saídas" stroke="#ef4444" fillOpacity={1} fill="url(#colorSaidas)" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </>
        )}

        {tab === "pagar" && (
          <>
            <div className="flex items-center justify-between">
              <p className="text-sm text-muted-foreground">
                Total pago: <span className="font-semibold text-foreground">{fmt(resumo?.totalPago ?? 0)}</span>
              </p>
              <Button onClick={() => { setPagarForm(defaultPagarForm); setModalPagarOpen(true); }} className="gap-2">
                <Plus size={16} /> Nova Conta a Pagar
              </Button>
            </div>
            <div className="card-premium overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border bg-muted/50">
                      <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Descrição</th>
                      <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider hidden sm:table-cell">Categoria</th>
                      <th className="text-right px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Valor</th>
                      <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider hidden md:table-cell">Vencimento</th>
                      <th className="text-center px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Status</th>
                      <th className="text-right px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {loadingPagar ? (
                      <tr><td colSpan={6} className="text-center py-10"><div className="w-6 h-6 mx-auto border-2 border-primary border-t-transparent rounded-full animate-spin" /></td></tr>
                    ) : !contasPagar?.length ? (
                      <tr><td colSpan={6} className="text-center py-10 text-muted-foreground text-sm">Nenhuma conta a pagar registada</td></tr>
                    ) : (
                      pagPagar.itensPagina.map((c) => (
                        <tr key={c.id} className="hover:bg-muted/30 transition-colors">
                          <td className="px-4 py-3 text-xs font-medium text-foreground">{c.descricao}</td>
                          <td className="px-4 py-3 text-xs text-muted-foreground hidden sm:table-cell">{c.categoria}</td>
                          <td className="px-4 py-3 text-xs text-right font-semibold text-foreground">{fmt(Number(c.valor))}</td>
                          <td className="px-4 py-3 text-xs text-muted-foreground hidden md:table-cell">{new Date(c.dataVencimento).toLocaleDateString("pt-BR")}</td>
                          <td className="px-4 py-3 text-center">
                            <span className={cn("inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold", STATUS_COLORS[c.status])}>{c.status}</span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="flex items-center justify-end gap-1">
                              {(c.status === "pendente" || c.status === "atrasado") && (
                                <Button variant="ghost" size="sm" className="h-7 text-green-600 hover:text-green-600 hover:bg-green-500/10"
                                  onClick={() => marcarPagaMutation.mutate({ id: c.id })}>
                                  <CheckCircle2 size={13} className="mr-1" /> Pagar
                                </Button>
                              )}
                              <Button variant="ghost" size="sm" className="h-7 text-destructive hover:text-destructive hover:bg-destructive/10"
                                onClick={() => { if (confirm("Remover esta conta?")) removePagarMutation.mutate({ id: c.id }); }}>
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
    <Paginacao pagina={pagPagar.pagina} totalPaginas={pagPagar.totalPaginas} onPaginaChange={pagPagar.setPagina} porPagina={pagPagar.porPagina} onPorPaginaChange={pagPagar.setPorPagina} inicio={pagPagar.inicio} fim={pagPagar.fim} total={pagPagar.total} />
          </>
        )}

        {tab === "receber" && (
          <>
            <div className="flex items-center justify-between">
              <p className="text-sm text-muted-foreground">
                Total recebido: <span className="font-semibold text-foreground">{fmt(resumo?.totalRecebido ?? 0)}</span>
              </p>
              <Button onClick={() => { setReceberForm(defaultReceberForm); setModalReceberOpen(true); }} className="gap-2">
                <Plus size={16} /> Nova Conta a Receber
              </Button>
            </div>
            <div className="card-premium overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border bg-muted/50">
                      <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Descrição</th>
                      <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider hidden sm:table-cell">Cliente</th>
                      <th className="text-right px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Valor</th>
                      <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider hidden md:table-cell">Vencimento</th>
                      <th className="text-center px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Status</th>
                      <th className="text-right px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {loadingReceber ? (
                      <tr><td colSpan={6} className="text-center py-10"><div className="w-6 h-6 mx-auto border-2 border-primary border-t-transparent rounded-full animate-spin" /></td></tr>
                    ) : !contasReceber?.length ? (
                      <tr><td colSpan={6} className="text-center py-10 text-muted-foreground text-sm">Nenhuma conta a receber registada</td></tr>
                    ) : (
                      pagReceber.itensPagina.map((c) => (
                        <tr key={c.id} className="hover:bg-muted/30 transition-colors">
                          <td className="px-4 py-3 text-xs font-medium text-foreground">{c.descricao}</td>
                          <td className="px-4 py-3 text-xs text-muted-foreground hidden sm:table-cell">{c.clienteNome ?? "—"}</td>
                          <td className="px-4 py-3 text-xs text-right font-semibold text-foreground">{fmt(Number(c.valor))}</td>
                          <td className="px-4 py-3 text-xs text-muted-foreground hidden md:table-cell">{new Date(c.dataVencimento).toLocaleDateString("pt-BR")}</td>
                          <td className="px-4 py-3 text-center">
                            <span className={cn("inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold", STATUS_COLORS[c.status])}>{c.status}</span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="flex items-center justify-end gap-1">
                              {(c.status === "pendente" || c.status === "atrasado") && (
                                <Button variant="ghost" size="sm" className="h-7 text-green-600 hover:text-green-600 hover:bg-green-500/10"
                                  onClick={() => marcarRecebidaMutation.mutate({ id: c.id })}>
                                  <CheckCircle2 size={13} className="mr-1" /> Receber
                                </Button>
                              )}
                              <Button variant="ghost" size="sm" className="h-7 text-destructive hover:text-destructive hover:bg-destructive/10"
                                onClick={() => { if (confirm("Remover esta conta?")) removeReceberMutation.mutate({ id: c.id }); }}>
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
    <Paginacao pagina={pagReceber.pagina} totalPaginas={pagReceber.totalPaginas} onPaginaChange={pagReceber.setPagina} porPagina={pagReceber.porPagina} onPorPaginaChange={pagReceber.setPorPagina} inicio={pagReceber.inicio} fim={pagReceber.fim} total={pagReceber.total} />
          </>
        )}
      </div>

      {/* Modal: Nova Conta a Pagar */}
      <Dialog open={modalPagarOpen} onOpenChange={setModalPagarOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Nova Conta a Pagar</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label>Descrição *</Label>
              <Input placeholder="Ex: Compra de embalagens" value={pagarForm.descricao} onChange={(e) => setPagarForm({ ...pagarForm, descricao: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>Categoria</Label>
                <Select value={pagarForm.categoria} onValueChange={(v) => setPagarForm({ ...pagarForm, categoria: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Fornecedores">Fornecedores</SelectItem>
                    <SelectItem value="Folha de Pagamento">Folha de Pagamento</SelectItem>
                    <SelectItem value="Aluguel">Aluguel</SelectItem>
                    <SelectItem value="Impostos">Impostos</SelectItem>
                    <SelectItem value="Marketing">Marketing</SelectItem>
                    <SelectItem value="Logística">Logística</SelectItem>
                    <SelectItem value="Geral">Geral</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Valor (R$) *</Label>
                <Input type="number" min={0} step={0.01} placeholder="0.00" value={pagarForm.valor} onChange={(e) => setPagarForm({ ...pagarForm, valor: e.target.value })} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Data de Vencimento</Label>
              <Input type="date" value={pagarForm.dataVencimento} onChange={(e) => setPagarForm({ ...pagarForm, dataVencimento: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Observações</Label>
              <Input placeholder="Opcional" value={pagarForm.observacoes} onChange={(e) => setPagarForm({ ...pagarForm, observacoes: e.target.value })} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setModalPagarOpen(false)}>Cancelar</Button>
            <Button onClick={handleSubmitPagar} disabled={createPagarMutation.isPending}>Registar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal: Nova Conta a Receber */}
      <Dialog open={modalReceberOpen} onOpenChange={setModalReceberOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Nova Conta a Receber</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label>Descrição *</Label>
              <Input placeholder="Ex: Venda pedido #12345" value={receberForm.descricao} onChange={(e) => setReceberForm({ ...receberForm, descricao: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>Cliente</Label>
                <Input placeholder="Opcional" value={receberForm.clienteNome} onChange={(e) => setReceberForm({ ...receberForm, clienteNome: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Valor (R$) *</Label>
                <Input type="number" min={0} step={0.01} placeholder="0.00" value={receberForm.valor} onChange={(e) => setReceberForm({ ...receberForm, valor: e.target.value })} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Data de Vencimento</Label>
              <Input type="date" value={receberForm.dataVencimento} onChange={(e) => setReceberForm({ ...receberForm, dataVencimento: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Observações</Label>
              <Input placeholder="Opcional" value={receberForm.observacoes} onChange={(e) => setReceberForm({ ...receberForm, observacoes: e.target.value })} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setModalReceberOpen(false)}>Cancelar</Button>
            <Button onClick={handleSubmitReceber} disabled={createReceberMutation.isPending}>Registar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </TorresLayout>
  );
}
