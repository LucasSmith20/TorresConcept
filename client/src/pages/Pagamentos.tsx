import { useState } from "react";
import TorresLayout from "@/components/TorresLayout";
import { Paginacao, usePaginacao } from "../components/Paginacao";
import { trpc } from "@/lib/trpc";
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
import { Plus, DollarSign, CheckCircle2, Clock, XCircle } from "lucide-react";
import { useAuth } from "@/_core/hooks/useAuth";
import { useLocation } from "wouter";

const TIPO_LABELS: Record<string, string> = {
  vale: "Vale",
  salario: "Salário",
  adiantamento: "Adiantamento",
  bonus: "Bônus",
};

const TIPO_COLORS: Record<string, string> = {
  vale: "bg-amber-500/15 text-amber-400",
  salario: "bg-green-500/15 text-green-400",
  adiantamento: "bg-blue-500/15 text-blue-400",
  bonus: "bg-purple-500/15 text-purple-400",
};

const STATUS_COLORS: Record<string, string> = {
  pendente: "bg-amber-500/15 text-amber-400",
  pago: "bg-green-500/15 text-green-400",
  cancelado: "bg-red-500/15 text-red-400",
};

type PagForm = {
  usuarioId: string;
  tipo: "vale" | "salario" | "adiantamento" | "bonus";
  periodo: string;
  horasTrabalhadas: string;
  valorBruto: string;
  descontos: string;
  dataPagamento: string;
  formaPagamento: string;
  observacoes: string;
};

const defaultForm: PagForm = {
  usuarioId: "",
  tipo: "vale",
  periodo: "",
  horasTrabalhadas: "",
  valorBruto: "",
  descontos: "0",
  dataPagamento: new Date().toISOString().slice(0, 10),
  formaPagamento: "PIX",
  observacoes: "",
};

