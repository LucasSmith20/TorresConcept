/**
 * Registro central dos "módulos" (páginas/botões) do sistema, usado para
 * controlar o que cada colaborador não-admin enxerga na barra lateral.
 *
 * Administradores (`role === "admin"`) sempre veem tudo, independente de
 * `modulosAcesso`. Para todos os outros, a lista de módulos visíveis vem de
 * `user.modulosAcesso`; se estiver vazio/nulo (usuário recém-criado, ou
 * criado antes desta feature existir), cai no preset padrão do perfil dele.
 *
 * Isto cobre apenas o que aparece na interface. Rotas realmente sensíveis
 * (Financeiro, Pagamentos, Notas Fiscais, Integrações, API, Usuários)
 * continuam bloqueadas no backend por `role === "admin"`, então mesmo que
 * alguém adicione o módulo manualmente não muda nada — só admin acessa.
 */

export interface ModuloInfo {
  key: string;
  label: string;
}

// Módulos que qualquer perfil pode, em tese, receber (o que muda é o preset
// padrão por perfil abaixo). Não inclui os módulos admin-only — esses
// dependem só do "Nível de Acesso" (role), não desta lista.
export const MODULOS_CONFIGURAVEIS: ModuloInfo[] = [
  { key: "dashboard", label: "Dashboard" },
  { key: "etiquetas", label: "Etiquetas" },
  { key: "expedicao", label: "Expedição" },
  { key: "produtos", label: "Produtos" },
  { key: "estoque", label: "Estoque" },
  { key: "recompras", label: "Recompras" },
  { key: "ponto", label: "Meu Ponto" },
  { key: "chat", label: "Chat da Equipa" },
  { key: "atendimento", label: "Atendimento (chat com compradores)" },
  { key: "fornecedores", label: "Fornecedores" },
  { key: "recibos", label: "Recibos" },
];

export const DEFAULT_MODULOS_POR_PERFIL: Record<string, string[]> = {
  // Admin nunca usa esta lista (role="admin" já libera tudo), mas mantemos
  // completo por segurança caso um dia role e perfilAcesso se descolem.
  admin: MODULOS_CONFIGURAVEIS.map((m) => m.key),
  // Equipa de expedição/estoque no dia a dia: pedidos, etiquetas, estoque —
  // sem financeiro, integrações ou dados de outros colaboradores.
  auxiliar: ["dashboard", "etiquetas", "expedicao", "produtos", "estoque", "recompras", "ponto", "chat", "fornecedores"],
  // Freelancer pontual: só o essencial para separar e despachar pedidos.
  freelance: ["dashboard", "etiquetas", "expedicao", "ponto", "chat"],
  // Perfil doméstico: sem acesso operacional da loja, só o ponto e o chat.
  domestica: ["ponto", "chat"],
};

export function modulosVisiveisParaUsuario(user: { role?: string; perfilAcesso?: string | null; modulosAcesso?: string[] | null } | null | undefined): string[] {
  if (!user) return [];
  if (user.role === "admin") return MODULOS_CONFIGURAVEIS.map((m) => m.key);
  if (user.modulosAcesso && user.modulosAcesso.length > 0) return user.modulosAcesso;
  return DEFAULT_MODULOS_POR_PERFIL[user.perfilAcesso ?? "auxiliar"] ?? DEFAULT_MODULOS_POR_PERFIL.auxiliar;
}
