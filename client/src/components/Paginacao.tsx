import { useEffect, useMemo, useState, type ChangeEvent } from "react";
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";

/**
 * Paginação reutilizável das telas de lista (pedido do Lucas, 16/12/2026).
 *
 * Destino no repo: client/src/components/Paginacao.tsx
 *
 * Uso típico (lista 100% no cliente, já filtrada):
 *
 *   const pag = usePaginacao(filtered, { resetKey: `${search}|${statusFilter}` });
 *   ...
 *   {pag.itensPagina.map((item) => (...))}
 *   <Paginacao
 *     pagina={pag.pagina}
 *     totalPaginas={pag.totalPaginas}
 *     onPaginaChange={pag.setPagina}
 *     porPagina={pag.porPagina}
 *     onPorPaginaChange={pag.setPorPagina}
 *     inicio={pag.inicio}
 *     fim={pag.fim}
 *     total={pag.total}
 *   />
 *
 * - O seletor oferece 10 / 20 / 30 / 40 itens por página (escolha do usuário).
 * - `resetKey`: quando muda (busca/filtro/aba), volta para a página 1.
 * - Se a lista encolher (ex.: filtro novo), a página é limitada à última
 *   página válida automaticamente — nunca mostra página vazia fantasma.
 * - Paginar SÓ a renderização: seleções em lote, contadores e "selecionar
 *   todos" continuam usando o array completo filtrado.
 */

export const OPCOES_POR_PAGINA: readonly number[] = [10, 20, 30, 40];

export interface PaginacaoEstado<T> {
  pagina: number;
  setPagina: (pagina: number) => void;
  porPagina: number;
  setPorPagina: (porPagina: number) => void;
  totalPaginas: number;
  itensPagina: T[];
  /** Índice (1-based) do primeiro item visível; 0 quando a lista está vazia. */
  inicio: number;
  /** Índice (1-based) do último item visível. */
  fim: number;
  total: number;
}

export function usePaginacao<T>(
  itens: readonly T[],
  opcoes?: { padrao?: number; resetKey?: string }
): PaginacaoEstado<T> {
  const [paginaBruta, setPagina] = useState(1);
  const [porPaginaBruto, setPorPaginaBruto] = useState(opcoes?.padrao ?? 20);
  const resetKey = opcoes?.resetKey;

  // Busca/filtro/aba mudou -> volta para a primeira página.
  useEffect(() => {
    setPagina(1);
  }, [resetKey]);

  const total = itens.length;
  const totalPaginas = Math.max(1, Math.ceil(total / porPaginaBruto));
  const pagina = Math.min(paginaBruta, totalPaginas);
  const inicio = total === 0 ? 0 : (pagina - 1) * porPaginaBruto + 1;
  const fim = Math.min(total, pagina * porPaginaBruto);

  const itensPagina = useMemo(
    () => itens.slice((pagina - 1) * porPaginaBruto, pagina * porPaginaBruto),
    [itens, pagina, porPaginaBruto]
  );

  const setPorPagina = (n: number) => {
    setPorPaginaBruto(n);
    setPagina(1);
  };

  return {
    pagina,
    setPagina,
    porPagina: porPaginaBruto,
    setPorPagina,
    totalPaginas,
    itensPagina,
    inicio,
    fim,
    total,
  };
}

/** Monta a sequência de páginas exibida: 1 … 4 5 6 … 12 (janela em torno da atual). */
function sequenciaPaginas(pagina: number, totalPaginas: number): (number | "…")[] {
  if (totalPaginas <= 7) {
    return Array.from({ length: totalPaginas }, (_, i) => i + 1);
  }
  const paginas = new Set<number>([1, 2, totalPaginas - 1, totalPaginas, pagina - 1, pagina, pagina + 1]);
  const ordenadas = [...paginas].filter((p) => p >= 1 && p <= totalPaginas).sort((a, b) => a - b);
  const resultado: (number | "…")[] = [];
  let anterior = 0;
  for (const p of ordenadas) {
    if (anterior && p - anterior > 1) resultado.push("…");
    resultado.push(p);
    anterior = p;
  }
  return resultado;
}

export interface PaginacaoProps {
  pagina: number;
  totalPaginas: number;
  onPaginaChange: (pagina: number) => void;
  porPagina: number;
  onPorPaginaChange: (porPagina: number) => void;
  inicio: number;
  fim: number;
  total: number;
}

const btnBase =
  "inline-flex h-8 min-w-8 items-center justify-center rounded-md border border-slate-200 bg-white px-2 text-sm text-slate-600 transition hover:bg-slate-50 disabled:pointer-events-none disabled:opacity-40";
const btnAtivo =
  "inline-flex h-8 min-w-8 items-center justify-center rounded-md border border-amber-500 bg-amber-500 px-2 text-sm font-semibold text-white";

export function Paginacao({
  pagina,
  totalPaginas,
  onPaginaChange,
  porPagina,
  onPorPaginaChange,
  inicio,
  fim,
  total,
}: PaginacaoProps) {
  if (total === 0) return null;

  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-slate-500">
        Mostrando <span className="font-medium text-slate-700">{inicio}</span>–
        <span className="font-medium text-slate-700">{fim}</span> de{" "}
        <span className="font-medium text-slate-700">{total}</span>
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2 text-sm text-slate-500">
          Por página
          <select
            value={porPagina}
            onChange={(e: ChangeEvent<HTMLSelectElement>) => onPorPaginaChange(Number(e.target.value))}
            className="h-8 rounded-md border border-slate-200 bg-white px-2 text-sm text-slate-700 outline-none focus:border-amber-500"
          >
            {OPCOES_POR_PAGINA.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>

        <div className="flex items-center gap-1">
          <button
            type="button"
            className={btnBase}
            disabled={pagina <= 1}
            onClick={() => onPaginaChange(1)}
            aria-label="Primeira página"
          >
            <ChevronsLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            className={btnBase}
            disabled={pagina <= 1}
            onClick={() => onPaginaChange(pagina - 1)}
            aria-label="Página anterior"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          {sequenciaPaginas(pagina, totalPaginas).map((p, i) =>
            p === "…" ? (
              <span key={`ret-${i}`} className="px-1 text-sm text-slate-400">
                …
              </span>
            ) : (
              <button
                key={p}
                type="button"
                className={p === pagina ? btnAtivo : btnBase}
                onClick={() => onPaginaChange(p)}
                aria-current={p === pagina ? "page" : undefined}
              >
                {p}
              </button>
            )
          )}

          <button
            type="button"
            className={btnBase}
            disabled={pagina >= totalPaginas}
            onClick={() => onPaginaChange(pagina + 1)}
            aria-label="Próxima página"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            className={btnBase}
            disabled={pagina >= totalPaginas}
            onClick={() => onPaginaChange(totalPaginas)}
            aria-label="Última página"
          >
            <ChevronsRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
