-- Fila de etiquetas sem pedido (órfãs): guarda o PDF até o pedido entrar no sistema.
-- Rodar UMA vez no Supabase: SQL Editor > New query > colar > Run.
create table if not exists public.etiquetas_orfas (
  "id" serial primary key,
  "numeroPedido" varchar(100),
  "numeroRastreio" varchar(100),
  "clienteNome" text,
  "pdfUrl" text not null,
  "pdfKey" text,
  "nomeArquivo" varchar(255),
  "status" varchar(20) not null default 'aguardando', -- aguardando | vinculada
  "pedidoId" integer,
  "createdAt" timestamp not null default now(),
  "vinculadaEm" timestamp
);
alter table public.etiquetas_orfas enable row level security;
-- deploy orfas 2026-12-14
