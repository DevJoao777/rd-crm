# RD CRM

CRM comercial da RD Empreendimentos: funil de vendas de imóveis de alto padrão, com SLA de primeiro contato, tarefas do dia, histórico do lead e WhatsApp integrado. Feito para o celular da pré-venda e do corretor, e para o desktop dos sócios.

## Estado atual

**Fases 1, 2 e 3 concluídas**, rodando **localmente**, sem Supabase e sem Vercel. O banco é um Postgres embutido (PGlite) salvo em `.data/`, e as migrations são SQL Postgres puro, prontas para o Supabase.

| Fase | Conteúdo | Situação |
|---|---|---|
| 1 | Login, imóveis (com fotos), leads, Kanban, linha do tempo, tarefas, tela Hoje, WhatsApp com registro automático, cronômetro de SLA, permissões por papel, LGPD (anonimizar/excluir) | Pronta |
| 2 | Webhook Meta Lead Ads e landing pages, reconhecimento automático do imóvel, notificação no celular (inclusive fora do expediente), cadências automáticas, pós-visita, calendário de visitas, documentos e mídia, importar/exportar planilha, modelos de mensagem | Pronta |
| 3 | Propostas (comparação com o anunciado, contraproposta, aceite, PDF), painel de gestão (conversão por etapa, tempo de 1º contato, origem, imóvel, perdas, custo por lead) e relatório de propostas | Pronta |

## Como rodar

Requisitos: Node.js 20 ou mais novo. Não precisa de Docker nem de banco instalado.

```bash
npm install
```

```bash
cp .env.example .env.local
```

Edite o `.env.local` com o seu e-mail e senha de administrador e depois:

```bash
npm run dev
```

Abra http://localhost:3000. Na primeira subida, o sistema cria o banco, aplica as migrations, carrega os dados de exemplo (3 imóveis, 30 leads, 4 usuários), as cadências e os modelos de mensagem padrão, e cria o administrador do `.env.local`. A primeira carga leva alguns segundos.

### Usuários de exemplo

Senha de todos: o valor de `SEED_PASSWORD` no `.env.local` (padrão `rd-demo-2026`).

| E-mail | Papel | O que vê |
|---|---|---|
| `socio@rd.local` | Sócio · Admin | Tudo, inclusive proprietário, comissão, configurações, exportação, excluir e anonimizar |
| `luana@rd.local`, `bianca@rd.local` | Pré-venda | Todos os leads (fila comum) e imóveis, sem dados privados |
| `marcos@rd.local` | Corretor | Só os clientes em que é o corretor |

## Scripts

| Comando | O que faz |
|---|---|
| `npm run dev` | Servidor de desenvolvimento |
| `npm run build` / `npm start` | Build e servidor de produção |
| `npm run typecheck` | Checagem de tipos |
| `npm run lint` | ESLint |
| `npm run test:permissoes` | Regras de visibilidade por papel, num banco temporário |
| `npm run test:fase2` | Regras da Fase 2 (dias úteis, SLA, reconhecimento do imóvel, CSV, Meta, deduplicação, cadências, visitas), num banco temporário |
| `npm run test:fase3` | Propostas e painel (comparação, períodos, conversão, custo por lead), num banco temporário |
| `npm run test:webhook` | Sobe o build de produção numa porta livre, com banco e segredos de teste, e testa o webhook, o cron de SLA e as rotas protegidas (rode `npm run build` antes) |
| `npm run db:generate` | Gera uma nova migration a partir de `src/db/schema.ts` |
| `npm run db:reset` | Apaga o banco local (é recriado com o seed no próximo `dev`; pare o servidor antes) |
| `npm run fotos:seed` | Regenera as ilustrações provisórias dos imóveis de exemplo |
| `npm run icones` | Regenera os ícones do app (PWA) a partir do símbolo da marca |

Nenhum teste toca no banco de vocês (`.data/`): todos criam um banco temporário e apagam no fim.

## Regras de negócio

### Funil e atendimento

