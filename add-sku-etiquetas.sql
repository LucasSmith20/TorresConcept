-- Textos da etiqueta Torres por SKU (título + dica), com aprovação do admin.
-- Rodar UMA vez no Supabase: SQL Editor > New query > colar > Run.
create table if not exists public.sku_etiquetas (
  "sku"         varchar(100) primary key,
  "titulo"      varchar(120) not null,
  "dica"        text not null,
  "status"      varchar(20) not null default 'pendente',   -- pendente | aprovado | rejeitado
  "nomeShopee"  text,
  "origem"      varchar(30) not null default 'automatica', -- automatica | ia | manual
  "aprovadoPor" integer,
  "createdAt"   timestamp not null default now(),
  "updatedAt"   timestamp not null default now()
);
alter table public.sku_etiquetas enable row level security;

-- Os 2 SKUs que saíram como "Produto não mapeado" no lote de 14/12, já com sugestão para aprovar
insert into public.sku_etiquetas ("sku","titulo","dica","status","nomeShopee","origem") values
('MAY-CC-M500G', 'Máscara Crina e Cauda Maycrene 500g',
 'Massageie bem a raiz e o comprimento para ativar a Biotina; o fortalecimento evita a quebra das pontas, garantindo um crescimento saudável e muito firme.',
 'pendente', 'Máscara Crina E Cauda Maycrene 500g Hidratação Crescimento Cabelo Forte Com Queratina Biotina Pantenol', 'automatica'),
('VNC-2263-PAR', 'Corretor de Joanete Separador de Dedos (Par)',
 'Encaixe o protetor no dedão do pé, posicionando o separador entre os dedos e a proteção lateral sobre o joanete; pode ser usado com meias e calçados no dia a dia.',
 'pendente', 'Corretor De Joanete Separador De Dedos Silicone Alinhador Protetor Ortopedico Par Alivio Dor', 'automatica')
on conflict ("sku") do nothing;

-- Ajuste3 publicado 2026-12-14

-- deploy api
