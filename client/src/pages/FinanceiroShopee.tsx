// FASE 2 — Financeiro Shopee: vendas, repasse e margem por produto/SKU.
// Dados reais de pedido_financeiro (escrow Shopee) + custo cadastrado em
// produtos (custoProduto + custoInsumos + custoOutros). Sem custo cadastrado,
// a margem aparece como "sem custo cadastrado" — nenhum valor é inventado.
import { useRef, useState } from "react";
import { Link } from "wouter";
import { toast } from "sonner";
import {
  DollarSign,
  Package,
  RefreshCw,
  ShoppingBag,
  TrendingUp,
  Wallet,
} from "lucide-react";
import TorresLayout from "@/components/TorresLayout";
import { Button } from "@/components/ui/button";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";

type Periodo = "hoje" | "7d" | "30d";

const PERIODOS: { valor: Periodo; rotulo: string }[] = [
  { valor: "hoje", rotulo: "Hoje" },
  { valor: "7d", rotulo: "7 dias" },
  { valor: "30d", rotulo: "30 dias" },
];

const ROTULO_PERIODO: Record<Periodo, string> = {
  hoje: "hoje",
  "7d": "nos últimos 7 dias",
  "30d": "nos últimos 30 dias",
};

function brl(v: number): string {
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export default function FinanceiroShopee() {
  const utils = trpc.useUtils();
  const [periodo, setPeriodo] = useState<Periodo>("hoje");
  const rodadasRef = useRef(0);
  const [backfill, setBackfill] = useState({
    rodando: false,
    processados: 0,
    restantes: null as number | null,
    higienizados: 0,
  });

  const { data: lojas } = trpc.integracoes.shopee.listShops.useQuery();
  const loja =
    (lojas as any[])?.find((l) => l.ambiente === "producao" && l.ativo) ??
    (lojas as any[])?.find((l) => l.ativo) ??
    (lojas as any[])?.[0];
  const shopId = (loja?.shopId ?? "") as string;

  const resumoQuery =
    trpc.integracoes.shopee.resumoFinanceiroPorProdutoShopee.useQuery(
      { shopId, periodo },
      { enabled: !!shopId },
    );
  const resumo = resumoQuery.data as any | undefined;

  const syncFinanceiro =
    trpc.integracoes.shopee.sincronizarFinanceiroShopee.useMutation({
      onSuccess: (data: any) => {
        setBackfill((b) => ({
          ...b,
          processados: b.processados + (data?.processados ?? 0),
          restantes: data?.restantes ?? null,
          higienizados: data?.higienizados ?? 0,
        }));
        void utils.integracoes.shopee.resumoFinanceiroPorProdutoShopee.invalidate();
        if ((data?.restantes ?? 0) > 0 && rodadasRef.current < 40) {
          rodadasRef.current += 1;
          syncFinanceiro.mutate({
            shopId,
            somenteFaltantes: true,
            limite: 25,
          });
        } else {
          setBackfill((b) => ({ ...b, rodando: false }));
          toast.success(
            `Backfill concluído: ${data?.comFinanceiro ?? 0} pedidos com financeiro. Restam ${data?.restantes ?? 0} sem financeiro.`,
          );
        }
      },
      onError: (err) => {
        setBackfill((b) => ({ ...b, rodando: false }));
        toast.error(err.message);
      },
    });

  const iniciarBackfill = () => {
    if (!shopId || backfill.rodando) return;
    rodadasRef.current = 1;
    setBackfill({ rodando: true, processados: 0, restantes: null, higienizados: 0 });
    syncFinanceiro.mutate({ shopId, somenteFaltantes: true, limite: 25 });
  };

  const totais = resumo?.totais ?? {
    pedidos: 0,
    receita: 0,
    repasse: 0,
    comissao: 0,
    taxaServico: 0,
    freteLiquido: 0,
  };
  const porProduto: any[] = resumo?.porProduto ?? [];
  const carregando = resumoQuery.isLoading;

  return (
    <TorresLayout
      title="Financeiro Shopee"
      subtitle={`Vendas, repasse e margem por produto — ${ROTULO_PERIODO[periodo]}`}
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex rounded-xl border bg-white p-1">
            {PERIODOS.map((p) => (
              <button
                key={p.valor}
                onClick={() => setPeriodo(p.valor)}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-sm font-medium",
                  periodo === p.valor
                    ? "bg-[#0F172A] text-white"
                    : "text-slate-600 hover:bg-slate-100",
                )}
              >
                {p.rotulo}
              </button>
            ))}
          </div>
          <Button
            onClick={iniciarBackfill}
            disabled={!shopId || backfill.rodando}
            className="gap-2 bg-[#0F172A] hover:bg-[#1E293B]"
          >
            <RefreshCw className={cn("h-4 w-4", backfill.rodando && "animate-spin")} />
            {backfill.rodando
              ? `Sincronizando financeiro… (${backfill.processados} processados)`
              : "Sincronizar financeiro (backfill)"}
          </Button>
          {backfill.restantes !== null && (
            <span className="text-sm text-slate-600">
              Restam {backfill.restantes} pedidos sem financeiro
              {backfill.higienizados > 0
                ? ` · ${backfill.higienizados} linhas higienizadas (buyer_user_name removido)`
                : ""}
            </span>
          )}
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <div className="rounded-2xl border bg-white p-5">
            <div className="flex items-center gap-2 text-sm text-slate-500">
              <DollarSign className="h-4 w-4" /> Vendas {ROTULO_PERIODO[periodo]}
            </div>
            <div className="mt-2 text-2xl font-bold text-slate-900">
              {carregando ? "…" : brl(totais.receita ?? 0)}
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Receita bruta dos pedidos com financeiro
            </p>
          </div>
          <div className="rounded-2xl border bg-white p-5">
            <div className="flex items-center gap-2 text-sm text-slate-500">
              <Wallet className="h-4 w-4" /> Repasse previsto {ROTULO_PERIODO[periodo]}
            </div>
            <div className="mt-2 text-2xl font-bold text-slate-900">
              {carregando ? "…" : brl(totais.repasse ?? 0)}
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Escrow (repasse) dos pedidos com financeiro
            </p>
          </div>
          <div className="rounded-2xl border bg-white p-5">
            <div className="flex items-center gap-2 text-sm text-slate-500">
              <ShoppingBag className="h-4 w-4" /> Pedidos {ROTULO_PERIODO[periodo]}
            </div>
            <div className="mt-2 text-2xl font-bold text-slate-900">
              {carregando ? "…" : (totais.pedidos ?? 0)}
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Pedidos com financeiro no período · total com financeiro:{" "}
              {resumo?.totalPedidosComFinanceiro ?? 0}
              {resumo?.pedidosSemFinanceiro
                ? ` · ${resumo.pedidosSemFinanceiro} ainda sem financeiro`
                : ""}
            </p>
          </div>
        </div>

        <div className="overflow-x-auto rounded-2xl border bg-white">
          <div className="flex items-center gap-2 border-b px-5 py-4">
            <TrendingUp className="h-4 w-4 text-slate-500" />
            <h2 className="font-semibold text-slate-900">Por produto / SKU</h2>
            <span className="text-sm text-slate-500">
              margem estimada = repasse − custo dos produtos
            </span>
          </div>
          {carregando ? (
            <p className="p-5 text-sm text-slate-500">Carregando…</p>
          ) : porProduto.length === 0 ? (
            <p className="p-5 text-sm text-slate-500">
              Nenhum pedido com financeiro neste período.
            </p>
          ) : (
            <table className="w-full min-w-[980px] text-sm">
              <thead>
                <tr className="border-b text-left text-xs uppercase text-slate-500">
                  <th className="px-5 py-3">Produto / SKU</th>
                  <th className="px-3 py-3 text-right">Pedidos</th>
                  <th className="px-3 py-3 text-right">Qtd</th>
                  <th className="px-3 py-3 text-right">Receita</th>
                  <th className="px-3 py-3 text-right">Comissão</th>
                  <th className="px-3 py-3 text-right">Taxa serviço</th>
                  <th className="px-3 py-3 text-right">Frete líq.</th>
                  <th className="px-3 py-3 text-right">Repasse</th>
                  <th className="px-3 py-3 text-right">Custo total</th>
                  <th className="px-3 py-3 text-right">Margem</th>
                  <th className="px-3 py-3 text-right">Margem %</th>
                </tr>
              </thead>
              <tbody>
                {porProduto.map((linha) => (
                  <tr key={linha.sku} className="border-b last:border-0 hover:bg-slate-50">
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-2">
                        <Package className="h-4 w-4 shrink-0 text-slate-400" />
                        <div>
                          <div className="font-medium text-slate-900">
                            {linha.nomeProduto ?? linha.sku}
                          </div>
                          <div className="text-xs text-slate-500">{linha.sku}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right">{linha.pedidos}</td>
                    <td className="px-3 py-3 text-right">{linha.quantidade}</td>
                    <td className="px-3 py-3 text-right">{brl(linha.receita)}</td>
                    <td className="px-3 py-3 text-right">{brl(linha.comissao)}</td>
                    <td className="px-3 py-3 text-right">{brl(linha.taxaServico)}</td>
                    <td className="px-3 py-3 text-right">{brl(linha.freteLiquido)}</td>
                    <td className="px-3 py-3 text-right font-medium">{brl(linha.repasse)}</td>
                    <td className="px-3 py-3 text-right">
                      {linha.temCusto ? (
                        <span title={`Custo unitário: ${brl(linha.custoUnitario ?? 0)}`}>
                          {brl(linha.custoTotal ?? 0)}
                        </span>
                      ) : (
                        <span className="text-xs text-amber-600">sem custo cadastrado</span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-right">
                      {linha.temCusto && linha.margemReais !== null ? (
                        <span className={cn(linha.margemReais < 0 && "text-red-600")}>
                          {brl(linha.margemReais)}
                        </span>
                      ) : (
                        <span className="text-xs text-amber-600">sem custo cadastrado</span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-right">
                      {linha.temCusto && linha.margemPercentual !== null ? (
                        `${linha.margemPercentual.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`
                      ) : (
                        <span className="text-xs text-amber-600">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="border-t px-5 py-3 text-xs text-slate-500">
            Custo do produto: cadastro em Produtos (custo do produto + insumos +
            outros). Sem custo cadastrado, a margem não é calculada. Comissão de
            afiliado (AMS) já vem descontada no escrow quando a venda é por
            afiliado — o relatório detalhado por pedido depende de um app AMS
            separado (ver docs/afiliado-shopee.md).{" "}
            <Link href="/produtos" className="font-medium text-slate-900 underline">
              Cadastrar custos em Produtos
            </Link>
          </p>
        </div>
      </div>
    </TorresLayout>
  );
}