- **Card do funil = oportunidade**: uma pessoa interessada em um imóvel específico. Outro interesse vira um novo card da mesma pessoa ("Outro imóvel" na ficha).
- **Fila comum**: lead novo não tem dono; quem fizer o primeiro contato (ou tocar em "Assumir") vira responsável.
- **SLA**: 5 minutos de expediente (seg–sex, 8h–18h, Cuiabá). Neutro até 3 min, champanhe de 3 a 5, erro e pulsando acima de 5. Lead fora do expediente mostra a lua e a hora em que o SLA começa.
- **Primeiro contato automático**: tocar em WhatsApp ou Ligar, ou registrar ligação, WhatsApp ou e-mail num lead novo, move o card para "Primeiro contato", para o SLA e atribui o lead. O CRM sabe que a conversa foi **aberta**, não que a mensagem foi **enviada** (isso exige a API do WhatsApp Business).
- **Perdido exige motivo**, de uma lista editável no banco (`motivos_perda`). Perder ou ganhar cancela as visitas futuras e as tarefas automáticas do card.
- **Deduplicação por telefone**: o mesmo número (em qualquer formato) não cria lead novo. No mesmo imóvel, registra "Nova conversão" no card existente e o reativa em Novo lead se estava perdido ou em nutrição; um card com imóvel a definir recebe o imóvel quando ele aparece.
- **Histórico de etapas** gravado desde o primeiro dia (`etapas_historico`), base da conversão por etapa no dashboard.
- **LGPD**: consentimento registrado na entrada (data, texto, origem); só sócios anonimizam ou excluem. Excluir ou anonimizar apaga também os documentos do lead.

### Reconhecimento do imóvel

Todo lead que chega (webhook, simulador, planilha ou cadastro manual com a mensagem colada) passa pela mesma regra, nesta ordem de confiança:

1. **Código do imóvel** (ex.: `SUP-ITA-14`) em qualquer campo: nome do formulário, campanha, anúncio, mensagem, URL da página.
2. **Mapeamento do Meta**: IDs de anúncio, conjunto, campanha ou formulário vinculados a um imóvel em Configurações → Integrações (o mais específico vence).
3. **Título completo** do imóvel no texto, ou o **nome do condomínio** quando só há um imóvel à venda nele.

Sem pista, o card entra como **imóvel a definir**: aparece no funil com o filtro "A definir", e a ficha pede para definir o imóvel no primeiro contato. A ficha mostra como o imóvel foi reconhecido. Dica: coloque o código do imóvel no nome das campanhas e formulários.

### Cadências automáticas

Quando um card entra numa etapa, o CRM cria as tarefas da etapa contando em dias úteis (fim de semana nunca é vencimento). Ao mudar de etapa, as automáticas ainda abertas da etapa anterior saem; tarefas criadas à mão nunca são apagadas. Padrão, editável em Configurações → Cadências:

| Etapa | Tarefas |
|---|---|
| Primeiro contato | D+1 Retomar contato e qualificar · D+3 Segunda tentativa de contato |
| Qualificado | D+1 Propor data de visita |
| Visita realizada | D+1 Follow-up pós-visita · D+3 Enviar material complementar · D+7 Checar a decisão do cliente (corretor) |
| Proposta | D+2 Cobrar retorno da proposta (corretor) |
| Negociação | D+3 Atualizar o status da negociação (corretor) |
| Nutrição | D+15 Enviar novidades do portfólio · D+30 Retomar contato |

Feriados ainda não entram na conta (só sábado e domingo).

### Visitas e pós-visita

- **Agenda** (`/agenda`): dia, semana ou mês, todas ou só as minhas. No celular, lista por dia. Agendar exige imóvel definido e horário futuro, com duração.
- Agendar cria a tarefa **"Confirmar a visita com o cliente"** na véspera útil, às 10h (se a visita for em menos de 2 horas, não cria).
- Depois do horário, a visita fica **pendente de pós-visita** (na tela Hoje e na ficha). O formulário pergunta se o cliente compareceu. Se não, a visita vira "não compareceu" e nasce a tarefa "Remarcar a visita". Se sim, registra temperatura, objeções, próximo passo e impressões; o card vai para "Visita realizada" (ou "Nutrição", se o próximo passo for nutrir), o resumo entra na linha do tempo e o próximo passo vira tarefa.
- Remarcar recria a confirmação; cancelar devolve o card a "Qualificado" se não houver outra visita futura.

