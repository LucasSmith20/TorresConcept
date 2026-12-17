-- Fase 0 do write-back Shopee — de-para de PREÇO.
-- precoListaShopee é o preço de lista (marketing) por variação que, nas fases
-- seguintes, alimentará o original_price via update_price. Nasce semeado do
-- original_price atual do espelho (precoOriginal) e depois é editável no ERP:
-- a sync NUNCA o sobrescreve (ver upsertAnuncioVariacao em server/db.ts).
ALTER TABLE "anuncio_variacoes"
  ADD COLUMN IF NOT EXISTS "precoListaShopee" numeric(10, 2);

UPDATE "anuncio_variacoes"
SET "precoListaShopee" = "precoOriginal"
WHERE "precoListaShopee" IS NULL
  AND "precoOriginal" IS NOT NULL;
