import TorresLayout from "@/components/TorresLayout";
import { Paginacao, usePaginacao } from "../components/Paginacao";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import {
  Building2,
  Mail,
  MessageCircle,
  Phone,
  Plus,
  Search,
  X,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

export default function Fornecedores() {
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    nome: "",
    cnpjCpf: "",
    contato: "",
    whatsapp: "",
    email: "",
    prazoMedioDias: 7,
    condicoesPagamento: "",
    observacoes: "",
  });

  const { data: fornecedores, refetch } = trpc.fornecedores.list.useQuery();
  const createMutation = trpc.fornecedores.create.useMutation({
    onSuccess: () => {
      refetch();
      setShowForm(false);
      setForm({ nome: "", cnpjCpf: "", contato: "", whatsapp: "", email: "", prazoMedioDias: 7, condicoesPagamento: "", observacoes: "" });
      toast.success("Fornecedor cadastrado!");
    },
    onError: (err) => toast.error("Erro: " + err.message),
  });

  const filtered = fornecedores?.filter((f) => {
    if (!search) return true;
    const s = search.toLowerCase();
    return f.nome.toLowerCase().includes(s) || (f.cnpjCpf ?? "").includes(s) || (f.contato ?? "").toLowerCase().includes(s);
  }) ?? [];
  const pag = usePaginacao(filtered, { resetKey: search });

  return (
    <TorresLayout filtroLoja="compartilhado" title="Fornecedores" subtitle="Gestão de fornecedores e contactos">
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input type="text" placeholder="Buscar fornecedor..." value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-2.5 text-sm border border-border rounded-xl bg-background focus:outline-none focus:ring-2 focus:ring-ring" />
          </div>
          <button onClick={() => setShowForm(!showForm)}
            className="flex items-center gap-2 px-4 py-2.5 bg-primary text-primary-foreground rounded-xl text-sm font-semibold hover:opacity-90 transition-all shadow-md shadow-primary/20 shrink-0">
            {showForm ? <X size={16} /> : <Plus size={16} />}
            {showForm ? "Cancelar" : "Novo Fornecedor"}
          </button>
        </div>

        {showForm && (
          <div className="card-premium p-6">
            <h3 className="font-serif font-semibold text-foreground mb-4">Cadastrar Fornecedor</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {[
                { key: "nome", label: "Nome *", placeholder: "Nome do fornecedor" },
                { key: "cnpjCpf", label: "CNPJ / CPF", placeholder: "00.000.000/0001-00" },
                { key: "contato", label: "Contacto", placeholder: "Nome do responsável" },
                { key: "whatsapp", label: "WhatsApp", placeholder: "(11) 99999-9999" },
                { key: "email", label: "E-mail", placeholder: "contato@fornecedor.com" },
                { key: "condicoesPagamento", label: "Condições de Pagamento", placeholder: "30/60 dias" },
              ].map((field) => (
                <div key={field.key}>
                  <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">{field.label}</label>
                  <input type="text" placeholder={field.placeholder}
                    value={(form as any)[field.key]}
                    onChange={(e) => setForm((p) => ({ ...p, [field.key]: e.target.value }))}
                    className="mt-1 w-full px-3 py-2 text-sm border border-border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring" />
                </div>
              ))}
              <div>
                <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Prazo Médio (dias)</label>
                <input type="number" min={1} value={form.prazoMedioDias}
                  onChange={(e) => setForm((p) => ({ ...p, prazoMedioDias: Number(e.target.value) }))}
                  className="mt-1 w-full px-3 py-2 text-sm border border-border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring" />
              </div>
            </div>
            <div className="mt-4">
              <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Observações</label>
              <textarea value={form.observacoes}
                onChange={(e) => setForm((p) => ({ ...p, observacoes: e.target.value }))}
                rows={2} placeholder="Notas sobre o fornecedor..."
                className="mt-1 w-full px-3 py-2 text-sm border border-border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring resize-none" />
            </div>
            <div className="flex gap-3 mt-4">
              <button onClick={() => createMutation.mutate(form)} disabled={!form.nome || createMutation.isPending}
                className="px-6 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-semibold hover:opacity-90 disabled:opacity-50 transition-all">
                {createMutation.isPending ? "Salvando..." : "Salvar"}
              </button>
              <button onClick={() => setShowForm(false)}
                className="px-4 py-2 border border-border rounded-lg text-sm text-muted-foreground hover:text-foreground hover:bg-muted transition-all">
                Cancelar
              </button>
            </div>
          </div>
        )}

        {filtered.length === 0 ? (
          <div className="card-premium p-12 text-center">
            <Building2 size={40} className="text-muted-foreground/30 mx-auto mb-3" />
            <p className="text-muted-foreground text-sm">
              {fornecedores?.length === 0 ? "Nenhum fornecedor cadastrado." : "Nenhum fornecedor encontrado."}
            </p>
          </div>
        ) : (<>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {pag.itensPagina.map((f) => (
              <div key={f.id} className="card-premium p-5 flex flex-col gap-3 hover:border-primary/30 transition-all">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                    <Building2 size={18} className="text-primary" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-semibold text-sm text-foreground truncate">{f.nome}</p>
                    {f.cnpjCpf && <p className="text-xs font-mono text-muted-foreground">{f.cnpjCpf}</p>}
                  </div>
                </div>
                <div className="space-y-1.5">
                  {f.contato && (
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <Phone size={11} className="text-primary shrink-0" />
                      <span>{f.contato}</span>
                    </div>
                  )}
                  {f.whatsapp && (
                    <a href={`https://wa.me/${f.whatsapp.replace(/\D/g, "")}`} target="_blank" rel="noreferrer"
                      className="flex items-center gap-2 text-xs text-green-600 hover:underline">
                      <MessageCircle size={11} className="shrink-0" />
                      <span>{f.whatsapp}</span>
                    </a>
                  )}
                  {f.email && (
                    <a href={`mailto:${f.email}`}
                      className="flex items-center gap-2 text-xs text-blue-600 hover:underline">
                      <Mail size={11} className="shrink-0" />
                      <span className="truncate">{f.email}</span>
                    </a>
                  )}
                </div>
                {(f.prazoMedioDias || f.condicoesPagamento) && (
                  <div className="flex gap-2 flex-wrap">
                    {f.prazoMedioDias && (
                      <span className="text-[10px] px-2 py-0.5 bg-muted rounded-full text-muted-foreground">
                        Prazo: {f.prazoMedioDias}d
                      </span>
                    )}
                    {f.condicoesPagamento && (
                      <span className="text-[10px] px-2 py-0.5 bg-muted rounded-full text-muted-foreground">
                        {f.condicoesPagamento}
                      </span>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
    <Paginacao pagina={pag.pagina} totalPaginas={pag.totalPaginas} onPaginaChange={pag.setPagina} porPagina={pag.porPagina} onPorPaginaChange={pag.setPorPagina} inicio={pag.inicio} fim={pag.fim} total={pag.total} />
        </>)}
    </div>
    </TorresLayout>
  );
}