### Modelos de mensagem

Textos prontos para WhatsApp e e-mail, editáveis em Configurações → Modelos. Na ficha, o botão de WhatsApp usa o modelo da etapa do card; a seta ao lado mostra os outros e avisa quando falta um dado (ex.: imóvel sem link de tour). Variáveis:

`{primeiro_nome}` `{nome}` `{imovel}` `{condominio}` `{bairro}` `{codigo}` `{valor}` `{link_tour}` `{link_video}` `{data_visita}` `{hora_visita}` `{seu_nome}`

Variável vazia some sem deixar espaço duplo; variável digitada errado não deixa salvar o modelo.

### Documentos e mídia

- **Imóvel**: link do tour virtual e do vídeo (no cadastro do imóvel; aparecem na ficha do lead e nos modelos), mais plantas, memorial descritivo e documentação na página do imóvel.
- **Lead**: documento pessoal, proposta, contrato, comprovante.
- PDF, imagens (inclusive HEIC do iPhone), Word e Excel, até 25 MB cada. Os arquivos ficam em `.data/arquivos`, **fora** da pasta pública, e só abrem pela rota `/api/arquivos/[id]`, que confere se quem pede pode ver aquele lead. Anexar documento de lead registra uma nota na linha do tempo.

### Importar e exportar planilhas

- **Importar** (Leads → Importar): Excel (.xlsx) ou CSV (com `;`, `,` ou tabulação, em UTF-8 ou no padrão do Excel no Windows), até 5.000 linhas. As colunas são reconhecidas pelo nome (Nome, Telefone, E-mail, Imóvel, Origem, Campanha, Observação, Data de entrada) e podem ser ajustadas. Há um modelo para baixar.
- Nada é gravado antes da **simulação**, que mostra o que acontece com cada linha: novo, já existe, ignorado (telefone repetido) ou inválido. Mudou uma coluna ou opção, simula de novo. Para importar é preciso declarar que os contatos autorizaram o contato da RD (LGPD); a declaração fica registrada em cada lead.
- Os importados entram em Primeiro contato (padrão), Nutrição ou Novo lead, sem disparar alerta de SLA e sem criar tarefas em massa. Como o contato aconteceu antes do CRM, eles não entram na conta do tempo de resposta.
- **Exportar** (só sócios, na lista de leads): Excel ou CSV para o Excel brasileiro, com todas as etapas ou só a filtrada.

### Notificações

- Dentro do CRM, sócios e pré-venda veem um aviso quando entra lead novo (a tela confere a cada 30 segundos e o título da aba mostra quantos esperam contato).
- **No celular** (Web Push): em Configurações → Notificações, toque em "Ativar neste aparelho" e use "Enviar teste". Avisos: lead novo (com destaque quando chega **fora do expediente**) e SLA estourado (uma vez por lead).
  - **Android**: Chrome, menu ⋮ → Instalar app (ou Adicionar à tela inicial).
  - **iPhone** (iOS 16.4 ou mais novo): Safari → Compartilhar → Adicionar à Tela de Início; abra o CRM **pelo ícone** e ative as notificações lá. No Safari comum o iPhone não permite push.
- Localmente, o próprio servidor verifica o SLA a cada minuto (`src/instrumentation.ts`). Em produção, um agendador chama `GET /api/cron/sla` (ver Integrações).

### Propostas

- Registradas na ficha do lead (seção **Propostas**): valor, forma de pagamento, entrada, permuta, condições e validade. A comparação com o valor anunciado aparece enquanto se digita e fica gravada com o valor anunciado do dia.
- Só uma proposta fica em jogo por card: uma nova do cliente marca a anterior como **substituída**.
- Registrar leva o card para **Proposta** (e cria a tarefa de cobrar o retorno). **Contraproposta** do proprietário leva para **Negociação**. **Aceita** fecha o negócio: o card vai para **Ganho** com o valor fechado (o da contraproposta, se houver). **Recusada** e **cancelada** não mexem na etapa.
- **PDF**: cada proposta abre uma versão A4 no padrão de documento da marca; o botão "Imprimir ou salvar PDF" usa a impressão do navegador. O rodapé traz site e telefone da RD como `[preencher]` até esses dados serem definidos no BRAND.md.
- **Relatório** em Propostas: em aberto ou todas, com exportação em Excel/CSV (só sócios). Só sócios excluem uma proposta.

