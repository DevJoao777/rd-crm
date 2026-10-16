import { TZDate } from "@date-fns/tz"
import bcrypt from "bcryptjs"
import { count, inArray } from "drizzle-orm"
import type { PgliteDatabase } from "drizzle-orm/pglite"
import { TZ } from "@/lib/expediente"
import { reais } from "@/lib/format"
import * as s from "./schema"
import type { Etapa, Origem, Temperatura } from "./schema"

/**
 * Dados de exemplo. Roda automaticamente na primeira vez que o banco sobe vazio.
 * Senha de todos os usuários de exemplo: variável SEED_PASSWORD (padrão no README).
 */
export async function seed(db: PgliteDatabase<typeof s>) {
  const [{ n }] = await db.select({ n: count() }).from(s.usuarios)
  if (n > 0) return

  const senha = process.env.SEED_PASSWORD ?? "rd-demo-2026"
  const senhaHash = await bcrypt.hash(senha, 10)

  const [admin, luana, bianca, marcos] = await db
    .insert(s.usuarios)
    .values([
      { nome: "Renato Dávila", email: "socio@rd.local", papel: "admin", senhaHash, telefone: "+5565999110001" },
      { nome: "Luana Siqueira", email: "luana@rd.local", papel: "pre_venda", senhaHash, telefone: "+5565999110002" },
      { nome: "Bianca Rocha", email: "bianca@rd.local", papel: "pre_venda", senhaHash, telefone: "+5565999110003" },
      { nome: "Marcos Teles", email: "marcos@rd.local", papel: "corretor", senhaHash, telefone: "+5565999110004" },
    ])
    .returning()

  await db.insert(s.motivosPerda).values(
    [
      "Sem capacidade de compra",
      "Comprou outro imóvel",
      "Desistiu da compra",
      "Localização não atende",
      "Valor acima do esperado",
      "Sem retorno após cadência",
      "Lead inválido / curioso",
    ].map((nome, ordem) => ({ nome, ordem })),
  )

  const [supremo, alphaville, florais] = await db
    .insert(s.imoveis)
    .values([
      {
        codigo: "SUP-ITA-14",
        titulo: "Casa Supremo Itália",
        condominio: "Supremo Itália",
        bairro: "Jardim Itália",
        valorAnunciado: 2_800_000,
        areaConstruida: 420,
        areaTerreno: 600,
        quartos: 4,
        suites: 4,
        vagas: 4,
        caracteristicas: ["Piscina aquecida", "Espaço gourmet", "Automação", "Energia solar", "Pé-direito duplo"],
        descricao:
          "Casa térrea com projeto contemporâneo, integração total entre living, gourmet e piscina. Acabamento em porcelanato 120×120 e esquadrias em alumínio preto.",
      },
      {
        codigo: "ALP-CBA-07",
        titulo: "Casa Alphaville Cuiabá II",
        condominio: "Alphaville Cuiabá II",
        bairro: "Jardim Imperial",
        valorAnunciado: 6_500_000,
        areaConstruida: 780,
        areaTerreno: 1_000,
        quartos: 5,
        suites: 5,
        vagas: 6,
        caracteristicas: ["Piscina com raia", "Adega climatizada", "Home theater", "Elevador", "Vista para a mata"],
        descricao:
          "Sobrado de alto padrão em lote de esquina, com suíte master de 90 m², adega e elevador. Fachada em concreto aparente e madeira.",
      },
      {
        codigo: "FLO-CBA-03",
        titulo: "Residência Florais Cuiabá",
        condominio: "Florais Cuiabá",
        bairro: "Ribeirão do Lipa",
        valorAnunciado: 12_900_000,
        areaConstruida: 1_250,
        areaTerreno: 2_400,
        quartos: 6,
        suites: 6,
        vagas: 8,
        caracteristicas: ["Lago privativo", "Spa com sauna", "Quadra de tênis", "Casa de hóspedes", "Paisagismo assinado"],
        descricao:
          "Residência assinada em lote duplo frente para o lago, com casa de hóspedes, spa completo e quadra de tênis. Um dos maiores lotes do condomínio.",
      },
    ])
    .returning()

  await db.insert(s.imovelPrivado).values([
    { imovelId: supremo.id, proprietarioNome: "Família Andrade Lima", proprietarioTelefone: "+5565999220001", comissaoPercentual: 5 },
    { imovelId: alphaville.id, proprietarioNome: "Carlos e Mirela Bastos", proprietarioTelefone: "+5565999220002", comissaoPercentual: 5 },
    { imovelId: florais.id, proprietarioNome: "Holding Pantanal Participações", proprietarioTelefone: "+5565999220003", comissaoPercentual: 4 },
  ])

  const fotos = (imovelId: string, slug: string) =>
    ["fachada", "living", "piscina", "suite"].map((f, ordem) => ({
      imovelId,
      url: `/fotos/${slug}-${f}.svg`,
      ordem,
      capa: ordem === 0,
    }))
  await db.insert(s.imovelFotos).values([...fotos(supremo.id, "supremo"), ...fotos(alphaville.id, "alphaville"), ...fotos(florais.id, "florais")])

  /* ── Leads e oportunidades ── */

  const agora = new Date()
  const min = (m: number) => new Date(agora.getTime() - m * 60_000)
  const dias = (d: number, h = 0) => new Date(agora.getTime() - (d * 24 + h) * 3_600_000)
  const hojeAs = (h: number, m = 0) => {
    const z = new TZDate(agora, TZ)
    return new Date(new TZDate(z.getFullYear(), z.getMonth(), z.getDate(), h, m, 0, TZ).getTime())
  }
  const emDias = (d: number, h: number) => new Date(hojeAs(h).getTime() + d * 86_400_000)

  type Spec = {
    nome: string
    tel: string
    email?: string
    imovel: typeof supremo
    etapa: Etapa
    origem: Origem
    entrou: Date
    temp?: Temperatura
    resp?: typeof luana
    contatoMin?: number // minutos até o primeiro contato
    capacidade?: number
    pagamento?: (typeof s.formaPagamentoEnum.enumValues)[number]
    prazo?: (typeof s.prazoCompraEnum.enumValues)[number]
    motivacao?: string
    permuta?: string
    motivoPerda?: string
    campanha?: string
  }

  const camp = {
    sup: "Supremo Itália · Lançamento set/26",
    alp: "Alphaville II · Público investidor",
    flo: "Florais · Alto patrimônio",
  }

  const specs: Spec[] = [
    // Novo lead
    { nome: "Marcelo Andrade", tel: "+5565998410021", imovel: supremo, etapa: "novo", origem: "meta_form", entrou: min(9), campanha: camp.sup },
    { nome: "Patrícia Moraes", tel: "+5565998410022", imovel: alphaville, etapa: "novo", origem: "landing_page", entrou: min(3), campanha: camp.alp },
    { nome: "Rodrigo Campos", tel: "+5565998410023", imovel: florais, etapa: "novo", origem: "meta_form", entrou: dias(0, 10), campanha: camp.flo },
    { nome: "Juliana Prates", tel: "+5565998410024", imovel: supremo, etapa: "novo", origem: "whatsapp", entrou: min(1) },
    // Primeiro contato
    { nome: "Fernando Baptista", tel: "+5565998410025", imovel: supremo, etapa: "primeiro_contato", origem: "meta_form", entrou: dias(1, 2), resp: luana, contatoMin: 4, temp: "morna", campanha: camp.sup },
    { nome: "Camila Ventura", tel: "+5565998410026", imovel: alphaville, etapa: "primeiro_contato", origem: "meta_form", entrou: dias(1, 6), resp: bianca, contatoMin: 12, temp: "fria", campanha: camp.alp },
    { nome: "Eduardo Lacerda", tel: "+5565998410027", imovel: florais, etapa: "primeiro_contato", origem: "investidor", entrou: dias(2), resp: luana, contatoMin: 3, temp: "morna" },
    { nome: "Larissa Queiroz", tel: "+5565998410028", imovel: supremo, etapa: "primeiro_contato", origem: "landing_page", entrou: dias(0, 5), resp: bianca, contatoMin: 2, campanha: camp.sup },
    // Qualificado
    { nome: "André Mendonça", tel: "+5565998410029", imovel: alphaville, etapa: "qualificado", origem: "meta_form", entrou: dias(4), resp: luana, contatoMin: 3, temp: "quente", capacidade: 7_000_000, pagamento: "a_vista", prazo: "ate_3_meses", motivacao: "Mudança da família de Sinop para Cuiabá", campanha: camp.alp },
    { nome: "Beatriz Falcão", tel: "+5565998410030", imovel: supremo, etapa: "qualificado", origem: "indicacao", entrou: dias(5), resp: bianca, contatoMin: 6, temp: "morna", capacidade: 3_000_000, pagamento: "permuta_mais_saldo", prazo: "3_a_6_meses", motivacao: "Sair de apartamento para casa", permuta: "Apartamento 180 m² no Goiabeiras" },
    { nome: "Gustavo Rezende", tel: "+5565998410031", imovel: florais, etapa: "qualificado", origem: "investidor", entrou: dias(6), resp: luana, contatoMin: 2, temp: "quente", capacidade: 15_000_000, pagamento: "a_vista", prazo: "imediato", motivacao: "Casa principal; família do agronegócio" },
    { nome: "Helena Prado", tel: "+5565998410032", imovel: supremo, etapa: "qualificado", origem: "meta_form", entrou: dias(3), resp: bianca, contatoMin: 4, temp: "morna", capacidade: 2_500_000, pagamento: "financiamento", prazo: "6_a_12_meses", campanha: camp.sup },
    // Visita agendada
    { nome: "Ricardo Albuquerque", tel: "+5565998410033", imovel: alphaville, etapa: "visita_agendada", origem: "meta_form", entrou: dias(8), resp: luana, contatoMin: 3, temp: "quente", capacidade: 7_500_000, pagamento: "a_vista", prazo: "ate_3_meses", motivacao: "Mais espaço para os filhos", campanha: camp.alp },
    { nome: "Vanessa Lobo", tel: "+5565998410034", imovel: florais, etapa: "visita_agendada", origem: "parceiro", entrou: dias(9), resp: bianca, contatoMin: 5, temp: "morna", capacidade: 12_000_000, pagamento: "permuta_mais_saldo", prazo: "3_a_6_meses", permuta: "Fazenda de 400 ha em Chapada" },
    { nome: "Thiago Arruda", tel: "+5565998410035", imovel: supremo, etapa: "visita_agendada", origem: "meta_form", entrou: dias(7), resp: luana, contatoMin: 2, temp: "quente", capacidade: 3_000_000, pagamento: "a_vista", prazo: "imediato", campanha: camp.sup },
    // Visita realizada
    { nome: "Cristiane Nogueira", tel: "+5565998410036", imovel: supremo, etapa: "visita_realizada", origem: "meta_form", entrou: dias(14), resp: bianca, contatoMin: 4, temp: "quente", capacidade: 3_200_000, pagamento: "a_vista", prazo: "ate_3_meses", campanha: camp.sup },
    { nome: "Paulo Guimarães", tel: "+5565998410037", imovel: alphaville, etapa: "visita_realizada", origem: "investidor", entrou: dias(16), resp: luana, contatoMin: 3, temp: "morna", capacidade: 6_000_000, pagamento: "parcelado_direto", prazo: "3_a_6_meses" },
    { nome: "Sílvia Carvalho", tel: "+5565998410038", imovel: florais, etapa: "visita_realizada", origem: "indicacao", entrou: dias(12), resp: bianca, contatoMin: 8, temp: "fria", capacidade: 9_000_000, pagamento: "a_definir", prazo: "6_a_12_meses" },
    // Proposta
    { nome: "Leonardo Pires", tel: "+5565998410039", imovel: alphaville, etapa: "proposta", origem: "meta_form", entrou: dias(22), resp: luana, contatoMin: 2, temp: "quente", capacidade: 6_500_000, pagamento: "a_vista", prazo: "imediato", campanha: camp.alp },
    { nome: "Mariana Tavares", tel: "+5565998410040", imovel: supremo, etapa: "proposta", origem: "landing_page", entrou: dias(19), resp: bianca, contatoMin: 3, temp: "quente", capacidade: 2_700_000, pagamento: "permuta_mais_saldo", prazo: "ate_3_meses", permuta: "Casa no Jardim das Américas", campanha: camp.sup },
    // Negociação
    { nome: "Otávio Brandão", tel: "+5565998410041", imovel: florais, etapa: "negociacao", origem: "investidor", entrou: dias(30), resp: luana, contatoMin: 1, temp: "quente", capacidade: 13_000_000, pagamento: "a_vista", prazo: "imediato", motivacao: "Consolidar patrimônio em imóvel de alto padrão" },
    { nome: "Renata Figueiredo", tel: "+5565998410042", imovel: supremo, etapa: "negociacao", origem: "meta_form", entrou: dias(26), resp: bianca, contatoMin: 4, temp: "quente", capacidade: 2_800_000, pagamento: "financiamento", prazo: "ate_3_meses", campanha: camp.sup },
    // Nutrição
    { nome: "Daniel Coutinho", tel: "+5565998410043", imovel: alphaville, etapa: "nutricao", origem: "meta_form", entrou: dias(35), resp: luana, contatoMin: 6, temp: "fria", prazo: "6_a_12_meses", campanha: camp.alp },
    { nome: "Isabela Monteiro", tel: "+5565998410044", imovel: supremo, etapa: "nutricao", origem: "landing_page", entrou: dias(40), resp: bianca, contatoMin: 15, temp: "fria", prazo: "sem_prazo", campanha: camp.sup },
    { nome: "Fábio Quintela", tel: "+5565998410045", imovel: florais, etapa: "nutricao", origem: "parceiro", entrou: dias(45), resp: luana, contatoMin: 3, temp: "morna", prazo: "6_a_12_meses" },
    // Ganho
    { nome: "Alessandra Viana", tel: "+5565998410046", imovel: alphaville, etapa: "ganho", origem: "indicacao", entrou: dias(60), resp: bianca, contatoMin: 2, temp: "quente", capacidade: 6_300_000, pagamento: "a_vista", prazo: "imediato" },
    { nome: "Henrique Salles", tel: "+5565998410047", imovel: supremo, etapa: "ganho", origem: "meta_form", entrou: dias(52), resp: luana, contatoMin: 3, temp: "quente", capacidade: 2_750_000, pagamento: "a_vista", prazo: "ate_3_meses", campanha: camp.sup },
    // Perdido
    { nome: "Wesley Martins", tel: "+5565998410048", imovel: florais, etapa: "perdido", origem: "meta_form", entrou: dias(20), resp: bianca, contatoMin: 22, temp: "fria", motivoPerda: "Sem capacidade de compra", campanha: camp.flo },
    { nome: "Priscila Antunes", tel: "+5565998410049", imovel: supremo, etapa: "perdido", origem: "meta_form", entrou: dias(25), resp: luana, contatoMin: 5, temp: "morna", motivoPerda: "Comprou outro imóvel", campanha: camp.sup },
    { nome: "Caio Bittencourt", tel: "+5565998410050", imovel: alphaville, etapa: "perdido", origem: "landing_page", entrou: dias(18), resp: bianca, contatoMin: 40, temp: "fria", motivoPerda: "Sem retorno após cadência", campanha: camp.alp },
  ]

  const ordemEtapas: Etapa[] = ["novo", "primeiro_contato", "qualificado", "visita_agendada", "visita_realizada", "proposta", "negociacao"]

  let i = 0
  for (const sp of specs) {
    i++
    const email = `${sp.nome.split(" ")[0]!.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")}.${i}@exemplo.com.br`
    const [lead] = await db
      .insert(s.leads)
      .values({
        nome: sp.nome,
        telefone: sp.tel,
        email,
        capacidadeCompra: sp.capacidade,
        formaPagamento: sp.pagamento,
        prazoCompra: sp.prazo,
        motivacao: sp.motivacao,
        temPermuta: sp.permuta ? true : sp.pagamento ? false : null,
        permutaDescricao: sp.permuta,
        consentimentoEm: sp.entrou,
        consentimentoOrigem: sp.origem === "meta_form" ? "Formulário instantâneo Meta" : sp.origem === "landing_page" ? "Landing page" : "Contato direto",
        consentimentoTexto:
          sp.origem === "meta_form" || sp.origem === "landing_page"
            ? "Autorizo a RD Empreendimentos a entrar em contato e tratar meus dados para apresentação de imóveis."
            : null,
        criadoEm: sp.entrou,
      })
      .returning()

    const primeiroContatoEm = sp.contatoMin != null ? new Date(sp.entrou.getTime() + sp.contatoMin * 60_000) : null
    const idx = ordemEtapas.indexOf(sp.etapa)
    const etapaDesde =
      sp.etapa === "novo" ? sp.entrou : new Date(Math.min(agora.getTime() - 3_600_000, sp.entrou.getTime() + (idx + 1) * 2 * 86_400_000))

    const [op] = await db
      .insert(s.oportunidades)
      .values({
        leadId: lead.id,
        imovelId: sp.imovel.id,
        etapa: sp.etapa,
        etapaDesde,
        temperatura: sp.temp,
        responsavelId: sp.resp?.id,
        corretorId: idx >= 3 || sp.etapa === "ganho" ? marcos.id : null,
        origem: sp.origem,
        origemDetalhe: sp.campanha ? { campanha: sp.campanha, formulario: "Interesse no imóvel" } : sp.origem === "indicacao" ? { indicadoPor: "Cliente da carteira" } : {},
        entrouEm: sp.entrou,
        primeiroContatoEm,
        motivoPerda: sp.motivoPerda,
        criadoEm: sp.entrou,
      })
      .returning()

    // Histórico de etapas coerente com a etapa atual
    const caminho: Etapa[] =
      sp.etapa === "ganho"
        ? [...ordemEtapas, "ganho"]
        : sp.etapa === "perdido" || sp.etapa === "nutricao"
          ? ["novo", "primeiro_contato", sp.etapa]
          : ordemEtapas.slice(0, idx + 1)
    await db.insert(s.etapasHistorico).values(
      caminho.map((para, k) => ({
        oportunidadeId: op.id,
        de: k === 0 ? null : caminho[k - 1]!,
        para,
        porId: k === 0 ? null : (sp.resp?.id ?? null),
        em: k === 0 ? sp.entrou : k === caminho.length - 1 ? etapaDesde : new Date(sp.entrou.getTime() + k * 86_400_000),
      })),
    )

    // Linha do tempo
    const tl: (typeof s.interacoes.$inferInsert)[] = [
      {
        leadId: lead.id,
        oportunidadeId: op.id,
        tipo: "sistema",
        descricao: `Entrou pelo canal ${sp.origem === "meta_form" ? "Meta · formulário" : sp.origem === "landing_page" ? "landing page" : sp.origem}${sp.campanha ? ` — campanha “${sp.campanha}”` : ""}.`,
        em: sp.entrou,
      },
    ]
    if (primeiroContatoEm && sp.resp) {
      tl.push({
        leadId: lead.id,
        oportunidadeId: op.id,
        tipo: "whatsapp",
        descricao: `Mensagem de apresentação enviada pelo WhatsApp.`,
        autorId: sp.resp.id,
        em: primeiroContatoEm,
      })
      if (idx >= 2 || sp.etapa === "ganho") {
        tl.push({
          leadId: lead.id,
          oportunidadeId: op.id,
          tipo: "ligacao",
          descricao: `Ligação de qualificação (14 min). ${sp.motivacao ?? "Perfil confirmado, interesse real no imóvel."}`,
          autorId: sp.resp.id,
          em: new Date(primeiroContatoEm.getTime() + 26 * 3_600_000),
        })
      }
      if (idx >= 4 || sp.etapa === "ganho") {
        tl.push({
          leadId: lead.id,
          oportunidadeId: op.id,
          tipo: "visita",
          descricao: `Visita realizada com ${marcos.nome}. Gostou da planta e do acabamento; pediu para rever a área externa.`,
          autorId: marcos.id,
          em: new Date(sp.entrou.getTime() + 5 * 86_400_000),
        })
      }
      if (idx >= 5 || sp.etapa === "ganho") {
        tl.push({
          leadId: lead.id,
          oportunidadeId: op.id,
          tipo: "proposta",
          descricao: `Proposta recebida: ${reais(Math.round((sp.imovel.valorAnunciado * 0.92) / 1000) * 1000)} (8% abaixo do anunciado).`,
          autorId: sp.resp.id,
          em: new Date(sp.entrou.getTime() + 9 * 86_400_000),
        })
      }
      if (sp.etapa === "perdido") {
        tl.push({
          leadId: lead.id,
          oportunidadeId: op.id,
          tipo: "etapa",
          descricao: `Marcado como perdido — ${sp.motivoPerda}.`,
          autorId: sp.resp.id,
          em: etapaDesde,
        })
      }
    }
    await db.insert(s.interacoes).values(tl)

    // Visitas
    let visitaAgendada: { id: string; agendadaPara: Date } | undefined
    if (sp.etapa === "visita_agendada") {
      const quando = sp.nome === "Ricardo Albuquerque" ? hojeAs(16) : sp.nome === "Thiago Arruda" ? emDias(1, 10) : emDias(3, 15)
      ;[visitaAgendada] = await db
        .insert(s.visitas)
        .values({ oportunidadeId: op.id, imovelId: sp.imovel.id, agendadaPara: quando, conduzidaPorId: marcos.id })
        .returning({ id: s.visitas.id, agendadaPara: s.visitas.agendadaPara })
    }
    if (idx >= 4 || sp.etapa === "ganho") {
      await db.insert(s.visitas).values({
        oportunidadeId: op.id,
        imovelId: sp.imovel.id,
        agendadaPara: new Date(sp.entrou.getTime() + 5 * 86_400_000),
        conduzidaPorId: marcos.id,
        status: "realizada",
      })
    }

    // Tarefas de follow-up: atrasadas, de hoje e futuras
    if (sp.resp && !["ganho", "perdido"].includes(sp.etapa)) {
      const venceEm =
        i % 3 === 0 ? dias(1, 2) : i % 3 === 1 ? new Date(agora.getTime() + (1 + (i % 4)) * 45 * 60_000) : emDias(1 + (i % 2), 10)
      const titulo =
        sp.etapa === "primeiro_contato"
          ? "Retomar contato e qualificar"
          : sp.etapa === "qualificado"
            ? "Propor data de visita"
            : sp.etapa === "visita_agendada"
              ? "Confirmar a visita com o cliente"
              : sp.etapa === "visita_realizada"
                ? "Follow-up pós-visita (D+1)"
                : sp.etapa === "proposta"
                  ? "Cobrar retorno do proprietário sobre a proposta"
                  : sp.etapa === "negociacao"
                    ? "Enviar minuta do contrato"
                    : "Enviar novidades do portfólio"
      // A confirmação da visita fica ligada a ela (some quando o pós-visita é registrado).
      const daVisita = visitaAgendada
        ? { origem: "visita", visitaId: visitaAgendada.id, venceEm: new Date(Math.min(venceEm.getTime(), visitaAgendada.agendadaPara.getTime() - 2 * 3_600_000)) }
        : {}
      await db.insert(s.tarefas).values({ oportunidadeId: op.id, titulo, venceEm, responsavelId: sp.resp.id, ...daVisita })
    }
  }

  // Tarefas soltas do sócio e do corretor
  await db.insert(s.tarefas).values([
    { titulo: "Revisar fotos novas do Florais com o fotógrafo", venceEm: hojeAs(14), responsavelId: admin.id },
    { titulo: "Preparar apresentação da Casa Alphaville", venceEm: hojeAs(15, 30), responsavelId: marcos.id },
  ])

  // Fase 3: uma proposta por card em Proposta, Negociação ou Ganho, coerente com a etapa.
  const fechando = await db.select().from(s.oportunidades).where(inArray(s.oportunidades.etapa, ["proposta", "negociacao", "ganho"]))
  for (const [i, op] of fechando.entries()) {
    const im = [supremo!, alphaville!, florais!].find((x) => x.id === op.imovelId)
    if (!im) continue
    const valor = Math.round((im.valorAnunciado * (0.9 + (i % 3) * 0.02)) / 10_000) * 10_000
    const contra = op.etapa === "proposta" ? null : Math.round((im.valorAnunciado * 0.96) / 10_000) * 10_000
    await db.insert(s.propostas).values({
      oportunidadeId: op.id,
      imovelId: im.id,
      valor,
      valorAnunciado: im.valorAnunciado,
      formaPagamento: i % 2 ? "a_vista" : "financiamento",
      entrada: i % 2 ? null : Math.round(valor * 0.3),
      status: op.etapa === "proposta" ? "aberta" : op.etapa === "negociacao" ? "contraproposta" : "aceita",
      valorContraproposta: contra,
      valorFechado: op.etapa === "ganho" ? contra : null,
      respondidaEm: op.etapa === "proposta" ? null : new Date(op.etapaDesde),
      criadoPorId: marcos.id,
      criadoEm: new Date(op.etapaDesde.getTime() - 2 * 86_400_000),
    })
  }

  // Investimento de exemplo no Meta, mês atual (base do custo por lead do painel)
  const z = new TZDate(Date.now(), TZ)
  await db.insert(s.investimentos).values({
    mes: `${z.getFullYear()}-${String(z.getMonth() + 1).padStart(2, "0")}-01`,
    origem: "meta_form",
    campanha: "",
    valor: 4_500,
    criadoPorId: admin.id,
  })
}
