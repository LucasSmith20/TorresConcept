import { useState, useMemo } from "react";
import TorresLayout from "@/components/TorresLayout";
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
import { Clock, Pencil, Trash2, Users, CheckCircle2, AlertCircle, Wallet, Check, X } from "lucide-react";
import { useAuth } from "@/_core/hooks/useAuth";
import { useLocation } from "wouter";

const TIPO_LABELS: Record<string, string> = {
  entrada: "Entrada",
  saida_almoco: "Saída Almoço",
  retorno_almoco: "Retorno Almoço",
  saida: "Saída",
};

const TIPO_COLORS: Record<string, string> = {
  entrada: "bg-green-500/15 text-green-400",
  saida_almoco: "bg-amber-500/15 text-amber-400",
  retorno_almoco: "bg-blue-500/15 text-blue-400",
  saida: "bg-red-500/15 text-red-400",
};

function formatDateTime(d: Date | string) {
  const dt = new Date(d);
  return dt.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

function formatDate(d: Date | string) {
  return new Date(d).toLocaleDateString("pt-BR");
}

const VALE_STATUS_LABELS: Record<string, string> = {
  pendente: "Pendente",
  aprovado: "Aprovado",
  rejeitado: "Rejeitado",
  pago: "Pago",
};

const VALE_STATUS_COLORS: Record<string, string> = {
  pendente: "bg-amber-500/15 text-amber-400",
  aprovado: "bg-green-500/15 text-green-400",
  rejeitado: "bg-red-500/15 text-red-400",
  pago: "bg-blue-500/15 text-blue-400",
};

function formatMoeda(v: string | number) {
  const n = typeof v === "string" ? parseFloat(v) : v;
  return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function calcHoras(registros: { tipo: string; dataHora: Date | string }[]) {
  const sorted = [...registros].sort((a, b) => new Date(a.dataHora).getTime() - new Date(b.dataHora).getTime());
  let total = 0;
  let entrada: Date | null = null;
  let saidaAlmoco: Date | null = null;

  for (const r of sorted) {
    const dt = new Date(r.dataHora);
    if (r.tipo === "entrada") entrada = dt;
    else if (r.tipo === "saida_almoco" && entrada) { total += dt.getTime() - entrada.getTime(); saidaAlmoco = dt; entrada = null; }
    else if (r.tipo === "retorno_almoco") { entrada = dt; saidaAlmoco = null; }
    else if (r.tipo === "saida" && entrada) { total += dt.getTime() - entrada.getTime(); entrada = null; }
  }
  if (entrada) total += Date.now() - entrada.getTime();

  const h = Math.floor(total / 3600000);
  const m = Math.floor((total % 3600000) / 60000);
  return `${h}h${m.toString().padStart(2, "0")}`;
}

export default function PontoAdmin() {
  const { user: me } = useAuth();
  const [, navigate] = useLocation();
  const [editModal, setEditModal] = useState(false);
  const [editData, setEditData] = useState<{ id: number; tipo: string; dataHora: string; observacao: string } | null>(null);
  const [filterUser, setFilterUser] = useState<string>("todos");
  const [filterDate, setFilterDate] = useState<string>("");

  const utils = trpc.useUtils();
  const { data: registros, isLoading } = trpc.pontoAdmin.todos.useQuery();
  const { data: users } = trpc.users.list.useQuery();

  const editarMutation = trpc.pontoAdmin.editar.useMutation({
    onSuccess: () => { toast.success("Registro atualizado!"); utils.pontoAdmin.todos.invalidate(); setEditModal(false); },
    onError: (e) => toast.error(e.message),
  });

  const deletarMutation = trpc.pontoAdmin.deletar.useMutation({
    onSuccess: () => { toast.success("Registro removido!"); utils.pontoAdmin.todos.invalidate(); },
    onError: (e) => toast.error(e.message),
  });

  const { data: vales, isLoading: valesLoading } = trpc.pontoAdmin.valesTodos.useQuery();

  const aprovarValeMutation = trpc.pontoAdmin.aprovarVale.useMutation({
    onSuccess: () => {
      toast.success("Vale aprovado e lançado na Folha de Pagamento!");
      utils.pontoAdmin.valesTodos.invalidate();
      utils.pagamentos.list.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });

  const rejeitarValeMutation = trpc.pontoAdmin.rejeitarVale.useMutation({
    onSuccess: () => { toast.success("Vale rejeitado."); utils.pontoAdmin.valesTodos.invalidate(); },
    onError: (e) => toast.error(e.message),
  });

  const valesPendentes = useMemo(() => (vales ?? []).filter((v) => v.status === "pendente"), [vales]);
  const valesHistorico = useMemo(() => (vales ?? []).filter((v) => v.status !== "pendente").slice(0, 10), [vales]);

  if (me?.role !== "admin") {
    return (
      <TorresLayout title="Acesso Negado">
        <div className="flex flex-col items-center justify-center h-64 gap-4">
          <AlertCircle size={48} className="text-destructive" />
          <p className="text-muted-foreground">Esta área é restrita a administradores.</p>
          <Button onClick={() => navigate("/dashboard")}>Voltar ao Dashboard</Button>
        </div>
      </TorresLayout>
    );
  }

  const filtered = useMemo(() => {
    if (!registros) return [];
    return registros.filter((r) => {
      if (filterUser !== "todos" && String(r.usuarioId) !== filterUser) return false;
      if (filterDate) {
        const d = new Date(r.dataHora).toISOString().slice(0, 10);
        if (d !== filterDate) return false;
      }
      return true;
    });
  }, [registros, filterUser, filterDate]);

  // Group by user+day for summary
  const summaryByUserDay = useMemo(() => {
    const map: Record<string, { userName: string; date: string; registros: typeof filtered }> = {};
    for (const r of filtered) {
      const date = new Date(r.dataHora).toISOString().slice(0, 10);
      const key = `${r.usuarioId}-${date}`;
      if (!map[key]) map[key] = { userName: r.userName ?? `User ${r.usuarioId}`, date, registros: [] };
      map[key].registros.push(r);
    }
    return Object.values(map).sort((a, b) => b.date.localeCompare(a.date));
  }, [filtered]);

  const openEdit = (r: typeof filtered[0]) => {
    const dt = new Date(r.dataHora);
    const local = new Date(dt.getTime() - dt.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    setEditData({ id: r.id, tipo: r.tipo, dataHora: local, observacao: r.observacao ?? "" });
    setEditModal(true);
  };

  const handleEdit = () => {
    if (!editData) return;
    editarMutation.mutate({
      id: editData.id,
      tipo: editData.tipo as any,
      dataHora: new Date(editData.dataHora).toISOString(),
      observacao: editData.observacao || undefined,
    });
  };

  return (
    <TorresLayout filtroLoja="compartilhado" title="Ponto — Painel Admin" subtitle="Gerencie os registros de ponto de toda a equipa">
      <div className="space-y-6">
        {/* Filters */}
        <div className="flex flex-wrap gap-3 items-end">
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Funcionário</Label>
            <Select value={filterUser} onValueChange={setFilterUser}>
              <SelectTrigger className="w-48">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos</SelectItem>
                {users?.map(u => (
                  <SelectItem key={u.id} value={String(u.id)}>{u.name ?? u.id}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Data</Label>
            <Input
              type="date"
              value={filterDate}
              onChange={(e) => setFilterDate(e.target.value)}
              className="w-44"
            />
          </div>
          {(filterUser !== "todos" || filterDate) && (
            <Button variant="ghost" size="sm" onClick={() => { setFilterUser("todos"); setFilterDate(""); }}>
              Limpar filtros
            </Button>
          )}
        </div>

        {/* Vales */}
        <div className="space-y-3">
          <h3 className="text-sm font-medium text-muted-foreground uppercase tracking-wider flex items-center gap-2">
            <Wallet size={14} /> Solicitações de Vale
            {valesPendentes.length > 0 && (
              <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-400">
                {valesPendentes.length} pendente{valesPendentes.length > 1 ? "s" : ""}
              </span>
            )}
          </h3>

          {valesLoading && (
            <div className="flex items-center justify-center py-8">
              <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
            </div>
          )}

          {!valesLoading && valesPendentes.length === 0 && (
            <div className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">
              Nenhuma solicitação de vale pendente no momento.
            </div>
          )}

          {valesPendentes.length > 0 && (
            <div className="rounded-xl border border-border bg-card divide-y divide-border/50 overflow-hidden">
              {valesPendentes.map((v) => (
                <div key={v.id} className="flex items-center justify-between px-4 py-3">
                  <div>
                    <p className="text-sm font-medium">{v.usuarioNome ?? `Utilizador ${v.usuarioId}`}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatMoeda(v.valor)} · {v.createdAt ? formatDate(v.createdAt) : ""}
                      {v.motivo && <span className="italic"> — "{v.motivo}"</span>}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 gap-1 text-red-400 hover:text-red-400 border-red-500/30 hover:bg-red-500/10"
                      disabled={rejeitarValeMutation.isPending || aprovarValeMutation.isPending}
                      onClick={() => {
                        if (confirm(`Rejeitar o vale de ${formatMoeda(v.valor)} de ${v.usuarioNome}?`)) {
                          rejeitarValeMutation.mutate({ id: v.id });
                        }
                      }}
                    >
                      <X size={12} /> Rejeitar
                    </Button>
                    <Button
                      size="sm"
                      className="h-7 gap-1"
                      disabled={aprovarValeMutation.isPending || rejeitarValeMutation.isPending}
                      onClick={() => {
                        if (confirm(`Aprovar o vale de ${formatMoeda(v.valor)} para ${v.usuarioNome}? Isso já lança o pagamento na Folha.`)) {
                          aprovarValeMutation.mutate({ id: v.id });
                        }
                      }}
                    >
                      <Check size={12} /> Aprovar
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {valesHistorico.length > 0 && (
            <div className="rounded-xl border border-border bg-card divide-y divide-border/50 overflow-hidden">
              {valesHistorico.map((v) => (
                <div key={v.id} className="flex items-center justify-between px-4 py-2.5">
                  <div className="flex items-center gap-3">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${VALE_STATUS_COLORS[v.status] ?? "bg-muted text-muted-foreground"}`}>
                      {VALE_STATUS_LABELS[v.status] ?? v.status}
                    </span>
                    <span className="text-sm">{v.usuarioNome ?? `Utilizador ${v.usuarioId}`}</span>
                    <span className="text-xs text-muted-foreground">{formatMoeda(v.valor)}</span>
                  </div>
                  <span className="text-xs text-muted-foreground">{v.createdAt ? formatDate(v.createdAt) : ""}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Summary cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-xl border border-border bg-card p-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                <Users size={18} className="text-primary" />
              </div>
              <div>
                <p className="text-2xl font-bold">{new Set(filtered.map(r => r.usuarioId)).size}</p>
                <p className="text-xs text-muted-foreground">Funcionários no período</p>
              </div>
            </div>
          </div>
          <div className="rounded-xl border border-border bg-card p-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-green-500/10 flex items-center justify-center">
                <Clock size={18} className="text-green-400" />
              </div>
              <div>
                <p className="text-2xl font-bold">{filtered.length}</p>
                <p className="text-xs text-muted-foreground">Registros no período</p>
              </div>
            </div>
          </div>
          <div className="rounded-xl border border-border bg-card p-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-amber-500/10 flex items-center justify-center">
                <CheckCircle2 size={18} className="text-amber-400" />
              </div>
              <div>
                <p className="text-2xl font-bold">{summaryByUserDay.length}</p>
                <p className="text-xs text-muted-foreground">Dias trabalhados</p>
              </div>
            </div>
          </div>
        </div>

        {/* Summary by day */}
        {summaryByUserDay.length > 0 && (
          <div className="space-y-3">
            <h3 className="text-sm font-medium text-muted-foreground uppercase tracking-wider">Resumo por Dia</h3>
            {summaryByUserDay.map((day) => (
              <div key={`${day.userName}-${day.date}`} className="rounded-xl border border-border bg-card overflow-hidden">
                <div className="flex items-center justify-between px-4 py-3 bg-muted/30 border-b border-border">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-primary/15 flex items-center justify-center">
                      <span className="text-xs font-bold text-primary">
                        {day.userName.split(" ").map(n => n[0]).join("").slice(0, 2).toUpperCase()}
                      </span>
                    </div>
                    <div>
                      <p className="text-sm font-medium">{day.userName}</p>
                      <p className="text-xs text-muted-foreground">{formatDate(day.date)}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold text-primary">{calcHoras(day.registros)}</p>
                    <p className="text-xs text-muted-foreground">trabalhadas</p>
                  </div>
                </div>
                <div className="divide-y divide-border/50">
                  {day.registros.map((r) => (
                    <div key={r.id} className="flex items-center justify-between px-4 py-2.5 hover:bg-muted/10 transition-colors">
                      <div className="flex items-center gap-3">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${TIPO_COLORS[r.tipo] ?? "bg-muted text-muted-foreground"}`}>
                          {TIPO_LABELS[r.tipo] ?? r.tipo}
                        </span>
                        <span className="text-sm text-muted-foreground">
                          {new Date(r.dataHora).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
                        </span>
                        {r.observacao && <span className="text-xs text-muted-foreground/60 italic">"{r.observacao}"</span>}
                        {r.editadoPorAdmin && (
                          <span className="text-[10px] bg-amber-500/10 text-amber-400 px-1.5 py-0.5 rounded">editado</span>
                        )}
                      </div>
                      <div className="flex items-center gap-1">
                        <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => openEdit(r)}>
                          <Pencil size={12} />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 w-7 p-0 text-destructive hover:text-destructive"
                          onClick={() => {
                            if (confirm("Remover este registro?")) deletarMutation.mutate({ id: r.id });
                          }}
                        >
                          <Trash2 size={12} />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {isLoading && (
          <div className="flex items-center justify-center py-16">
            <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          </div>
        )}

        {!isLoading && filtered.length === 0 && (
          <div className="text-center py-16 text-muted-foreground">
            <Clock size={40} className="mx-auto mb-3 opacity-30" />
            <p>Nenhum registro encontrado para os filtros selecionados</p>
          </div>
        )}
      </div>

      {/* Edit Modal */}
      <Dialog open={editModal} onOpenChange={setEditModal}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Editar Registro de Ponto</DialogTitle>
          </DialogHeader>
          {editData && (
            <div className="space-y-4 py-2">
              <div className="space-y-1.5">
                <Label>Tipo</Label>
                <Select value={editData.tipo} onValueChange={(v) => setEditData({ ...editData, tipo: v })}>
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
              <div className="space-y-1.5">
                <Label>Data e Hora</Label>
                <Input
                  type="datetime-local"
                  value={editData.dataHora}
                  onChange={(e) => setEditData({ ...editData, dataHora: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Observação</Label>
                <Input
                  placeholder="Opcional"
                  value={editData.observacao}
                  onChange={(e) => setEditData({ ...editData, observacao: e.target.value })}
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditModal(false)}>Cancelar</Button>
            <Button onClick={handleEdit} disabled={editarMutation.isPending}>Guardar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </TorresLayout>
  );
}