### Painel

Sócios e pré-venda (o corretor não vê). Períodos de meses inteiros: este mês, mês passado, últimos 3 meses, este ano.

- **Leads** do período e variação contra o período anterior; **por origem** e **por imóvel**.
- **Tempo de 1º contato**: mediana em minutos de expediente e % dentro do SLA. Importados de planilha ficam fora (sem horário real).
- **Conversão entre etapas**: dos leads que entraram no período, quantos chegaram a cada etapa (etapa pulada conta como passada) e a passagem de uma para a outra.
- **Visitas da semana**, **propostas em aberto**, **ganhos** (com o valor fechado) e **motivos de perda**.
- **Custo por lead** (só sócios): lance o investimento por mês, origem e campanha no próprio painel. O CRM divide pelos leads que chegaram com o mesmo nome de campanha (sem diferenciar maiúsculas); campanha em branco divide por todos os leads da origem. Mostra também quantos visitaram e fecharam.

## Integrações

Todo lead externo entra por **`POST /api/webhooks/leads`**. Configurações → Integrações (só sócios) mostra a URL, o token, o estado do Meta, os vínculos de campanha, um simulador e as últimas chegadas com erro, se houver. Cada chegada fica registrada (`webhook_eventos`); o mesmo lead do Meta nunca é processado duas vezes, e há um limite de 30 envios por minuto por IP.

### Landing pages, Make e Zapier

Envie JSON (ou formulário) com o token em `Authorization: Bearer <token>`, `X-RD-Token`, `?token=` ou no campo `token`:

```bash
curl -X POST http://localhost:3000/api/webhooks/leads -H "Authorization: Bearer SEU_TOKEN" -H "Content-Type: application/json" -d '{"nome":"Marcelo Andrade","telefone":"65999990000","imovel":"SUP-ITA-14","consentimento":true,"utm_campaign":"lancamento"}'
```

| Campo | Uso |
|---|---|
| `nome`, `telefone` | Obrigatórios. Telefone em qualquer formato brasileiro. |
| `email`, `mensagem` | Opcionais. A mensagem vai para a linha do tempo e ajuda a reconhecer o imóvel. |
| `imovel` | Código do imóvel (o jeito mais garantido de acertar o imóvel). |
| `campanha`, `pagina`, `utm_*` | Rastreamento da origem. |
| `consentimento` | `true` quando a pessoa marcou o aceite da LGPD. `consentimento_texto` guarda o texto exibido. |
| `origem` | Opcional. Padrão: `landing_page`. |
| `id_externo` | Opcional. Evita duplicar se o mesmo envio chegar duas vezes. |

Respostas: `200` lead gravado (`imovelIdentificado` diz se o imóvel foi reconhecido) · `401` token inválido · `422` dado inválido (ex.: telefone) · `429` limite excedido.

Formulário HTML direto da página também funciona: token num campo oculto, um campo invisível `website` (armadilha para robôs: se vier preenchido, o envio é descartado) e `redirect` com o endereço da página de obrigado. Prefira enviar pelo servidor da landing page ou pelo Make, para o token não ficar exposto no HTML. Em Integrações dá para gerar um token novo (atualize as páginas depois).

### Meta Lead Ads (formulários instantâneos)