export default function Pagamentos() {
  const { user: me } = useAuth();
  const [, navigate] = useLocation();
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<PagForm>(defaultForm);

  const utils = trpc.useUtils();
  const { data: pagamentos, isLoading } = trpc.pagamentos.list.useQuery();
  const pagLista = usePaginacao(pagamentos ?? []);

  const { data: users } = trpc.users.list.useQuery();

  const createMutation = trpc.pagamentos.create.useMutation({
    onSuccess: () => {
      toast.success("Pagamento registado!");
      utils.pagamentos.list.invalidate();
      setModalOpen(false);
      setForm(defaultForm);
    },
    onError: (e) => toast.error(e.message),
  });

  const updateStatusMutation = trpc.pagamentos.updateStatus.useMutation({
    onSuccess: () => { toast.success("Status atualizado!"); utils.pagamentos.list.invalidate(); },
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

  const totalLiquido = Math.max(0, (Number(form.valorBruto) || 0) - (Number(form.descontos) || 0));

  const handleSubmit = () => {
    if (!form.usuarioId) { toast.error("Selecione o funcionário"); return; }
    if (!form.valorBruto || Number(form.valorBruto) <= 0) { toast.error("Valor inválido"); return; }
    createMutation.mutate({
      usuarioId: Number(form.usuarioId),
      tipo: form.tipo,
      periodo: form.periodo || undefined,
      horasTrabalhadas: form.horasTrabalhadas || undefined,
      valorBruto: Number(form.valorBruto).toFixed(2),
      descontos: Number(form.descontos).toFixed(2),
      totalLiquido: totalLiquido.toFixed(2),
      dataPagamento: form.dataPagamento,
      formaPagamento: form.formaPagamento,
      observacoes: form.observacoes || undefined,
    });
  };

  // Summary stats
  const totalPago = pagamentos?.filter(p => p.status === "pago").reduce((s, p) => s + Number(p.totalLiquido), 0) ?? 0;
  const totalPendente = pagamentos?.filter(p => p.status === "pendente").reduce((s, p) => s + Number(p.totalLiquido), 0) ?? 0;

  return (
    <TorresLayout filtroLoja="compartilhado" title="Pagamentos" subtitle="Controle de salários, vales e adiantamentos">
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div />
          <Button onClick={() => { setForm(defaultForm); setModalOpen(true); }} className="gap-2">
            <Plus size={16} />
            Registar Pagamento
          </Button>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-xl border border-border bg-card p-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-green-500/10 flex items-center justify-center">
                <CheckCircle2 size={18} className="text-green-400" />
              </div>
              <div>
                <p className="text-xl font-bold">R$ {totalPago.toFixed(2)}</p>
                <p className="text-xs text-muted-foreground">Total pago</p>
              </div>
            </div>
          </div>
          <div className="rounded-xl border border-border bg-card p-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-amber-500/10 flex items-center justify-center">
                <Clock size={18} className="text-amber-400" />
              </div>
              <div>
                <p className="text-xl font-bold">R$ {totalPendente.toFixed(2)}</p>
                <p className="text-xs text-muted-foreground">Pendente</p>
              </div>
            </div>
          </div>
          <div className="rounded-xl border border-border bg-card p-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                <DollarSign size={18} className="text-primary" />
              </div>
              <div>
                <p className="text-xl font-bold">{pagamentos?.length ?? 0}</p>
                <p className="text-xs text-muted-foreground">Registros totais</p>
              </div>
            </div>
          </div>
        </div>

        {/* Table */}
        <div className="rounded-xl border border-border overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/40">
                <th className="text-left px-4 py-3 font-medium text-muted-foreground">Funcionário</th>
                <th className="text-left px-4 py-3 font-medium text-muted-foreground">Tipo</th>
                <th className="text-left px-4 py-3 font-medium text-muted-foreground">Período</th>
                <th className="text-left px-4 py-3 font-medium text-muted-foreground">Bruto</th>
                <th className="text-left px-4 py-3 font-medium text-muted-foreground">Descontos</th>
                <th className="text-left px-4 py-3 font-medium text-muted-foreground">Líquido</th>
                <th className="text-left px-4 py-3 font-medium text-muted-foreground">Data</th>
                <th className="text-left px-4 py-3 font-medium text-muted-foreground">Status</th>
                <th className="text-right px-4 py-3 font-medium text-muted-foreground">Ações</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan={9} className="text-center py-12">
                  <div className="flex flex-col items-center gap-2">
                    <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                  </div>
                </td></tr>
              ) : !pagamentos?.length ? (
                <tr><td colSpan={9} className="text-center py-12 text-muted-foreground">
                  <DollarSign size={32} className="mx-auto mb-2 opacity-30" />
                  <p className="text-sm">Nenhum pagamento registado</p>
                </td></tr>
              ) : (
                pagLista.itensPagina.map((p) => (
                  <tr key={p.id} className="border-b border-border/50 hover:bg-muted/20 transition-colors">
                    <td className="px-4 py-3 font-medium">{p.userName ?? `#${p.usuarioId}`}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${TIPO_COLORS[p.tipo] ?? "bg-muted text-muted-foreground"}`}>
                        {TIPO_LABELS[p.tipo] ?? p.tipo}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground text-xs">{p.periodo ?? "—"}</td>
                    <td className="px-4 py-3">R$ {Number(p.valorBruto).toFixed(2)}</td>
                    <td className="px-4 py-3 text-red-400">- R$ {Number(p.descontos).toFixed(2)}</td>
                    <td className="px-4 py-3 font-semibold text-green-400">R$ {Number(p.totalLiquido).toFixed(2)}</td>
                    <td className="px-4 py-3 text-muted-foreground text-xs">
                      {new Date(p.dataPagamento).toLocaleDateString("pt-BR")}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${STATUS_COLORS[p.status] ?? "bg-muted text-muted-foreground"}`}>
                        {p.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {p.status === "pendente" && (
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 text-green-400 hover:text-green-400 hover:bg-green-500/10"
                            onClick={() => updateStatusMutation.mutate({ id: p.id, status: "pago" })}
                          >
                            <CheckCircle2 size={13} className="mr-1" />
                            Pago
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 text-destructive hover:text-destructive hover:bg-destructive/10"
                            onClick={() => updateStatusMutation.mutate({ id: p.id, status: "cancelado" })}
                          >
                            <XCircle size={13} />
                          </Button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    <Paginacao pagina={pagLista.pagina} totalPaginas={pagLista.totalPaginas} onPaginaChange={pagLista.setPagina} porPagina={pagLista.porPagina} onPorPaginaChange={pagLista.setPorPagina} inicio={pagLista.inicio} fim={pagLista.fim} total={pagLista.total} />

      {/* Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Registar Pagamento</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>Funcionário *</Label>
                <Select value={form.usuarioId} onValueChange={(v) => setForm({ ...form, usuarioId: v })}>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecionar..." />
                  </SelectTrigger>
                  <SelectContent>
                    {users?.filter(u => u.ativo).map(u => (
                      <SelectItem key={u.id} value={String(u.id)}>{u.name ?? u.id}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Tipo</Label>
                <Select value={form.tipo} onValueChange={(v) => setForm({ ...form, tipo: v as PagForm["tipo"] })}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(TIPO_LABELS).map(([v, l]) => (
                      <SelectItem key={v} value={v}>{l}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>Período (ex: 01/05 a 07/05)</Label>
                <Input
                  placeholder="01/05 a 07/05/2025"
                  value={form.periodo}
                  onChange={(e) => setForm({ ...form, periodo: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Horas Trabalhadas</Label>
                <Input
                  placeholder="40h00"
                  value={form.horasTrabalhadas}
                  onChange={(e) => setForm({ ...form, horasTrabalhadas: e.target.value })}
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <Label>Valor Bruto (R$) *</Label>
                <Input
                  type="number"
                  min={0}
                  step={0.01}
                  placeholder="0.00"
                  value={form.valorBruto}
                  onChange={(e) => setForm({ ...form, valorBruto: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Descontos (R$)</Label>
                <Input
                  type="number"
                  min={0}
                  step={0.01}
                  placeholder="0.00"
                  value={form.descontos}
                  onChange={(e) => setForm({ ...form, descontos: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Total Líquido</Label>
                <div className="h-9 flex items-center px-3 rounded-md border border-border bg-muted/30 text-sm font-semibold text-green-400">
                  R$ {totalLiquido.toFixed(2)}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>Data de Pagamento</Label>
                <Input
                  type="date"
                  value={form.dataPagamento}
                  onChange={(e) => setForm({ ...form, dataPagamento: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Forma de Pagamento</Label>
                <Select value={form.formaPagamento} onValueChange={(v) => setForm({ ...form, formaPagamento: v })}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="PIX">PIX</SelectItem>
                    <SelectItem value="Dinheiro">Dinheiro</SelectItem>
                    <SelectItem value="Transferência">Transferência</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Observações</Label>
              <Input
                placeholder="Opcional"
                value={form.observacoes}
                onChange={(e) => setForm({ ...form, observacoes: e.target.value })}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setModalOpen(false)}>Cancelar</Button>
            <Button onClick={handleSubmit} disabled={createMutation.isPending}>
              Registar Pagamento
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </TorresLayout>
  );
}
