CREATE TYPE "public"."canal_mensagem" AS ENUM('whatsapp', 'email');--> statement-breakpoint
CREATE TABLE "cadencia_regras" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"etapa" "etapa" NOT NULL,
	"dias_uteis" integer NOT NULL,
	"hora" integer DEFAULT 10 NOT NULL,
	"titulo" text NOT NULL,
	"para" text DEFAULT 'responsavel' NOT NULL,
	"ativo" boolean DEFAULT true NOT NULL,
	"ordem" integer DEFAULT 0 NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "configuracoes" (
	"chave" text PRIMARY KEY NOT NULL,
	"valor" text NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "documentos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lead_id" uuid,
	"imovel_id" uuid,
	"categoria" text NOT NULL,
	"nome" text NOT NULL,
	"caminho" text NOT NULL,
	"mime" text NOT NULL,
	"tamanho" integer NOT NULL,
	"enviado_por_id" uuid,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "integracao_mapeamentos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"fonte" text DEFAULT 'meta' NOT NULL,
	"tipo" text NOT NULL,
	"chave" text NOT NULL,
	"rotulo" text,
	"imovel_id" uuid NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "modelos_mensagem" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nome" text NOT NULL,
	"canal" "canal_mensagem" NOT NULL,
	"etapa" "etapa",
	"assunto" text,
	"corpo" text NOT NULL,
	"ativo" boolean DEFAULT true NOT NULL,
	"ordem" integer DEFAULT 0 NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "push_inscricoes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"usuario_id" uuid NOT NULL,
	"endpoint" text NOT NULL,
	"p256dh" text NOT NULL,
	"auth" text NOT NULL,
	"dispositivo" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "push_inscricoes_endpoint_unique" UNIQUE("endpoint")
);
--> statement-breakpoint
CREATE TABLE "webhook_eventos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"fonte" text NOT NULL,
	"externo_id" text,
	"payload" jsonb NOT NULL,
	"status" text DEFAULT 'recebido' NOT NULL,
	"erro" text,
	"oportunidade_id" uuid,
	"recebido_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "oportunidades" ALTER COLUMN "imovel_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "imoveis" ADD COLUMN "tour_virtual_url" text;--> statement-breakpoint
ALTER TABLE "imoveis" ADD COLUMN "video_url" text;--> statement-breakpoint
ALTER TABLE "oportunidades" ADD COLUMN "imovel_identificado_por" text;--> statement-breakpoint
ALTER TABLE "oportunidades" ADD COLUMN "sla_alertado_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "tarefas" ADD COLUMN "regra_id" uuid;--> statement-breakpoint
ALTER TABLE "tarefas" ADD COLUMN "visita_id" uuid;--> statement-breakpoint
ALTER TABLE "visitas" ADD COLUMN "duracao_min" integer DEFAULT 60 NOT NULL;--> statement-breakpoint
ALTER TABLE "visitas" ADD COLUMN "temperatura" "temperatura";--> statement-breakpoint
ALTER TABLE "visitas" ADD COLUMN "objecoes" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "visitas" ADD COLUMN "objecoes_detalhe" text;--> statement-breakpoint
ALTER TABLE "visitas" ADD COLUMN "proximo_passo" text;--> statement-breakpoint
ALTER TABLE "visitas" ADD COLUMN "feedback" text;--> statement-breakpoint
ALTER TABLE "visitas" ADD COLUMN "realizada_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "visitas" ADD COLUMN "registrado_por_id" uuid;--> statement-breakpoint
ALTER TABLE "documentos" ADD CONSTRAINT "documentos_lead_id_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."leads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documentos" ADD CONSTRAINT "documentos_imovel_id_imoveis_id_fk" FOREIGN KEY ("imovel_id") REFERENCES "public"."imoveis"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documentos" ADD CONSTRAINT "documentos_enviado_por_id_usuarios_id_fk" FOREIGN KEY ("enviado_por_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "integracao_mapeamentos" ADD CONSTRAINT "integracao_mapeamentos_imovel_id_imoveis_id_fk" FOREIGN KEY ("imovel_id") REFERENCES "public"."imoveis"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "push_inscricoes" ADD CONSTRAINT "push_inscricoes_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "webhook_eventos" ADD CONSTRAINT "webhook_eventos_oportunidade_id_oportunidades_id_fk" FOREIGN KEY ("oportunidade_id") REFERENCES "public"."oportunidades"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "documentos_lead_idx" ON "documentos" USING btree ("lead_id");--> statement-breakpoint
CREATE INDEX "documentos_imovel_idx" ON "documentos" USING btree ("imovel_id");--> statement-breakpoint
CREATE UNIQUE INDEX "integracao_mapeamentos_uidx" ON "integracao_mapeamentos" USING btree ("fonte","tipo","chave");--> statement-breakpoint
CREATE UNIQUE INDEX "webhook_eventos_externo_uidx" ON "webhook_eventos" USING btree ("fonte","externo_id");--> statement-breakpoint
ALTER TABLE "tarefas" ADD CONSTRAINT "tarefas_regra_id_cadencia_regras_id_fk" FOREIGN KEY ("regra_id") REFERENCES "public"."cadencia_regras"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tarefas" ADD CONSTRAINT "tarefas_visita_id_visitas_id_fk" FOREIGN KEY ("visita_id") REFERENCES "public"."visitas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "visitas" ADD CONSTRAINT "visitas_registrado_por_id_usuarios_id_fk" FOREIGN KEY ("registrado_por_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "tarefas_oportunidade_idx" ON "tarefas" USING btree ("oportunidade_id");