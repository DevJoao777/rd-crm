CREATE TYPE "public"."proposta_status" AS ENUM('aberta', 'contraproposta', 'aceita', 'recusada', 'cancelada', 'substituida');--> statement-breakpoint
CREATE TABLE "investimentos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"mes" date NOT NULL,
	"origem" "origem" DEFAULT 'meta_form' NOT NULL,
	"campanha" text DEFAULT '' NOT NULL,
	"valor" numeric(14, 2) NOT NULL,
	"criado_por_id" uuid,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "propostas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"oportunidade_id" uuid NOT NULL,
	"imovel_id" uuid NOT NULL,
	"valor" numeric(14, 2) NOT NULL,
	"valor_anunciado" numeric(14, 2) NOT NULL,
	"forma_pagamento" "forma_pagamento",
	"entrada" numeric(14, 2),
	"valor_permuta" numeric(14, 2),
	"permuta_descricao" text,
	"condicoes" text,
	"valida_ate" date,
	"status" "proposta_status" DEFAULT 'aberta' NOT NULL,
	"valor_contraproposta" numeric(14, 2),
	"valor_fechado" numeric(14, 2),
	"motivo_recusa" text,
	"respondida_em" timestamp with time zone,
	"criado_por_id" uuid,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "investimentos" ADD CONSTRAINT "investimentos_criado_por_id_usuarios_id_fk" FOREIGN KEY ("criado_por_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "propostas" ADD CONSTRAINT "propostas_oportunidade_id_oportunidades_id_fk" FOREIGN KEY ("oportunidade_id") REFERENCES "public"."oportunidades"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "propostas" ADD CONSTRAINT "propostas_imovel_id_imoveis_id_fk" FOREIGN KEY ("imovel_id") REFERENCES "public"."imoveis"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "propostas" ADD CONSTRAINT "propostas_criado_por_id_usuarios_id_fk" FOREIGN KEY ("criado_por_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "investimentos_mes_origem_campanha_uidx" ON "investimentos" USING btree ("mes","origem","campanha");--> statement-breakpoint
CREATE INDEX "propostas_oportunidade_idx" ON "propostas" USING btree ("oportunidade_id");--> statement-breakpoint
CREATE INDEX "propostas_status_idx" ON "propostas" USING btree ("status");