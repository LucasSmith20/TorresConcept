# Deploy — Torres Concept ERP (independente do Manus)

Stack: **GitHub** (código) → **Vercel** (frontend, grátis) → **Render** (backend, grátis) → **Supabase** (Postgres + Storage, grátis).

---

## 1. GitHub

```bash
cd torres-concept
git init
git add .
git commit -m "Torres Concept ERP — independente do Manus"
git branch -M main
git remote add origin https://github.com/LucasSmith20/TorresConcept.git
git push -u origin main
```

> ⚠️ **O repositório está público.** O script `seed-users.ts` foi corrigido para não ter senhas fixas (agora gera senhas aleatórias ou lê de variáveis de ambiente), mas de qualquer forma recomendo tornar o repo **privado** em Settings → Danger Zone → Change visibility, já que é o código de gestão real do seu negócio.

---

## 2. Supabase (banco de dados + storage)

1. Acesse [supabase.com](https://supabase.com) → **New Project**.
2. Guarde a senha do banco escolhida na criação.
3. **Project Settings → Database → Connection string** → aba **"Transaction pooler"** → copie a URL. Essa é a sua `DATABASE_URL`.
4. **Project Settings → Storage → S3 Connection** → crie uma chave de acesso. Isso dá `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`.
5. **Storage → Buckets** → crie um bucket chamado `torres-concept`, marcado como **público** (mais simples — imagens de produto, etiquetas e recibos).
   - `S3_PUBLIC_URL` = `https://<project-ref>.supabase.co/storage/v1/object/public/torres-concept`
6. Depois de configurar as variáveis no Render (próximo passo), rode localmente ou via Render Shell:
   ```bash
   npm run db:push      # cria todas as tabelas no Postgres
   npx tsx seed-users.ts  # cria os utilizadores iniciais (mostra as senhas geradas uma vez)
   ```

---

## 3. Render (backend)

1. [render.com](https://render.com) → **New → Blueprint** → conecte o repositório `TorresConcept` (o `render.yaml` já está no repo, o Render lê a configuração automaticamente).
2. Preencha as variáveis marcadas `sync: false` no dashboard do serviço:
   - `DATABASE_URL` (do Supabase)
   - `CORS_ORIGINS` (a URL do Vercel, preenche depois do passo 4 — pode deixar `*` temporariamente)
   - `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_BUCKET=torres-concept`, `S3_PUBLIC_URL`
   - `JWT_SECRET` é gerado automaticamente pelo Render.
3. Deploy. Anote a URL pública, ex: `https://torres-concept-api.onrender.com`.

> Nota: o plano gratuito do Render "dorme" após 15 min sem uso e demora ~30s para acordar no primeiro pedido — normal em free tier.

---

## 4. Vercel (frontend)

1. [vercel.com](https://vercel.com) → **Add New → Project** → importe o repositório `TorresConcept`.
2. O `vercel.json` já configura build/output automaticamente.
3. Em **Environment Variables**, adicione:
   - `VITE_API_URL` = a URL do Render do passo 3 (ex: `https://torres-concept-api.onrender.com`, **sem barra no final**).
4. Deploy. Anote a URL, ex: `https://torres-concept.vercel.app`.
5. Volte ao Render e atualize `CORS_ORIGINS` com essa URL exata, depois faça redeploy do backend.

---

## 5. Primeiro acesso

Acesse a URL do Vercel → `/login` → use um dos utilizadores criados pelo `seed-users.ts` (as senhas foram impressas no terminal quando rodou o script — guarde-as, não aparecem de novo).

---

## O que mudou em relação à versão Manus

- **Autenticação**: sessão via JWT assinado (lib `jose`), sem depender de nenhum servidor OAuth externo.
- **Storage**: qualquer S3 compatível (Supabase Storage, AWS S3, R2, MinIO) via `@aws-sdk/client-s3`, em vez do proxy "Forge" do Manus.
- **Banco de dados**: schema convertido de MySQL para Postgres (Drizzle `pg-core`), pronto para Supabase.
- **Frontend e backend**: agora são dois deploys independentes (Vercel + Render) comunicando via `VITE_API_URL` e CORS, em vez de um único processo Manus.
- Alguns arquivos do template original da Manus (chat de IA, integrações de imagem/voz, mapas) não eram usados pelo Torres Concept e foram desativados — estão listados no `.gitignore` e podem ser apagados livremente quando você tiver o repositório localmente.
