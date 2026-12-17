import { useState } from "react";
import TorresLayout from "@/components/TorresLayout";
import { Paginacao, usePaginacao } from "../components/Paginacao";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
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
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "sonner";
import { Plus, Pencil, UserCheck, UserX } from "lucide-react";
import { useAuth } from "@/_core/hooks/useAuth";
import { useLocation } from "wouter";
import { MODULOS_CONFIGURAVEIS, DEFAULT_MODULOS_POR_PERFIL } from "@/lib/modulos";

const PERFIS = [
  { value: "admin", label: "Administrador" },
  { value: "auxiliar", label: "Auxiliar" },
  { value: "freelance", label: "Freelance" },
  { value: "domestica", label: "Doméstica" },
];

const TIPOS_SALARIO = [
  { value: "mensal", label: "Mensal" },
  { value: "semanal", label: "Semanal" },
  { value: "diario", label: "Diário" },
  { value: "hora", label: "Por Hora" },
];

type UserForm = {
  name: string;
  username: string;
  password: string;
  role: "user" | "admin";
  perfilAcesso: "admin" | "auxiliar" | "freelance" | "domestica";
  modulosAcesso: string[];
  salarioBase: string;
  tipoSalario: "mensal" | "semanal" | "diario" | "hora";
  diaVale: number;
  ativo: boolean;
};

const defaultForm: UserForm = {
  name: "",
  username: "",
  password: "",
  role: "user",
  perfilAcesso: "auxiliar",
  modulosAcesso: DEFAULT_MODULOS_POR_PERFIL.auxiliar,
  salarioBase: "",
  tipoSalario: "mensal",
  diaVale: 20,
  ativo: true,
};

