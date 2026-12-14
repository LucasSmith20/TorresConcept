import { PLATAFORMAS, usePlataforma, type PlataformaId } from "@/lib/plataforma";
import { cn } from "@/lib/utils";
import { ChevronDown, X } from "lucide-react";

export function SeletorLoja({ filtro = "ativo" }: { filtro?: "ativo" | "compartilhado" }) {
  const [plataforma, setPlataforma] = usePlataforma();
  const compartilhado = filtro === "compartilhado";
  const ativa = PLATAFORMAS.find((p) => p.id === plataforma) || PLATAFORMAS[0];
  return (
    <div className="flex items-center gap-2" title={compartilhado ? "Este módulo é compartilhado entre todas as lojas" : undefined}>
      <div className={cn("hidden sm:flex items-center gap-1 p-1 rounded-full bg-white border border-[#e9e2cf] shadow-[0_2px_12px_rgba(23,21,15,0.06)]", compartilhado && "opacity-50 pointer-events-none")} role="tablist" aria-label="Filtrar por loja">
        {PLATAFORMAS.map((p) => {
          const sel = plataforma === p.id;
          return (
            <button key={p.id} type="button" role="tab" aria-selected={sel} title={p.emBreve ? p.label + " — em breve" : p.label} onClick={() => setPlataforma(p.id)} className={cn("relative flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition-all duration-300", sel ? "shadow-md" : "text-[#17150f]/60 hover:text-[#17150f]")} style={sel ? { background: p.id === "todas" ? "linear-gradient(135deg,#f6bd5c,#e8a33d 45%,#dd7f1d 75%,#c56f14)" : p.cor, color: p.id === "mercado_livre" ? "#2D3277" : "#ffffff" } : undefined}>
              <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: p.id === "todas" ? "#c56f14" : p.cor, boxShadow: "inset 0 0 0 1px rgba(23,21,15,0.15)" }} />
              <span className="hidden md:inline">{p.curto}</span>
              {p.emBreve ? <span className="hidden xl:inline text-[9px] font-extrabold uppercase tracking-wide opacity-70">em breve</span> : null}
            </button>
          );
        })}
      </div>
      <div className={cn("sm:hidden relative", compartilhado && "opacity-50 pointer-events-none")}>
        <select value={plataforma} onChange={(e) => setPlataforma(e.target.value as PlataformaId)} className="appearance-none pl-3 pr-8 py-2 rounded-full bg-white border border-[#e9e2cf] text-xs font-bold text-[#17150f] shadow-sm" aria-label="Filtrar por loja">
          {PLATAFORMAS.map((p) => (
            <option key={p.id} value={p.id}>{p.label}{p.emBreve ? " (em breve)" : ""}</option>
          ))}
        </select>
        <ChevronDown className="w-3.5 h-3.5 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-[#17150f]/50" />
      </div>
      {!compartilhado && plataforma !== "todas" ? (
        <button type="button" onClick={() => setPlataforma("todas")} className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#17150f] text-white text-[11px] font-bold shadow hover:bg-black transition" title="Limpar filtro de loja">
          Filtrando: {ativa.curto} <X className="w-3 h-3" />
        </button>
      ) : null}
    </div>
  );
}
