export const ENV = {
  // Arbitrary app identifier embedded in the session JWT payload.
  appId: process.env.APP_ID ?? "torres-concept",
  // Secret used to sign/verify session JWTs. MUST be set in production.
  jwtSecret: process.env.JWT_SECRET ?? "",
  // Postgres connection string (Supabase, Neon, Railway, etc.)
  databaseUrl: process.env.DATABASE_URL ?? "",
  isProduction: process.env.NODE_ENV === "production",
  // Comma-separated list of allowed CORS origins for the deployed frontend
  // (e.g. "https://torres-concept.vercel.app,https://app.torresconcept.com").
  corsOrigins: (process.env.CORS_ORIGINS ?? "").split(",").map((o) => o.trim()).filter(Boolean),
  // S3-compatible object storage (works with Supabase Storage, AWS S3, R2, etc.)
  s3: {
    endpoint: process.env.S3_ENDPOINT ?? "",
    region: process.env.S3_REGION ?? "auto",
    accessKeyId: process.env.S3_ACCESS_KEY_ID ?? "",
    secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? "",
    bucket: process.env.S3_BUCKET ?? "",
    // Public base URL used to build download links (e.g. Supabase Storage
    // public bucket URL: https://<project>.supabase.co/storage/v1/object/public/<bucket>)
    publicUrl: process.env.S3_PUBLIC_URL ?? "",
  },
  // Shopee Open Platform (official OAuth integration).
  shopee: {
    partnerId: process.env.SHOPEE_PARTNER_ID ?? "",
    partnerKey: process.env.SHOPEE_PARTNER_KEY ?? "",
    // Live Push Partner Key gerada em Push Mechanism > Set Push no console
    // do Open Platform. É ela que a Shopee usa para assinar as notificações
    // push (HMAC-SHA256). Enquanto estiver vazia, o push é validado com a
    // Partner Key da API (fallback); configure-a no Vercel quando gerar a
    // chave no console para que os pushes reais sejam aceitos.
    pushPartnerKey: process.env.SHOPEE_PUSH_PARTNER_KEY ?? "",
    // "sandbox" (test) or "producao" (live). Defaults to sandbox for safety.
    ambiente: (process.env.SHOPEE_ENV === "producao" ? "producao" : "sandbox") as "sandbox" | "producao",
    // "global" (default) or "br" (Brazil-specific auth domain).
    regiao: (process.env.SHOPEE_REGION ?? "global") as "global" | "br",
    // Must exactly match the Redirect URL domain configured in the Shopee app.
    redirectUrl: process.env.SHOPEE_REDIRECT_URL ?? "",
    // Base URL of the deployed frontend, used to redirect the seller back
    // to the Integrações screen after the OAuth callback completes.
    frontendUrl: process.env.FRONTEND_URL ?? "",
    // Opcional: URL de um proxy HTTP(S) com IP de saída fixo (ex:
    // "http://usuario:senha@1.2.3.4:8080"), usado apenas nas chamadas
    // servidor-a-servidor pra API da Shopee — necessário pro IP Whitelist
    // exigido pra acessar dados sensíveis (endereço/telefone/CPF do
    // comprador) em produção. Se vazio, as chamadas saem direto (sem proxy),
    // como hoje — comportamento inalterado em sandbox/dev.
    proxyUrl: process.env.SHOPEE_PROXY_URL ?? "",
  },
  // Focus NFe (emissão de NF-e). Tokens ficam salvos na tabela
  // configuracao_fiscal via UI; estas envs servem como fallback/override.
  nfe: {
    tokenHomologacao: process.env.FOCUS_NFE_TOKEN_HOMOLOGACAO ?? "",
    tokenProducao: process.env.FOCUS_NFE_TOKEN_PRODUCAO ?? "",
  },
};
