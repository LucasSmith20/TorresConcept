import { useMemo, useState } from "react";
import TorresLayout from "@/components/TorresLayout";
import { Paginacao, usePaginacao } from "../components/Paginacao";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import {
  AlertTriangle,
  FlaskConical,
  Link2Off,
  Play,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";

// Simulação de Write-back — Shopee (fase 0): só calcula o que o write-back
// FARIA na loja. Nada é escrito na Shopee nesta fase.

type Situacao = "ok" | "confirmacao" | "bloqueado" | "sem_vinculo" | "fora";
type Filtro = "todas" | "divergentes" | "confirmacao" | "bloqueados" | "sem_vinculo";

const brl = (v: number | null | undefined) =>
  v === null || v === undefined
    ? "—"
    : v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const pctFmt = (v: number | null | undefined) =>
  v === null || v === undefined ? "—" : `${v > 0 ? "+" : ""}${v.toFixed(2)}%`;

function BadgeSituacao({
  situacao,
  motivo,
}: {
  situacao: Situacao;
  motivo: string | null;
}) {
  const mapa: Record<Situacao, { rotulo: string; classe: string }> = {
    ok: { rotulo: "OK", classe: "bg-green-100 text-green-800 border-green-300" },
    confirmacao: {
      rotulo: "Confirmação",
      classe: "bg-amber-100 text-amber-800 border-amber-300",
    },
    bloqueado: {
      rotulo: "Bloqueado",
      classe: "bg-red-100 text-red-800 border-red-300",
    },
    sem_vinculo: {
      rotulo: "Sem vínculo",
      classe: "bg-gray-100 text-gray-700 border-gray-300",
    },
    fora: { rotulo: "Fora", classe: "bg-gray-100 text-gray-700 border-gray-300" },
  };
  const item = mapa[situacao];
  return (
    <span
      title={motivo ?? undefined}
      className={cn(
        "inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium",
        item.classe,
      )}
    >
      {item.rotulo}
    </span>
  );
}

function CartaoResumo({
  rotulo,
  valor,
  destaque,
}: {
  rotulo: string;
  valor: number | string;
  destaque?: "ambar" | "vermelho";
}) {
  return (
    <div className="rounded-lg border border-[#e9e2cf] bg-white px-4 py-3">
      <div className="text-xs font-medium text-gray-500">{rotulo}</div>
      <div
        className={cn(
          "mt-1 text-2xl font-bold",
          destaque === "ambar" && "text-amber-600",
          destaque === "vermelho" && "text-red-600",
        )}
      >
        {valor}
      </div>
    </div>
  );
}

export default function SimulacaoWriteback() {
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const utils = trpc.useUtils();
  const simulacao = trpc.integracoes.shopee.simulacaoWriteback.useQuery();
  const rodar = trpc.integracoes.shopee.rodarSimulacaoWriteback.useMutation({
    onSuccess: (r) => {
      toast.success(
        `Simulação registrada nos logs: ${r.resumo.estoqueDivergentes} divergência(s) de estoque e ${r.resumo.precoDivergentes} de preço. Nada foi escrito na Shopee.`,
      );
      utils.integracoes.shopee.simulacaoWriteback.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });

  const linhas = simulacao.data?.linhas ?? [];
  const resumo = simulacao.data?.resumo;

  const filtradas = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return linhas.filter((linha) => {
      if (termo) {
        const alvo = [linha.anuncioNome, linha.sku, linha.produtoNome, linha.variacaoNome]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!alvo.includes(termo)) return false;
      }
      if (filtro === "divergentes") {
        const divergeEstoque =
          linha.vitrineCalculada !== null && linha.vitrineCalculada !== linha.vitrineAtual;
        const divergePreco = linha.deltaPrecoPct !== null && linha.deltaPrecoPct !== 0;
        return divergeEstoque || divergePreco;
      }
      if (filtro === "confirmacao") return linha.situacaoPreco === "confirmacao";
      if (filtro === "bloqueados") return linha.situacaoPreco === "bloqueado";
      if (filtro === "sem_vinculo") return linha.situacaoEstoque === "sem_vinculo";
      return true;
    });
  }, [linhas, busca, filtro]);

  const pag = usePaginacao(filtradas, { resetKey: `${busca}|${filtro}` });

  const botoesFiltro: { id: Filtro; rotulo: string }[] = [
    { id: "todas", rotulo: "Todas" },
    { id: "divergentes", rotulo: "Divergentes" },
    { id: "confirmacao", rotulo: "Confirmação" },
    { id: "bloqueados", rotulo: "Bloqueados" },
    { id: "sem_vinculo", rotulo: "Sem vínculo" },
  ];

  return (
    <TorresLayout
      title="Simulação de Write-back — Shopee"
      subtitle="Fase 0 do de-para estoque/preço: o sistema calcula o que FARIA na Shopee. Nada é escrito na loja."
    >
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <FlaskConical className="mt-0.5 h-5 w-5 shrink-0" />
          <p>
            <strong>Modo simulação (fase 0).</strong> Estoque: físico &gt; 0 → vitrine
            na profundidade (1.000); físico = 0 → vitrine 0. Preço: a fonte é o
            preço de lista Shopee de cada variação — nunca o custo nem o preço de
            venda cru. O botão abaixo grava a rodada no Registo de Sincronizações
            (Integrações) para conferência; abrir esta tela não grava nada.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-7">
          <CartaoResumo rotulo="Variações" valor={resumo?.totalVariacoes ?? "—"} />
          <CartaoResumo rotulo="Vinculadas" valor={resumo?.vinculadas ?? "—"} />
          <CartaoResumo
            rotulo="Estoque divergente"
            valor={resumo?.estoqueDivergentes ?? "—"}
          />
          <CartaoResumo
            rotulo="Preço divergente"
            valor={resumo?.precoDivergentes ?? "—"}
          />
          <CartaoResumo
            rotulo="Em confirmação"
            valor={resumo?.precoConfirmacao ?? "—"}
            destaque="ambar"
          />
          <CartaoResumo
            rotulo="Bloqueados"
            valor={resumo?.precoBloqueados ?? "—"}
            destaque="vermelho"
          />
          <CartaoResumo rotulo="Sem vínculo" valor={resumo?.semVinculo ?? "—"} />
        </div>

        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <Input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por anúncio, SKU, produto ou variação..."
            className="lg:max-w-sm"
          />
          <div className="flex flex-wrap gap-2">
            {botoesFiltro.map((b) => (
              <Button
                key={b.id}
                variant={filtro === b.id ? "default" : "outline"}
                size="sm"
                onClick={() => setFiltro(b.id)}
              >
                {b.rotulo}
              </Button>
            ))}
          </div>
          <div className="flex gap-2 lg:ml-auto">
            <Button
              variant="outline"
              onClick={() => simulacao.refetch()}
              disabled={simulacao.isFetching}
            >
              <RefreshCw className="mr-2 h-4 w-4" />
              Recalcular
            </Button>
            <Button onClick={() => rodar.mutate()} disabled={rodar.isPending}>
              <Play className="mr-2 h-4 w-4" />
              {rodar.isPending ? "Rodando..." : "Rodar simulação (gravar nos logs)"}
            </Button>
          </div>
        </div>

        {simulacao.isLoading && (
          <p className="text-sm text-gray-500">Carregando simulação...</p>
        )}
        {simulacao.isError && (
          <div className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800">
            Erro ao carregar a simulação: {simulacao.error.message}
          </div>
        )}
        {!simulacao.isLoading && !simulacao.isError && (
          <div className="overflow-x-auto rounded-lg border border-[#e9e2cf] bg-white">
            <table className="w-full min-w-[1080px] text-sm">
              <thead>
                <tr className="border-b border-[#e9e2cf] bg-[#f7f3e8] text-left text-xs uppercase text-gray-500">
                  <th className="px-3 py-2">Anúncio / Variação</th>
                  <th className="px-3 py-2">SKU</th>
                  <th className="px-3 py-2 text-right">Físico</th>
                  <th className="px-3 py-2 text-right">Vitrine atual</th>
                  <th className="px-3 py-2 text-right">Vitrine calc.</th>
                  <th className="px-3 py-2 text-right">Lista atual (R$)</th>
                  <th className="px-3 py-2 text-right">Lista Shopee (ERP) (R$)</th>
                  <th className="px-3 py-2 text-right">Δ%</th>
                  <th className="px-3 py-2">Estoque</th>
                  <th className="px-3 py-2">Preço</th>
                </tr>
              </thead>
              <tbody>
                {pag.itensPagina.map((linha) => {
                  const motivo = linha.motivoEstoque ?? linha.motivoPreco;
                  return (
                    <tr
                      key={linha.variacaoId}
                      className="border-t border-[#e9e2cf] align-top"
                    >
                      <td className="px-3 py-2">
                        <div className="font-medium">{linha.anuncioNome}</div>
                        {linha.variacaoNome && (
                          <div className="text-gray-500">{linha.variacaoNome}</div>
                        )}
                        {linha.isKit && (
                          <div className="text-xs font-medium text-amber-700">
                            KIT (físico = mín. componentes)
                          </div>
                        )}
                        <div className="text-xs text-gray-500">
                          {linha.produtoNome ?? "Sem produto físico vinculado"}
                        </div>
                        {motivo && (
                          <div className="mt-1 flex items-start gap-1 text-xs text-gray-500">
                            {linha.situacaoEstoque === "sem_vinculo" ? (
                              <Link2Off className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                            ) : linha.situacaoPreco === "bloqueado" ||
                              linha.situacaoEstoque === "bloqueado" ? (
                              <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-500" />
                            ) : (
                              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
                            )}
                            <span>{motivo}</span>
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2 font-mono text-xs">{linha.sku ?? "—"}</td>
                      <td className="px-3 py-2 text-right">
                        {linha.fisico === null ? "—" : linha.fisico}
                        {linha.fisicoNegativo && (
                          <div className="text-xs font-medium text-red-600">
                            (negativo → 0)
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right">{linha.vitrineAtual}</td>
                      <td className="px-3 py-2 text-right">
                        {linha.vitrineCalculada === null ? "—" : linha.vitrineCalculada}
                      </td>
                      <td className="px-3 py-2 text-right">{brl(linha.listaAtual)}</td>
                      <td className="px-3 py-2 text-right">
                        {brl(linha.precoListaShopee)}
                      </td>
                      <td className="px-3 py-2 text-right">
                        {pctFmt(linha.deltaPrecoPct)}
                      </td>
                      <td className="px-3 py-2">
                        <BadgeSituacao
                          situacao={linha.situacaoEstoque}
                          motivo={linha.motivoEstoque}
                        />
                      </td>
                      <td className="px-3 py-2">
                        <BadgeSituacao
                          situacao={linha.situacaoPreco}
                          motivo={linha.motivoPreco}
                        />
                      </td>
                    </tr>
                  );
                })}
                {pag.itensPagina.length === 0 && (
                  <tr>
                    <td colSpan={10} className="px-3 py-6 text-center text-gray-500">
                      Nenhuma variação encontrada para os filtros atuais.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        <Paginacao
          pagina={pag.pagina}
          totalPaginas={pag.totalPaginas}
          onPaginaChange={pag.setPagina}
          porPagina={pag.porPagina}
          onPorPaginaChange={pag.setPorPagina}
          inicio={pag.inicio}
          fim={pag.fim}
          total={pag.total}
        />

        <p className="text-xs text-gray-500">
          Os números são recalculados a cada abertura desta tela (sem gravar
          nada). A rodada oficial é a do botão “Rodar simulação (gravar nos
          logs)” ou a do fim da sync de produtos: os detalhes ficam no Registo
          de Sincronizações (Integrações) nos eventos
          shopee.writeback.estoque.simulacao e shopee.writeback.preco.simulacao.
        </p>
      </div>
    </TorresLayout>
  );
}