export default function Usuarios() {
  const { user: me } = useAuth();
  const [, navigate] = useLocation();
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<UserForm>(defaultForm);

  const utils = trpc.useUtils();
  const { data: users, isLoading } = trpc.users.list.useQuery();

  const pag = usePaginacao(users ?? []);

  const createMutation = trpc.users.create.useMutation({
    onSuccess: () => {
      toast.success("Usuário criado com sucesso!");
      utils.users.list.invalidate();
      setModalOpen(false);
      setForm(defaultForm);
    },
    onError: (e) => toast.error(e.message),
  });

  const updateMutation = trpc.users.update.useMutation({
    onSuccess: () => {
      toast.success("Usuário atualizado!");
      utils.users.list.invalidate();
      setModalOpen(false);
      setEditingId(null);
    },
    onError: (e) => toast.error(e.message),
  });

  if (me?.role !== "admin") {
    return (
      <TorresLayout title="Acesso Negado">
        <div className="flex flex-col items-center justify-center h-64 gap-4">
          <UserX size={48} className="text-destructive" />
          <p className="text-muted-foreground">Esta área é restrita a administradores.</p>
          <Button onClick={() => navigate("/dashboard")}>Voltar ao Dashboard</Button>
        </div>
      </TorresLayout>
    );
  }

  const openCreate = () => {
    setEditingId(null);
    setForm(defaultForm);
    setModalOpen(true);
  };

  const openEdit = (u: NonNullable<typeof users>[0]) => {
    setEditingId(u.id);
    setForm({
      name: u.name ?? "",
      username: (u as any).username ?? "",
      password: "",
      role: u.role as "user" | "admin",
      perfilAcesso: (u.perfilAcesso ?? "auxiliar") as UserForm["perfilAcesso"],
      modulosAcesso: (u.modulosAcesso && u.modulosAcesso.length > 0)
        ? u.modulosAcesso
        : DEFAULT_MODULOS_POR_PERFIL[u.perfilAcesso ?? "auxiliar"],
      salarioBase: u.salarioBase ?? "",
      tipoSalario: (u.tipoSalario ?? "mensal") as UserForm["tipoSalario"],
      diaVale: u.diaVale ?? 20,
      ativo: u.ativo,
    });
    setModalOpen(true);
  };

  const handleSubmit = () => {
    if (!form.name.trim()) { toast.error("Nome obrigatório"); return; }
    if (!editingId && !form.username.trim()) { toast.error("Usuário obrigatório"); return; }
    if (!editingId && form.password.length < 6) { toast.error("Senha mínima de 6 caracteres"); return; }

    if (editingId) {
      const payload: Parameters<typeof updateMutation.mutate>[0] = {
        id: editingId,
        name: form.name,
        role: form.role,
        perfilAcesso: form.perfilAcesso,
        modulosAcesso: form.modulosAcesso,
        salarioBase: form.salarioBase || undefined,
        tipoSalario: form.tipoSalario,
        diaVale: form.diaVale,
        ativo: form.ativo,
      };
      if (form.password.length >= 6) payload.password = form.password;
      updateMutation.mutate(payload);
    } else {
      createMutation.mutate({
        name: form.name,
        username: form.username,
        password: form.password,
        role: form.role,
        perfilAcesso: form.perfilAcesso,
        modulosAcesso: form.modulosAcesso,
        salarioBase: form.salarioBase || undefined,
        tipoSalario: form.tipoSalario,
        diaVale: form.diaVale,
      });
    }
  };

  const perfilBadge = (p: string) => {
    const map: Record<string, string> = {
      admin: "bg-amber-500/20 text-amber-400 border-amber-500/30",
      auxiliar: "bg-blue-500/20 text-blue-400 border-blue-500/30",
      freelance: "bg-purple-500/20 text-purple-400 border-purple-500/30",
      domestica: "bg-pink-500/20 text-pink-400 border-pink-500/30",
    };
    return map[p] ?? "bg-muted text-muted-foreground";
  };

  return (
    <TorresLayout filtroLoja="compartilhado" title="Gestão de Usuários" subtitle="Administre os acessos e perfis da equipa">
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-muted-foreground">{users?.length ?? 0} utilizadores registados</p>
          </div>
          <Button onClick={openCreate} className="gap-2">
            <Plus size={16} />
            Novo Utilizador
          </Button>
        </div>

        {/* Users Table */}
        <div className="rounded-xl border border-border overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/40">
                <th className="text-left px-4 py-3 font-medium text-muted-foreground">Nome</th>
                <th className="text-left px-4 py-3 font-medium text-muted-foreground">Usuário</th>
                <th className="text-left px-4 py-3 font-medium text-muted-foreground">Perfil</th>
                <th className="text-left px-4 py-3 font-medium text-muted-foreground">Salário</th>
                <th className="text-left px-4 py-3 font-medium text-muted-foreground">Vale Dia</th>
                <th className="text-left px-4 py-3 font-medium text-muted-foreground">Status</th>
                <th className="text-right px-4 py-3 font-medium text-muted-foreground">Ações</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="text-center py-12 text-muted-foreground">
                    <div className="flex flex-col items-center gap-2">
                      <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                      <span className="text-xs">Carregando...</span>
                    </div>
                  </td>
                </tr>
              ) : !users?.length ? (
                <tr>
                  <td colSpan={7} className="text-center py-12 text-muted-foreground">
                    <UserCheck size={32} className="mx-auto mb-2 opacity-30" />
                    <p className="text-sm">Nenhum utilizador encontrado</p>
                  </td>
                </tr>
              ) : (
                pag.itensPagina.map((u) => (
                  <tr key={u.id} className="border-b border-border/50 hover:bg-muted/20 transition-colors">
                    <td className="px-4 py-3 font-medium">{u.name ?? "—"}</td>
                    <td className="px-4 py-3 text-muted-foreground font-mono text-xs">{(u as any).username ?? "—"}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${perfilBadge(u.perfilAcesso ?? "auxiliar")}`}>
                        {PERFIS.find(p => p.value === u.perfilAcesso)?.label ?? u.perfilAcesso}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {u.salarioBase ? `R$ ${Number(u.salarioBase).toFixed(2)}` : "—"}
                      {u.tipoSalario && u.salarioBase ? ` / ${u.tipoSalario}` : ""}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">Dia {u.diaVale ?? 20}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${u.ativo ? "bg-green-500/15 text-green-400" : "bg-red-500/15 text-red-400"}`}>
                        {u.ativo ? "Ativo" : "Inativo"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button variant="ghost" size="sm" onClick={() => openEdit(u)} className="gap-1.5 h-7">
                        <Pencil size={13} />
                        Editar
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    <Paginacao pagina={pag.pagina} totalPaginas={pag.totalPaginas} onPaginaChange={pag.setPagina} porPagina={pag.porPagina} onPorPaginaChange={pag.setPorPagina} inicio={pag.inicio} fim={pag.fim} total={pag.total} />

      {/* Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingId ? "Editar Utilizador" : "Novo Utilizador"}</DialogTitle>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>Nome Completo *</Label>
                <Input
                  placeholder="João Silva"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Usuário {!editingId && "*"}</Label>
                <Input
                  placeholder="joao.silva"
                  value={form.username}
                  onChange={(e) => setForm({ ...form, username: e.target.value.toLowerCase() })}
                  disabled={!!editingId}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>{editingId ? "Nova Senha (deixe em branco para manter)" : "Senha *"}</Label>
              <Input
                type="password"
                placeholder="••••••••"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>Perfil de Acesso</Label>
                <Select
                  value={form.perfilAcesso}
                  onValueChange={(v) =>
                    setForm({
                      ...form,
                      perfilAcesso: v as UserForm["perfilAcesso"],
                      modulosAcesso: DEFAULT_MODULOS_POR_PERFIL[v] ?? [],
                    })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PERFIS.map(p => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Nível de Acesso</Label>
                <Select value={form.role} onValueChange={(v) => setForm({ ...form, role: v as "user" | "admin" })}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="user">Utilizador</SelectItem>
                    <SelectItem value="admin">Administrador</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <Label>Salário Base</Label>
                <Input
                  type="number"
                  placeholder="0.00"
                  value={form.salarioBase}
                  onChange={(e) => setForm({ ...form, salarioBase: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Tipo de Salário</Label>
                <Select value={form.tipoSalario} onValueChange={(v) => setForm({ ...form, tipoSalario: v as UserForm["tipoSalario"] })}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TIPOS_SALARIO.map(t => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Dia do Vale</Label>
                <Input
                  type="number"
                  min={1}
                  max={31}
                  value={form.diaVale}
                  onChange={(e) => setForm({ ...form, diaVale: Number(e.target.value) })}
                />
              </div>
            </div>

            {form.role !== "admin" && (
              <div className="space-y-1.5">
                <Label>Módulos Liberados</Label>
                <p className="text-xs text-muted-foreground -mt-1">
                  Define o que aparece no menu deste colaborador. Financeiro, Integrações e Usuários continuam restritos a administradores, independente desta seleção.
                </p>
                <div className="grid grid-cols-2 gap-2 rounded-lg border border-border p-3">
                  {MODULOS_CONFIGURAVEIS.map((m) => (
                    <label key={m.key} className="flex items-center gap-2 text-sm cursor-pointer">
                      <Checkbox
                        checked={form.modulosAcesso.includes(m.key)}
                        onCheckedChange={(checked) =>
                          setForm((prev) => ({
                            ...prev,
                            modulosAcesso: checked
                              ? [...prev.modulosAcesso, m.key]
                              : prev.modulosAcesso.filter((k) => k !== m.key),
                          }))
                        }
                      />
                      {m.label}
                    </label>
                  ))}
                </div>
              </div>
            )}

            {editingId && (
              <div className="flex items-center justify-between rounded-lg border border-border p-3">
                <div>
                  <p className="text-sm font-medium">Conta Ativa</p>
                  <p className="text-xs text-muted-foreground">Desativar impede o login</p>
                </div>
                <Switch
                  checked={form.ativo}
                  onCheckedChange={(v) => setForm({ ...form, ativo: v })}
                />
              </div>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setModalOpen(false)}>Cancelar</Button>
            <Button
              onClick={handleSubmit}
              disabled={createMutation.isPending || updateMutation.isPending}
            >
              {editingId ? "Guardar Alterações" : "Criar Utilizador"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </TorresLayout>
  );
}
