CREATE TYPE "public"."etapa" AS ENUM('novo', 'primeiro_contato', 'qualificado', 'visita_agendada', 'visita_realizada', 'proposta', 'negociacao', 'ganho', 'perdido', 'nutricao');--> statement-breakpoint
CREATE TYPE "public"."forma_pagamento" AS ENUM('a_vista', 'financiamento', 'parcelado_direto', 'permuta_mais_saldo', 'a_definir');--> statement-breakpoint
CREATE TYPE "public"."imovel_status" AS ENUM('ativo', 'reservado', 'vendido');--> statement-breakpoint
CREATE TYPE "public"."interacao_tipo" AS ENUM('ligacao', 'whatsapp', 'email', 'nota', 'visita', 'proposta', 'etapa', 'sistema');--> statement-breakpoint
CREATE TYPE "public"."origem" AS ENUM('meta_form', 'landing_page', 'whatsapp', 'indicacao', 'parceiro', 'investidor', 'outro');--> statement-breakpoint
CREATE TYPE "public"."papel" AS ENUM('admin', 'pre_venda', 'corretor');--> statement-breakpoint
CREATE TYPE "public"."prazo_compra" AS ENUM('imediato', 'ate_3_meses', '3_a_6_meses', '6_a_12_meses', 'sem_prazo');--> statement-breakpoint
CREATE TYPE "public"."temperatura" AS ENUM('fria', 'morna', 'quente');--> statement-breakpoint
CREATE TYPE "public"."visita_status" AS ENUM('agendada', 'realizada', 'cancelada', 'nao_compareceu');--> statement-breakpoint
CREATE TABLE "etapas_historico" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"oportunidade_id" uuid NOT NULL,
	"de" "etapa",
	"para" "etapa" NOT NULL,
	"por_id" uuid,
	"em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "imoveis" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"codigo" text NOT NULL,
	"titulo" text NOT NULL,
	"tipo" text DEFAULT 'Casa' NOT NULL,
	"condominio" text,
	"bairro" text NOT NULL,
	"cidade" text DEFAULT 'Cuiabá' NOT NULL,
	"valor_anunciado" numeric(14, 2) NOT NULL,
	"area_construida" numeric(10, 2),
	"area_terreno" numeric(10, 2),
	"quartos" integer,
	"suites" integer,
	"vagas" integer,
	"caracteristicas" text[] DEFAULT '{}'::text[] NOT NULL,
	"descricao" text,
	"status" "imovel_status" DEFAULT 'ativo' NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "imoveis_codigo_unique" UNIQUE("codigo")
);
--> statement-breakpoint
CREATE TABLE "imovel_fotos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"imovel_id" uuid NOT NULL,
	"url" text NOT NULL,
	"ordem" integer DEFAULT 0 NOT NULL,
	"capa" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "imovel_privado" (
	"imovel_id" uuid PRIMARY KEY NOT NULL,
	"proprietario_nome" text,
	"proprietario_telefone" text,
	"comissao_percentual" numeric(5, 2),
	"observacoes" text
);
--> statement-breakpoint
CREATE TABLE "interacoes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lead_id" uuid NOT NULL,
	"oportunidade_id" uuid,
	"tipo" "interacao_tipo" NOT NULL,
	"descricao" text NOT NULL,
	"metadados" jsonb,
	"autor_id" uuid,
	"em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "leads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nome" text NOT NULL,
	"telefone" text NOT NULL,
	"email" text,
	"capacidade_compra" numeric(14, 2),
	"forma_pagamento" "forma_pagamento",
	"prazo_compra" "prazo_compra",
	"motivacao" text,
	"tem_permuta" boolean,
	"permuta_descricao" text,
	"consentimento_em" timestamp with time zone,
	"consentimento_texto" text,
	"consentimento_origem" text,
	"anonimizado_em" timestamp with time zone,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "motivos_perda" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nome" text NOT NULL,
	"ordem" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "motivos_perda_nome_unique" UNIQUE("nome")
);
--> statement-breakpoint
CREATE TABLE "oportunidades" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lead_id" uuid NOT NULL,
	"imovel_id" uuid NOT NULL,
	"etapa" "etapa" DEFAULT 'novo' NOT NULL,
	"etapa_desde" timestamp with time zone DEFAULT now() NOT NULL,
	"motivo_perda" text,
	"temperatura" "temperatura",
	"responsavel_id" uuid,
	"corretor_id" uuid,
	"origem" "origem" NOT NULL,
	"origem_detalhe" jsonb,
	"entrou_em" timestamp with time zone DEFAULT now() NOT NULL,
	"primeiro_contato_em" timestamp with time zone,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessoes" (
	"id" text PRIMARY KEY NOT NULL,
	"usuario_id" uuid NOT NULL,
	"expira_em" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tarefas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"oportunidade_id" uuid,
	"titulo" text NOT NULL,
	"vence_em" timestamp with time zone NOT NULL,
	"responsavel_id" uuid NOT NULL,
	"concluida_em" timestamp with time zone,
	"origem" text DEFAULT 'manual' NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "usuarios" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nome" text NOT NULL,
	"email" text NOT NULL,
	"telefone" text,
	"papel" "papel" NOT NULL,
	"senha_hash" text NOT NULL,
	"ativo" boolean DEFAULT true NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "usuarios_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "visitas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"oportunidade_id" uuid NOT NULL,
	"imovel_id" uuid NOT NULL,
	"agendada_para" timestamp with time zone NOT NULL,
	"conduzida_por_id" uuid,
	"status" "visita_status" DEFAULT 'agendada' NOT NULL,
	"observacoes" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "etapas_historico" ADD CONSTRAINT "etapas_historico_oportunidade_id_oportunidades_id_fk" FOREIGN KEY ("oportunidade_id") REFERENCES "public"."oportunidades"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "etapas_historico" ADD CONSTRAINT "etapas_historico_por_id_usuarios_id_fk" FOREIGN KEY ("por_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "imovel_fotos" ADD CONSTRAINT "imovel_fotos_imovel_id_imoveis_id_fk" FOREIGN KEY ("imovel_id") REFERENCES "public"."imoveis"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "imovel_privado" ADD CONSTRAINT "imovel_privado_imovel_id_imoveis_id_fk" FOREIGN KEY ("imovel_id") REFERENCES "public"."imoveis"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interacoes" ADD CONSTRAINT "interacoes_lead_id_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."leads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interacoes" ADD CONSTRAINT "interacoes_oportunidade_id_oportunidades_id_fk" FOREIGN KEY ("oportunidade_id") REFERENCES "public"."oportunidades"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interacoes" ADD CONSTRAINT "interacoes_autor_id_usuarios_id_fk" FOREIGN KEY ("autor_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "oportunidades" ADD CONSTRAINT "oportunidades_lead_id_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."leads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "oportunidades" ADD CONSTRAINT "oportunidades_imovel_id_imoveis_id_fk" FOREIGN KEY ("imovel_id") REFERENCES "public"."imoveis"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "oportunidades" ADD CONSTRAINT "oportunidades_responsavel_id_usuarios_id_fk" FOREIGN KEY ("responsavel_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "oportunidades" ADD CONSTRAINT "oportunidades_corretor_id_usuarios_id_fk" FOREIGN KEY ("corretor_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessoes" ADD CONSTRAINT "sessoes_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tarefas" ADD CONSTRAINT "tarefas_oportunidade_id_oportunidades_id_fk" FOREIGN KEY ("oportunidade_id") REFERENCES "public"."oportunidades"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tarefas" ADD CONSTRAINT "tarefas_responsavel_id_usuarios_id_fk" FOREIGN KEY ("responsavel_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "visitas" ADD CONSTRAINT "visitas_oportunidade_id_oportunidades_id_fk" FOREIGN KEY ("oportunidade_id") REFERENCES "public"."oportunidades"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "visitas" ADD CONSTRAINT "visitas_imovel_id_imoveis_id_fk" FOREIGN KEY ("imovel_id") REFERENCES "public"."imoveis"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "visitas" ADD CONSTRAINT "visitas_conduzida_por_id_usuarios_id_fk" FOREIGN KEY ("conduzida_por_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "etapas_historico_oportunidade_idx" ON "etapas_historico" USING btree ("oportunidade_id");--> statement-breakpoint
CREATE INDEX "imovel_fotos_imovel_idx" ON "imovel_fotos" USING btree ("imovel_id");--> statement-breakpoint
CREATE INDEX "interacoes_lead_idx" ON "interacoes" USING btree ("lead_id","em");--> statement-breakpoint
CREATE UNIQUE INDEX "leads_telefone_uidx" ON "leads" USING btree ("telefone") WHERE "leads"."anonimizado_em" is null;--> statement-breakpoint
CREATE INDEX "oportunidades_etapa_idx" ON "oportunidades" USING btree ("etapa");--> statement-breakpoint
CREATE INDEX "oportunidades_lead_idx" ON "oportunidades" USING btree ("lead_id");--> statement-breakpoint
CREATE INDEX "oportunidades_responsavel_idx" ON "oportunidades" USING btree ("responsavel_id");--> statement-breakpoint
CREATE INDEX "tarefas_responsavel_idx" ON "tarefas" USING btree ("responsavel_id","vence_em");--> statement-breakpoint
CREATE INDEX "visitas_agendada_idx" ON "visitas" USING btree ("agendada_para");