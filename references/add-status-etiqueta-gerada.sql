-- Novo status de pedido "Etiqueta Gerada" (Expedição).
-- Rodar UMA vez no Supabase: SQL Editor > New query > colar > Run.
-- Fluxo: Em Separação → Etiqueta Gerada → Etiqueta Impressa → Separado → Embalado → Despachado
alter type status_pedido add value if not exists 'etiqueta_gerada' before 'etiqueta_impressa';
