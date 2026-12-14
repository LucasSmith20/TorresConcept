import { useSyncExternalStore } from "react";

export type PlataformaId = "todas" | "shopee" | "mercado_livre" | "tiktok" | "outro";

export interface PlataformaInfo {
  id: PlataformaId;
  label: string;
  curto: string;
  cor: string;
  corTexto?: string;
  detalhe?: string;
  emBreve?: boolean;
}

export const PLATAFORMAS: PlataformaInfo[] = [
  { id: "todas", label: "Todas as lojas", curto: "Todas", cor: "#c56f14" },
  { id: "shopee", label: "Shopee", curto: "Shopee", cor: "#EE4D2D" },
  { id: "mercado_livre", label: "Mercado Livre", curto: "Mercado Livre", cor: "#FFE600", corTexto: "#2D3277", emBreve: true },
  { id: "tiktok", label: "TikTok Shop", curto: "TikTok", cor: "#000000", detalhe: "#25F4EE", emBreve: true },
];

export function infoPlataforma(id: string | null | undefined): PlataformaInfo {
  const encontrada = PLATAFORMAS.find((p) => p.id === id);
  if (encontrada) return encontrada;
  if (id === "outro") return { id: "outro", label: "Outra loja", curto: "Outra", cor: "#8a8578" };
  return PLATAFORMAS[0];
}

const CHAVE = "tc.plataforma";

function lerInicial(): PlataformaId {
  try {
    const v = localStorage.getItem(CHAVE);
    if (v === "shopee" || v === "mercado_livre" || v === "tiktok" || v === "outro") return v;
  } catch {}
  return "todas";
}

let atual: PlataformaId = lerInicial();
const ouvintes = new Set<() => void>();

function notificar() {
  ouvintes.forEach((fn) => fn());
}

export function setPlataforma(p: PlataformaId) {
  atual = p;
  try {
    localStorage.setItem(CHAVE, p);
  } catch {}
  notificar();
}

function assinar(fn: () => void) {
  ouvintes.add(fn);
  return () => {
    ouvintes.delete(fn);
  };
}

function snapshot() {
  return atual;
}

function snapshotServidor(): PlataformaId {
  return "todas";
}

export function usePlataforma(): [PlataformaId, (p: PlataformaId) => void] {
  const valor = useSyncExternalStore(assinar, snapshot, snapshotServidor);
  return [valor, setPlataforma];
}

export function usePlataformaValor(): PlataformaId {
  return useSyncExternalStore(assinar, snapshot, snapshotServidor);
}
