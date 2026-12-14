import { useAuth } from "@/_core/hooks/useAuth";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { trpc } from "@/lib/trpc";
import {
  Archive,
  CheckCircle,
  Download,
  Eye,
  FileText,
  Loader2,
  Plus,
  Send,
  Trash2,
  Upload,
} from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import TorresLayout from "../components/TorresLayout";

interface ItemRecibo {
  descricao: string;
  valor: number;
}

const STATUS_LABELS: Record<string, { label: string; color: string }> = {
  pendente: { label: "Pendente", color: "bg-amber-100 text-amber-800 border-amber-200" },
  enviado: { label: "Enviado", color: "bg-blue-100 text-blue-800 border-blue-200" },
  assinado: { label: "Assinado", color: "bg-green-100 text-green-800 border-green-200" },
  arquivado: { label: "Arquivado", color: "bg-gray-100 text-gray-600 border-gray-200" },
};

export default function Recibos() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  // ── State ──────────────────────────────────────────────────────────────────
  const [showForm, setShowForm] = useState(false);
  const [selectedRecibo, setSelectedRecibo] = useState<number | null>(null);
  const [showUpload, setShowUpload] = useState<number | null>(null);
  const [verTodos, setVerTodos] = useState(false);
  const uploadRef = useRef<HTMLInputElement>(null);

  // Form state
  const [favorecidoNome, setFavorecidoNome] = useState("");
  const [favorecidoCpf, setFavorecidoCpf] = useState("");
  const [favorecidoEndereco, setFavorecidoEndereco] = useState("");
  const [favorecidoTelefone, setFavorecidoTelefone] = useState("");
  const [itens, setItens] = useState<ItemRecibo[]>([{ descricao: "", valor: 0 }]);
  const [descontos, setDescontos] = useState(0);
  const [dataPagamento, setDataPagamento] = useState(() => {
    const d = new Date();
    return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
  });
  const [periodoReferencia, setPeriodoReferencia] = useState("");
  const [formaPagamento, setFormaPagamento] = useState("PIX");
  const [observacoes, setObservacoes] = useState("");

  // ── Queries ────────────────────────────────────────────────────────────────
  const { data: recibos = [], refetch } = trpc.recibos.list.useQuery(
    { todos: verTodos },
    { enabled: !!user }
  );

  const { data: reciboDetalhe } = trpc.recibos.getById.useQuery(
    { id: selectedRecibo! },
    { enabled: !!selectedRecibo }
  );

  // ── Mutations ──────────────────────────────────────────────────────────────
  const gerarMutation = trpc.recibos.gerar.useMutation({
    onSuccess: (data) => {
      toast.success("Recibo gerado com sucesso!");
      refetch();
      setShowForm(false);
      resetForm();
      // Auto-download do PDF
      const link = document.createElement("a");
      link.href = `data:application/pdf;base64,${data.pdfBase64}`;
      link.download = `recibo-${data.numero}.pdf`;
      link.click();
    },
    onError: (err) => toast.error(`Erro: ${err.message}`),
  });

  const updateStatusMutation = trpc.recibos.updateStatus.useMutation({
    onSuccess: () => { toast.success("Status atualizado!"); refetch(); },
    onError: (err) => toast.error(`Erro: ${err.message}`),
  });

  const uploadAssinadoMutation = trpc.recibos.uploadAssinado.useMutation({
    onSuccess: () => { toast.success("Documento assinado enviado!"); refetch(); setShowUpload(null); },
    onError: (err) => toast.error(`Erro: ${err.message}`),
  });

  // ── Helpers ────────────────────────────────────────────────────────────────
  const resetForm = () => {
    setFavorecidoNome(""); setFavorecidoCpf(""); setFavorecidoEndereco("");
    setFavorecidoTelefone(""); setItens([{ descricao: "", valor: 0 }]);
    setDescontos(0); setPeriodoReferencia(""); setFormaPagamento("PIX"); setObservacoes("");
  };

  const totalBruto = itens.reduce((s, i) => s + (i.valor || 0), 0);
  const totalLiquido = totalBruto - (descontos || 0);

  const addItem = () => setItens([...itens, { descricao: "", valor: 0 }]);
  const removeItem = (idx: number) => setItens(itens.filter((_, i) => i !== idx));
  const updateItem = (idx: number, field: keyof ItemRecibo, value: string | number) => {
    setItens(itens.map((item, i) => i === idx ? { ...item, [field]: value } : item));
  };

  const handleGerar = () => {
    if (!favorecidoNome.trim()) { toast.error("Informe o nome do favorecido"); return; }
    if (itens.some(i => !i.descricao.trim() || i.valor <= 0)) {
      toast.error("Preencha todos os itens com descrição e valor"); return;
    }
    gerarMutation.mutate({
      favorecidoNome, favorecidoCpf, favorecidoEndereco, favorecidoTelefone,
      itens, descontos, dataPagamento, periodoReferencia, formaPagamento, observacoes,
    });
  };

  const handleUploadAssinado = async (reciboId: number, file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const base64 = (reader.result as string).split(",")[1];
      uploadAssinadoMutation.mutate({ id: reciboId, fileBase64: base64, fileName: file.name });
    };
    reader.readAsDataURL(file);
  };

  const formatCurrency = (v: string | number | null | undefined) =>
    Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

  const formatDate = (d: Date | string) =>
    new Date(d).toLocaleDateString("pt-BR");

  return (
    <TorresLayout filtroLoja="compartilhado">
      <div className="p-6 space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-foreground">Recibos de Pagamento</h1>
            <p className="text-sm text-muted-foreground mt-1">
              Gere recibos formais para prestadores de serviço e freelancers
            </p>
          </div>
          <div className="flex items-center gap-3">
            {isAdmin && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setVerTodos(!verTodos)}
                className="text-xs"
              >
                {verTodos ? "Ver meus recibos" : "Ver todos"}
              </Button>
            )}
            <Button
              onClick={() => setShowForm(true)}
              className="bg-[#b8860b] hover:bg-[#9a7209] text-white gap-2"
            >
              <Plus className="w-4 h-4" />
              Novo Recibo
            </Button>
          </div>
        </div>

        {/* Lista de Recibos */}
        {recibos.length === 0 ? (
          <Card className="border-dashed">
            <CardContent className="flex flex-col items-center justify-center py-16 text-center">
              <FileText className="w-12 h-12 text-muted-foreground/40 mb-4" />
              <p className="text-muted-foreground font-medium">Nenhum recibo gerado ainda</p>
              <p className="text-sm text-muted-foreground/70 mt-1">
                Clique em "Novo Recibo" para criar o primeiro
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {recibos.map((r) => (
              <Card key={r.id} className="hover:shadow-md transition-shadow">
                <CardContent className="p-4">
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-4 flex-1 min-w-0">
                      <div className="w-10 h-10 rounded-full bg-[#b8860b]/10 flex items-center justify-center shrink-0">
                        <FileText className="w-5 h-5 text-[#b8860b]" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-foreground truncate">{r.favorecidoNome}</p>
                        <p className="text-sm text-muted-foreground">
                          {formatDate(r.dataPagamento)} · {r.periodoReferencia || "—"}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <p className="font-bold text-foreground">{formatCurrency(r.totalLiquido)}</p>
                      {Number(r.descontos) > 0 && (
                        <p className="text-xs text-red-500">-{formatCurrency(r.descontos)} descontos</p>
                      )}
                    </div>

                    <div className="shrink-0">
                      <span className={`text-xs font-medium px-2 py-1 rounded-full border ${STATUS_LABELS[r.status]?.color}`}>
                        {STATUS_LABELS[r.status]?.label}
                      </span>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {/* Ver detalhes */}
                      <Button
                        variant="ghost" size="icon"
                        className="h-8 w-8"
                        onClick={() => setSelectedRecibo(r.id)}
                        title="Ver detalhes"
                      >
                        <Eye className="w-4 h-4" />
                      </Button>

                      {/* Download PDF */}
                      {r.pdfUrl && (
                        <Button
                          variant="ghost" size="icon"
                          className="h-8 w-8"
                          onClick={() => window.open(r.pdfUrl!, "_blank")}
                          title="Baixar PDF"
                        >
                          <Download className="w-4 h-4" />
                        </Button>
                      )}

                      {/* Upload assinado */}
                      <Button
                        variant="ghost" size="icon"
                        className="h-8 w-8"
                        onClick={() => setShowUpload(r.id)}
                        title="Enviar documento assinado"
                      >
                        <Upload className="w-4 h-4" />
                      </Button>

                      {/* Marcar como enviado */}
                      {r.status === "pendente" && (
                        <Button
                          variant="ghost" size="icon"
                          className="h-8 w-8 text-blue-600"
                          onClick={() => updateStatusMutation.mutate({ id: r.id, status: "enviado" })}
                          title="Marcar como enviado"
                        >
                          <Send className="w-4 h-4" />
                        </Button>
                      )}

                      {/* Marcar como assinado */}
                      {(r.status === "enviado" || r.assinadoUrl) && r.status !== "assinado" && (
                        <Button
                          variant="ghost" size="icon"
                          className="h-8 w-8 text-green-600"
                          onClick={() => updateStatusMutation.mutate({ id: r.id, status: "assinado" })}
                          title="Marcar como assinado"
                        >
                          <CheckCircle className="w-4 h-4" />
                        </Button>
                      )}

                      {/* Arquivar */}
                      {r.status !== "arquivado" && (
                        <Button
                          variant="ghost" size="icon"
                          className="h-8 w-8 text-gray-500"
                          onClick={() => updateStatusMutation.mutate({ id: r.id, status: "arquivado" })}
                          title="Arquivar"
                        >
                          <Archive className="w-4 h-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* ── Modal: Novo Recibo ─────────────────────────────────────────── */}
        <Dialog open={showForm} onOpenChange={setShowForm}>
          <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="text-xl font-bold">Novo Recibo de Pagamento</DialogTitle>
            </DialogHeader>

            <div className="space-y-6 py-2">
              {/* Dados do favorecido */}
              <div>
                <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-3">
                  Dados do Favorecido
                </h3>
                <div className="grid grid-cols-2 gap-4">
                  <div className="col-span-2">
                    <Label>Nome completo *</Label>
                    <Input
                      value={favorecidoNome}
                      onChange={(e) => setFavorecidoNome(e.target.value)}
                      placeholder="Ex: Matheus Silva"
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label>CPF</Label>
                    <Input
                      value={favorecidoCpf}
                      onChange={(e) => setFavorecidoCpf(e.target.value)}
                      placeholder="000.000.000-00"
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label>Telefone / WhatsApp</Label>
                    <Input
                      value={favorecidoTelefone}
                      onChange={(e) => setFavorecidoTelefone(e.target.value)}
                      placeholder="(11) 99999-9999"
                      className="mt-1"
                    />
                  </div>
                  <div className="col-span-2">
                    <Label>Endereço</Label>
                    <Input
                      value={favorecidoEndereco}
                      onChange={(e) => setFavorecidoEndereco(e.target.value)}
                      placeholder="Rua, número, bairro, cidade - UF"
                      className="mt-1"
                    />
                  </div>
                </div>
              </div>

              <Separator />

              {/* Itens do pagamento */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
                    Itens do Pagamento *
                  </h3>
                  <Button variant="outline" size="sm" onClick={addItem} className="gap-1 h-7 text-xs">
                    <Plus className="w-3 h-3" /> Adicionar item
                  </Button>
                </div>
                <div className="space-y-2">
                  {itens.map((item, idx) => (
                    <div key={idx} className="flex gap-2 items-center">
                      <Input
                        value={item.descricao}
                        onChange={(e) => updateItem(idx, "descricao", e.target.value)}
                        placeholder="Descrição do serviço (ex: Salário da semana)"
                        className="flex-1"
                      />
                      <div className="relative w-36">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">R$</span>
                        <Input
                          type="number"
                          min="0"
                          step="0.01"
                          value={item.valor || ""}
                          onChange={(e) => updateItem(idx, "valor", parseFloat(e.target.value) || 0)}
                          placeholder="0,00"
                          className="pl-9"
                        />
                      </div>
                      {itens.length > 1 && (
                        <Button
                          variant="ghost" size="icon"
                          className="h-9 w-9 text-red-500 hover:text-red-600 hover:bg-red-50"
                          onClick={() => removeItem(idx)}
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      )}
                    </div>
                  ))}
                </div>

                {/* Totais */}
                <div className="mt-4 bg-muted/30 rounded-lg p-4 space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Total bruto</span>
                    <span className="font-medium">{formatCurrency(totalBruto)}</span>
                  </div>
                  <div className="flex justify-between text-sm items-center">
                    <span className="text-muted-foreground">Descontos</span>
                    <div className="relative w-32">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-xs">R$</span>
                      <Input
                        type="number" min="0" step="0.01"
                        value={descontos || ""}
                        onChange={(e) => setDescontos(parseFloat(e.target.value) || 0)}
                        placeholder="0,00"
                        className="pl-8 h-7 text-sm"
                      />
                    </div>
                  </div>
                  <Separator />
                  <div className="flex justify-between font-bold">
                    <span>Total líquido</span>
                    <span className="text-[#b8860b] text-lg">{formatCurrency(totalLiquido)}</span>
                  </div>
                </div>
              </div>

              <Separator />

              {/* Dados do pagamento */}
              <div>
                <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-3">
                  Dados do Pagamento
                </h3>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>Data do pagamento *</Label>
                    <Input
                      value={dataPagamento}
                      onChange={(e) => setDataPagamento(e.target.value)}
                      placeholder="DD/MM/AAAA"
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label>Forma de pagamento</Label>
                    <Select value={formaPagamento} onValueChange={setFormaPagamento}>
                      <SelectTrigger className="mt-1">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="PIX">PIX</SelectItem>
                        <SelectItem value="Transferência Bancária">Transferência Bancária</SelectItem>
                        <SelectItem value="Dinheiro">Dinheiro</SelectItem>
                        <SelectItem value="Cheque">Cheque</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="col-span-2">
                    <Label>Período de referência</Label>
                    <Input
                      value={periodoReferencia}
                      onChange={(e) => setPeriodoReferencia(e.target.value)}
                      placeholder="Ex: Semana 19/05 a 25/05/2026 ou Maio/2026"
                      className="mt-1"
                    />
                  </div>
                  <div className="col-span-2">
                    <Label>Observações</Label>
                    <Textarea
                      value={observacoes}
                      onChange={(e) => setObservacoes(e.target.value)}
                      placeholder="Informações adicionais para constar no recibo..."
                      className="mt-1 resize-none"
                      rows={3}
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2 border-t">
              <Button variant="outline" onClick={() => { setShowForm(false); resetForm(); }}>
                Cancelar
              </Button>
              <Button
                onClick={handleGerar}
                disabled={gerarMutation.isPending}
                className="bg-[#b8860b] hover:bg-[#9a7209] text-white gap-2"
              >
                {gerarMutation.isPending ? (
                  <><Loader2 className="w-4 h-4 animate-spin" /> Gerando PDF...</>
                ) : (
                  <><FileText className="w-4 h-4" /> Gerar Recibo</>
                )}
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* ── Modal: Detalhes do Recibo ──────────────────────────────────── */}
        <Dialog open={!!selectedRecibo} onOpenChange={() => setSelectedRecibo(null)}>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>Detalhes do Recibo</DialogTitle>
            </DialogHeader>
            {reciboDetalhe ? (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <p className="text-muted-foreground">Favorecido</p>
                    <p className="font-semibold">{reciboDetalhe.favorecidoNome}</p>
                  </div>
                  {reciboDetalhe.favorecidoCpf && (
                    <div>
                      <p className="text-muted-foreground">CPF</p>
                      <p className="font-medium">{reciboDetalhe.favorecidoCpf}</p>
                    </div>
                  )}
                  <div>
                    <p className="text-muted-foreground">Data do pagamento</p>
                    <p className="font-medium">{formatDate(reciboDetalhe.dataPagamento)}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Forma de pagamento</p>
                    <p className="font-medium">{reciboDetalhe.formaPagamento}</p>
                  </div>
                  {reciboDetalhe.periodoReferencia && (
                    <div className="col-span-2">
                      <p className="text-muted-foreground">Período de referência</p>
                      <p className="font-medium">{reciboDetalhe.periodoReferencia}</p>
                    </div>
                  )}
                </div>

                <Separator />

                <div>
                  <p className="text-sm text-muted-foreground mb-2">Itens</p>
                  {(reciboDetalhe.itens as ItemRecibo[]).map((item, i) => (
                    <div key={i} className="flex justify-between text-sm py-1">
                      <span>{item.descricao}</span>
                      <span className="font-medium">{formatCurrency(item.valor)}</span>
                    </div>
                  ))}
                  <Separator className="my-2" />
                  {Number(reciboDetalhe.descontos) > 0 && (
                    <div className="flex justify-between text-sm text-red-600">
                      <span>Descontos</span>
                      <span>-{formatCurrency(reciboDetalhe.descontos!)}</span>
                    </div>
                  )}
                  <div className="flex justify-between font-bold mt-1">
                    <span>Total líquido</span>
                    <span className="text-[#b8860b]">{formatCurrency(reciboDetalhe.totalLiquido)}</span>
                  </div>
                </div>

                {reciboDetalhe.observacoes && (
                  <>
                    <Separator />
                    <div>
                      <p className="text-sm text-muted-foreground">Observações</p>
                      <p className="text-sm mt-1">{reciboDetalhe.observacoes}</p>
                    </div>
                  </>
                )}

                <div className="flex gap-2 pt-2">
                  {reciboDetalhe.pdfUrl && (
                    <Button
                      variant="outline" size="sm"
                      onClick={() => window.open(reciboDetalhe.pdfUrl!, "_blank")}
                      className="gap-2 flex-1"
                    >
                      <Download className="w-4 h-4" /> Baixar PDF
                    </Button>
                  )}
                  {reciboDetalhe.assinadoUrl && (
                    <Button
                      variant="outline" size="sm"
                      onClick={() => window.open(reciboDetalhe.assinadoUrl!, "_blank")}
                      className="gap-2 flex-1 text-green-700 border-green-300"
                    >
                      <CheckCircle className="w-4 h-4" /> Ver Assinado
                    </Button>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex justify-center py-8">
                <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
              </div>
            )}
          </DialogContent>
        </Dialog>

        {/* ── Modal: Upload Assinado ─────────────────────────────────────── */}
        <Dialog open={!!showUpload} onOpenChange={() => setShowUpload(null)}>
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle>Enviar Documento Assinado</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-2">
              <p className="text-sm text-muted-foreground">
                Faça o upload do recibo assinado (PDF ou imagem) para arquivar no sistema.
              </p>
              <div
                className="border-2 border-dashed border-border rounded-lg p-8 text-center cursor-pointer hover:border-[#b8860b] transition-colors"
                onClick={() => uploadRef.current?.click()}
              >
                <Upload className="w-8 h-8 text-muted-foreground mx-auto mb-2" />
                <p className="text-sm text-muted-foreground">Clique para selecionar o arquivo</p>
                <p className="text-xs text-muted-foreground/60 mt-1">PDF, JPG ou PNG</p>
              </div>
              <input
                ref={uploadRef}
                type="file"
                accept=".pdf,.jpg,.jpeg,.png"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file && showUpload) handleUploadAssinado(showUpload, file);
                }}
              />
              {uploadAssinadoMutation.isPending && (
                <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="w-4 h-4 animate-spin" /> Enviando...
                </div>
              )}
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </TorresLayout>
  );
}
