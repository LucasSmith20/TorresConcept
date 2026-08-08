DO $$ BEGIN
  CREATE TYPE "status_resposta_avaliacao" AS ENUM ('sem_resposta', 'pendente', 'enviada', 'dispensada');
EXCEPTION WHEN duplicate_object THEN null; END $$;

CREATE TABLE IF NOT EXISTS "avaliacoes_shopee" (
  "id" serial PRIMARY KEY,
  "shopId" varchar(50) NOT NULL,
  "commentId" varchar(100) NOT NULL UNIQUE,
  "orderSn" varchar(100),
  "itemId" varchar(50),
  "nomeProduto" varchar(255),
  "compradorUsername" varchar(100),
  "nota" integer NOT NULL,
  "comentario" text,
  "respostaSugerida" text,
  "respostaStatus" "status_resposta_avaliacao" NOT NULL DEFAULT 'sem_resposta',
  "respostaLoja" text,
  "respostaEnviadaEm" timestamp,
  "respostaEnviadaPorId" integer,
  "dataAvaliacao" timestamp,
  "createdAt" timestamp NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "configuracao_respostas_avaliacao" (
  "id" serial PRIMARY KEY,
  "ativo" boolean NOT NULL DEFAULT true,
  "templatePositivo" text DEFAULT 'Olá {cliente}! Muito obrigado pela sua avaliação e por escolher a Torres Concept 💛 Ficamos muito felizes que tenha gostado do(a) {produto}. Esperamos vê-lo(a) novamente em breve!',
  "templateNeutro" text DEFAULT 'Olá {cliente}, obrigado pelo seu feedback sobre o(a) {produto}! Se tiver qualquer dúvida ou sugestão, estamos à disposição para ajudar.',
  "templateNegativo" text DEFAULT 'Olá {cliente}, sentimos muito que sua experiência com o(a) {produto} não tenha sido a melhor. Queremos resolver isso — por favor, entre em contato conosco pelo chat da Shopee para que possamos ajudar.',
  "updatedAt" timestamp NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "mensagens_chat" (
  "id" serial PRIMARY KEY,
  "usuarioId" integer NOT NULL,
  "mensagem" text NOT NULL,
  "createdAt" timestamp NOT NULL DEFAULT now()
);
