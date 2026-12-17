import TorresLayout from "@/components/TorresLayout";
import { Paginacao, usePaginacao } from "../components/Paginacao";
import { trpc } from "@/lib/trpc";import { usePlataforma } from "@/lib/plataforma";import { BadgePlataforma } from "@/components/BadgePlataforma";
import {
  Box,
  ChevronRight,
  Layers,
  ShoppingBag,
  DollarSign,
  Edit2,
  Eye,
  MapPin,
  Package,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";

const EMPTY_FORM = {
  codigoInterno: "",
  sku: "",
  nome: "",
  descricao: "",
  localizacaoEstoque: "",
  custoMedio: "",
  custoProduto: "",
  custoInsumos: "",
  custoOutros: "",
  precoVenda: "",
  embalagemRecomendada: "",
  observacoesOperacionais: "",
  isKit: false,
  isEmbalagem: false,
  isInsumo: false,
  estoqueMinimo: 0,
};

type FormState = typeof EMPTY_FORM;

function fmt(val: string | null | undefined) {
  if (!val || val === "0.00") return null;
  return parseFloat(val).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export default function Produtos() {
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);
  const [viewProduto, setViewProduto] = useState<any | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [uploadingId, setUploadingId] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [pendingUploadId, setPendingUploadId] = useState<number | null>(null);

  const [modo, setModo] = useState<"anuncios" | "skus">("anuncios");
  const [anuncioAberto, setAnuncioAberto] = useState<any | null>(null);

  const utils = trpc.useUtils();
  const [plataforma] = usePlataforma();const { data: produtos } = trpc.produtos.list.useQuery({});
  const { data: anuncios, isLoading: anunciosLoading } = trpc.produtos.anuncios.useQuery();const idsProdutosLoja = new Set<number>((plataforma === "todas" ? (anuncios || []) : (anuncios || []).filter((a: any) => a.plataforma === plataforma)).flatMap((a: any) => (a.variacoes || []).map((v: any) => v.produtoId).filter(Boolean)));

  const createMutation = trpc.produtos.create.useMutation({
    onSuccess: () => {
      utils.produtos.list.invalidate();
      setShowForm(false);
      setForm(EMPTY_FORM);
      toast.success("Produto cadastrado com sucesso!");
    },
    onError: (err) => toast.error("Erro: " + err.message),
  });

  const updateMutation = trpc.produtos.update.useMutation({
    onSuccess: () => {
      utils.produtos.list.invalidate();
      setShowForm(false);
      setEditId(null);
      setForm(EMPTY_FORM);
      toast.success("Produto atualizado com sucesso!");
    },
    onError: (err) => toast.error("Erro: " + err.message),
  });

  const deleteMutation = trpc.produtos.delete.useMutation({
    onSuccess: () => {
      utils.produtos.list.invalidate();
      toast.success("Produto removido.");
    },
    onError: (err) => toast.error("Erro: " + err.message),
  });

  const uploadMutation = trpc.produtos.uploadImagem.useMutation({
    onSuccess: (data) => {
      utils.produtos.list.invalidate();
      setUploadingId(null);
      setPendingUploadId(null);
      toast.success("Imagem atualizada!");
    },
    onError: (err) => {
      setUploadingId(null);
      toast.error("Erro ao enviar imagem: " + err.message);
    },
  });

  const filtered = (produtos ?? []).filter((p) => {if (plataforma !== "todas" && !idsProdutosLoja.has(p.id)) return false;
    if (!search) return true;
    const s = search.toLowerCase();
    return (
      p.nome.toLowerCase().includes(s) ||
      (p.codigoInterno ?? "").toLowerCase().includes(s) ||
      (p.sku ?? "").toLowerCase().includes(s)
    );
  });

  const pagSkus = usePaginacao(filtered, { resetKey: `${search}|${plataforma}|skus` });

  const anunciosFiltrados = (anuncios ?? []).filter((a: any) => {if (plataforma !== "todas" && a.plataforma !== plataforma) return false;
    if (!search) return true;
    const t = search.toLowerCase();
    return (
      a.nome.toLowerCase().includes(t) ||
      (a.skuPai ?? "").toLowerCase().includes(t) ||
      String(a.itemId).includes(t) ||
      a.variacoes.some(
        (v: any) =>
          (v.variacao.sku ?? "").toLowerCase().includes(t) || (v.variacao.nome ?? "").toLowerCase().includes(t)
      )
    );
  });

  const pagAnuncios = usePaginacao(anunciosFiltrados, { resetKey: `${search}|${plataforma}|anuncios` });

  // Abre o formulário de edição do produto físico ligado a uma variação
  const editarProdutoDaVariacao = (produtoId: number | null | undefined) => {
    const p = (produtos ?? []).find((x) => x.id === produtoId);
    if (!p) {
      toast.error("Produto físico desta variação não encontrado.");
      return;
    }
    setAnuncioAberto(null);
    handleEdit(p);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.codigoInterno || !form.nome) {
      toast.error("Código interno e nome são obrigatórios");
      return;
    }
    if (editId !== null) {
      updateMutation.mutate({ id: editId, ...form });
    } else {
      createMutation.mutate(form);
    }
  };

  const handleEdit = (p: any) => {
    setEditId(p.id);
    setForm({
      codigoInterno: p.codigoInterno ?? "",
      sku: p.sku ?? "",
      nome: p.nome ?? "",
      descricao: p.descricao ?? "",
      localizacaoEstoque: p.localizacaoEstoque ?? "",
      custoMedio: p.custoMedio ?? "",
      custoProduto: p.custoProduto ?? "",
      custoInsumos: p.custoInsumos ?? "",
      custoOutros: p.custoOutros ?? "",
      precoVenda: p.precoVenda ?? "",
      embalagemRecomendada: p.embalagemRecomendada ?? "",
      observacoesOperacionais: p.observacoesOperacionais ?? "",
      isKit: p.isKit ?? false,
      isEmbalagem: p.isEmbalagem ?? false,
      isInsumo: p.isInsumo ?? false,
      estoqueMinimo: 0,
    });
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleImageUpload = (produtoId: number) => {
    setPendingUploadId(produtoId);
    fileInputRef.current?.click();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || pendingUploadId === null) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Imagem muito grande. Máximo 5MB.");
      return;
    }
    setUploadingId(pendingUploadId);
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const base64 = dataUrl.split(",")[1];
      uploadMutation.mutate({
        produtoId: pendingUploadId!,
        fileBase64: base64,
        mimeType: file.type,
        fileName: file.name,
      });
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const isPending = createMutation.isPending || updateMutation.isPending;

  return (
    <TorresLayout title="Catálogo de Produtos" subtitle="Cadastro, imagens e precificação">
      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFileChange}
      />

      <div className="space-y-5">
        {/* Header Actions */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              placeholder={modo === "anuncios" ? "Buscar anúncio, SKU, variação ou ID da Shopee..." : "Buscar por nome, código interno ou SKU..."}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-2.5 text-sm border border-border rounded-xl bg-background focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
          <div className="flex rounded-xl border border-border bg-background p-1 shrink-0">
            {[
              { k: "anuncios", label: "Anúncios", icon: ShoppingBag },
              { k: "skus", label: "SKUs", icon: Layers },
            ].map((o) => (
              <button
                key={o.k}
                onClick={() => setModo(o.k as "anuncios" | "skus")}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  modo === o.k ? "bg-primary text-primary-foreground shadow" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <o.icon size={13} /> {o.label}
              </button>
            ))}
          </div>
          <button
            onClick={() => {
              if (showForm && editId !== null) {
                setShowForm(false);
                setEditId(null);
                setForm(EMPTY_FORM);
              } else {
                setShowForm(!showForm);
                setEditId(null);
                setForm(EMPTY_FORM);
              }
            }}
            className="flex items-center gap-2 px-4 py-2.5 bg-primary text-primary-foreground rounded-xl text-sm font-semibold hover:opacity-90 transition-all shadow-md shadow-primary/20 shrink-0"
          >
            {showForm ? <X size={16} /> : <Plus size={16} />}
            {showForm ? "Cancelar" : "Novo Produto"}
          </button>
        </div>

        {/* Form */}
        {showForm && (
          <div className="card-premium p-6">
            <h3 className="font-serif font-semibold text-foreground mb-4">
              {editId !== null ? "Editar Produto" : "Cadastrar Produto"}
            </h3>
            <form onSubmit={handleSubmit} className="space-y-5">
              {/* Identificação */}
              <div>
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-widest mb-3">Identificação</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {[
                    { key: "codigoInterno", label: "Código Interno *", placeholder: "TC-001" },
                    { key: "sku", label: "SKU do Anúncio", placeholder: "DLUST-MINOXI-120ML-3(2)" },
                    { key: "nome", label: "Nome Comercial *", placeholder: "Nome do produto" },
                    { key: "localizacaoEstoque", label: "Localização", placeholder: "Prateleira A1" },
                    { key: "embalagemRecomendada", label: "Embalagem", placeholder: "Caixa 20x15x10" },
                  ].map((field) => (
                    <div key={field.key}>
                      <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">{field.label}</label>
                      <input
                        type="text"
                        placeholder={field.placeholder}
                        value={(form as any)[field.key]}
                        onChange={(e) => setForm((prev) => ({ ...prev, [field.key]: e.target.value }))}
                        className="mt-1 w-full px-3 py-2 text-sm border border-border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Precificação */}
              <div>
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-widest mb-3 flex items-center gap-1.5">
                  <DollarSign size={12} className="text-primary" /> Precificação e Custos
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  {[
                    { key: "custoProduto", label: "Custo Produto (R$)", placeholder: "0.00" },
                    { key: "custoInsumos", label: "Custo Insumos (R$)", placeholder: "0.00" },
                    { key: "custoOutros", label: "Outros Custos (R$)", placeholder: "0.00" },
                    { key: "precoVenda", label: "Preço de Venda (R$)", placeholder: "0.00" },
                  ].map((field) => (
                    <div key={field.key}>
                      <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">{field.label}</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder={field.placeholder}
                        value={(form as any)[field.key]}
                        onChange={(e) => setForm((prev) => ({ ...prev, [field.key]: e.target.value }))}
                        className="mt-1 w-full px-3 py-2 text-sm border border-border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
                      />
                    </div>
                  ))}
                </div>
                {/* Margem calculada */}
                {form.precoVenda && (parseFloat(form.custoProduto || "0") + parseFloat(form.custoInsumos || "0") + parseFloat(form.custoOutros || "0")) > 0 && (
                  <div className="mt-2 text-xs text-muted-foreground">
                    Custo total: {fmt(String(parseFloat(form.custoProduto || "0") + parseFloat(form.custoInsumos || "0") + parseFloat(form.custoOutros || "0")))}
                    {" · "}
                    Margem: {(((parseFloat(form.precoVenda) - (parseFloat(form.custoProduto || "0") + parseFloat(form.custoInsumos || "0") + parseFloat(form.custoOutros || "0"))) / parseFloat(form.precoVenda)) * 100).toFixed(1)}%
                  </div>
                )}
              </div>

              {/* Observações */}
              <div>
                <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Descrição / Observações Operacionais</label>
                <textarea
                  placeholder="Instruções para o colaborador, dicas de embalagem..."
                  value={form.observacoesOperacionais}
                  onChange={(e) => setForm((prev) => ({ ...prev, observacoesOperacionais: e.target.value }))}
                  rows={2}
                  className="mt-1 w-full px-3 py-2 text-sm border border-border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring resize-none"
                />
              </div>

              {/* Checkboxes */}
              <div className="flex flex-wrap gap-4">
                {[
                  { key: "isKit", label: "É um Kit" },
                  { key: "isEmbalagem", label: "É Embalagem" },
                  { key: "isInsumo", label: "É Insumo" },
                ].map((cb) => (
                  <label key={cb.key} className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={(form as any)[cb.key]}
                      onChange={(e) => setForm((prev) => ({ ...prev, [cb.key]: e.target.checked }))}
                      className="w-4 h-4 rounded accent-primary"
                    />
                    <span className="text-sm text-foreground">{cb.label}</span>
                  </label>
                ))}
                {editId === null && (
                  <div className="flex items-center gap-2">
                    <label className="text-sm text-foreground">Estoque Mínimo:</label>
                    <input
                      type="number"
                      min={0}
                      value={form.estoqueMinimo}
                      onChange={(e) => setForm((prev) => ({ ...prev, estoqueMinimo: Number(e.target.value) }))}
                      className="w-20 px-2 py-1 text-sm border border-border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                  </div>
                )}
              </div>

              <div className="flex gap-3 pt-2">
                <button type="submit" disabled={isPending}
                  className="px-6 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-semibold hover:opacity-90 disabled:opacity-50 transition-all">
                  {isPending ? "Salvando..." : editId !== null ? "Atualizar Produto" : "Salvar Produto"}
                </button>
                <button type="button" onClick={() => { setShowForm(false); setEditId(null); setForm(EMPTY_FORM); }}
                  className="px-4 py-2 border border-border rounded-lg text-sm text-muted-foreground hover:text-foreground hover:bg-muted transition-all">
                  Cancelar
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Anúncios (agrupado como na Shopee) */}
        {modo === "anuncios" && (
          anunciosLoading ? (
            <div className="card-premium p-12 text-center text-sm text-muted-foreground">Carregando anúncios...</div>
          ) : anunciosFiltrados.length === 0 ? (
            <div className="card-premium p-12 text-center">
              <ShoppingBag size={40} className="text-muted-foreground/30 mx-auto mb-3" />
              <p className="text-muted-foreground text-sm">
                {(anuncios?.length ?? 0) === 0 ? "Nenhum anúncio sincronizado da Shopee." : "Nenhum anúncio encontrado."}
              </p>
            </div>
          ) : (
            <>
              <p className="text-xs text-muted-foreground">
                {anunciosFiltrados.length} anúncio(s) ·{" "}
                {anunciosFiltrados.reduce((s: number, a: any) => s + a.variacoes.length, 0)} variação(ões)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {pagAnuncios.itensPagina.map((a: any) => {
                  const nVar = a.temVariacoes ? a.variacoes.length : 0;
                  const faixa =
                    a.precoVendaMin && a.precoVendaMax && a.precoVendaMin !== a.precoVendaMax
                      ? `${fmt(a.precoVendaMin)} – ${fmt(a.precoVendaMax)}`
                      : fmt(a.precoVendaMin ?? a.precoMin);
                  const precoCheio =
                    a.temDesconto && a.precoMin && a.precoMin !== a.precoVendaMin ? fmt(a.precoMin) : null;
                  return (
                    <button
                      key={a.id}
                      onClick={() => setAnuncioAberto(a)}
                      className="card-premium p-4 flex flex-col gap-3 text-left hover:border-primary/40 hover:shadow-lg transition-all group"
                    >
                      <div className="relative w-full aspect-square rounded-lg bg-muted/50 overflow-hidden">
                        {a.capaUrl ? (
                          <img src={a.capaUrl} alt={a.nome} loading="lazy" className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center">
                            <Package size={32} className="text-muted-foreground/30" />
                          </div>
                        )}
                        {nVar > 0 && (
                          <span className="absolute top-2 left-2 flex items-center gap-1 px-2 py-1 bg-black/75 text-white rounded-lg text-[10px] font-semibold">
                            <Layers size={11} /> {nVar} variações
                          </span>
                        )}
                        {a.statusTexto && a.statusTexto !== "ativo" && (
                          <span className="absolute top-2 right-2 px-2 py-1 bg-amber-500 text-white rounded-lg text-[10px] font-semibold uppercase">
                            {a.statusTexto}
                          </span>
                        )}
                        {a.estoqueTotal === 0 && (
                          <span className="absolute bottom-2 left-2 px-2 py-1 bg-red-600 text-white rounded-lg text-[10px] font-semibold">
                            Sem estoque
                          </span>
                        )}
                      </div>
                      <div className="space-y-1.5 flex-1">
                        <p className="font-semibold text-sm text-foreground leading-tight line-clamp-2">{a.nome}</p><div className="mt-1"><BadgePlataforma plataforma={a.plataforma}/></div>
                        {a.skuPai && <p className="text-[10px] font-mono text-muted-foreground">{a.skuPai}</p>}
                        <div className="flex items-baseline gap-2">
                          <span className="text-sm font-bold text-primary">{faixa}</span>
                          {precoCheio && <span className="text-[10px] text-muted-foreground line-through">{precoCheio}</span>}
                        </div>
                      </div>
                      <div className="flex items-center justify-between pt-2 border-t border-border/50 text-[11px] text-muted-foreground">
                        <span>{a.vendidos.toLocaleString("pt-BR")} vendidos</span>
                        <span>Estoque {a.estoqueTotal.toLocaleString("pt-BR")}</span>
                        <ChevronRight size={14} className="text-primary opacity-0 group-hover:opacity-100 transition-opacity" />
                      </div>
                    </button>
                  );
                })}
              </div>
    <Paginacao pagina={pagAnuncios.pagina} totalPaginas={pagAnuncios.totalPaginas} onPaginaChange={pagAnuncios.setPagina} porPagina={pagAnuncios.porPagina} onPorPaginaChange={pagAnuncios.setPorPagina} inicio={pagAnuncios.inicio} fim={pagAnuncios.fim} total={pagAnuncios.total} />
            </>
          )
        )}

        {/* Products Grid (1 card por SKU / produto físico) */}
        {modo === "skus" && (filtered.length === 0 ? (
          <div className="card-premium p-12 text-center">
            <Box size={40} className="text-muted-foreground/30 mx-auto mb-3" />
            <p className="text-muted-foreground text-sm">
              {(produtos?.length ?? 0) === 0
                ? "Nenhum produto cadastrado. Clique em \"Novo Produto\" para começar."
                : "Nenhum produto encontrado."}
            </p>
          </div>
        ) : (<>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {pagSkus.itensPagina.map((produto) => {
              const custoTotal =
                parseFloat(produto.custoProduto ?? "0") +
                parseFloat(produto.custoInsumos ?? "0") +
                parseFloat(produto.custoOutros ?? "0");
              const margem =
                produto.precoVenda && parseFloat(produto.precoVenda) > 0 && custoTotal > 0
                  ? (((parseFloat(produto.precoVenda) - custoTotal) / parseFloat(produto.precoVenda)) * 100).toFixed(1)
                  : null;

              return (
                <div key={produto.id} className="card-premium p-4 flex flex-col gap-3 hover:border-primary/30 transition-all group">
                  {/* Image */}
                  <div className="relative w-full aspect-square rounded-lg bg-muted/50 flex items-center justify-center overflow-hidden">
                    {produto.fotoUrl ? (
                      <img src={produto.fotoUrl} alt={produto.nome} className="w-full h-full object-cover" />
                    ) : (
                      <div className="flex flex-col items-center gap-2">
                        <Package size={32} className="text-muted-foreground/30" />
                        <span className="text-[10px] text-muted-foreground/60">Sem imagem</span>
                      </div>
                    )}
                    {/* Upload button — always visible at bottom right */}
                    <button
                      onClick={() => handleImageUpload(produto.id)}
                      disabled={uploadingId === produto.id}
                      className="absolute bottom-2 right-2 flex items-center gap-1 px-2 py-1 bg-black/70 hover:bg-black/90 text-white rounded-lg text-[10px] font-medium transition-all shadow-md"
                      title={produto.fotoUrl ? "Alterar imagem" : "Adicionar imagem"}
                    >
                      {uploadingId === produto.id ? (
                        <div className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      ) : (
                        <Upload size={11} />
                      )}
                      {uploadingId === produto.id ? "Enviando..." : produto.fotoUrl ? "Trocar" : "Foto"}
                    </button>
                  </div>

                  {/* Info */}
                  <div className="space-y-1.5 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-semibold text-sm text-foreground leading-tight">{produto.nome}</p>
                      <div className="flex flex-col gap-1 shrink-0">
                        {produto.isKit && <span className="text-[9px] px-1.5 py-0.5 bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400 rounded font-medium">KIT</span>}
                        {produto.isEmbalagem && <span className="text-[9px] px-1.5 py-0.5 bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400 rounded font-medium">EMB</span>}
                        {produto.isInsumo && <span className="text-[9px] px-1.5 py-0.5 bg-teal-100 text-teal-700 dark:bg-teal-900/30 dark:text-teal-400 rounded font-medium">INS</span>}
                      </div>
                    </div>
                    <p className="text-[10px] font-mono text-muted-foreground">{produto.codigoInterno}</p>
                    {produto.sku && <p className="text-[10px] text-muted-foreground">SKU: {produto.sku}</p>}
                    {produto.localizacaoEstoque && (
                      <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
                        <MapPin size={10} className="text-primary" />
                        <span>{produto.localizacaoEstoque}</span>
                      </div>
                    )}
                    {/* Pricing */}
                    {(produto.precoVenda || custoTotal > 0) && (
                      <div className="pt-1 border-t border-border/50 space-y-0.5">
                        {produto.precoVenda && parseFloat(produto.precoVenda) > 0 && (
                          <p className="text-xs font-semibold text-primary">{fmt(produto.precoVenda)}</p>
                        )}
                        {custoTotal > 0 && (
                          <p className="text-[10px] text-muted-foreground">
                            Custo: {fmt(String(custoTotal))}
                            {margem && <span className="ml-1 text-emerald-600 dark:text-emerald-400">· {margem}% margem</span>}
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="flex gap-2 pt-1 border-t border-border/50">
                    <button
                      onClick={() => setViewProduto(produto)}
                      className="flex-1 flex items-center justify-center gap-1.5 py-1.5 text-xs text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg transition-all"
                      title="Ver detalhes"
                    >
                      <Eye size={13} /> Ver
                    </button>
                    <button
                      onClick={() => handleEdit(produto)}
                      className="flex-1 flex items-center justify-center gap-1.5 py-1.5 text-xs text-muted-foreground hover:text-primary hover:bg-primary/5 rounded-lg transition-all"
                      title="Editar produto"
                    >
                      <Edit2 size={13} /> Editar
                    </button>
                    <button
                      onClick={() => {
                        if (confirm(`Remover "${produto.nome}"?`)) deleteMutation.mutate({ id: produto.id });
                      }}
                      className="flex items-center justify-center p-1.5 text-xs text-muted-foreground hover:text-destructive hover:bg-destructive/5 rounded-lg transition-all"
                      title="Remover produto"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
    <Paginacao pagina={pagSkus.pagina} totalPaginas={pagSkus.totalPaginas} onPaginaChange={pagSkus.setPagina} porPagina={pagSkus.porPagina} onPorPaginaChange={pagSkus.setPorPagina} inicio={pagSkus.inicio} fim={pagSkus.fim} total={pagSkus.total} />
      </>
        ))}
      </div>

      {/* Anúncio aberto: variações dentro do anúncio */}
      {anuncioAberto && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={() => setAnuncioAberto(null)}>
          <div
            className="bg-background rounded-2xl shadow-2xl max-w-4xl w-full max-h-[90vh] overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex gap-4 p-5 border-b border-border">
              {anuncioAberto.capaUrl && (
                <img src={anuncioAberto.capaUrl} alt="" className="w-24 h-24 rounded-xl object-cover shrink-0" />
              )}
              <div className="flex-1 min-w-0 space-y-1">
                <h2 className="font-serif font-semibold text-lg text-foreground leading-tight">{anuncioAberto.nome}</h2>
                <p className="text-xs text-muted-foreground font-mono">
                  {anuncioAberto.skuPai ?? "sem SKU pai"} · ID Shopee {anuncioAberto.itemId}
                </p>
                <div className="flex flex-wrap gap-3 text-xs text-muted-foreground pt-1">
                  <span>{anuncioAberto.vendidos.toLocaleString("pt-BR")} vendidos</span>
                  <span>{anuncioAberto.visualizacoes.toLocaleString("pt-BR")} visualizações</span>
                  <span>{anuncioAberto.curtidas.toLocaleString("pt-BR")} curtidas</span>
                  <span>Estoque Shopee {anuncioAberto.estoqueTotal.toLocaleString("pt-BR")}</span>
                </div>
              </div>
              <button onClick={() => setAnuncioAberto(null)} className="p-1.5 h-fit rounded-lg hover:bg-muted transition-colors shrink-0">
                <X size={16} className="text-muted-foreground" />
              </button>
            </div>
            <div className="overflow-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/40 text-[11px] uppercase tracking-wider text-muted-foreground sticky top-0">
                  <tr>
                    <th className="text-left px-4 py-2 font-semibold">Variação</th>
                    <th className="text-left px-3 py-2 font-semibold">SKU</th>
                    <th className="text-right px-3 py-2 font-semibold">Preço</th>
                    <th className="text-right px-3 py-2 font-semibold">Custo</th>
                    <th className="text-right px-3 py-2 font-semibold">Margem</th>
                    <th className="text-right px-3 py-2 font-semibold">Estoque Shopee</th>
                    <th className="text-right px-3 py-2 font-semibold">Vendidos</th>
                    <th className="px-3 py-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {anuncioAberto.variacoes.map(({ variacao: v, produto: p }: any) => {
                    const preco = parseFloat(v.precoPromocional ?? v.precoOriginal ?? "0");
                    const custo = p
                      ? parseFloat(p.custoProduto ?? "0") + parseFloat(p.custoInsumos ?? "0") + parseFloat(p.custoOutros ?? "0")
                      : 0;
                    const margem = preco > 0 && custo > 0 ? ((preco - custo) / preco) * 100 : null;
                    return (
                      <tr key={v.id} className="hover:bg-muted/20">
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-3">
                            {v.imagemUrl ? (
                              <img src={v.imagemUrl} alt="" loading="lazy" className="w-10 h-10 rounded-lg object-cover shrink-0" />
                            ) : (
                              <div className="w-10 h-10 rounded-lg bg-muted shrink-0" />
                            )}
                            <span className="font-medium text-foreground">{v.nome ?? "Única"}</span>
                            {p?.isKit && (
                              <span className="text-[9px] px-1.5 py-0.5 bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400 rounded font-medium">KIT</span>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 font-mono text-[11px] text-muted-foreground">{v.sku ?? "—"}</td>
                        <td className="px-3 py-2.5 text-right whitespace-nowrap">
                          <span className="font-semibold text-primary">{fmt(String(preco)) ?? "—"}</span>
                          {v.precoPromocional && (
                            <span className="block text-[10px] text-muted-foreground line-through">{fmt(v.precoOriginal)}</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right whitespace-nowrap text-muted-foreground">{custo > 0 ? fmt(String(custo)) : "—"}</td>
                        <td className={`px-3 py-2.5 text-right whitespace-nowrap font-medium ${margem === null ? "text-muted-foreground" : margem >= 10 ? "text-emerald-600" : "text-red-600"}`}>
                          {margem === null ? "—" : `${margem.toFixed(1)}%`}
                        </td>
                        <td className={`px-3 py-2.5 text-right ${v.estoqueDisponivel === 0 ? "text-red-600 font-semibold" : ""}`}>
                          {v.estoqueDisponivel.toLocaleString("pt-BR")}
                        </td>
                        <td className="px-3 py-2.5 text-right">{v.vendidos.toLocaleString("pt-BR")}</td>
                        <td className="px-3 py-2.5 text-right">
                          <button
                            onClick={() => editarProdutoDaVariacao(p?.id)}
                            className="inline-flex items-center gap-1 px-2 py-1 text-xs text-muted-foreground hover:text-primary hover:bg-primary/5 rounded-lg transition-all"
                            title="Editar custo, localização e dados do produto físico"
                          >
                            <Edit2 size={12} /> Editar
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* View Dialog */}
      {viewProduto && (
        <div
          className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4"
          onClick={() => setViewProduto(null)}
        >
          <div
            className="bg-background rounded-2xl shadow-2xl max-w-md w-full overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Image */}
            <div className="w-full aspect-video bg-muted flex items-center justify-center overflow-hidden">
              {viewProduto.fotoUrl ? (
                <img src={viewProduto.fotoUrl} alt={viewProduto.nome} className="w-full h-full object-contain" />
              ) : (
                <Package size={48} className="text-muted-foreground/30" />
              )}
            </div>
            {/* Content */}
            <div className="p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-serif font-semibold text-lg text-foreground leading-tight">{viewProduto.nome}</h2>
                  <p className="text-xs text-muted-foreground mt-0.5">{viewProduto.codigoInterno}</p>
                  {viewProduto.sku && <p className="text-xs text-muted-foreground">SKU: {viewProduto.sku}</p>}
                </div>
                <button onClick={() => setViewProduto(null)} className="p-1.5 rounded-lg hover:bg-muted transition-colors shrink-0">
                  <X size={16} className="text-muted-foreground" />
                </button>
              </div>

              {viewProduto.observacoesOperacionais && (
                <p className="text-sm text-muted-foreground bg-muted/50 rounded-lg p-3 leading-relaxed">
                  {viewProduto.observacoesOperacionais}
                </p>
              )}

              {/* Pricing table */}
              {(viewProduto.custoProduto || viewProduto.custoInsumos || viewProduto.custoOutros || viewProduto.precoVenda) && (
                <div className="border border-border rounded-xl overflow-hidden">
                  <div className="bg-muted/30 px-4 py-2 text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                    <DollarSign size={11} /> Precificação
                  </div>
                  <div className="divide-y divide-border/50">
                    {[
                      { label: "Custo Produto", val: viewProduto.custoProduto },
                      { label: "Custo Insumos", val: viewProduto.custoInsumos },
                      { label: "Outros Custos", val: viewProduto.custoOutros },
                    ].map((row) => fmt(row.val) ? (
                      <div key={row.label} className="flex justify-between px-4 py-2 text-sm">
                        <span className="text-muted-foreground">{row.label}</span>
                        <span className="font-medium">{fmt(row.val)}</span>
                      </div>
                    ) : null)}
                    {(() => {
                      const ct = parseFloat(viewProduto.custoProduto ?? "0") + parseFloat(viewProduto.custoInsumos ?? "0") + parseFloat(viewProduto.custoOutros ?? "0");
                      return ct > 0 ? (
                        <div className="flex justify-between px-4 py-2 text-sm bg-muted/20">
                          <span className="text-muted-foreground font-medium">Custo Total</span>
                          <span className="font-semibold">{fmt(String(ct))}</span>
                        </div>
                      ) : null;
                    })()}
                    {viewProduto.precoVenda && parseFloat(viewProduto.precoVenda) > 0 && (
                      <div className="flex justify-between px-4 py-2.5 text-sm bg-primary/5">
                        <span className="text-primary font-semibold">Preço de Venda</span>
                        <span className="font-bold text-primary">{fmt(viewProduto.precoVenda)}</span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {viewProduto.localizacaoEstoque && (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <MapPin size={14} className="text-primary" />
                  <span>{viewProduto.localizacaoEstoque}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </TorresLayout>
  );
}
