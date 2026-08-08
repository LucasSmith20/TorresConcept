DO $$ BEGIN
  CREATE TYPE "ambiente_fiscal" AS ENUM ('homologacao', 'producao');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "status_nota_fiscal" AS ENUM ('processando', 'autorizada', 'erro', 'cancelada');
EXCEPTION WHEN duplicate_object THEN null; END $$;

ALTER TABLE "produtos" ADD COLUMN IF NOT EXISTS "ncm" varchar(10);

CREATE TABLE IF NOT EXISTS "configuracao_fiscal" (
  "id" serial PRIMARY KEY,
  "cnpj" varchar(20),
  "razaoSocial" varchar(255),
  "nomeFantasia" varchar(255),
  "inscricaoEstadual" varchar(20),
  "regimeTributario" integer NOT NULL DEFAULT 1,
  "logradouro" varchar(255),
  "numero" varchar(20),
  "complemento" varchar(100),
  "bairro" varchar(100),
  "municipio" varchar(100),
  "uf" varchar(2),
  "cep" varchar(10),
  "telefone" varchar(20),
  "email" varchar(320),
  "focusTokenHomologacao" text,
  "focusTokenProducao" text,
  "ambienteAtivo" "ambiente_fiscal" NOT NULL DEFAULT 'homologacao',
  "cfopInterno" varchar(10) NOT NULL DEFAULT '5102',
  "cfopInterestadual" varchar(10) NOT NULL DEFAULT '6102',
  "csosnPadrao" varchar(10) NOT NULL DEFAULT '102',
  "ncmPadrao" varchar(10),
  "naturezaOperacaoPadrao" varchar(150) NOT NULL DEFAULT 'Venda de mercadoria',
  "serieNfe" varchar(10) NOT NULL DEFAULT '1',
  "createdAt" timestamp NOT NULL DEFAULT now(),
  "updatedAt" timestamp NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "notas_fiscais" (
  "id" serial PRIMARY KEY,
  "pedidoId" integer NOT NULL,
  "ref" varchar(80) NOT NULL UNIQUE,
  "ambiente" "ambiente_fiscal" NOT NULL,
  "status" "status_nota_fiscal" NOT NULL DEFAULT 'processando',
  "numero" varchar(20),
  "serie" varchar(10),
  "chaveAcesso" varchar(60),
  "protocoloAutorizacao" varchar(60),
  "cpfCnpjDestinatario" varchar(20),
  "nomeDestinatario" varchar(255),
  "valorProdutos" decimal(10,2) NOT NULL,
  "valorFrete" decimal(10,2) NOT NULL DEFAULT '0.00',
  "valorDesconto" decimal(10,2) NOT NULL DEFAULT '0.00',
  "valorTotal" decimal(10,2) NOT NULL,
  "xmlUrl" text,
  "pdfUrl" text,
  "mensagemErro" text,
  "justificativaCancelamento" text,
  "dataEmissao" timestamp NOT NULL DEFAULT now(),
  "dataAutorizacao" timestamp,
  "dataCancelamento" timestamp,
  "criadoPorId" integer,
  "createdAt" timestamp NOT NULL DEFAULT now(),
  "updatedAt" timestamp NOT NULL DEFAULT now()
);
