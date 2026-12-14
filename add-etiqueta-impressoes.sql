-- Trava de impressão de etiquetas (Expedição).
-- Rodar UMA vez no Supabase: SQL Editor > New query > colar > Run.
create table if not exists public.etiqueta_impressoes (
  "pedidoId"          integer primary key,
  "impressaEm"        timestamp not null default now(),
  "usuarioId"         integer,
  "vezes"             integer not null default 1,
  "ultimaImpressaoEm" timestamp not null default now(),
  "ultimoMotivo"      text
);

-- o backend acessa direto pelo DATABASE_URL; RLS ligado sem policies
-- impede leitura/escrita pela API pública do Supabase
alter table public.etiqueta_impressoes enable row level security;
