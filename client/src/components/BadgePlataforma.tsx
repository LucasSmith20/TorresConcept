import { infoPlataforma } from "@/lib/plataforma";
import { cn } from "@/lib/utils";

export function BadgePlataforma({ plataforma, className }: { plataforma?: string | null; className?: string }) {
  if (!plataforma) return null;
  const info = infoPlataforma(plataforma);
  const claro = info.id === "mercado_livre";
  return (
    <span
      className={cn("inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-bold border shadow-sm whitespace-nowrap", className)}
      style={{ backgroundColor: info.cor, color: claro ? "#2D3277" : "#ffffff", borderColor: "rgba(23,21,15,0.08)" }}
      title={info.label}
    >
      <span
        className="w-1.5 h-1.5 rounded-full shrink-0"
        style={{ backgroundColor: info.detalhe || (claro ? "#2D3277" : "rgba(255,255,255,0.9)") }}
      />
      {info.curto}
    </span>
  );
}
