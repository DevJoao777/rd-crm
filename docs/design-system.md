# RD CRM — Design system

> Fonte da marca: `../Identidade visual/BRAND.md` (prevalece sobre este documento em caso de conflito).
> Tokens em código: `src/app/globals.css`. Vitrine viva com todos os componentes e estados: rota `/design`.

## Princípios

1. **Escuro é o padrão.** Grafite de fundo, Carvão nas superfícies. O modo claro (Marfim/branco) é opcional, no menu da conta.
2. **Cor só quando significa algo.** Paleta da marca + erro e sucesso dessaturados. Nada de cor por categoria ou decoração.
3. **Cantos retos e nenhuma sombra.** Profundidade vem de Carvão sobre Grafite e bordas brancas de 8–14%.
4. **Duas fontes.** Montserrat para tudo; Cormorant Garamond só em frases editoriais curtas e números de destaque.
5. **O imóvel é o protagonista.** Foto em todo card de lead e capa grande no detalhe, com saturação reduzida (~20%).
6. **Leitura em 2 segundos.** No card do funil: nome, sinal mais urgente (SLA › visita hoje › tempo na etapa), imóvel, valor, temperatura, responsável.

## Cores

### Paleta (fixa)

| Token | HEX | Uso |
|---|---|---|
| `--rd-grafite` | `#0D0E10` | Fundo (escuro); texto (claro) |
| `--rd-carvao` | `#1A1C1F` | Cards, popovers, modais |
| `--rd-pedra` | `#9A9488` | Legendas, ícones, símbolo |
| `--rd-nevoa` | `#C9C6C0` | Texto corrido no escuro |
| `--rd-marfim` | `#F2EFEA` | Títulos no escuro; fundo do claro |
| `--rd-champanhe` | `#B59E7A` | Acento: ação principal, foco, seleção, rótulos (≤ 5% da tela) |
| `--rd-champanhe-escuro` | `#7D6A4C` | Acento no modo claro |
| `--rd-texto-claro` | `#4A4845` | Texto corrido no modo claro |
| `--rd-legenda-claro` | `#6C6A66` | Legendas no modo claro |

### Tokens de propósito (mudam com o tema)

| Token | Escuro | Claro |
|---|---|---|
| `--bg` | Grafite | Marfim |
| `--surface-1` (faixas, colunas, hover) | Marfim 3% | Grafite 3,5% |
| `--surface-2` (cards) / `--surface-3` (popovers) | Carvão | Branco |
| `--ink-1` / `--ink-2` / `--ink-3` | Marfim / Névoa / Pedra | Grafite / Texto-claro / Legenda-claro |
| `--line` / `--line-strong` | branco 8% / 14% | preto 10% / 20% |
| `--accent` | Champanhe | Champanhe-escuro |

### Semânticas (significado fixo)

| Token | Significado | Escuro | Claro |
|---|---|---|---|
| `--sla` | Erro · SLA estourado · atraso | `#C96A55` | `#AC4E3B` |
| `--atencao` | Alerta · SLA entre 3 e 5 min | Champanhe | Champanhe-escuro |
| `--quente` / `--morna` / `--fria` | Temperatura do lead | Champanhe / Névoa / Pedra | equivalentes claros |
| `--visita` | Visita hoje | Marfim | Grafite |
| `--ganho` | Ganho | `#8AA486` | `#4F6A4C` |
| `--perdido` | Perdido (neutro de propósito) | Pedra | Legenda-claro |

Erro e sucesso partem dos tons do BRAND (`#B4533F`, `#6E8A6A`), ajustados o mínimo para passar no contraste WCAG AA de texto (4,5:1). Os originais davam 3,5:1 e 4,5:1 sobre Carvão.

## Tipografia

| Classe | Especificação | Uso |
|---|---|---|
| `t-display` | Cormorant 400 itálico, 30 → 44px | Frases editoriais curtas: saudação do dia, login |
| `t-titulo` | Montserrat 600, caixa alta, 0,16em, 28 → 44px | H1 de página, nome do lead, título do imóvel |
| `t-subtitulo` | Montserrat 600, caixa alta, 0,25em, 13px | H3, títulos de modal e de estado vazio |
| `t-rotulo` | Montserrat 400, caixa alta, 0,45em, 11px, Champanhe | Rótulo de seção e sobretítulo |
| `t-secao` | Montserrat 400, caixa alta, 0,2em, 11px | Legendas, labels de campo, metadados |
| `t-corpo` | Montserrat 15/24 (300 no escuro, 400 no claro) | Texto corrido |
| `t-legenda` | Montserrat 12px | Informação secundária |
| `t-valor` | Montserrat 600, números tabulares | R$, cronômetros, contagens |
| `t-kpi` | Cormorant 400, Champanhe, 48px+ | Números de destaque (valor do imóvel, KPIs do dashboard) |

## Espaço, forma e movimento

