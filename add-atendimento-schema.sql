DO $$ BEGIN
  CREATE TYPE "status_atendimento" AS ENUM ('aguardando_bot', 'respondida_bot', 'aguardando_humano', 'respondida_humano');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "remetente_mensagem_chat" AS ENUM ('comprador', 'loja', 'bot');
EXCEPTION WHEN duplicate_object THEN null; END $$;

CREATE TABLE IF NOT EXISTS "conversas_shopee" (
  "id" serial PRIMARY KEY,
  "shopId" varchar(50) NOT NULL,
  "conversationId" varchar(100) NOT NULL UNIQUE,
  "compradorUserId" varchar(50),
  "compradorUsername" varchar(100),
  "pedidoId" integer,
  "ultimaMensagem" text,
  "ultimaMensagemEm" timestamp,
  "naoLidas" integer NOT NULL DEFAULT 0,
  "statusAtendimento" "status_atendimento" NOT NULL DEFAULT 'aguardando_humano',
  "createdAt" timestamp NOT NULL DEFAULT now(),
  "updatedAt" timestamp NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "mensagens_shopee_chat" (
  "id" serial PRIMARY KEY,
  "conversationId" varchar(100) NOT NULL,
  "messageId" varchar(100) NOT NULL UNIQUE,
  "remetente" "remetente_mensagem_chat" NOT NULL,
  "conteudo" text,
  "createdAt" timestamp NOT NULL DEFAULT now()
);