1. Em [developers.facebook.com](https://developers.facebook.com), crie um app do tipo **Empresa** e adicione o produto **Webhooks**.
2. Em Webhooks → **Página**, assine o campo `leadgen` com a URL `https://SEU-DOMINIO/api/webhooks/leads` e o **token de verificação** mostrado em Integrações (ou o de `META_VERIFY_TOKEN`).
3. Gere um **token de acesso da página** com a permissão `leads_retrieval` (de preferência de longa duração, por um usuário do sistema no Business Manager) e coloque em `META_PAGE_ACCESS_TOKEN`.
4. Copie a **chave secreta do app** para `META_APP_SECRET` e reinicie o servidor. Toda chamada do Meta é conferida por assinatura (`X-Hub-Signature-256`); sem a chave, nada entra.
5. Teste com a **Ferramenta de Teste de Anúncios de Cadastro** do Meta. O lead aparece no funil e em "Últimas chegadas".

O Meta só manda IDs; o CRM busca nome, telefone, e-mail e as respostas do formulário na Graph API. As respostas extras vão para a linha do tempo, e o consentimento é registrado com o texto de `META_TEXTO_CONSENTIMENTO`. O Meta precisa de uma URL pública com HTTPS: em desenvolvimento, use um túnel (ex.: ngrok) ou espere o deploy. Antes disso, o **simulador** de Integrações percorre exatamente o mesmo caminho.

### Agendador de SLA em produção

Configure um agendador para chamar `GET /api/cron/sla` a cada minuto com `Authorization: Bearer <CRON_SECRET>`: cron da Vercel (`vercel.json` → `crons`; no plano Hobby a frequência mínima é diária, então prefira o pg_cron do Supabase ou um serviço externo) ou `pg_cron` + `pg_net` no Supabase.

## Estrutura

```
src/
  app/
    login/                    tela de login
    (app)/                    área logada (barra lateral / barra inferior)
      page.tsx                Hoje
      funil/                  Kanban
      agenda/                 calendário de visitas
      leads/  leads/novo/  leads/importar/
      oportunidades/[id]/     ficha do lead
      imoveis/ …              galeria, detalhe, cadastro e edição
      configuracoes/          notificações, cadências, modelos, integrações
      propostas/  painel/     relatório de propostas e painel de gestão
      design/                 vitrine do design system
    api/
      webhooks/leads/         entrada de leads (Meta, landing pages, Make)
      cron/sla/               verificação de SLA (agendador)
      arquivos/[id]/          documentos privados, com checagem de acesso
      exportar/               planilhas de leads e propostas, modelo de importação
    propostas/[id]/imprimir/  proposta em A4 para salvar em PDF
    manifest.ts               PWA (ícone, nome, cores)
  components/ui/              shadcn/ui customizado com os tokens da RD
  components/rd/              componentes do produto
  db/                         schema (Drizzle), cliente PGlite, seed, padrões da Fase 2
  lib/                        domínio, expediente/SLA/dias úteis, identificação do imóvel, modelos, CSV, cálculos do painel
  server/
    queries.ts                leitura com permissões
    actions.ts, acoes/        mutações (server actions)
    dominio.ts                regras de entrada de lead, etapas, cadências e visitas
    entrada.ts, meta.ts       webhook e Meta Lead Ads
    notificacoes.ts           push e SLA
    arquivos.ts, planilha.ts  documentos privados e Excel
  instrumentation.ts          verificador local de SLA
  proxy.ts                    exige login (exceto webhook, cron e arquivos públicos)
public/sw.js                  service worker das notificações
drizzle/                      migrations SQL versionadas
scripts/                      testes e geradores (fotos, ícones)
docs/design-system.md         tokens e regras visuais
```

## Identidade visual

O visual segue `../Identidade visual/BRAND.md`: escuro como padrão, só a paleta da marca, cantos retos, sem sombras, Montserrat e Cormorant Garamond. Detalhes em [docs/design-system.md](docs/design-system.md) e na rota `/design`.

## Próximos passos de infraestrutura

Ainda não configurados, porque o pedido foi visual e funcionalidade primeiro:

1. **Supabase**: criar o projeto, rodar as migrations de `drizzle/` no Postgres dele, trocar `src/db/client.ts` (PGlite → conexão Postgres) e `src/lib/auth.ts` (sessão local → Supabase Auth), ativar RLS com as mesmas regras de `src/server/queries.ts`, e mover as fotos (`public/uploads`) e os documentos (`.data/arquivos`) para o Storage, os documentos num bucket privado.
2. **Vercel**: só depois do Supabase. O banco local em arquivo não funciona na Vercel. Defina no painel todas as variáveis do `.env.example` (em produção, nenhuma deve ficar para o CRM gerar sozinho) e o agendador de SLA.
3. **Meta Lead Ads**: com o domínio no ar, seguir o passo a passo de "Integrações".
4. **WhatsApp Business API** (opcional): saber se a mensagem foi enviada e lida, não só aberta.