- **Espaço:** base 8px (8 · 16 · 24 · 32 · 48 · 64). Conteúdo até 1280px; margem de 16px no celular.
- **Raio:** 0 em tudo.
- **Sombra:** nenhuma.
- **Toque:** mínimo de 44px no celular (botões, campos, itens de menu).
- **Movimento:** 200ms nos estados de hover e foco; entrada de 400–450ms com fade e deslocamento de 16px; sem bounce. `prefers-reduced-motion` desliga tudo.
- **Foco:** contorno de 1px Champanhe com 3px de afastamento, sempre visível no teclado.

## Componentes

| Componente | Regra |
|---|---|
| Botão `primary` | Contorno Champanhe, texto Marfim 600 caixa alta 0,3em; hover preenche Champanhe com texto Grafite. No claro: fundo Grafite. **Uma por tela.** |
| Botão `secondary` | Contorno branco 14%, texto Névoa caixa alta. Para ações de toque comuns. |
| Botão `ghost` | Texto Névoa sublinhado em Pedra (o "secundário" do BRAND). Para ações leves. |
| Botão `danger` | Contorno e texto de erro. |
| Botão `whatsapp` | Igual ao primário, com o ícone. O verde do WhatsApp não é cor da marca. |
| Campo | Fundo transparente, só linha inferior Pedra; foco Champanhe; texto 16px (evita zoom no iPhone). |
| Label | 11px, caixa alta, 0,2em, Pedra. |
| Tag / badge | 11px caixa alta, borda 1px na cor do status, sem fundo. |
| Card | Carvão, borda branca 8%, sem raio, sem sombra. |
| Modal | Folha que sobe de baixo no celular; centralizado no desktop. |
| Avatar | Quadrado, Carvão com borda, iniciais em Névoa. |
| Toast | Carvão com fio Champanhe à esquerda; ação "Desfazer" quando a ação é reversível. |
| Estado vazio | Ilustração de traço fino + título + uma frase + ação sugerida. |
| Carregamento | Skeleton no formato do conteúdo, nunca spinner genérico. |

## Padrões da Fase 2

| Padrão | Regra |
|---|---|
| Escolha por chips | Borda 1px; selecionado ganha borda Champanhe, fundo `champanhe-soft` e texto `ink-1`. `role="radio"`/`aria-checked` ou `aria-pressed`. Origem, status, categoria de documento, opções de importação. |
| Escolha com foto | Cartão do imóvel com capa, título e valor; selecionado ganha fio Champanhe e o quadrado com ✓. A opção "Ainda não sei" usa borda tracejada e ícone no lugar da foto. |
| Abas de seção | Barra com fio Champanhe sob a ativa a partir de 640px. No celular, grade 2×2 de chips: nada fica escondido numa faixa rolável. |
| Agenda | Semana em grade de horários no desktop, lista por dia no celular; mês com horário e primeiro nome no desktop e um traço por visita no celular. Cor pelo estado, a mesma em todas as visões: agendada `visita`, pós-visita pendente `atencao`, realizada `ganho`, não compareceu `sla`, cancelada `line-strong`. |
| Documentos | Ícone por tipo (PDF, imagem, planilha), nome sublinhado no hover, metadados em legenda; área de envio tracejada que aceita arrastar e soltar. |
| Código técnico | URL, token e exemplos de integração em bloco `surface-1` com fonte monoespaçada do sistema e botão Copiar. É a única exceção às duas fontes da marca, restrita a Configurações → Integrações. Token mascarado, com mostrar/ocultar. |
| Relatório | Números grandes em `t-kpi` (Cormorant Champanhe) com rótulo `t-secao`; problemas linha a linha, que viram blocos no celular em vez de tabela com rolagem lateral. |
| Reconhecimento automático | Quando o CRM deduz algo (o imóvel pela mensagem), diz como deduziu em legenda com ✓ Champanhe, e oferece a troca em um toque se a pessoa escolheu outra coisa. |

## Padrões da Fase 3

| Padrão | Regra |
|---|---|
| Indicador | Rótulo `t-secao`, número em `t-kpi` (Cormorant Champanhe), uma legenda com o contexto (variação, % no SLA). Fio vertical à esquerda, sem card. |
| Barras de uma série | Horizontais, 8px, sem raio; Pedra (`ink-3`) para contagens, Champanhe só no funil de conversão. O número fica sempre escrito ao lado: dispensa legenda, tooltip e tabela à parte. Sem eixo duplo, sem cor por categoria. |
| Proposta | Valor em `t-valor`, comparação com o anunciado em legenda ("6,2% abaixo do anunciado"), situação em selo: aguardando `atencao`, contraproposta `marca`, aceita `ganho`, recusada `sla`, cancelada/substituída `perdido`. |
| Documento (PDF) | Receita "Documento" do BRAND.md: fundo branco, A4, margens de 25 mm, logo para fundo claro com 45 mm, títulos Grafite em caixa alta, corpo Texto-claro, valor em Cormorant Champanhe-escuro, rodapé com fio Champanhe-escuro. |

## Ícones

Lucide, traço 1,5px, lineares, monocromáticos (Pedra/Névoa; Champanhe só no item ativo).

## Atalhos (desktop)

`g 1…7` Hoje, Funil, Agenda, Leads, Imóveis, Propostas, Painel · `n` novo lead · `/` buscar · `Ctrl+Enter` registrar na linha do tempo · `Espaço` pegar/soltar card no Kanban.
