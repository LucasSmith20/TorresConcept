/**
 * Thin REST client for the Focus NFe API (https://doc.focusnfe.com.br).
 *
 * Auth: HTTP Basic where the "user" is the company token and the password
 * is an empty string — `Authorization: Basic base64(token + ":")`.
 *
 * Environments:
 *  - homologacao -> https://homologacao.focusnfe.com.br (sem validade fiscal, usado para testes)
 *  - producao    -> https://api.focusnfe.com.br (nota valida de verdade)
 */

export type FocusAmbiente = "homologacao" | "producao";

const BASE_URLS: Record<FocusAmbiente, string> = {
  homologacao: "https://homologacao.focusnfe.com.br",
  producao: "https://api.focusnfe.com.br",
};

function authHeader(token: string): string {
  return `Basic ${Buffer.from(`${token}:`).toString("base64")}`;
}

export type FocusNfeResponse = {
  status?: string; // "processando_autorizacao" | "autorizado" | "erro_autorizacao" | "cancelado" | ...
  status_sefaz?: string;
  mensagem_sefaz?: string;
  numero?: string | number;
  serie?: string | number;
  chave_nfe?: string;
  protocolo_autorizacao?: string;
  caminho_xml_nota_fiscal?: string;
  caminho_danfe?: string;
  erros?: { mensagem?: string; codigo?: string }[];
  mensagem?: string;
  [key: string]: unknown;
};

async function focusFetch(
  ambiente: FocusAmbiente,
  token: string,
  path: string,
  init: { method: "GET" | "POST" | "DELETE"; body?: unknown }
): Promise<{ ok: boolean; status: number; data: FocusNfeResponse }> {
  const url = `${BASE_URLS[ambiente]}${path}`;
  const res = await fetch(url, {
    method: init.method,
    headers: {
      Authorization: authHeader(token),
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: init.body ? JSON.stringify(init.body) : undefined,
  });

  let data: FocusNfeResponse = {};
  try {
    data = (await res.json()) as FocusNfeResponse;
  } catch {
    // resposta vazia ou nao-JSON (raro, mas nao deve quebrar o fluxo)
  }
  return { ok: res.ok, status: res.status, data };
}

/** Resolves the full URL for an XML/DANFE path returned by Focus NFe (they come as absolute or relative paths depending on the endpoint). */
export function resolveFocusUrl(ambiente: FocusAmbiente, path: string): string {
  if (!path) return path;
  if (path.startsWith("http")) return path;
  return `${BASE_URLS[ambiente]}${path.startsWith("/") ? "" : "/"}${path}`;
}

/** POST /v2/nfe?ref=... — envia a NF-e para autorizacao na SEFAZ. */
export async function emitirNfe(ambiente: FocusAmbiente, token: string, ref: string, payload: Record<string, unknown>) {
  return focusFetch(ambiente, token, `/v2/nfe?ref=${encodeURIComponent(ref)}`, {
    method: "POST",
    body: payload,
  });
}

/** GET /v2/nfe/{ref} — consulta o status atual de uma NF-e. */
export async function consultarNfe(ambiente: FocusAmbiente, token: string, ref: string) {
  return focusFetch(ambiente, token, `/v2/nfe/${encodeURIComponent(ref)}`, { method: "GET" });
}

/** DELETE /v2/nfe/{ref} — cancela uma NF-e ja autorizada (ate 24h, salvo excecao estadual). */
export async function cancelarNfe(ambiente: FocusAmbiente, token: string, ref: string, justificativa: string) {
  return focusFetch(ambiente, token, `/v2/nfe/${encodeURIComponent(ref)}`, {
    method: "DELETE",
    body: { justificativa },
  });
}
