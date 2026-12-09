'use client'

import { FotosCarrossel } from './fotos-carrossel'
import { fotosDaVitrine } from '@/lib/fotos-item'
import { formasDoCanal } from '@/lib/formas-pagamento'
import { videoNoCard, comVideo, midiasDaFicha, type Midia, type VideoItem } from '@/lib/video-vitrine'
import { VideoLoop } from '@/components/vitrine/video-loop'
import { useFotoInteira } from '@/components/vitrine/foto-inteira'
import { CartaoModoPagamento, iconeFormaPagamento } from '@/components/vitrine/checkout-visuais'
import { BarraFluida, CanhotoCupom, COR_BENEFICIO, IconeEntregador, MASCARA_TICKET, SeloPremio } from '@/components/vitrine/cupons-visuais'
import { BarraNav } from '@/components/vitrine/barra-nav'
import { BarraNavBotoes } from '@/components/vitrine/barra-nav-botoes'
import { CABECALHO_PADRAO } from '@/lib/vitrine-cabecalho'
import { House as PhHouse, MapPin as PhMapPin, Receipt as PhReceipt, SealCheck as PhSealCheck, Ticket as PhTicket, User as PhUser } from '@phosphor-icons/react'
import { TelaPixOnline, type PixAguardando } from '@/components/vitrine/tela-pix-online'
import { TelaCartaoOnline, type CartaoAguardando } from '@/components/vitrine/tela-cartao-online'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { criarCacheFrete, enderecoCompletoParaFrete, ESPERA_FRETE_MS } from '@/lib/frete-vitrine'

/** Frete por endereço nesta aba (29/10): o mesmo endereço não consulta o servidor de novo. */
const cacheFrete = criarCacheFrete<{ taxa: number; entregavel: boolean; fonte: 'bairro' | 'raio' | 'padrao'; distanciaKm: number | null; motivo?: string }>()
import { UtensilsCrossed, HandPlatter, Pencil, Truck, MapPin, Phone, ChevronDown, ChevronRight, ChevronLeft, Clock, Gift, Ticket, Check, RotateCcw, User } from 'lucide-react'
import { BarraTotal, DiamanteRoxo, LinhaValor, OpcaoRadio, StepperRedondo, TituloSecao, VERDE_DESCONTO } from '@/components/vitrine/sacola-ifood'
import { FichaLoja } from '@/components/vitrine/ficha-loja'
import { EstadoVazioIlustrado, FotoItemPedido, ILUSTRACOES, IlustracaoStatus, ModalSaiuParaEntrega, usePedidoSaiuParaAvisar } from '@/components/vitrine/ilustracoes-pedido'
import { fonteVitrine as fonteVitrineCss } from '@/lib/fonte-vitrine'
import { CAMADA_MAXIMA } from '@/components/ui/flutuante'
import { normalizarBairro } from '@/lib/frete'
import { pedacosDaDescricao } from '@/lib/descricao-rica'
import { nomeLimpo, pedacosDoNome } from '@/lib/nome-item'
import { erroDoTroco } from '@/lib/troco'
import { rotuloStatusPedidoCliente } from '@/lib/status-pedido-cliente'
import { leAoVoltar, ritmoPedidos } from '@/lib/vitrine-ritmo'
import { bannerPromocional } from '@/lib/banner-promocional'
import { precoPizzaSabores, juntarSabores, separarSabores } from '@/lib/pizza-preco'
import { tamanhosVendidosDaPizza } from '@/lib/pizza-tamanhos'
import { saborDoProprioItem, saboresDoTamanho } from '@/lib/pizza-sabores'
import { massasParaEscolha } from '@/lib/massa-padrao'
import { calcularDesconto, diasSemanaTexto, premioLabelCampanha, fracaoProgresso } from '@/lib/fidelidade-regras'
import { diaMesSaoPaulo, valorCashbackAplicavel } from '@/lib/cashback-regras'
import type { CupomVitrine, FidelidadeCliente, RecompensaDisponivel } from '@/lib/queries/fidelidade'
import { itemVendavelNaVitrine } from '@/lib/vitrine-item-vendavel'
import { EtiquetasUtilitarias, LojaEtiquetasContext, NomeComEtiquetas, PrecoVitrine, SeloMaisPedidos, VitrineNovaContext } from '@/components/vitrine/etiquetas'
import { ehDestaque, ehMaisPedidos, ROTULO_DESTAQUES } from '@/lib/etiquetas-vitrine'
import { precoDeVitrine } from '@/lib/garcom-catalogo'
import { ConviteApp } from '@/components/vitrine/convite-app'
import { AvisoVitrine } from '@/components/vitrine/aviso-vitrine'
import { AVISO_PADRAO } from '@/lib/aviso-vitrine'
import { SucessoResgate } from '@/components/vitrine/sucesso-resgate'
import { IconeTagSvg } from '@/components/vitrine/icones-tags'
import { ConvitePushPosPedido, PainelNotificacoesPush } from '@/components/vitrine/notificacoes-push'
import { limparOrigemPush, origemPushRecente, registrarCliqueDaUrl } from '@/lib/push/cliente'
import { useVisivel } from '@/components/vitrine/use-visivel'
import { getVitrineSupabase } from '@/lib/supabase/vitrine'
import { criarRastreador, type Rastreador } from '@/lib/vitrine-rastreio'
import {
  buscarRestaurantePorSlug,
  listarBairrosVitrine,
  lojaTemRaioVitrine,
  listarCardapioPublico,
  listarOrderBumpsPublico,
  type GrupoComItens,
  type ItemCardapio,
  type PizzaSabor,
  type LayoutCardapio,
  type RestauranteVitrine,
  VERMELHO_TAKEAT,
  FORMATOS_BANNER,
} from '@/lib/queries/cardapio'
import type { ClientePerfil, EnderecoCliente } from '@/lib/queries/clientes'
import type { PedidoCliente } from '@/lib/queries/pedidos'
import { instanteDoHorario, textoAgendado, type DiaAgendamento } from '@/lib/agendamento'
import { avisoSacolaMista, regraEncomenda, textoPrazoEncomenda, tipoDaSacola } from '@/lib/encomenda'
import { quantoCabe, situacaoEstoque } from '@/lib/estoque'
import { SeloEsgotado } from '@/components/vitrine/selo-esgotado'
import { deveReconferirLoja } from '@/lib/loja-ao-vivo'
import { motivoBloqueioSacola, type ConferenciaLinha } from '@/lib/sacola-conferencia'
import { mascararTelefoneBR, telefoneCompleto } from '@/lib/telefone'
import { capitalizarTexto } from '@/lib/texto'
import { assinaturaPremios, deveLembrarPremioNaSacola, premioDeBoasVindas, type PremioBoasVindas } from '@/lib/premio-boas-vindas'
import { avisoRepeticao, fotosDoPedido, montarRepeticaoPedido, type ResultadoRepeticao } from '@/lib/repetir-pedido'
import { resolverPaleta } from '@/lib/paletas'
import { atualizarStatusLocais, pedidoLocal } from '@/lib/vitrine-pedidos-locais'
import { idsDeMedicaoSeguros } from '@/lib/pixels'
import { eventIdDoPedido, guardarCliqueDoAnuncio, idsMetaDoNavegador, novoEventId, parametrosDoCarrinho, rastrearConversao } from '@/lib/pixel-eventos'
import { TAMANHOS_CAPA, srcSetCapa } from '@/lib/imagem'
import { objectPosition, FOCO_PADRAO, type Foco } from '@/lib/foco-imagem'
import {
  listarTamanhosPadraoPizza,
  listarBordasPizza,
  listarMassasPizza,
  type TamanhoPadraoPizza,
  type BordaPizza,
  type MassaPizza,
} from '@/lib/queries/pizza'

// ─── Types ────────────────────────────────────────────────────────────────────

interface CartLine {
  key: string
  itemId: string
  name: string
  imagemUrl: string | null
  qty: number
  unit: number
  addons: { nome: string; preco: number }[]
  obs: string
  tamanhoNome: string
  saborNome: string
  bordaNome: string
  massaNome: string
}

interface ToastItem {
  id: string
  message: string
}

type Tab = 'home' | 'cart' | 'pedidos' | 'cupons'
/** 0 = Resumo do pedido (só no desktop), 1 = Pagamento, 2 = Endereço, 3 = Revisar. */
type CheckoutStep = 0 | 1 | 2 | 3

/**
 * Ordem das etapas (pendência 9, padrão iFood): resumo (só desktop) → entrega/dados (2) →
 * pagamento (1) → "Revise o seu pedido" (3, painel por cima do pagamento). Os números ficam
 * os mesmos de antes — cada validação continua presa à sua etapa —, só a sequência mudou.
 */
const ORDEM_CHECKOUT: CheckoutStep[] = [0, 2, 1, 3]
const proximaEtapa = (s: CheckoutStep): CheckoutStep => ORDEM_CHECKOUT[Math.min(ORDEM_CHECKOUT.indexOf(s) + 1, ORDEM_CHECKOUT.length - 1)]!
const etapaAnterior = (s: CheckoutStep): CheckoutStep => ORDEM_CHECKOUT[Math.max(ORDEM_CHECKOUT.indexOf(s) - 1, 0)]!
/** Prazo mostrado na entrega (o mesmo "30–45 min" do cabeçalho da loja). */
const PRAZO_ENTREGA = '30–45 min'

const ENDERECO_VAZIO: EnderecoCliente = { rua: '', numero: '', complemento: '', bairro: '', cep: '', cidade: '', referencia: '' }

// Cores vivas e sólidas, alinhadas ao Kanban (laranja recebido, azul preparando,
// verde pronto/entregue, azul claro em rota, vermelho cancelado).
// 26/10/2026: tons suaves (fundo claro + texto forte, contraste ≥ 4,5:1) no lugar da cor chapada.
const STATUS_PEDIDO_INFO: Record<string, { label: string; cls: string }> = {
  recebido: { label: 'Recebido', cls: 'bg-[#FFF1E6] text-[#C2410C]' },
  preparando: { label: 'Preparando', cls: 'bg-[#E6EFF8] text-[#024A7D]' },
  pronto: { label: 'Pronto', cls: 'bg-[#E7F6EC] text-[#15803D]' },
  em_rota: { label: 'Saiu para entrega', cls: 'bg-[#E8F0FE] text-[#1D4ED8]' },
  entregue: { label: 'Entregue', cls: 'bg-[#E7F6EC] text-[#166534]' },
  cancelado: { label: 'Cancelado', cls: 'bg-[#FDECEC] text-[#B91C1C]' },
}

/** Selo do pedido; na loja sem entregador, o concluído aparece como "Saiu para entrega". */
// Chave de idempotência do pedido. randomUUID só existe em contexto seguro (https/localhost).
function novaChavePedido(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`
}

function infoStatusPedido(p: { status: string; saidaSemConfirmacao?: boolean }): { label: string; cls: string } {
  // O rótulo é a regra comum com o robô do WhatsApp (lib/status-pedido-cliente); aqui só a cor.
  const label = rotuloStatusPedidoCliente(p)
  if (p.saidaSemConfirmacao && p.status === 'entregue') return { label, cls: 'bg-[#E7F6EC] text-[#166534]' }
  return { label, cls: STATUS_PEDIDO_INFO[p.status]?.cls ?? 'bg-[#F3F4F6] text-text-subtle' }
}

const PEDIDO_ATIVO = new Set(['recebido', 'preparando', 'pronto', 'em_rota'])

/**
 * Depois disto, um pedido "em andamento" não está mais em andamento.
 *
 * O status do pedido só sai de `em_rota` quando alguém da loja marca como
 * entregue — e isso às vezes não acontece: havia um pedido parado em rota desde
 * julho. Para o cliente, o card "Pedido #95 · Saiu para entrega" ficava no topo
 * do cardápio para sempre, e o "Pedir de novo" daquele pedido nunca aparecia.
 * Doze horas cobrem qualquer entrega real, inclusive a que atrasou muito.
 */
const ACOMPANHAMENTO_MAX_MS = 12 * 60 * 60 * 1000

export function pedidoEstaEmAndamento(pedido: { status: string; criadoEm: string; agendadoPara?: string | null }, agora: number): boolean {
  if (!PEDIDO_ATIVO.has(pedido.status)) return false
  // Agendado (0121): conta a partir do horário marcado, não de quando foi feito.
  const feito = Math.max(Date.parse(pedido.criadoEm), pedido.agendadoPara ? Date.parse(pedido.agendadoPara) : 0)
  // Data ilegível não deve esconder um pedido que pode ser real.
  if (!Number.isFinite(feito)) return true
  return agora - feito < ACOMPANHAMENTO_MAX_MS
}

/** Timeline vertical do acompanhamento do pedido, espelhando o status do Kanban/Logística. */
function PedidoTimeline({ status, tipo, semConfirmacao = false }: { status: string; tipo: string; semConfirmacao?: boolean }) {
  const steps = tipo === 'retirada'
    ? [{ k: 'recebido', l: 'Pedido recebido' }, { k: 'preparando', l: 'Preparando seu pedido' }, { k: 'pronto', l: 'Pronto para retirada' }, { k: 'entregue', l: 'Retirado!' }]
    : [{ k: 'recebido', l: 'Pedido recebido' }, { k: 'preparando', l: 'Preparando seu pedido' }, { k: 'pronto', l: 'Pronto para despacho' }, { k: 'em_rota', l: 'Saiu para entrega' }, { k: 'entregue', l: 'Entregue!' }]
      // Loja sem entregador: ninguém confirma a entrega, então a última etapa é a saída.
      .filter((s) => !(semConfirmacao && s.k === 'entregue'))
  // Pedido concluído com a etapa "entregue" escondida: todas as etapas feitas.
  const statusIdx = semConfirmacao && status === 'entregue' ? steps.length : steps.findIndex((s) => s.k === status)
  return (
    <div className="mt-3 border-t border-border pt-3.5">
      {steps.map((step, i) => {
        const state = i < statusIdx ? 'done' : i === statusIdx ? 'active' : 'pending'
        return (
          <div key={step.k} className="relative flex gap-3.5 pb-5 last:pb-0">
            {i < steps.length - 1 && <span className={`absolute left-[11px] top-6 h-full w-0.5 ${state === 'done' ? 'bg-status-ready' : 'bg-border'}`} />}
            <span className={['z-10 flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full border-2', state === 'done' ? 'border-status-ready bg-status-ready' : state === 'active' ? 'border-status-ready bg-status-ready' : 'border-border bg-white'].join(' ')}>
              {state !== 'pending' && <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-white"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" /></svg>}
            </span>
            <div>
              <div className={`text-[13px] font-semibold ${state === 'pending' ? 'text-text-subtle' : 'text-text-main'}`}>{step.l}</div>
              {state === 'active' && <div className="mt-0.5 text-[12px] text-[var(--tema-dark)]">Em andamento…</div>}
              {state === 'done' && <div className="mt-0.5 text-[12px] text-[#15803D]">Concluído</div>}
            </div>
          </div>
        )
      })}
    </div>
  )
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

const brl = (value: number) => `R$ ${value.toFixed(2).replace('.', ',')}`

const formatarNota = (nota: number) => nota.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

// Motivo exato retornado pelo POST /cupom/validar quando o cupom exige sessão —
// casado por string pra oferecer o CTA de login em vez de erro genérico (Task 8).
const MOTIVO_LOGIN_CUPOM = 'Entre com seu telefone para usar este cupom.'

/** Rótulo curto do benefício de um cupom da vitrine ("10% de desconto", "Item grátis"…). */
/** Texto para comparar na busca: minúsculo e sem acento. */
function normalizarBusca(s: string): string {
  return s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
}

function labelCupom(c: Pick<CupomVitrine, 'tipo' | 'valor' | 'itemNome'>): string {
  switch (c.tipo) {
    case 'item_gratis': return `${nomeLimpo(c.itemNome) || 'Item'} grátis`
    case 'entrega_gratis': return 'Entrega grátis'
    case 'desconto_percentual': return `${c.valor ?? 0}% de desconto`
    default: return `${brl(c.valor ?? 0)} de desconto`
  }
}

/**
 * Som curto de sucesso ("moeda/conquista") via Web Audio API — sem asset externo.
 * Dois osciladores em acorde ascendente (~0.3s). Se o AudioContext estiver
 * bloqueado por falta de gesto do usuário, falha em silêncio.
 */
function tocarSomSucesso() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctx) return
    const ctx = new Ctx()
    const t0 = ctx.currentTime
    // E5 e G5 levemente defasados: acorde alegre, curto, sem estridência.
    const notas: [number, number][] = [[659.25, 0], [783.99, 0.09]]
    for (const [freq, delay] of notas) {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'triangle'
      osc.frequency.value = freq
      gain.gain.setValueAtTime(0.0001, t0 + delay)
      gain.gain.exponentialRampToValueAtTime(0.14, t0 + delay + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + delay + 0.3)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(t0 + delay)
      osc.stop(t0 + delay + 0.32)
    }
    window.setTimeout(() => { ctx.close().catch(() => {}) }, 800)
  } catch { /* AudioContext indisponível/bloqueado — segue sem som */ }
}

/** Logo oficial do Pix (Banco Central) simplificado. */
function PixIcon({ className = 'h-6 w-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={className} fill="#32BCAD" aria-hidden>
      <path d="M11.917 11.71a2.046 2.046 0 0 1-1.454-.602l-2.1-2.1a.4.4 0 0 0-.551 0l-2.108 2.108a2.044 2.044 0 0 1-1.454.602h-.414l2.66 2.66c.83.83 2.177.83 3.007 0l2.667-2.668h-.253zM4.25 4.282c.55 0 1.066.214 1.454.602l2.108 2.108a.39.39 0 0 0 .552 0l2.1-2.1a2.044 2.044 0 0 1 1.453-.602h.253L9.503 1.623a2.127 2.127 0 0 0-3.007 0l-2.66 2.66h.414zM14.377 6.496l-1.612-1.612a.307.307 0 0 1-.114.023h-.733c-.379 0-.75.154-1.017.422l-2.1 2.1a1.005 1.005 0 0 1-1.425 0L5.268 5.32a1.448 1.448 0 0 0-1.018-.422h-.9a.306.306 0 0 1-.109-.021L1.623 6.496c-.83.83-.83 2.177 0 3.008l1.618 1.618a.305.305 0 0 1 .108-.022h.901c.38 0 .75-.153 1.018-.421L7.375 8.57a1.034 1.034 0 0 1 1.426 0l2.1 2.1c.267.268.638.421 1.017.421h.733c.04 0 .079.01.114.024l1.612-1.612c.83-.83.83-2.178 0-3.008" />
    </svg>
  )
}

/**
 * Encurta o texto de próxima abertura pra caber na pílula do cabeçalho:
 * "abre amanhã às 18:00" → "Amanhã 18:00", "abre sábado às 11:00" → "Sáb 11:00".
 */
function numeroWaLojaDe(telefone: string | null | undefined): string {
  const d = (telefone ?? '').replace(/\D/g, '')
  if (d.length < 10) return ''
  return d.startsWith('55') ? d : `55${d}`
}

function abreviarProximaAbertura(texto: string | null): string | null {
  if (!texto) return null
  const abreviacoes: Record<string, string> = {
    domingo: 'Dom', segunda: 'Seg', terça: 'Ter', quarta: 'Qua', quinta: 'Qui', sexta: 'Sex', sábado: 'Sáb',
  }
  const hora = texto.match(/(\d{1,2}:\d{2})/)?.[1] ?? ''
  if (/amanhã/i.test(texto)) return `Amanhã ${hora}`.trim()
  for (const [dia, curto] of Object.entries(abreviacoes)) {
    if (texto.includes(dia)) return `${curto} ${hora}`.trim()
  }
  return hora ? `Abre ${hora}` : texto.charAt(0).toUpperCase() + texto.slice(1)
}

/**
 * Faixa "Você tem N cupons pra resgatar →" (2026-10-01): azul da caixa informativa do
 * sistema (#E0F2FE / #0369A1), ticket SVG local que balança a cada ~3 s e pulsar leve.
 * Efeitos só CSS (globals.css), pausados fora da tela e desligados com "reduzir movimento".
 */
/** Abas de categoria (21/10/2026): sem fundo nem pílula; a ativa ganha só a linha de baixo na cor da loja. */
const ABA = 'inline-flex flex-shrink-0 items-center gap-[6px] whitespace-nowrap border-b-[2.5px] pb-[10px] pt-[6px] text-[14px] leading-[20px] transition-colors'
const ABA_ATIVA = 'border-[var(--tema-primaria)] font-semibold text-[var(--v-texto)]'
const ABA_INATIVA = 'border-transparent font-medium text-[#6B7280] hover:text-[var(--v-texto)]'

// 26/10/2026: cupons e prêmios para resgatar viram uma pílula no cabeçalho da loja, ao lado de
// "Minha conta" (antes: faixa verde entre o banner e os destaques, cortando o cardápio). Mesmas cores
// da chamada "Aproveite benefícios!", para a vitrine ter uma cor de ação só.
function FaixaResgate({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  const [ref, visivel] = useVisivel<HTMLButtonElement>()
  return (
    <button
      ref={ref}
      onClick={onClick}
      data-testid="faixa-resgate"
      data-visivel={visivel ? 'sim' : 'nao'}
      className="inline-flex min-w-0 items-center gap-[6px] rounded-full bg-[var(--v-acao-bg)] py-[6px] pl-[10px] pr-[8px] text-[12px] font-semibold leading-[16px] text-[var(--v-acao)] transition-opacity hover:opacity-80"
    >
      <span className="efeito-balancar inline-flex flex-shrink-0"><IconeTagSvg nome="ticket" tamanho={15} /></span>
      <span className="min-w-0 truncate">{children}</span>
      <ChevronRight className="h-3.5 w-3.5 flex-shrink-0" strokeWidth={2.5} />
    </button>
  )
}

function PriceTag({ price, originalPrice, hideDiscount = false, aPartirDe = false }: { price: number; originalPrice?: number | null; hideDiscount?: boolean; aPartirDe?: boolean }) {
  // Preço antigo riscado EM CIMA, preço atual + pílula do desconto com ticket embaixo
  // (components/vitrine/etiquetas.tsx). Lista, destaques, ficha e busca usam este.
  return <PrecoVitrine price={price} originalPrice={hideDiscount ? null : originalPrice} aPartirDe={aPartirDe} />
}

/**
 * Cabeçalho de um grupo de escolhas dentro da ficha do produto (Tamanho, Sabor,
 * Adicionais…). Faixa cinza de ponta a ponta da sheet, com a regra do grupo, o
 * contador de selecionados e a etiqueta obrigatório/opcional — dá âncora visual
 * pra quem rola uma ficha longa e separa um grupo do outro.
 */
function EstadoVazio({ emoji, titulo, texto, acao }: { emoji: string; titulo: string; texto: string; acao?: { label: string; onClick: () => void } }) {
  return (
    <div className="flex min-h-[60dvh] flex-col items-center justify-center px-6 text-center">
      <div className="mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-[#F3F4F6] text-[36px] leading-none">{emoji}</div>
      <p className="text-[17px] font-semibold tracking-tight text-text-main">{titulo}</p>
      <p className="mt-1.5 max-w-[290px] text-[13.5px] leading-relaxed text-text-subtle">{texto}</p>
      {acao && (
        <button
          onClick={acao.onClick}
          className="mt-6 rounded-md bg-[var(--tema-primaria)] px-7 py-3.5 text-[13px] font-semibold uppercase tracking-wide text-white shadow-sm transition-all hover:bg-[var(--tema-dark)] active:scale-[0.98]"
        >
          {acao.label}
        </button>
      )}
    </div>
  )
}

/**
 * Contexto que a ficha de produto recebe quando é aberta pelo modo gaveta.
 * `capaUrl` só vem preenchido na abertura direta de uma categoria de um item
 * só — nos outros casos o item tem foto própria e é ela que manda.
 */
interface ContextoGaveta {
  capaUrl: string | null
  capaFoco: Foco
}

function GrupoHeader({ titulo, regra, obrigatorio, contador, atendido = false, grudado = false }: { titulo: string; regra?: string; obrigatorio: boolean; contador?: string; atendido?: boolean; grudado?: boolean }) {
  return (
    <div className={[
      '-mx-4.5 mb-2.5 flex items-center justify-between gap-2 bg-[#F2F2F2] px-4.5 py-[12px]',
      // Grudado no topo da ficha: a lista de sabores desta loja tem 75 linhas,
      // e no meio da rolagem o cliente perdia de vista quantos ainda podia
      // escolher — a informação que decide o próximo toque.
      grudado ? 'sticky top-0 z-10 shadow-[0_1px_0_rgba(0,0,0,0.04)]' : '',
    ].join(' ')}>
      <div className="min-w-0">
        <h3 className="text-[16px] font-semibold leading-[20px] text-[#3D3D3D]">{titulo}</h3>
        {regra && <div className="mt-[2px] text-[13px] leading-[16px] text-[#5C5C5C]">{regra}</div>}
      </div>
      <div className="flex flex-shrink-0 items-center gap-1.5">
        {/* Contador aceso no mesmo verde da seleção: confirma o que já foi escolhido. */}
        {contador && (
          <span className={['rounded-[4px] px-1.5 py-[3px] text-[11px] font-semibold transition-colors', atendido ? 'bg-[#0B7A3E] text-white' : 'bg-white text-[#3D3D3D]'].join(' ')}>
            {contador}
          </span>
        )}
        {/* Cumprido o mínimo, o vermelho de "Obrigatório" vira um check verde —
            o alerta some junto com o motivo dele. */}
        {atendido ? (
          <span className="flex h-[20px] w-[20px] items-center justify-center rounded-full bg-[#0B7A3E] text-white" aria-label="Escolha concluída">
            <Check className="h-3 w-3" strokeWidth={3.5} />
          </span>
        ) : (
          <span className={['rounded-[4px] px-2 py-[3px] text-[10px] font-semibold uppercase tracking-wide', obrigatorio ? 'bg-[#3F3E3E] text-white' : 'bg-white text-[#525252]'].join(' ')}>
            {obrigatorio ? 'Obrigatório' : 'Opcional'}
          </span>
        )}
      </div>
    </div>
  )
}

/**
 * Clarão verde que corre da esquerda pra direita quando a opção é escolhida e
 * some sozinho. É o mesmo verde do resultado do cálculo de frete — "verde
 * acendeu" quer dizer "deu certo" em qualquer tela da vitrine —, mas ele não
 * fica: pintar todas as linhas escolhidas deixava a ficha um bloco verde.
 *
 * A prop chave remonta o span pra animação repetir a cada novo toque (somar mais um
 * adicional, por exemplo).
 */
function FlashSelecao({ ativo, chave }: { ativo: boolean; chave?: string | number }) {
  if (!ativo) return null
  return <span key={chave} aria-hidden className="animate-flash-selecao pointer-events-none absolute inset-y-0 left-0 right-0 origin-left bg-promo-bg" />
}

/**
 * Etiquetas do cadastro, como o cliente as vê.
 *
 * Pílula clara com texto escuro da mesma família de cor, no corpo 10/600 da
 * referência: sobre a foto do prato ela precisa se ler num relance sem roubar
 * a cena. Cada etiqueta tem o seu tom, e "Promoção" é a única verde — assim
 * ela conversa com o preço promocional, que também é verde, em vez de
 * competir com ele.
 *
 * O rótulo, as cores e a precedência vivem em lib/etiqueta-item.ts, porque o
 * cardápio da mesa (QR) mostra as MESMAS etiquetas.
 */

/**
 * Descrição do item com o negrito e as cores que o lojista marcou no cadastro.
 *
 * Nada de `dangerouslySetInnerHTML`: o parser devolve pedaços e cada um vira um
 * `<span>`. O que o lojista digitar continua sendo texto, mesmo que pareça HTML
 * — ver `lib/descricao-rica.ts`.
 */
/**
 * Nome do item com o negrito e a cor que vieram na marcação do cadastro — no
 * cartão e na ficha do produto. Nas outras telas o nome já chega limpo
 * (`nomeLimpo`, lib/nome-item.ts), sem `**` nem `[[cor]]` para o cliente ver.
 */
function NomeItem({ texto }: { texto: string }) {
  const pedacos = useMemo(() => pedacosDoNome(texto), [texto])
  return (
    <>
      {pedacos.map((p, i) =>
        p.negrito || p.cor ? (
          <span key={i} style={{ fontWeight: p.negrito ? 700 : undefined, color: p.cor ?? undefined }}>
            {p.texto}
          </span>
        ) : (
          <span key={i}>{p.texto}</span>
        ),
      )}
    </>
  )
}

/**
 * Cardápio com o nome de cada item limpo. O original (com a marcação) fica em
 * `nomeFormatado` para o cartão e a ficha desenharem a cor. Só exibição: o pedido
 * vai pelo `itemId`, e sabor/tamanho/complemento não mudam (o servidor casa por nome).
 */
function comNomesLimpos(itens: ItemCardapio[]): ItemCardapio[] {
  return itens.map((item) => (nomeLimpo(item.nome) === item.nome ? item : { ...item, nome: nomeLimpo(item.nome), nomeFormatado: item.nome }))
}

/** Histórico do cliente com o nome dos itens limpo (o pedido guarda o nome do cadastro). */
function pedidosComNomesLimpos(pedidos: PedidoCliente[]): PedidoCliente[] {
  return pedidos.map((p) => ({ ...p, itens: p.itens.map((i) => ({ ...i, nome: nomeLimpo(i.nome) })) }))
}

function DescricaoItem({ texto, className = '' }: { texto: string; className?: string }) {
  const pedacos = useMemo(() => pedacosDaDescricao(texto), [texto])
  if (pedacos.length === 0) return null
  return (
    <p className={className}>
      {pedacos.map((p, i) =>
        p.negrito || p.cor ? (
          <span key={i} style={{ fontWeight: p.negrito ? 600 : undefined, color: p.cor ?? undefined }}>
            {p.texto}
          </span>
        ) : (
          <span key={i}>{p.texto}</span>
        ),
      )}
    </p>
  )
}

/**
 * Faixa promocional com as imagens que a loja subiu. Com mais de uma, passa
 * sozinha a cada 5 segundos — tempo de ler um anúncio sem prender quem está
 * rolando o cardápio.
 *
 * Altura de 139px no celular e 169px no desktop: 10% a mais do que a faixa
 * anterior, em px porque a raiz do painel é 87,5% e `h-36` valeria 126px.
 *
 * A troca é por opacidade e não por deslocamento: a faixa fica logo abaixo do
 * trilho de categorias, e um slide lateral ali competiria com o gesto de rolar
 * as categorias no toque.
 */
function CarrosselPromo({ slides, foco, ratio = 3 / 2 }: { slides: Midia[]; foco: string; ratio?: number }) {
  const [atual, setAtual] = useState(0)
  const urls = slides.map((m) => m.url)

  // Vídeo (0213) fica mais tempo no ar que a imagem: dá para ver o loop inteiro (até 15 s) antes de passar.
  const ehVideo = slides[atual]?.tipo === 'video'
  useEffect(() => {
    if (slides.length < 2) return
    const t = setTimeout(() => setAtual((i) => (i + 1) % slides.length), ehVideo ? 12000 : 5000)
    return () => clearTimeout(t)
  }, [slides.length, atual, ehVideo])

  // Lista encolheu (a loja apagou uma imagem) com o índice já lá na frente.
  useEffect(() => {
    if (atual >= slides.length) setAtual(0)
  }, [atual, slides.length])

  return (
    // Formato escolhido em Ajustes (0228): 3:2, 1:1, 4:5 ou 9:16. Em pé, o quadro não passa de 70% da altura da tela.
    <div data-testid="banner-promo" data-canto className="relative mx-auto w-full overflow-hidden rounded-[10px] border border-border" style={{ aspectRatio: String(ratio), maxWidth: `min(500px, calc(70vh * ${ratio}))` }}>
      {/* 26/10/2026: a mídia vai inteira (object-contain) — arte quadrada e vídeo em pé eram cortados
          pelo quadro 3:2. O que sobra do quadro é a própria imagem desfocada (mesma URL, nada a mais
          baixado). Desfoque e escala inline: o design Simples zera classes de escala. */}
      {slides.map((m, i) => {
        const ativo = i === atual
        const fundo = m.tipo === 'video' ? m.capa : m.url
        // A primeira carrega logo (está na dobra); as outras só quando a vez
        // delas chega perto — não vale disputar banda com as fotos dos pratos.
        const carregar = i === 0 ? 'eager' : 'lazy'
        return (
          <div key={m.url} aria-hidden={!ativo} className={`absolute inset-0 transition-opacity duration-700 ${ativo ? 'opacity-100' : 'opacity-0'}`}>
            {fundo && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={fundo} alt="" loading={carregar} decoding="async" className="absolute inset-0 h-full w-full object-cover" style={{ objectPosition: foco, filter: 'blur(20px) brightness(0.85)', transform: 'scale(1.2)' }} />
            )}
            {m.tipo === 'video'
              // Só o slide da vez toca; os outros ficam só com a capa desfocada (nada é baixado à toa).
              ? ativo && <VideoLoop url={m.url} capa={m.capa} alt="" className="absolute inset-0 h-full w-full object-contain" />
              // eslint-disable-next-line @next/next/no-img-element
              : <img src={m.url} alt="" loading={carregar} decoding="async" className="absolute inset-0 h-full w-full object-contain" />}
          </div>
        )
      })}
      {urls.length > 1 && (
        <div className="absolute bottom-2 left-0 right-0 flex justify-center gap-1.5">
          {urls.map((url, i) => (
            <button
              key={url}
              onClick={() => setAtual(i)}
              aria-label={`Ver promoção ${i + 1} de ${urls.length}`}
              className={`h-1.5 rounded-full shadow transition-all ${i === atual ? 'w-4 bg-white' : 'w-1.5 bg-white/60'}`}
            />
          ))}
        </div>
      )}
    </div>
  )
}



/**
 * O que basta para desenhar a foto de um item. `imagemThumbUrl` é opcional
 * porque prêmios de fidelidade, cupons e linhas do carrinho carregam só a URL
 * cheia — nesses casos o fallback resolve.
 */
type FotoDeItem = { nome: string; imagemUrl: string | null; imagemThumbUrl?: string | null; video?: VideoItem | null }

/**
 * Foto que aparece numa listagem. Usa a miniatura de 400 px; quando o item ainda
 * não tem uma (cadastro antigo), cai na full — que é o que sempre foi exibido.
 */
function urlDeListagem(item: FotoDeItem): string | null {
  return item.imagemThumbUrl ?? item.imagemUrl
}

function ProductThumb({ item, size = 96, fallbackIcon: FallbackIcon = HandPlatter }: { item: FotoDeItem; size?: number; fallbackIcon?: typeof UtensilsCrossed }) {
  const src = urlDeListagem(item)
  const { inteira, imgProps } = useFotoInteira(src)
  // Vídeo marcado para o card da home (0213): toca no lugar da foto, com a capa enquanto carrega.
  if (item.video && videoNoCard(item)) {
    return <VideoLoop url={item.video.url} capa={item.video.capa} alt={item.nome} data-canto className="flex-shrink-0 rounded-[8px] object-cover" style={{ width: size, height: size }} />
  }
  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        {...imgProps}
        src={src}
        alt={item.nome}
        // Thumb de listagem: só baixa quando chega perto da viewport. O cardápio
        // inteiro fica no DOM de uma vez, então sem isso o browser buscaria
        // todas as fotos no primeiro paint.
        loading="lazy"
        decoding="async"
        width={size}
        height={size}
        // Canto de 8px: a referência arredonda a foto do item o suficiente para
        // ela não brigar com o texto, sem virar cartão.
        data-canto
        // Embalagem em fundo branco (lata, garrafa) vai inteira; prato continua preenchendo o quadro.
        className={`flex-shrink-0 rounded-[8px] ${inteira ? 'bg-white object-contain p-[6%]' : 'object-cover'}`}
        style={{ width: size, height: size }}
      />
    )
  }
  return (
    <div
      data-canto
      className="flex flex-shrink-0 items-center justify-center overflow-hidden rounded-[8px] bg-[var(--v-placeholder)]"
      style={{ width: size, height: size }}
    >
      <FallbackIcon style={{ width: size * 0.4, height: size * 0.4 }} className="text-[#9CA3AF]" strokeWidth={1.75} />
    </div>
  )
}

/** Foto grande da ficha do item; embalagem em fundo branco vai inteira (useFotoInteira). */
function FotoDaFicha({ src, alt, style }: { src: string; alt: string; style?: React.CSSProperties }) {
  const { inteira, imgProps } = useFotoInteira(src, 0.85)
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      {...imgProps}
      src={src}
      alt={alt}
      loading="eager"
      decoding="async"
      fetchPriority="high"
      className={`h-[min(85vw,510px)] w-full lg:h-[260px] ${inteira ? 'bg-white object-contain py-[6%]' : 'object-cover'}`}
      style={style}
    />
  )
}


/**
 * Foto de produto. `prioritaria` só é usada quando a imagem é o próprio LCP da
 * página (a colagem que substitui o banner da loja quando ela não tem capa);
 * em qualquer listagem o padrão é lazy.
 */
function ProductImage({ item, className = '', prioritaria = false }: { item: FotoDeItem; className?: string; prioritaria?: boolean }) {
  // Prioritária = está substituindo a capa da loja, ocupando a largura toda:
  // aí vale a full. Nos cards de listagem, a miniatura basta.
  const src = prioritaria ? item.imagemUrl : urlDeListagem(item)
  const { inteira, imgProps } = useFotoInteira(prioritaria ? null : src)
  if (!prioritaria && item.video && videoNoCard(item)) {
    return <VideoLoop url={item.video.url} capa={item.video.capa} alt={item.nome} className={`object-cover ${className}`} />
  }
  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        {...imgProps}
        src={src}
        alt={item.nome}
        loading={prioritaria ? 'eager' : 'lazy'}
        decoding="async"
        {...(prioritaria ? { fetchPriority: 'high' as const } : {})}
        className={`${inteira ? 'bg-white object-contain p-[6%]' : 'object-cover'} ${className}`}
      />
    )
  }
  return (
    <div className={`flex items-center justify-center bg-[#F3F4F6] ${className}`}>
      <HandPlatter className="h-1/3 w-1/3 text-[#9CA3AF]" strokeWidth={1.75} />
    </div>
  )
}

/** Selo "Por encomenda" (0250): item feito sob pedido, com data mínima — vai em pedido separado. */
function SeloEncomenda({ item, className = '' }: { item: ItemCardapio; className?: string }) {
  if (!item.encomenda) return null
  return (
    <span className={`inline-flex h-[20px] w-fit items-center whitespace-nowrap rounded-[6px] bg-[#7E22CE] px-[6px] text-[11px] font-semibold leading-[20px] text-white ${className}`} data-testid="selo-encomenda">
      Por encomenda
    </span>
  )
}

function ProductCard({ item, onClick, className = '', compact = false }: { item: ItemCardapio; onClick: () => void; className?: string; compact?: boolean }) {
  // Estoque zerado com "mostrar como esgotado" (0252): fica na vitrine, apagado, e não abre.
  const esgotado = situacaoEstoque(item.estoque) === 'esgotado'
  return (
    <button
      onClick={onClick}
      disabled={esgotado}
      data-esgotado={esgotado || undefined}
      data-item-id={item.id}
      // Sem overflow-hidden no cartão (P8): quem corta é só a foto. Antes o cartão cortava a pílula do
      // desconto que passava da largura do destaque de 120px.
      data-canto
      className={`group flex flex-col rounded-[12px] bg-white text-left transition-all duration-150 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 disabled:active:scale-100 ${className}`}
    >
      {/* 140px de foto com canto de 12px: a medida da referência para o cartão
          de destaque. Sem borda nem sombra — o cartão é a própria foto. */}
      <div data-canto className="relative h-[140px] w-full overflow-hidden rounded-[12px]">
        <ProductImage item={item} className="h-full w-full transition-transform duration-300 group-hover:scale-105" />
        {/* Seção "Destaques" (compact): o selo "Mais Pedidos" só aparece fora dela, na lista/grade (26/10/2026). */}
        {!compact && ehMaisPedidos(item) && <SeloMaisPedidos raio={12} />}
      </div>
      <div className={compact ? 'flex flex-col gap-0.5 pt-2.5' : 'flex flex-1 flex-col pt-[12px]'}>
        {compact ? (
          <div className="mb-[6px] line-clamp-2 min-h-[36px] text-[14px] font-semibold leading-[18px] text-[var(--v-texto)]"><NomeItem texto={item.nomeFormatado ?? item.nome} /></div>
        ) : (
          // Tags de topo na linha do nome, à direita (descem se o nome não deixar espaço).
          <div className="mb-[6px]">
            <NomeComEtiquetas item={item} className="line-clamp-2 text-[14px] font-semibold leading-[20px] text-[var(--v-texto)]">
              <NomeItem texto={item.nomeFormatado ?? item.nome} />
            </NomeComEtiquetas>
          </div>
        )}
        {item.descricao && !compact && (
          <DescricaoItem texto={item.descricao} className="mb-[8px] line-clamp-2 text-[12px] leading-[16px] text-[var(--v-secundario)]" />
        )}
        {!compact && <EtiquetasUtilitarias item={item} className="mb-[6px]" />}
        <SeloEncomenda item={item} className="mb-[6px]" />
        {esgotado && <SeloEsgotado className="mb-[6px]" />}
        <div className={compact ? 'pt-0.5' : ''}>
          {(() => {
            const pv = precoDeVitrine(item)
            return <PriceTag price={pv.aPartirDe ? pv.valor : (item.promocaoPreco ?? item.preco)} originalPrice={!pv.aPartirDe && item.promocaoPreco ? item.preco : null} aPartirDe={pv.aPartirDe} />
          })()}
        </div>
      </div>
    </button>
  )
}

/**
 * Linha do cardápio: texto à esquerda, foto à direita, separador fino embaixo.
 *
 * As medidas seguem a referência da §"Escala tipográfica" (app/globals.css):
 * nome 14/600 em duas linhas, descrição 12/400 com entrelinha 16px em até três
 * linhas, preço 14/600, foto de 120px e 12px de respiro entre texto e foto.
 * Foto de 120px (e não as 76 de antes) é o que dá ao prato o mesmo peso visual
 * que ele tem nos aplicativos de delivery — é a foto que vende.
 *
 * O lado da foto vem de Ajustes › Tamanho da imagem (0152): 90, 100 ou 110. Loja que ainda
 * não escolheu fica como antes: 120, ou 140 com "imagem grande".
 *
 * As medidas vão em px e não nos utilitários em rem: a base do painel é 87,5%,
 * e cada `gap-3`/`py-4`/`leading-4` chegaria 12,5% menor (ver app/globals.css).
 */
function ProductListRow({ item, onClick, tamanhoImagem = 120 }: { item: ItemCardapio; onClick: () => void; tamanhoImagem?: number }) {
  const esgotado = situacaoEstoque(item.estoque) === 'esgotado'
  return (
    <button
      onClick={onClick}
      disabled={esgotado}
      data-esgotado={esgotado || undefined}
      data-item-id={item.id}
      className="flex w-full gap-[12px] border-b border-[var(--v-borda)] bg-white py-[16px] pl-[16px] pr-[8px] text-left transition-colors last:border-none hover:bg-[#FAFAFA] active:bg-[#F3F4F6] disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-white"
    >
      <div className="min-w-0 flex-1">
        {/* Tags de topo na mesma linha do nome, à direita (REF-TAGS). Nome comprido
            empurra as tags para a linha de baixo — nada é cortado e a foto não se mexe. */}
        <NomeComEtiquetas item={item} className="line-clamp-2 text-[14px] font-semibold leading-[16px] text-[var(--v-texto)]">
          <NomeItem texto={item.nomeFormatado ?? item.nome} />
        </NomeComEtiquetas>
        {item.descricao && (
          <DescricaoItem texto={item.descricao} className="mt-[8px] line-clamp-3 text-[12px] leading-[16px] text-[var(--v-secundario)]" />
        )}
        <EtiquetasUtilitarias item={item} className="mt-[8px]" />
        {item.encomenda && <div className="mt-[8px]"><SeloEncomenda item={item} /></div>}
        {esgotado && <div className="mt-[8px]"><SeloEsgotado /></div>}
        <div className="mt-[8px]">
          {(() => {
            const pv = precoDeVitrine(item)
            return <PriceTag price={pv.aPartirDe ? pv.valor : (item.promocaoPreco ?? item.preco)} originalPrice={!pv.aPartirDe && item.promocaoPreco ? item.preco : null} aPartirDe={pv.aPartirDe} />
          })()}
        </div>
      </div>
      <div className="relative flex-shrink-0">
        <ProductThumb item={item} size={tamanhoImagem} />
        {ehMaisPedidos(item) && <SeloMaisPedidos raio={8} />}
      </div>
    </button>
  )
}

function ItemsGrid({ items, layout, onSelect, tamanhoImagem = 120 }: { items: ItemCardapio[]; layout: LayoutCardapio; onSelect: (item: ItemCardapio) => void; tamanhoImagem?: number }) {
  if (layout === 'lista') {
    // Sem cartão em volta: a lista é uma folha branca com linhas separadas por
    // um fio, como na referência. O contorno duplicava a moldura do conteúdo.
    return (
      <div className="bg-white">
        {items.map((item) => (
          <ProductListRow key={item.id} item={item} onClick={() => onSelect(item)} tamanhoImagem={tamanhoImagem} />
        ))}
      </div>
    )
  }
  return (
    <div className="grid grid-cols-2 gap-3 px-4 lg:grid-cols-3 lg:gap-4 lg:px-0 xl:grid-cols-4">
      {items.map((item) => (
        <ProductCard key={item.id} item={item} onClick={() => onSelect(item)} />
      ))}
    </div>
  )
}

/**
 * Grade de cartões de categoria do modo "gaveta". Categoria sem foto ainda
 * aparece — com o nome sobre a cor do tema — porque esconder o cartão
 * esconderia junto todos os produtos daquela categoria, que o cliente
 * deixaria de conseguir comprar sem aviso nenhum.
 */
function CategoriasGaveta({ grupos, onAbrir }: { grupos: GrupoComItens[]; onAbrir: (id: string) => void }) {
  return (
    <div className="space-y-3 px-4 pb-1 pt-4 lg:grid lg:grid-cols-2 lg:gap-4 lg:space-y-0 lg:px-0">
      {grupos.map((g) => (
        <button
          key={g.id}
          onClick={() => onAbrir(g.id)}
          // Proporção FIXA 5:2 (2,5:1), não altura fixa. Com `h-36 sm:h-44` o
          // recorte real variava de 1,5:1 (duas colunas no desktop, ~266 px de
          // largura) a 3,9:1 (uma coluna de 568 px logo antes do `sm`), e o
          // SeletorFoco do painel não tem como desenhar uma moldura honesta pra
          // um alvo que muda de forma. 2,5:1 é o recorte que os celulares reais
          // já tinham (358/144 = 2,49 num iPhone de 390 px), então na tela que
          // mais importa nada muda — e agora a moldura do painel bate exato em
          // qualquer largura. Mexer aqui exige mexer no `ratio` do SeletorFoco
          // em app/admin/cardapio/page.tsx.
          className="relative block aspect-[5/2] w-full overflow-hidden rounded-menuzia border border-border text-left shadow-sm transition-shadow hover:shadow-md active:scale-[0.99]"
        >
          {g.imagemUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={g.imagemUrl}
              // Decorativa: o nome da categoria está escrito logo abaixo, no
              // próprio cartão. Repetir no alt faria o leitor de tela falar
              // "Lanches Lanches".
              alt=""
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover"
              style={{ objectPosition: objectPosition(g.imagemFoco) }}
            />
          ) : (
            <div className="h-full w-full bg-gradient-to-br from-[var(--tema-from)] via-[var(--tema-primaria)] to-[var(--tema-dark)]" />
          )}
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-4 pb-3 pt-10">
            <span className="text-[17px] font-semibold uppercase tracking-wide text-white">{g.nome}</span>
            <span className="ml-2 text-[12px] font-medium text-white/80">{g.itens.length} {g.itens.length === 1 ? 'item' : 'itens'}</span>
          </div>
        </button>
      ))}
    </div>
  )
}

/**
 * Seletor de bairro com busca e lista completa. Digitar filtra os bairros
 * atendidos (sem diferenciar acento/caixa); a setinha à direita abre a lista
 * inteira pra quem prefere só tocar e escolher. Em modo estrito (lista
 * fechada) só um bairro da lista vale como válido.
 */
function BairroAutocomplete({ value, onChange, opcoes, estrito, compacto, semMatchTexto }: {
  value: string
  onChange: (v: string) => void
  opcoes: string[]
  estrito: boolean
  compacto?: boolean
  /** Cabeçalho da lista quando o que foi digitado não casa com nenhum bairro (modo não estrito). */
  semMatchTexto?: string
}) {
  const [aberto, setAberto] = useState(false)
  const [mostrarTodos, setMostrarTodos] = useState(false)
  const alvo = normalizarBairro(value)
  const filtradas = alvo ? opcoes.filter((b) => normalizarBairro(b).includes(alvo)) : opcoes
  const exato = opcoes.some((b) => normalizarBairro(b) === alvo)
  // Sem match pro que foi digitado → mostra a lista inteira (melhor do que "nada").
  const semMatch = alvo !== '' && filtradas.length === 0
  const lista = mostrarTodos || semMatch ? opcoes : filtradas

  function selecionar(b: string) {
    onChange(b)
    setAberto(false)
    setMostrarTodos(false)
  }

  const inputCls = compacto
    ? 'w-full rounded border border-border p-2.5 pr-10 text-sm outline-none focus:border-[var(--tema-primaria)]'
    : 'w-full rounded-md border border-border p-3 pr-11 text-[15px] outline-none focus:border-[var(--tema-primaria)]'

  return (
    <div className="relative">
      <input
        value={value}
        onChange={(e) => { onChange(e.target.value); setAberto(true); setMostrarTodos(false) }}
        onFocus={() => setAberto(true)}
        onBlur={() => { window.setTimeout(() => { setAberto(false); setMostrarTodos(false) }, 150) }}
        placeholder="Digite ou toque na seta"
        autoComplete="off"
        className={inputCls}
      />
      {/* Setinha: abre/fecha a lista completa de bairros atendidos. pointerdown
          com preventDefault pra não roubar o foco do input (evita corrida com o blur). */}
      <button
        type="button"
        aria-label="Ver lista de bairros atendidos"
        onPointerDown={(e) => e.preventDefault()}
        onClick={() => { setMostrarTodos(true); setAberto((a) => !a) }}
        className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center text-text-subtle hover:text-text-main"
      >
        <ChevronDown className={['h-5 w-5 transition-transform', aberto ? 'rotate-180' : ''].join(' ')} strokeWidth={2.2} />
      </button>
      {aberto && lista.length > 0 && (
        <div className="absolute left-0 right-0 top-full z-20 mt-1 max-h-[240px] overflow-y-auto rounded-md border border-border bg-white shadow-lg">
          <div className="sticky top-0 border-b border-border bg-[#F9FAFB] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-text-subtle">
            {/* Fora do modo estrito a loja também entrega por raio: um bairro que
                não está na lista continua válido, e chamar isso de "não
                encontrado" fazia o cliente achar que estava barrado. */}
            {!semMatch
              ? 'Bairros atendidos'
              : estrito
                ? 'Bairro não encontrado — veja os atendidos'
                : (semMatchTexto ?? 'Não está na lista — seguimos pela distância')}
          </div>
          {lista.map((b) => {
            const selecionado = normalizarBairro(b) === alvo
            return (
              <button
                key={b}
                type="button"
                onPointerDown={(e) => { e.preventDefault(); selecionar(b) }}
                onClick={() => selecionar(b)}
                className={['block w-full px-3 py-2.5 text-left text-[14px] hover:bg-[#F3F4F6]', selecionado ? 'bg-[#F0F9FF] font-semibold text-[var(--tema-primaria)]' : ''].join(' ')}
              >
                {b}
              </button>
            )
          })}
        </div>
      )}
      {estrito && value.trim() !== '' && !exato && !aberto && (
        <p className="mt-1.5 text-[12px] font-medium text-danger">
          Não achamos esse bairro.{' '}
          <button type="button" onClick={() => { setMostrarTodos(true); setAberto(true) }} className="underline">
            Toque aqui pra ver os bairros atendidos
          </button>
        </p>
      )}
    </div>
  )
}

// ─── Main component ───────────────────────────────────────────────────────────

/**
 * Corpo da vitrine. Recebe do servidor o restaurante já resolvido — é o que
 * permite pintar o cabeçalho (capa, logo, nome, status) na primeira renderização
 * em vez de esperar a query de `restaurantes` voltar.
 */
/**
 * Nome da forma de pagamento para o cliente. O id "Cartão na entrega" é chave
 * (PAY_MAP, estado) e não muda; numa retirada o texto vira "na retirada" — o
 * cliente que vai buscar no balcão lia "na entrega" e achava que tinha errado.
 */
function rotuloPagamento(id: string, tipo: 'entrega' | 'retirada'): string {
  if (tipo === 'retirada' && id === 'Cartão na entrega') return 'Cartão na retirada'
  return id
}

export default function Vitrine({ slug, restauranteInicial }: { slug: string; restauranteInicial: RestauranteVitrine }) {
  const supabase = useMemo(() => getVitrineSupabase(), [])

  // ── Data ──────────────────────────────────────────────────────────────────
  // O cabeçalho já veio pronto do servidor: nada de estado de carregamento pra ele.
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [restaurante, setRestaurante] = useState<RestauranteVitrine | null>(restauranteInicial)
  const [groups, setGroups] = useState<GrupoComItens[]>([])
  const [bairros, setBairros] = useState<{ bairro: string; taxa: number }[]>([])
  const [temRaio, setTemRaio] = useState(false)
  const [orderBumps, setOrderBumps] = useState<ItemCardapio[]>([])
  const [tamanhosPizza, setTamanhosPizza] = useState<TamanhoPadraoPizza[]>([])
  const [bordasPizza, setBordasPizza] = useState<BordaPizza[]>([])
  const [massasPizza, setMassasPizza] = useState<MassaPizza[]>([])

  // Contador de refresh: incrementado quando a aba volta ao foco, para que
  // alterações feitas no admin (item pausado, destaque removido) apareçam sem
  // o cliente precisar recarregar a página na mão.
  const [refreshTick, setRefreshTick] = useState(0)

  useEffect(() => {
    let cancelled = false
    const isRefresh = refreshTick > 0
    async function load() {
      if (!isRefresh) setLoading(true)
      setError(null)
      try {
        // A loja já veio do servidor, então o cardápio parte junto com tudo o
        // mais em vez de esperar uma query de `restaurantes` que bloqueava as
        // outras sete — era essa fila que mais atrasava o primeiro paint.
        const loja = restauranteInicial
        const [cardapio, taxasBairro, temRaioLoja, bumps, tamanhosPizzaData, bordasData, massasData, lojaAtual] =
          await Promise.all([
            listarCardapioPublico(supabase, loja.id),
            listarBairrosVitrine(supabase, loja.id),
            lojaTemRaioVitrine(supabase, loja.id),
            listarOrderBumpsPublico(supabase, loja.id, loja.orderBumpMax),
            listarTamanhosPadraoPizza(supabase, loja.id),
            listarBordasPizza(supabase, loja.id),
            listarMassasPizza(supabase, loja.id),
            // Revalida a loja em paralelo: o HTML pode ter sido servido de cache
            // e "aberto/fechado" muda com o relógio.
            isRefresh ? buscarRestaurantePorSlug(supabase, slug) : Promise.resolve(null),
          ])
        if (cancelled) return
        if (lojaAtual) setRestaurante(lojaAtual)
        setGroups(cardapio.map((g) => ({ ...g, itens: comNomesLimpos(g.itens.filter(itemVendavelNaVitrine)) })).filter((g) => g.itens.length > 0))
        setBairros(taxasBairro)
        setTemRaio(temRaioLoja)
        setOrderBumps(comNomesLimpos(bumps))
        setTamanhosPizza(tamanhosPizzaData)
        setBordasPizza(bordasData)
        // Sem repetir a "Massa tradicional" que a ficha já oferece (lib/massa-padrao).
        setMassasPizza(massasParaEscolha(massasData))
      } catch {
        // Num refresh silencioso mantemos o cardápio já carregado na tela.
        if (!cancelled && !isRefresh) setError('Não foi possível carregar o cardápio agora. Tente novamente em instantes.')
      } finally {
        if (!cancelled && !isRefresh) setLoading(false)
      }
    }
    if (slug) load()
    return () => { cancelled = true }
  }, [supabase, slug, refreshTick, restauranteInicial])

  // Revalida o cardápio quando a aba volta a ficar visível (no máximo 1x a cada 30s).
  useEffect(() => {
    let ultimo = Date.now()
    function aoVoltar() {
      if (document.visibilityState !== 'visible') return
      const agora = Date.now()
      if (agora - ultimo < 30_000) return
      ultimo = agora
      setRefreshTick((t) => t + 1)
    }
    document.addEventListener('visibilitychange', aoVoltar)
    window.addEventListener('focus', aoVoltar)
    return () => {
      document.removeEventListener('visibilitychange', aoVoltar)
      window.removeEventListener('focus', aoVoltar)
    }
  }, [])

  // Aberto/fechado ao vivo (16/10/2026, "No app mostra que tá fechado"): o HTML pode vir do cache e a página pode ficar
  // aberta no celular desde antes de a loja abrir. Confere ao abrir e, com a página visível, de minuto em minuto enquanto
  // a loja está fechada (5 min aberta). Só lê a loja do banco; a conta é a mesma do robô e do pedido (lojaEstaAberta).
  const abertaRef = useRef(restauranteInicial.lojaAberta)
  abertaRef.current = restaurante?.lojaAberta ?? abertaRef.current
  useEffect(() => {
    let vivo = true
    let ultima: number | null = null
    async function conferir() {
      const visivel = document.visibilityState === 'visible'
      if (!deveReconferirLoja({ aberta: abertaRef.current, visivel, ultimaConferencia: ultima, agora: Date.now() })) return
      ultima = Date.now()
      try {
        const loja = await buscarRestaurantePorSlug(supabase, slug)
        if (vivo && loja) setRestaurante(loja)
      } catch { /* sem rede: tenta na próxima */ }
    }
    void conferir()
    const timer = setInterval(() => void conferir(), 15_000)
    document.addEventListener('visibilitychange', conferir)
    return () => { vivo = false; clearInterval(timer); document.removeEventListener('visibilitychange', conferir) }
  }, [supabase, slug])

  // ── Tracking pixel injection ───────────────────────────────────────────────
  // Só ID válido entra no script (ver idsDeMedicaoSeguros). Depende só dos IDs: antes dependia do
  // objeto da loja, que é recriado a cada volta à aba — e cada volta mandava outro PageView.
  const { pixelId: idPixel, tagId: idTag } = idsDeMedicaoSeguros(restaurante?.facebookPixelId, restaurante?.googleTagId)
  useEffect(() => {
    guardarCliqueDoAnuncio(window.location.href)
  }, [])
  useEffect(() => {
    if (!idPixel && !idTag) return
    const w = window as Window & { __mzMedicao?: Set<string> }
    const feitos = (w.__mzMedicao ??= new Set<string>())
    if (idPixel && !feitos.has(`fb:${idPixel}`)) {
      feitos.add(`fb:${idPixel}`)
      const s = document.createElement('script')
      s.id = 'fb-pixel'
      s.innerHTML = `!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${idPixel}');fbq('track','PageView');`
      document.head.appendChild(s)
    }
    if (idTag && !feitos.has(`g:${idTag}`)) {
      feitos.add(`g:${idTag}`)
      const s = document.createElement('script')
      s.async = true
      if (idTag.startsWith('GTM-')) {
        // Contêiner do Tag Manager: o snippet é o gtm.js (gtag/js com GTM- não carrega o contêiner).
        s.id = 'google-tag-manager'
        s.src = `https://www.googletagmanager.com/gtm.js?id=${idTag}`
        const s0 = document.createElement('script')
        s0.id = 'google-tag-init'
        s0.innerHTML = `window.dataLayer=window.dataLayer||[];window.dataLayer.push({'gtm.start':new Date().getTime(),event:'gtm.js'});function gtag(){dataLayer.push(arguments)}`
        document.head.appendChild(s0)
      } else {
        s.id = 'google-tag'
        s.src = `https://www.googletagmanager.com/gtag/js?id=${idTag}`
        const s2 = document.createElement('script')
        s2.id = 'google-tag-init'
        s2.innerHTML = `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${idTag}');`
        document.head.appendChild(s2)
      }
      document.head.appendChild(s)
    }
    // Sem limpeza: o pixel vive a página inteira (tirar o script não desfaz o fbq já carregado).
  }, [idPixel, idTag])

  // ── Derived ───────────────────────────────────────────────────────────────
  const allItems = useMemo(() => groups.flatMap((g) => g.itens), [groups])
  const promoItems = useMemo(() => allItems.filter((item) => item.promocaoPreco !== null), [allItems])
  // Destaques respeitam só o que a loja marcou explicitamente como "Item em
  // destaque" no admin. Sem fallback: se o dono desmarca o último item, a seção
  // some — antes ela reaparecia com o primeiro item de cada grupo, o que fazia
  // parecer que desmarcar não tinha efeito nenhum.
  const destaques = useMemo(
    () => allItems.filter((item) => ehDestaque(item)).slice(0, 12),
    [allItems],
  )
  /**
   * Loja que trabalha sem capa. A vitrine não inventa uma: antes, quem não
   * cadastrava banner ganhava a foto de um produto qualquer esticada no topo
   * (ou um degradê da cor do tema) — uma faixa que a loja não escolheu, comendo
   * a primeira tela inteira no celular. Sem banner, o cardápio abre direto no
   * cabeçalho, com a logo à esquerda e os dados ao lado.
   */
  const semCapa = !restaurante?.bannerUrl
  const etiquetasLoja = useMemo(() => ({ freteGratisAcima: restaurante?.freteGratisAcima ?? null }), [restaurante?.freteGratisAcima])

  /**
   * O que a faixa promocional mostra: as imagens novas, a imagem única do
   * cadastro antigo (que continua valendo) ou o aviso em texto. A precedência
   * está em `lib/banner-promocional.ts`, testada fora da tela.
   */
  const bannerPromo = useMemo(
    () =>
      bannerPromocional({
        urls: restaurante?.bannerPromoUrls,
        urlLegado: restaurante?.bannerPromocionalUrl,
        texto: restaurante?.bannerPromoTexto,
      }),
    [restaurante?.bannerPromoUrls, restaurante?.bannerPromocionalUrl, restaurante?.bannerPromoTexto],
  )
  const cab = restaurante?.cabecalho ?? CABECALHO_PADRAO
  // Vídeo do banner (0213) entra como um slide na posição escolhida; sozinho, ele mesmo vira o banner.
  const slidesPromo = useMemo(
    () => comVideo(bannerPromo.tipo === 'imagens' ? bannerPromo.urls : [], restaurante?.bannerPromoVideo ?? null),
    [bannerPromo, restaurante?.bannerPromoVideo],
  )

  // ── Navigation ────────────────────────────────────────────────────────────
  const [tab, setTab] = useState<Tab>('home')
  const [activeCategory, setActiveCategory] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [infoOpen, setInfoOpen] = useState(false)
  // Modo gaveta: qual categoria está aberta em tela cheia. null = a grade de cartões.
  const [categoriaAberta, setCategoriaAberta] = useState<string | null>(null)

  useEffect(() => {
    if (!activeCategory && groups.length > 0) setActiveCategory(groups[0].nome)
  }, [groups, activeCategory])

  // Sair da Home (ou entrar na aba de promoções) fecha a categoria aberta:
  // voltar precisa mostrar a grade de categorias, não a última que o cliente
  // abriu. Num efeito em vez de em cada `setTab(...)` da tela — são mais de dez
  // chamadas e esquecer uma deixaria a gaveta presa aberta, inclusive como
  // camada invisível pro botão voltar do celular.
  useEffect(() => {
    if (tab !== 'home' || activeCategory === '__promos__') setCategoriaAberta(null)
  }, [tab, activeCategory])

  // ── Cart ──────────────────────────────────────────────────────────────────
  const [cart, setCart] = useState<CartLine[]>([])
  // A sacola só passa a ser gravada depois de restaurada — senão o `[]` inicial
  // sobrescreveria o carrinho salvo antes de o efeito de leitura rodar.
  const [cartRestaurado, setCartRestaurado] = useState(false)

  /**
   * Sacola guardada no aparelho.
   *
   * Ela vivia só na memória: qualquer recarga (o "puxar pra baixo" do Android,
   * o navegador descartando a aba, o cliente saindo e voltando) apagava o
   * pedido inteiro e a compra morria ali. O prazo de 24h evita ressuscitar uma
   * sacola de dias atrás, com preços e itens que provavelmente mudaram.
   */
  useEffect(() => {
    if (!slug) return
    try {
      const raw = localStorage.getItem(`menuzia_carrinho_${slug}`)
      if (raw) {
        const salvo = JSON.parse(raw) as { em?: number; linhas?: CartLine[] }
        const fresco = typeof salvo.em === 'number' && Date.now() - salvo.em < 24 * 60 * 60 * 1000
        if (fresco && Array.isArray(salvo.linhas) && salvo.linhas.length > 0) setCart(salvo.linhas)
      }
    } catch { /* dado inválido: começa com a sacola vazia */ }
    setCartRestaurado(true)
  }, [slug])

  useEffect(() => {
    if (!slug || !cartRestaurado) return
    try {
      if (cart.length === 0) localStorage.removeItem(`menuzia_carrinho_${slug}`)
      else localStorage.setItem(`menuzia_carrinho_${slug}`, JSON.stringify({ em: Date.now(), linhas: cart }))
    } catch { /* quota/navegação privada */ }
  }, [slug, cart, cartRestaurado])

  const cartCount = cart.reduce((sum, l) => sum + l.qty, 0)
  const subtotal = cart.reduce((sum, l) => sum + l.unit * l.qty, 0)

  // ── Cupom / prêmio de fidelidade (hoisted: fee/total dependem do desconto) ──
  const [fidelidade, setFidelidade] = useState<FidelidadeCliente | null>(null)
  // Bump força re-fetch da fidelidade (ex.: pedido acabou de virar "entregue", ou retry manual).
  const [fidelidadeVersao, setFidelidadeVersao] = useState(0)
  // Fetch falhou sem nenhum dado em mãos ainda — aba Cupons mostra erro + botão de retry.
  const [fidelidadeErro, setFidelidadeErro] = useState(false)
  // Botão Cupons do bottom nav piscando (3x) após ganhar progresso/prêmio.
  const [cuponsPiscando, setCuponsPiscando] = useState(false)
  // Benefício anunciado no modal de boas-vindas (null = nada a anunciar agora).
  const [premioModal, setPremioModal] = useState<PremioBoasVindas | null>(null)
  // Lembrete de prêmio ao abrir a sacola: uma vez por visita, não a cada clique.
  const [premioCarrinhoVisto, setPremioCarrinhoVisto] = useState(false)
  const [premioCarrinhoAberto, setPremioCarrinhoAberto] = useState(false)
  const [cupomCodigoInput, setCupomCodigoInput] = useState('')
  // Último pedido feito neste aparelho: prova para ligar a assinatura de push ao telefone (0127).
  const [ultimoPedidoId, setUltimoPedidoId] = useState<string | null>(null)
  const [cupomValidando, setCupomValidando] = useState(false)
  const [cupomErro, setCupomErro] = useState<string | null>(null)
  // Cupom aprovado pelo POST /cupom/validar (shape da resposta da Task 8).
  const [cupomAplicado, setCupomAplicado] = useState<{
    codigo: string
    tipo: 'desconto_percentual' | 'desconto_valor' | 'entrega_gratis' | 'item_gratis'
    valor: number | null
    descricao: string
    itemNome?: string
  } | null>(null)
  // Prêmio de fidelidade escolhido na aba Cupons (exclusivo com cupomAplicado).
  const [recompensaSelecionada, setRecompensaSelecionada] = useState<RecompensaDisponivel | null>(null)
  // Resgate (2026-10-01): efeito de sucesso e destaque do primeiro disponível na aba Cupons.
  const [sucessoResgate, setSucessoResgate] = useState<string | null>(null)
  const [destacarCupons, setDestacarCupons] = useState(false)
  const [resgatando, setResgatando] = useState<string | null>(null)

  // Benefício ativo (prêmio tem prioridade — os dois nunca coexistem, ver handlers).
  const beneficio = recompensaSelecionada
    ? { tipo: recompensaSelecionada.premioTipo, valor: recompensaSelecionada.premioValor, itemNome: recompensaSelecionada.premioItemNome }
    : cupomAplicado
      ? { tipo: cupomAplicado.tipo, valor: cupomAplicado.valor, itemNome: cupomAplicado.itemNome }
      : null

  // PREVIEW do desconto no client — mesma regra do servidor (calcularDesconto:
  // nunca negativo, nunca maior que o subtotal; entrega_gratis zera o frete;
  // item_gratis não desconta em R$). O servidor recalcula tudo e é a autoridade.
  const { descontoSubtotal: desconto, zeraFrete } = beneficio
    ? calcularDesconto(beneficio.tipo, beneficio.valor, subtotal, 0)
    : { descontoSubtotal: 0, zeraFrete: false }

  // ── Cashback (Etapa 7, 20/10): a API só devolve o saldo com a sessão confirmada. Entra sozinho no pedido
  // (o cliente pode desligar na sacola); abate do subtotal depois de cupom/prêmio, nunca do frete. Prévia —
  // o servidor lê o saldo, reserva e grava o valor de verdade (criarPedido › usarCashback).
  const [usarCashback, setUsarCashback] = useState(true)
  const cashbackSaldo = fidelidade?.cashback?.saldo ?? 0
  const cashbackPreview = usarCashback ? valorCashbackAplicavel(cashbackSaldo, subtotal, desconto) : 0

  // ── Checkout form state (hoisted so fee can access endereco) ───────────────
  // ── Canal do pedido: entrega ou retirada ──────────────────────────────────
  // A vitrine só sabia vender entrega. Loja que não tem entregador (ou que só
  // atende no balcão) ligava a retirada em Ajustes › Entrega e passa a oferecer
  // a escolha aqui. Quando só um canal está ligado, não há escolha a fazer: o
  // checkout usa esse e não mostra o seletor.
  const aceitaEntrega = restaurante?.aceitaEntrega ?? true
  const aceitaRetirada = restaurante?.aceitaRetirada ?? false
  const [tipoPedido, setTipoPedido] = useState<'entrega' | 'retirada'>('entrega')

  // A loja pode desligar a entrega depois que a aba já estava aberta — mantém o
  // tipo escolhido dentro do que ela aceita.
  useEffect(() => {
    if (tipoPedido === 'entrega' && !aceitaEntrega && aceitaRetirada) setTipoPedido('retirada')
    if (tipoPedido === 'retirada' && !aceitaRetirada && aceitaEntrega) setTipoPedido('entrega')
  }, [tipoPedido, aceitaEntrega, aceitaRetirada])

  // A cidade mora DENTRO do endereço. Ela já viveu numa variável separada, e
  // qualquer caminho que preenchesse o endereço sem passar pelo CEP (perfil
  // salvo, endereço do último pedido) deixava a cidade vazia — o geocode do
  // frete recebia "Rua X, 100, Bairro" e o Google resolvia a rua em outro
  // município. Junto do endereço, ela não tem como se perder no caminho.
  const [endereco, setEndereco] = useState<EnderecoCliente>(ENDERECO_VAZIO)
  const [cepBuscando, setCepBuscando] = useState(false)
  // CEP retornou bairro que a loja não atende (lista fechada) — orienta a escolher da lista.
  const [cepSemBairro, setCepSemBairro] = useState(false)
  // Endereço veio salvo (último pedido neste aparelho ou perfil logado): o checkout
  // mostra um resumo com "Trocar endereço" em vez do formulário aberto.
  const [enderecoSalvoOrigem, setEnderecoSalvoOrigem] = useState(false)
  const [mostrarFormEndereco, setMostrarFormEndereco] = useState(false)

  // Frete resolvido pelo servidor: bairro tem prioridade; senão faixa de raio; senão taxa padrão.
  const [freteCalc, setFreteCalc] = useState<{ taxa: number; entregavel: boolean; fonte: 'bairro' | 'raio' | 'padrao'; distanciaKm: number | null; motivo?: string } | null>(null)
  const [freteStatus, setFreteStatus] = useState<'idle' | 'calculando' | 'ok' | 'erro'>('idle')

  // Lista fechada: a loja cadastrou bairros, não usa raio e escolheu bloquear quem
  // está fora da lista. Se ela escolheu cobrar a taxa padrão (Ajustes › Entrega),
  // o bairro volta a ser campo livre e o frete cai na padrão.
  const listaFechada = bairros.length > 0 && !temRaio && (restaurante?.freteForaDaLista ?? 'bloquear') === 'bloquear'

  // Bairro fora da lista sem bloqueio: com raio quem decide é a distância; sem raio,
  // a loja optou por cobrar a taxa padrão — o cliente precisa ler isso, não "distância".
  const bairroSemMatchTexto = temRaio
    ? 'Não está na lista — seguimos pela distância'
    : 'Não está na lista — vale a taxa de entrega padrão'

  // Fallback instantâneo por bairro enquanto o servidor responde (ou se ele falhar).
  const feeFallback = useMemo(() => {
    const alvo = normalizarBairro(endereco.bairro)
    const match = bairros.find((b) => normalizarBairro(b.bairro) === alvo)
    if (match) return match.taxa
    if (listaFechada) return 0 // lista fechada: fora da lista não há frete
    return restaurante?.taxaEntregaPadrao ?? 0
  }, [restaurante, bairros, listaFechada, endereco.bairro])

  const entregavel = freteCalc ? freteCalc.entregavel : true

  const bairroValido =
    !listaFechada || bairros.some((b) => normalizarBairro(b.bairro) === normalizarBairro(endereco.bairro))

  // Entrega grátis quando o subtotal atinge o mínimo configurado pela loja.
  const freteGratisMinimo = restaurante?.freteGratisAcima ?? null
  const freteGratisAtivo = freteGratisMinimo !== null && freteGratisMinimo > 0
  const ganhouFreteGratis = freteGratisAtivo && subtotal >= freteGratisMinimo

  const feeBase = freteCalc ? (freteCalc.entregavel ? freteCalc.taxa : 0) : feeFallback
  // Cupom/prêmio de entrega grátis zera a taxa por cima do gatilho por subtotal.
  // Retirada não tem frete nenhum.
  const fee = tipoPedido === 'retirada' || ganhouFreteGratis || zeraFrete ? 0 : feeBase

  /**
   * O que escrever na linha "Taxa de entrega". Um número só aparece quando ele
   * é verdade: endereço em branco, cálculo em andamento, endereço fora da área
   * e falha de rede têm cada um o seu texto. `null` = mostra o valor em R$.
   */
  const freteRotulo: string | null =
    tipoPedido === 'retirada'
      ? null
      : ganhouFreteGratis || zeraFrete
        ? null
        : freteStatus === 'idle'
          ? 'A calcular'
          : freteStatus === 'calculando'
            ? 'Calculando…'
            : freteStatus === 'erro'
              ? 'Confirmaremos com você'
              : freteCalc && !freteCalc.entregavel
                ? 'Fora da área'
                : null

  // O total só soma a taxa quando ela é um valor confirmado (`freteRotulo` nulo).
  // Somar o palpite enquanto a linha diz "A calcular" deixava a conta sem fechar
  // na tela: subtotal 14 + "a calcular" = total 17.
  const total = Math.max(0, subtotal - desconto - cashbackPreview) + (cart.length && !freteRotulo ? fee : 0)

  // Autopreenche rua/bairro/cidade ao digitar o CEP (ViaCEP).
  // `alvo` escolhe qual endereço recebe o preenchimento: o do checkout (padrão)
  // ou o endereço salvo do modal "Minha conta".
  async function autofillCep(cepRaw: string, alvo: 'checkout' | 'conta' = 'checkout') {
    const cep = cepRaw.replace(/\D/g, '')
    if (cep.length !== 8) return
    setCepBuscando(true)
    try {
      const res = await fetch(`https://viacep.com.br/ws/${cep}/json/`)
      const data = await res.json()
      if (!data.erro) {
        const bairroCep = String(data.bairro || '')
        // Usa a grafia cadastrada pela loja quando o bairro do CEP é atendido.
        const m = bairroCep ? bairros.find((b) => normalizarBairro(b.bairro) === normalizarBairro(bairroCep)) : undefined
        const semMatch = listaFechada && bairroCep !== '' && !m
        const aplicar = (a: EnderecoCliente): EnderecoCliente => ({
          ...a,
          rua: data.logradouro || a.rua,
          // Sem match na lista fechada: limpa pra forçar a escolha na lista.
          bairro: m ? m.bairro : semMatch ? '' : bairroCep || a.bairro,
          cidade: String(data.localidade || '') || a.cidade,
        })
        if (alvo === 'conta') setContaEndereco(aplicar)
        else setEndereco(aplicar)
        setCepSemBairro(semMatch)
      }
    } catch {
      /* mantém o que o cliente já digitou */
    } finally {
      setCepBuscando(false)
    }
  }

  // Recalcula o frete (servidor) quando o endereço muda — com debounce.
  // O status é explícito porque o resumo precisa distinguir "ainda não sei"
  // de "não deu pra calcular" de "R$ 0,00 de verdade". Antes tudo virava um
  // `null` silencioso e o cliente lia "Taxa de entrega R$ 0,00" num endereço
  // que a loja nem atende.
  useEffect(() => {
    if (!slug || tipoPedido !== 'entrega') { setFreteCalc(null); setFreteStatus('idle'); return }
    const cep = endereco.cep.replace(/\D/g, '')
    // Só com rua + número + bairro, 800 ms depois de parar de digitar, e o mesmo endereço não consulta de novo (29/10).
    const alvo = { cep, rua: endereco.rua, numero: endereco.numero, bairro: endereco.bairro, cidade: endereco.cidade }
    if (!enderecoCompletoParaFrete(alvo)) { setFreteCalc(null); setFreteStatus('idle'); return }
    const guardado = cacheFrete.ler(slug, alvo)
    if (guardado) { setFreteCalc(guardado); setFreteStatus('ok'); return }
    let cancel = false
    setFreteStatus('calculando')
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/loja/${slug}/frete`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(alvo),
        })
        if (!res.ok) { if (!cancel) { setFreteCalc(null); setFreteStatus('erro') } return }
        const data = await res.json()
        cacheFrete.guardar(slug, alvo, data)
        if (!cancel) { setFreteCalc(data); setFreteStatus('ok') }
      } catch {
        if (!cancel) { setFreteCalc(null); setFreteStatus('erro') }
      }
    }, ESPERA_FRETE_MS)
    return () => { cancel = true; clearTimeout(t) }
  }, [slug, tipoPedido, endereco.cep, endereco.bairro, endereco.rua, endereco.numero, endereco.cidade])

  // ── Toast ─────────────────────────────────────────────────────────────────
  const [toasts, setToasts] = useState<ToastItem[]>([])
  function showToast(message: string) {
    const id = Date.now().toString()
    setToasts((prev) => [...prev, { id, message }])
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 2600)
  }

  // ── Calculadora de frete (CEP) — usada no checkout ─────────────────────────
  const [freteOpen, setFreteOpen] = useState(false)
  const [freteCep, setFreteCep] = useState('')
  const [freteLoading, setFreteLoading] = useState(false)
  const [freteError, setFreteError] = useState<string | null>(null)
  const [freteResult, setFreteResult] = useState<{ rua: string; bairro: string; cidade: string; taxa: number } | null>(null)

  async function calcularFrete() {
    const cepLimpo = freteCep.replace(/\D/g, '')
    if (cepLimpo.length !== 8) {
      setFreteError('Digite um CEP válido (8 dígitos).')
      return
    }
    setFreteLoading(true)
    setFreteError(null)
    setFreteResult(null)
    try {
      const res = await fetch(`https://viacep.com.br/ws/${cepLimpo}/json/`)
      const data = await res.json()
      if (data.erro) {
        setFreteError('CEP não encontrado.')
        return
      }
      const rua = (data.logradouro as string) || ''
      const bairro = (data.bairro as string) || ''
      const cidade = (data.localidade as string) || ''
      // A taxa vem do servidor (mesma regra do checkout: bairro/raio/padrão e
      // menor valor) — nada de recalcular no cliente com regra própria.
      const freteRes = await fetch(`/api/loja/${slug}/frete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cep: cepLimpo, rua, bairro, cidade }),
      })
      if (!freteRes.ok) {
        setFreteError('Não foi possível calcular o frete agora. Tente novamente.')
        return
      }
      const decisao = (await freteRes.json()) as { entregavel: boolean; taxa: number; motivo?: string }
      if (!decisao.entregavel) {
        setFreteError(decisao.motivo || 'A loja não entrega nesse endereço.')
        return
      }
      setFreteResult({ rua, bairro, cidade, taxa: decisao.taxa })
    } catch {
      setFreteError('Não foi possível consultar o CEP agora. Tente novamente.')
    } finally {
      setFreteLoading(false)
    }
  }

  function usarEnderecoDoFrete() {
    if (!freteResult) return
    setEndereco((prev) => ({
      ...prev,
      rua: freteResult.rua || prev.rua,
      bairro: freteResult.bairro || prev.bairro,
      cep: freteCep.replace(/\D/g, ''),
    }))
    setFreteOpen(false)
    showToast('Endereço preenchido! Confira no checkout.')
  }

  // ── Tema de cores (definido pelo admin em Ajustes → Aparência) ────────────
  const paleta = resolverPaleta(restaurante?.corTema ?? 'azul')

  // ── Conta do cliente (login por código enviado via WhatsApp) ───────────────
  // `verificado: false` = entrou pelo fallback (WhatsApp da loja fora do ar), sem
  // digitar código. Sessão antiga sem o campo conta como confirmada, como era.
  const [clienteSessao, setClienteSessao] = useState<{ telefone: string; token: string; verificado?: boolean } | null>(null)
  const [perfilCliente, setPerfilCliente] = useState<ClientePerfil | null>(null)
  const [contaOpen, setContaOpen] = useState(false)
  const [contaStep, setContaStep] = useState<'telefone' | 'codigo'>('telefone')
  const [contaTelefone, setContaTelefone] = useState('')
  const [contaCodigo, setContaCodigo] = useState('')
  const [contaNome, setContaNome] = useState('')
  const [contaEndereco, setContaEndereco] = useState<EnderecoCliente>(ENDERECO_VAZIO)
  const [contaLoading, setContaLoading] = useState(false)
  const [contaError, setContaError] = useState<string | null>(null)
  const [contaSaved, setContaSaved] = useState(false)
  const [contaEditando, setContaEditando] = useState(false)

  // Restaura sessão salva no navegador. Mesmo quem saiu da conta tem o último
  // telefone guardado: o campo de login já vem preenchido na próxima visita, que
  // é o único dado que o cliente precisa digitar pra voltar.
  useEffect(() => {
    if (!slug) return
    try {
      const raw = localStorage.getItem(`menuzia_cliente_${slug}`)
      if (raw) {
        const sessao = JSON.parse(raw)
        // Sessão do fallback (sem código confirmado) volta também: sem ela o cliente teria que
        // digitar o telefone de novo a cada recarga e a janela de login não o deixava pagar.
        if (sessao?.telefone && (sessao?.token || sessao?.verificado === false)) setClienteSessao({ ...sessao, token: sessao.token ?? '' })
      }
      const ultimo = localStorage.getItem(`menuzia_telefone_${slug}`)
      if (ultimo) setContaTelefone(mascararTelefoneBR(ultimo))
    } catch { /* sessão inválida, ignora */ }
  }, [slug])

  /**
   * Completa a cidade com a da loja quando o endereço não traz uma.
   *
   * A loja é local: quase todo cliente mora na mesma cidade dela, e a cidade é
   * o que o geocode do frete precisa pra não confundir ruas homônimas de
   * municípios vizinhos. Aplicado em TODA origem de endereço (perfil, último
   * pedido do aparelho) — um efeito separado só cobriria a primeira delas.
   */
  const cidadeDaLoja = restaurante?.cidade?.trim() ?? ''
  const comCidadePadrao = useCallback(
    (e: EnderecoCliente): EnderecoCliente => (e.cidade.trim() ? e : { ...e, cidade: cidadeDaLoja }),
    [cidadeDaLoja]
  )

  // Lembra o último endereço confirmado neste aparelho: pré-preenche o checkout
  // mesmo sem conta (o perfil logado, quando carregar, sobrescreve).
  useEffect(() => {
    if (!slug) return
    try {
      const raw = localStorage.getItem(`menuzia_endereco_${slug}`)
      if (!raw) return
      const salvo = JSON.parse(raw)
      if (salvo?.endereco?.rua || salvo?.endereco?.bairro) {
        // `salvo.cidade` é o formato antigo (cidade fora do endereço) — ainda
        // existe no aparelho de quem pediu antes desta versão.
        const cidadeSalva = salvo.endereco?.cidade || salvo.cidade || ''
        setEndereco((a) => (a.rua || a.bairro ? a : comCidadePadrao({ ...ENDERECO_VAZIO, ...salvo.endereco, cidade: cidadeSalva })))
        setEnderecoSalvoOrigem(true)
      }
      if (salvo?.nome || salvo?.telefone) {
        setCliente((c) => ({ nome: c.nome || salvo.nome || '', telefone: c.telefone || mascararTelefoneBR(salvo.telefone || '') }))
      }
    } catch { /* dado inválido, ignora */ }
  }, [slug, comCidadePadrao])

  // Carrega o perfil salvo e pré-preenche o checkout.
  useEffect(() => {
    // Sessão do fallback (sem código confirmado) não tem token nem cadastro: nada a buscar.
    if (!clienteSessao?.token || !slug) return
    let cancelled = false
    fetch(`/api/loja/${slug}/conta?telefone=${encodeURIComponent(clienteSessao.telefone)}&token=${encodeURIComponent(clienteSessao.token)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: ClientePerfil | null) => {
        if (cancelled) return
        if (!data) {
          localStorage.removeItem(`menuzia_cliente_${slug}`)
          setClienteSessao(null)
          return
        }
        setPerfilCliente(data)
        setContaNome(data.nome)
        setContaEndereco(comCidadePadrao(data.endereco))
        setContaEditando(!data.nome && !data.endereco.rua)
        setCliente((c) => ({ nome: data.nome || c.nome, telefone: mascararTelefoneBR(data.telefone) }))
        if (data.endereco.rua || data.endereco.bairro) {
          setEndereco(comCidadePadrao(data.endereco))
          setEnderecoSalvoOrigem(true)
        }
      })
      .catch(() => {})
    return () => { cancelled = true }
  }, [clienteSessao, slug, comCidadePadrao])

  // Chave do snapshot de fidelidade neste aparelho — por loja e por telefone, pra não
  // misturar o progresso de contas diferentes usadas no mesmo device (ou visitante anônimo).
  function snapshotKey() {
    return `menuzia_fidelidade_${slug}_${clienteSessao?.telefone ?? 'anon'}`
  }

  // ── Fidelidade: missões, prêmios prontos e cupons públicos da loja ────────
  // Sem sessão a API devolve só os cupons públicos (comportamento esperado, não erro).
  useEffect(() => {
    if (!slug) return
    let cancelled = false
    const qs = clienteSessao?.token
      ? `?telefone=${encodeURIComponent(clienteSessao.telefone)}&token=${encodeURIComponent(clienteSessao.token)}`
      : ''
    fetch(`/api/loja/${slug}/fidelidade${qs}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: FidelidadeCliente | null) => {
        if (cancelled) return
        if (!data) {
          // Resposta não-ok: só vira erro pra aba Cupons se ainda não há nada em mãos.
          if (!fidelidade) setFidelidadeErro(true)
          return
        }
        setFidelidade(data)
        setFidelidadeErro(false)

        // Benefício ativo aparece num modal na primeira visita: o banner amarelo
        // no meio da lista era rolado direto por boa parte dos clientes.
        const premio = premioDeBoasVindas(data)
        if (premio) {
          const chavePremio = `menuzia_premio_visto_${slug}_${clienteSessao?.telefone ?? 'anon'}`
          try {
            if (localStorage.getItem(chavePremio) !== assinaturaPremios(data)) setPremioModal(premio)
          } catch {
            setPremioModal(premio)
          }
        }

        if (!clienteSessao) return
        // Comemoração (som + piscar do botão Cupons): compara com o snapshot salvo
        // neste aparelho — progresso maior ou prêmio novo desde a última visita.
        const chave = snapshotKey()
        const atual = {
          recompensas: data.recompensas.map((r) => r.id),
          progresso: Object.fromEntries(data.campanhas.map((c) => [c.campanha.id, c.progresso])) as Record<
            string,
            { progressoValor: number; progressoQtd: number; ciclosCompletados: number }
          >,
        }
        try {
          const raw = localStorage.getItem(chave)
          if (raw) {
            const snap = JSON.parse(raw) as typeof atual
            const recompensaNova = atual.recompensas.some((id) => !(snap.recompensas ?? []).includes(id))
            const progressoMaior = Object.entries(atual.progresso).some(([id, p]) => {
              const s = snap.progresso?.[id]
              if (!s) return false
              return p.progressoValor > s.progressoValor || p.progressoQtd > s.progressoQtd || p.ciclosCompletados > s.ciclosCompletados
            })
            if (recompensaNova || progressoMaior) {
              tocarSomSucesso()
              setCuponsPiscando(true)
              window.setTimeout(() => setCuponsPiscando(false), 2200) // 3 iterações de 0.7s
            }
          }
        } catch { /* snapshot corrompido — só regrava abaixo */ }
        try { localStorage.setItem(chave, JSON.stringify(atual)) } catch { /* quota/navegação privada */ }
      })
      .catch(() => {
        // Falha de rede: acessório, a vitrine segue sem — mas sinaliza erro se ainda não há dados.
        if (!cancelled && !fidelidade) setFidelidadeErro(true)
      })
    return () => { cancelled = true }
    // fidelidade/snapshotKey são lidos só pra checagem pontual — incluí-los reprovocaria o fetch a cada resposta.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, clienteSessao, fidelidadeVersao])

  // Lembrete de prêmio ao abrir a sacola: uma vez por visita, e só quando há
  // prêmio resgatável hoje sem nenhum benefício já aplicado no pedido.
  useEffect(() => {
    const deveAbrir = deveLembrarPremioNaSacola({
      aba: tab,
      itensNaSacola: cart.length,
      jaMostrado: premioCarrinhoVisto,
      temBeneficioAplicado: Boolean(recompensaSelecionada || cupomAplicado),
      fidelidade,
    })
    if (!deveAbrir) return
    setPremioCarrinhoAberto(true)
    setPremioCarrinhoVisto(true)
  }, [tab, cart.length, premioCarrinhoVisto, recompensaSelecionada, cupomAplicado, fidelidade])

  /**
   * "Pedir de novo" abre a conferência antes de mexer na sacola. O clique ia
   * direto para o carrinho, e o cliente só descobria lá que o preço mudou ou
   * que faltou um item — agora ele vê o que vai levar, com foto, e confirma.
   */
  function abrirRepeticao(pedido: PedidoCliente) {
    const resultado = montarRepeticaoPedido(pedido, allItems)
    if (resultado.linhas.length === 0) {
      showToast('Os itens desse pedido não estão mais disponíveis.')
      return
    }
    setPedidoDetalhe(null)
    setRepetirModal({ pedido, resultado })
  }

  /**
   * Confirmada a conferência, monta a sacola com o pedido antigo pelo preço de
   * agora. Nunca substitui o que o cliente já escolheu — acrescenta, senão o
   * clique poderia apagar a sacola.
   */
  function confirmarRepeticao() {
    if (!repetirModal) return
    const { resultado } = repetirModal
    setCart((prev) => [...prev, ...resultado.linhas])
    setRepetirModal(null)
    setTab('cart')
    const aviso = avisoRepeticao(resultado)
    showToast(aviso ? `Sacola montada — ${aviso}` : 'Pedido montado na sacola!')
  }

  /** Fecha o modal de prêmio e marca este conjunto como visto neste aparelho. */
  function fecharPremioModal() {
    setPremioModal(null)
    try {
      localStorage.setItem(`menuzia_premio_visto_${slug}_${clienteSessao?.telefone ?? 'anon'}`, assinaturaPremios(fidelidade))
    } catch { /* navegação privada: o modal volta na próxima visita, e tudo bem */ }
  }

  /** Valida o código digitado no servidor, com o subtotal atual do carrinho. */
  async function validarCupomCheckout(codigoBruto?: string) {
    const codigo = (codigoBruto ?? cupomCodigoInput).trim().toUpperCase().replace(/\s+/g, '')
    if (!codigo) { setCupomErro('Digite o código do cupom.'); return }
    setCupomValidando(true)
    setCupomErro(null)
    try {
      const res = await fetch(`/api/loja/${slug}/cupom/validar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ codigo, telefone: clienteSessao?.telefone, token: clienteSessao?.token, subtotal }),
      })
      const data = await res.json()
      if (data.ok && data.cupom) {
        setCupomAplicado(data.cupom)
        setRecompensaSelecionada(null) // exclusivos: cupom OU prêmio, nunca os dois
        setCupomCodigoInput(data.cupom.codigo)
      } else {
        setCupomAplicado(null)
        setCupomErro(data.motivo ?? data.error ?? 'Não foi possível validar o cupom.')
      }
    } catch {
      setCupomErro('Não foi possível validar o cupom agora. Tente novamente.')
    } finally {
      setCupomValidando(false)
    }
  }

  function removerBeneficio() {
    setCupomAplicado(null)
    setRecompensaSelecionada(null)
    setCupomCodigoInput('')
    setCupomErro(null)
  }

  /** Aba Cupons → "USAR NO PEDIDO": guarda o prêmio e leva pro carrinho. */
  function usarRecompensa(r: RecompensaDisponivel) {
    if (!r.podeResgatarHoje) return
    // Resgatar NÃO consome: o prêmio fica na sacola e só é usado quando o pedido é criado
    // (o servidor reserva e devolve se o pedido falhar). Tirar da sacola o devolve aqui.
    setRecompensaSelecionada(r)
    setCupomAplicado(null)
    setCupomCodigoInput('')
    setCupomErro(null)
    setSucessoResgate('Prêmio na sacola!')
  }

  /** Aba Cupons → "APLICAR": preenche o código pro checkout e leva pro carrinho. */
  async function aplicarCupomDaAba(codigo: string) {
    // Valida no servidor com a sacola de agora: se não puder (mínimo, validade, já usado),
    // mostra o motivo em vez do efeito de sucesso. Não consome — só no pedido criado.
    setResgatando(codigo)
    try {
      const res = await fetch(`/api/loja/${slug}/cupom/validar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ codigo, telefone: clienteSessao?.telefone, token: clienteSessao?.token, subtotal }),
      })
      const data = await res.json()
      if (data.ok && data.cupom) {
        setRecompensaSelecionada(null)
        setCupomAplicado(data.cupom)
        setCupomCodigoInput(data.cupom.codigo)
        setCupomErro(null)
        // No resumo do pedido (checkout aberto) o efeito que leva à sacola atrapalharia: só o aviso.
        if (checkoutOpen) showToast(`Cupom ${data.cupom.codigo} aplicado!`)
        else setSucessoResgate('Cupom aplicado!')
      } else if (data.motivo === MOTIVO_LOGIN_CUPOM) {
        // Cupom exclusivo (primeiro pedido / volta): entrar pelo telefone e depois aplicar de novo.
        setCupomCodigoInput(codigo)
        showToast('Entre com seu telefone para usar este cupom.')
        setContaOpen(true)
      } else {
        showToast(data.motivo ?? data.error ?? 'Este cupom não pode ser usado agora.')
      }
    } catch {
      showToast('Não foi possível resgatar agora. Tente novamente.')
    } finally {
      setResgatando(null)
    }
  }

  // Passo do checkout a abrir depois de entrar pelo telefone (0 = resumo no desktop, 1 = pagamento no celular).
  const checkoutAposLogin = useRef<CheckoutStep | null>(null)

  async function enviarCodigoConta() {
    setContaLoading(true)
    setContaError(null)
    try {
      const res = await fetch(`/api/loja/${slug}/conta/codigo`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ telefone: contaTelefone }),
      })
      const data = await res.json()
      // Código pedido agora há pouco: o anterior ainda vale — vai para onde se digita.
      if (res.status === 429 && data.aguarde) {
        setContaStep('codigo')
        setContaError(data.error)
        return
      }
      if (!res.ok) throw new Error(data.error ?? 'Não foi possível enviar o código.')

      // Fallback: WhatsApp da loja offline — o servidor já logou o cliente sem
      // confirmar o código. Entra direto, sem o passo de digitar o código.
      if (data.fallback) {
        // Sem o código confirmado não há cadastro: sessão sem token, nada pré-preenchido
        // com dados de quem já tem conta com esse telefone.
        localStorage.setItem(`menuzia_cliente_${slug}`, JSON.stringify({ telefone: data.telefone, token: '', verificado: false }))
        localStorage.setItem(`menuzia_telefone_${slug}`, data.telefone)
        setClienteSessao({ telefone: data.telefone, token: '', verificado: false })
        setPerfilCliente(null)
        setContaEditando(true)
        // Não há perfil para mostrar: fecha a janela e deixa seguir para o pagamento. Antes a
        // janela continuava em "Informe seu telefone" e o cliente não conseguia fechar o pedido.
        setContaOpen(false)
        setCliente((c) => ({ ...c, telefone: mascararTelefoneBR(data.telefone) }))
        // Veio do "Continuar para pagamento": segue direto para o checkout.
        const passo = checkoutAposLogin.current
        checkoutAposLogin.current = null
        if (passo !== null) { setCheckoutOpen(true); setCheckoutMinStep(passo); setCheckoutStep(passo); setCheckoutError(null) }
        showToast('Não deu pra confirmar pelo WhatsApp agora — você já pode finalizar o pedido.')
        return
      }

      setContaStep('codigo')
    } catch (err) {
      setContaError(err instanceof Error ? err.message : 'Não foi possível enviar o código.')
    } finally {
      setContaLoading(false)
    }
  }

  async function confirmarCodigoConta() {
    setContaLoading(true)
    setContaError(null)
    try {
      const res = await fetch(`/api/loja/${slug}/conta/verificar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ telefone: contaTelefone, codigo: contaCodigo }),
      })
      const data: ClientePerfil & { error?: string } = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'Código inválido.')
      localStorage.setItem(`menuzia_cliente_${slug}`, JSON.stringify({ telefone: data.telefone, token: data.token, verificado: true }))
      localStorage.setItem(`menuzia_telefone_${slug}`, data.telefone)
      setClienteSessao({ telefone: data.telefone, token: data.token, verificado: true })
      setPerfilCliente(data)
      setContaNome(data.nome)
      setContaEndereco(data.endereco)
      setContaEditando(!data.nome && !data.endereco.rua)
      setContaCodigo('')
      // O checkout não mostra mais "Seus dados": o nome do perfil já vai para o pedido.
      setCliente((c) => ({ nome: data.nome || c.nome, telefone: mascararTelefoneBR(data.telefone) }))
    } catch (err) {
      setContaError(err instanceof Error ? err.message : 'Código inválido.')
    } finally {
      setContaLoading(false)
    }
  }

  async function salvarPerfilConta() {
    if (!clienteSessao) return
    if (!clienteSessao.token) {
      setContaError('Para salvar seu cadastro, confirme o telefone pelo código do WhatsApp. Seu pedido segue normalmente.')
      return
    }
    setContaLoading(true)
    setContaError(null)
    setContaSaved(false)
    try {
      const res = await fetch(`/api/loja/${slug}/conta`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ telefone: clienteSessao.telefone, token: clienteSessao.token, nome: contaNome, endereco: contaEndereco }),
      })
      const data: ClientePerfil & { error?: string } = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'Não foi possível salvar.')
      setPerfilCliente(data)
      setCliente((c) => ({ nome: data.nome, telefone: data.telefone ? mascararTelefoneBR(data.telefone) : c.telefone }))
      setEndereco(comCidadePadrao(data.endereco))
      setContaSaved(true)
      setContaEditando(false)
    } catch (err) {
      setContaError(err instanceof Error ? err.message : 'Não foi possível salvar.')
    } finally {
      setContaLoading(false)
    }
  }

  function cancelarEdicaoConta() {
    if (!perfilCliente) return
    setContaNome(perfilCliente.nome)
    setContaEndereco(perfilCliente.endereco)
    setContaError(null)
    setContaEditando(false)
  }

  function sairConta() {
    if (!slug) return
    removerBeneficio() // prêmio/cupom é da conta que está saindo — não pode ficar selecionado
    localStorage.removeItem(`menuzia_cliente_${slug}`)
    setClienteSessao(null)
    setPerfilCliente(null)
    setContaStep('telefone')
    setContaTelefone('')
    setContaCodigo('')
    setContaNome('')
    setContaEndereco(ENDERECO_VAZIO)
    setContaEditando(false)
    setContaSaved(false)
  }

  // ── Product sheet ─────────────────────────────────────────────────────────
  const [productSheet, setProductSheet] = useState<ItemCardapio | null>(null)
  // Contexto do modo gaveta para a ficha aberta. `null` = ficha aberta pelos
  // caminhos de sempre (lista, categorias, promoções, busca, editar linha do
  // carrinho), que continuam exatamente como eram.
  const [sheetGaveta, setSheetGaveta] = useState<ContextoGaveta | null>(null)
  /** Visual da gaveta na ficha: linhas maiores, cabeçalhos grudados, preço por tamanho. */
  const fichaGaveta = sheetGaveta !== null
  /**
   * Linha de opção da ficha (tamanho, sabor, borda, massa, complemento).
   * No modo gaveta ela cresce de 2.5 pra 3.5 de padding vertical: a ficha ali
   * é a tela inteira da compra, e o alvo de toque passa a ter altura de dedo.
   */
  const linhaOpcao = [
    'relative -mx-2 flex w-[calc(100%+1rem)] items-center gap-3 overflow-hidden rounded border-b border-border px-2 text-left last:border-none',
    fichaGaveta ? 'py-3.5' : 'py-2.5',
  ].join(' ')
  // Quando preenchido, o sheet está editando uma linha existente do carrinho.
  const [editingLineKey, setEditingLineKey] = useState<string | null>(null)
  const [qty, setQty] = useState(1)
  // grupoId → (complementoId → quantidade). Grupos sem "permite quantidade" usam sempre 1.
  const [groupSelections, setGroupSelections] = useState<Map<string, Map<string, number>>>(new Map())
  const [selectedAddons, setSelectedAddons] = useState<Set<string>>(new Set())
  const [obs, setObs] = useState('')
  const [selectedTamanhoId, setSelectedTamanhoId] = useState<string | null>(null)
  const [selectedTamanhoPizzaId, setSelectedTamanhoPizzaId] = useState<string | null>(null)
  // Ordem importa: é a ordem em que o sabor aparece no nome ("Calabresa / Frango").
  const [selectedSaborIds, setSelectedSaborIds] = useState<string[]>([])
  const [selectedBordaId, setSelectedBordaId] = useState<string | null>(null)
  const [selectedMassaId, setSelectedMassaId] = useState<string | null>(null)

  // ── Derivados da pizza ────────────────────────────────────────────────────
  // Declarados antes dos handlers de propósito: openProduct/editCartLine e o
  // efeito de poda abaixo dependem deles.

  /**
   * Tamanhos que o item realmente vende — os que têm preço em algum sabor dele.
   * Brotinho e Promocional só têm preço em um tamanho; sem esse filtro a ficha
   * ofereceria os outros por R$ 0,00 e o servidor recusaria no checkout.
   * Recebe o item por parâmetro porque os handlers precisam calcular para o item
   * que estão abrindo, antes de `productSheet` ter sido atualizado.
   */
  const tamanhosComPreco = useCallback(
    (item: ItemCardapio) => {
      if (item.tipoItem !== 'pizza') return tamanhosPizza
      // Regra única (lib/pizza-tamanhos): preço em algum sabor e não desligado nesta pizza.
      return tamanhosVendidosDaPizza(tamanhosPizza, item.sabores, item.pizzaTamanhosOcultos)
    },
    [tamanhosPizza],
  )

  const tamanhosDoItem = useMemo(
    () => (productSheet ? tamanhosComPreco(productSheet) : tamanhosPizza),
    [productSheet, tamanhosComPreco, tamanhosPizza],
  )
  const tamanhoPizzaAtual = tamanhosDoItem.find((t) => t.id === selectedTamanhoPizzaId) ?? null
  const maxSaboresAtual = tamanhoPizzaAtual?.maxSabores ?? 1

  // Sabores vendáveis no tamanho e o preço de cada um: regra única (lib/pizza-sabores), a mesma
  // do PDV, do garçom e do servidor. Pizza sem preço por sabor usa o preço do item; pizza sem
  // sabores não exige sabor (antes a ficha travava em "Nenhum sabor disponível neste tamanho").
  const vendaveisPizza = useMemo(() => {
    if (!productSheet || productSheet.tipoItem !== 'pizza') return []
    return saboresDoTamanho(productSheet.sabores, selectedTamanhoPizzaId, productSheet.preco)
  }, [productSheet, selectedTamanhoPizzaId])
  const saboresDisponiveis = useMemo(() => vendaveisPizza.map((v) => v.sabor), [vendaveisPizza])
  const precoDoSabor = (id: string) => vendaveisPizza.find((v) => v.sabor.id === id)?.preco ?? 0
  const pizzaSemSaborNoTamanho = !!productSheet && productSheet.tipoItem === 'pizza' && !!selectedTamanhoPizzaId && saboresDisponiveis.length === 0

  /**
   * Menor preço de sabor disponível em cada tamanho — o "a partir de" que a
   * ficha do modo gaveta mostra ao lado de cada tamanho. Sem ele o cliente
   * escolhe o tamanho no escuro e só descobre a faixa de preço no passo
   * seguinte. Tamanho sem nenhum sabor com preço fica de fora do mapa e a
   * linha simplesmente não mostra valor.
   */
  const precoMinimoPorTamanho = useMemo(() => {
    const mapa = new Map<string, number>()
    if (!productSheet || productSheet.tipoItem !== 'pizza') return mapa
    for (const t of tamanhosDoItem) {
      const precos = saboresDoTamanho(productSheet.sabores, t.id, productSheet.preco).map((v) => v.preco).filter((p) => p > 0)
      if (precos.length > 0) mapa.set(t.id, Math.min(...precos))
    }
    return mapa
  }, [productSheet, tamanhosDoItem])

  // Preço, nome e validação saem daqui — nunca do estado cru. Assim, mesmo no
  // frame entre trocar de tamanho e o efeito de poda rodar, a ficha não consegue
  // montar uma combinação que o servidor recusaria.
  const selectedSabores = selectedSaborIds
    .map((id) => saboresDisponiveis.find((s) => s.id === id))
    .filter((s): s is PizzaSabor => !!s)
    .slice(0, maxSaboresAtual)

  // Trocar Grande (3 sabores) por Pequena (1 sabor) tem que descartar o excesso,
  // e sabor sem preço no tamanho novo também sai.
  //
  // Tamanho de um sabor só (o caso de toda loja de pizza que ainda não usa meio
  // a meio) já abre com o primeiro sabor marcado: sem isso a ficha abriria
  // dizendo "Adicionar R$ 0,00" com o botão desligado.
  useEffect(() => {
    setSelectedSaborIds((prev) => {
      const podados = prev.filter((id) => saboresDisponiveis.some((s) => s.id === id)).slice(0, maxSaboresAtual)
      if (maxSaboresAtual === 1 && podados.length === 0 && saboresDisponiveis.length > 0) {
        // O sabor do próprio produto ("Pizza Calabresa" → Calabresa) vem primeiro; senão o primeiro da lista.
        const proprio = productSheet ? saborDoProprioItem(productSheet.nome, saboresDisponiveis.map((s) => s.nome)) : null
        return [(saboresDisponiveis.find((s) => s.nome === proprio) ?? saboresDisponiveis[0]).id]
      }
      return podados.length === prev.length ? prev : podados
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saboresDisponiveis, maxSaboresAtual])

  /**
   * `contexto` só é passado quando a ficha nasce do modo gaveta. Ele carrega
   * duas coisas: que esta ficha deve usar o visual da gaveta (congelado na
   * abertura, pra que digitar na busca no meio da escolha não troque o layout
   * debaixo do dedo do cliente) e, na abertura direta de categoria de um item
   * só, a capa da categoria que vira a foto do topo.
   */
  function openProduct(item: ItemCardapio, contexto?: ContextoGaveta) {
    if (situacaoEstoque(item.estoque) === 'esgotado') return
    setSheetGaveta(contexto ?? null)
    setProductSheet(item)
    setEditingLineKey(null)
    setQty(1)
    setGroupSelections(new Map())
    setSelectedAddons(new Set())
    setObs('')
    setSelectedTamanhoId(item.tamanhos[0]?.id ?? null)
    setSelectedTamanhoPizzaId(tamanhosComPreco(item)[0]?.id ?? null)
    setSelectedSaborIds([])
    setSelectedBordaId(null)
    setSelectedMassaId(null)
  }

  // Links que chegam pela notificação push (0127): ?push=<envio> registra o clique; ?item= abre o
  // produto, ?aba=pedidos|promocoes troca a aba, ?cupom= já deixa o código no campo. Os parâmetros
  // saem da barra de endereço depois (replaceState, sem mexer no histórico).
  const linksTratados = useRef(false)
  useEffect(() => {
    if (linksTratados.current || loading || !allItems.length) return
    linksTratados.current = true
    registrarCliqueDaUrl(slug)
    const url = new URL(window.location.href)
    const item = url.searchParams.get('item')
    const aba = url.searchParams.get('aba')
    const cupom = url.searchParams.get('cupom')
    const alvo = item ? allItems.find((i) => i.id === item) : undefined
    if (alvo) openProduct(alvo)
    else if (aba === 'pedidos') setTab('pedidos')
    else if (aba === 'promocoes' && promoItems.length) setActiveCategory('__promos__')
    if (cupom) setCupomCodigoInput(cupom.trim().toUpperCase().slice(0, 40))
    let mudou = false
    for (const k of ['push', 'item', 'aba', 'cupom']) if (url.searchParams.has(k)) { url.searchParams.delete(k); mudou = true }
    if (mudou) window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, allItems, promoItems.length, slug])

  function closeProductSheet() {
    setProductSheet(null)
    setEditingLineKey(null)
    setSheetGaveta(null)
  }

  /** Reabre o sheet do produto pré-preenchido com as escolhas de uma linha do carrinho. */
  function editCartLine(line: CartLine) {
    const item = allItems.find((i) => i.id === line.itemId)
    if (!item) { showToast('Esse item não está mais disponível para edição.'); return }
    // Editar uma linha da sacola vem da sacola, não da gaveta: a ficha volta
    // ao visual padrão e à foto do próprio item.
    setSheetGaveta(null)
    setProductSheet(item)
    setEditingLineKey(line.key)
    setQty(line.qty)
    setObs(line.obs)

    // Complementos: casa por nome consumindo cada ocorrência uma única vez,
    // pra não duplicar quando o mesmo nome existe em um grupo E como avulso.
    const restantes = new Map<string, number>()
    for (const a of line.addons) restantes.set(a.nome, (restantes.get(a.nome) ?? 0) + 1)
    const consumir = (nome: string) => {
      const n = restantes.get(nome) ?? 0
      if (n <= 0) return false
      restantes.set(nome, n - 1)
      return true
    }
    const sel = new Map<string, Map<string, number>>()
    for (const g of item.grupos) {
      const qtds = new Map<string, number>()
      for (const c of g.complementos) {
        let n = 0
        while (consumir(c.nome)) n++
        if (n > 0) qtds.set(c.id, n)
      }
      if (qtds.size > 0) sel.set(g.id, qtds)
    }
    setGroupSelections(sel)

    const avulsos = new Set<string>()
    for (const c of item.complementos) if (consumir(c.nome)) avulsos.add(c.nome)
    setSelectedAddons(avulsos)

    setSelectedTamanhoId(item.tamanhos.find((t) => t.nome === line.tamanhoNome)?.id ?? item.tamanhos[0]?.id ?? null)
    const tamanhosDaLinha = tamanhosComPreco(item)
    const tamanhoRestauradoId = tamanhosDaLinha.find((t) => t.nome === line.tamanhoNome)?.id ?? tamanhosDaLinha[0]?.id ?? null
    if (item.tipoItem === 'pizza') {
      setSelectedTamanhoPizzaId(tamanhoRestauradoId)
      // Remonta a seleção na mesma ordem em que os sabores foram gravados no nome.
      setSelectedSaborIds(
        separarSabores(line.saborNome)
          .map((n) => item.sabores.find((s) => s.nome === n)?.id)
          .filter((id): id is string => !!id),
      )
    } else {
      setSelectedTamanhoPizzaId(tamanhosDaLinha[0]?.id ?? null)
      setSelectedSaborIds([])
    }
    setSelectedBordaId(bordasPizza.find((b) => b.nome === line.bordaNome)?.id ?? null)
    setSelectedMassaId(massasPizza.find((m) => m.nome === line.massaNome)?.id ?? null)

    // Se o cardápio mudou desde que o item foi adicionado (tamanho renomeado,
    // sabor esgotado…), avisa em vez de trocar a escolha em silêncio.
    const tamanhoSumiu = item.tipoItem !== 'pizza' && !!line.tamanhoNome && item.tamanhos.length > 0 && !item.tamanhos.some((t) => t.nome === line.tamanhoNome)
    const nomesAntigos = separarSabores(line.saborNome)
    // Sabor que perdeu o PREÇO no tamanho restaurado também some da lista
    // (`saboresDisponiveis` filtra por preço > 0) — então ele conta como
    // sumido, senão a escolha cairia em silêncio.
    const saborSumiu =
      item.tipoItem === 'pizza' &&
      nomesAntigos.length > 0 &&
      !nomesAntigos.every((n) => saboresDoTamanho(item.sabores, tamanhoRestauradoId, item.preco).some((v) => v.sabor.nome === n))
    if (tamanhoSumiu || saborSumiu) showToast('O cardápio mudou — confira as opções antes de salvar.')
  }

  /** Soma das quantidades escolhidas num grupo. */
  const totalGrupo = (sel: Map<string, number> | undefined) => [...(sel?.values() ?? [])].reduce((s, n) => s + n, 0)

  function selectRadio(grupoId: string, compId: string) {
    setGroupSelections((prev) => { const next = new Map(prev); next.set(grupoId, new Map([[compId, 1]])); return next })
  }

  function toggleCheckbox(grupoId: string, compId: string, maxEscolhas: number) {
    setGroupSelections((prev) => {
      const next = new Map(prev)
      const cur = new Map(next.get(grupoId) ?? [])
      if (cur.has(compId)) cur.delete(compId)
      else if (maxEscolhas === 0 || totalGrupo(cur) < maxEscolhas) cur.set(compId, 1)
      next.set(grupoId, cur)
      return next
    })
  }

  /** Stepper − / + de um complemento (grupos com "permite quantidade"). */
  function changeCompQty(grupoId: string, compId: string, delta: number, maxEscolhas: number) {
    setGroupSelections((prev) => {
      const next = new Map(prev)
      const cur = new Map(next.get(grupoId) ?? [])
      const atual = cur.get(compId) ?? 0
      if (delta > 0 && maxEscolhas !== 0 && totalGrupo(cur) >= maxEscolhas) return prev
      const novo = atual + delta
      if (novo <= 0) cur.delete(compId)
      else cur.set(compId, novo)
      next.set(grupoId, cur)
      return next
    })
  }

  function toggleAddon(nome: string) {
    setSelectedAddons((prev) => { const next = new Set(prev); if (next.has(nome)) next.delete(nome); else next.add(nome); return next })
  }

  const gruposValidos = useMemo(() => {
    if (!productSheet) return true
    if (productSheet.tamanhos.length > 0 && !selectedTamanhoId) return false
    if (productSheet.tipoItem === 'pizza' && (!tamanhoPizzaAtual || (selectedSabores.length === 0 && !pizzaSemSaborNoTamanho))) return false
    return productSheet.grupos.every((g) => {
      if (!g.obrigatorio) return true
      return totalGrupo(groupSelections.get(g.id)) >= g.minEscolhas
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productSheet, groupSelections, selectedTamanhoId, selectedTamanhoPizzaId, selectedSabores.length, tamanhoPizzaAtual, pizzaSemSaborNoTamanho])

  const addonsTotal = useMemo(() => {
    if (!productSheet) return 0
    let sum = 0
    for (const grupo of productSheet.grupos) {
      const sel = groupSelections.get(grupo.id) ?? new Map<string, number>()
      for (const [compId, qtd] of sel) {
        const comp = grupo.complementos.find((c) => c.id === compId)
        if (comp) sum += comp.preco * qtd
      }
    }
    for (const comp of productSheet.complementos) {
      if (selectedAddons.has(comp.nome)) sum += comp.preco
    }
    return sum
  }, [productSheet, groupSelections, selectedAddons])

  const selectedTamanho = productSheet?.tamanhos.find((t) => t.id === selectedTamanhoId) ?? null
  const selectedBorda = bordasPizza.find((b) => b.id === selectedBordaId) ?? null
  const selectedMassa = massasPizza.find((m) => m.id === selectedMassaId) ?? null
  // Meio a meio: a regra da loja (média ou maior) decide o preço dos sabores
  // escolhidos. A mesma função roda no servidor ao gravar o pedido.
  const precoSaborTamanho = pizzaSemSaborNoTamanho
    ? (productSheet?.preco ?? 0)
    : precoPizzaSabores(selectedSabores.map((s) => precoDoSabor(s.id)), restaurante?.pizzaCalculoPreco ?? 'media')

  const basePrice = productSheet
    ? productSheet.tipoItem === 'pizza'
      ? precoSaborTamanho + (selectedBorda?.preco ?? 0) + (selectedMassa?.preco ?? 0)
      : selectedTamanho
      ? selectedTamanho.preco
      : productSheet.promocaoPreco ?? productSheet.preco
    : 0
  const unitPrice = basePrice + addonsTotal

  function addToCart() {
    if (!productSheet || !gruposValidos) return
    const addonsList: { nome: string; preco: number }[] = []
    for (const grupo of productSheet.grupos) {
      const sel = groupSelections.get(grupo.id) ?? new Map<string, number>()
      for (const [compId, qtd] of sel) {
        const comp = grupo.complementos.find((c) => c.id === compId)
        // Uma entrada por unidade — o servidor e o recibo somam cada ocorrência.
        if (comp) for (let i = 0; i < qtd; i++) addonsList.push({ nome: comp.nome, preco: comp.preco })
      }
    }
    for (const comp of productSheet.complementos) {
      if (selectedAddons.has(comp.nome)) addonsList.push({ nome: comp.nome, preco: comp.preco })
    }
    const novaLinha: CartLine = {
      key: editingLineKey ?? `${productSheet.id}-${Date.now()}`,
      itemId: productSheet.id,
      name: productSheet.nome,
      imagemUrl: productSheet.imagemUrl ?? productSheet.video?.capa ?? null,
      qty,
      unit: unitPrice,
      addons: addonsList,
      obs,
      tamanhoNome: productSheet.tipoItem === 'pizza' ? (tamanhoPizzaAtual?.nome ?? '') : selectedTamanho?.nome ?? '',
      saborNome: juntarSabores(selectedSabores.map((s) => s.nome)),
      bordaNome: selectedBorda?.nome ?? '',
      massaNome: selectedMassa?.nome ?? '',
    }
    if (editingLineKey) {
      setCart((prev) => prev.map((l) => (l.key === editingLineKey ? novaLinha : l)))
      showToast(`${productSheet.nome} atualizado!`)
    } else {
      // Cliente permanece no cardápio pra continuar adicionando; a barra
      // flutuante inferior leva pro carrinho quando ele quiser.
      setCart((prev) => [...prev, novaLinha])
      showToast(`${productSheet.nome} adicionado!`)
    }
    closeProductSheet()
  }

  // ── Order bump quick-add ──────────────────────────────────────────────────
  function quickAddOrderBump(item: ItemCardapio) {
    const cabeBump = quantoCabe(item.estoque, jaNaSacola(item.id))
    if (cabeBump === 0) return avisoCabe(0)
    // Tamanho e pizza também exigem escolha: sem a ficha a linha ia sem tamanho.
    if (item.grupos.some((g) => g.obrigatorio) || item.tamanhos.length > 0 || item.tipoItem === 'pizza') {
      openProduct(item)
      return
    }
    setCart((prev) => {
      const existingIdx = prev.findIndex((l) => l.itemId === item.id && l.addons.length === 0)
      if (existingIdx >= 0) {
        return prev.map((l, i) => (i === existingIdx ? { ...l, qty: l.qty + 1 } : l))
      }
      return [
        ...prev,
        {
          key: `bump-${item.id}-${Date.now()}`,
          itemId: item.id,
          name: item.nome,
          imagemUrl: item.imagemUrl ?? item.video?.capa ?? null,
          qty: 1,
          unit: item.promocaoPreco ?? item.preco,
          addons: [],
          obs: '',
          tamanhoNome: '',
          saborNome: '',
          bordaNome: '',
          massaNome: '',
        },
      ]
    })
    showToast(`${item.nome} adicionado!`)
  }

  // Estoque (0252): quanto ainda cabe de cada item (o servidor confere de novo ao fechar o pedido).
  const jaNaSacola = (itemId: string, fora?: string | null) => cart.filter((l) => l.itemId === itemId && l.key !== fora).reduce((s, l) => s + l.qty, 0)
  const cabeNaFicha = productSheet ? quantoCabe(productSheet.estoque, jaNaSacola(productSheet.id, editingLineKey)) : null
  const avisoCabe = (cabe: number) => showToast(cabe > 0 ? `Só restam ${cabe} unidade${cabe > 1 ? 's' : ''} deste item.` : 'Você já tem na sacola todas as unidades disponíveis.')

  function changeLineQty(key: string, delta: number) {
    if (delta > 0) {
      const linha = cart.find((l) => l.key === key)
      const item = linha ? allItems.find((i) => i.id === linha.itemId) : undefined
      const cabe = item ? quantoCabe(item.estoque, jaNaSacola(item.id)) : null
      if (cabe !== null && cabe < delta) return avisoCabe(cabe)
    }
    setCart((prev) =>
      prev.map((l) => (l.key === key ? { ...l, qty: l.qty + delta } : l)).filter((l) => l.qty > 0)
    )
  }

  // ── Checkout ──────────────────────────────────────────────────────────────
  const [checkoutOpen, setCheckoutOpen] = useState(false)
  const [checkoutStep, setCheckoutStep] = useState<CheckoutStep>(2)
  // Primeiro passo do fluxo aberto: 0 no desktop (resumo) e 1 no mobile (a aba
  // carrinho já é o resumo). Define até onde o botão voltar (←) recua.
  const [checkoutMinStep, setCheckoutMinStep] = useState<CheckoutStep>(2)
  // "Limpar" da sacola pede confirmação (some tudo de uma vez).
  const [confirmarLimpar, setConfirmarLimpar] = useState(false)
  const [payMethod, setPayMethod] = useState('Pix')
  // Pix online (0148): a loja oferece agora? (o servidor decide; loja sem a flag: false e nada muda)
  const [pixOnline, setPixOnline] = useState(false)
  const [pixAguardando, setPixAguardando] = useState<(PixAguardando & { concluir: () => void }) | null>(null)
  // Cartão online (12/10, Mercado Pago): mesma ideia — o servidor diz se a loja oferece agora.
  const [cartaoOnline, setCartaoOnline] = useState(false)
  const [cartaoAguardando, setCartaoAguardando] = useState<(CartaoAguardando & { concluir: () => void }) | null>(null)
  const [changeFor, setChangeFor] = useState('')
  const [valeBandeira, setValeBandeira] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [checkoutError, setCheckoutError] = useState<string | null>(null)
  // Agendamento (0121): "Agora" ou "Agendar" + dia e horário. Loja fechada que aceita
  // agendado só vende agendado. Horários vêm do servidor (sem os lotados).
  const [agendarEscolhido, setAgendarEscolhido] = useState(false)
  const [agDias, setAgDias] = useState<DiaAgendamento[] | null>(null)
  const [agData, setAgData] = useState('')
  const [agHora, setAgHora] = useState('')
  // Encomendas (0250): a linha da sacola guarda só o itemId — a regra vem do item no cardápio carregado
  // (vale também para a sacola restaurada do aparelho). Item que sumiu do cardápio conta como comum; o servidor confere.
  // "Peça também" (order bump) também conta — o item pode não estar entre os grupos carregados.
  const encomendaPorItem = useMemo(() => new Map([...allItems, ...orderBumps].map((i) => [i.id, i.encomenda ?? null])), [allItems, orderBumps])
  const encomendaDaLinha = (l: CartLine) => encomendaPorItem.get(l.itemId) ?? null
  const itensEncomenda = cart.map((l) => {
    const e = encomendaDaLinha(l)
    return { encomenda: !!e, prazoHoras: e?.prazoHoras ?? 0, pagamentoAntecipado: !!e?.pagamentoAntecipado }
  })
  const tipoSacola = tipoDaSacola(itensEncomenda)
  const regraEnc = regraEncomenda(itensEncomenda)
  const sacolaMista = tipoSacola === 'mista'
  const soEncomenda = tipoSacola === 'encomenda'
  /** Prazo da sacola só de encomenda (número estável para a busca de horários); null = sacola comum. */
  const prazoEncomenda = soEncomenda && regraEnc ? regraEnc.prazoHoras : null
  const pagamentoAntecipado = !!regraEnc?.pagamentoAntecipado && soEncomenda
  // Encomenda sempre tem data e hora: o checkout fica no modo agendado, sem "Agora".
  const agendando = soEncomenda || Boolean(restaurante?.somenteAgendado) || (Boolean(restaurante?.podeAgendar) && agendarEscolhido)

  // ── Conferência da sacola (noite 5) ───────────────────────────────────────
  // A sacola fica guardada no aparelho por até 24 h: item pausado, esgotado, fora do dia/horário,
  // removido ou com preço novo só aparecia no "Fazer pedido" ("Item … não está disponível"), sem
  // saída. O servidor confere com a MESMA regra do pedido; agendado confere para o horário escolhido.
  const [conferencia, setConferencia] = useState<Record<string, ConferenciaLinha>>({})
  const cartAtual = useRef(cart)
  cartAtual.current = cart
  const rodadaConferencia = useRef(0)
  const agendadoParaAtual = agendando && agData && agHora ? instanteDoHorario(agData, agHora) : undefined
  const conferirSacola = useCallback(async (): Promise<ConferenciaLinha[]> => {
    const linhas = cartAtual.current
    if (!slug || linhas.length === 0) { setConferencia({}); return [] }
    const rodada = ++rodadaConferencia.current
    try {
      const r = await fetch(`/api/loja/${slug}/sacola/conferir`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store',
        body: JSON.stringify({
          agendadoPara: agendadoParaAtual,
          itens: linhas.map((l) => ({ chave: l.key, itemId: l.itemId, complementos: l.addons.map((a) => a.nome), tamanhoNome: l.tamanhoNome, saborNome: l.saborNome, bordaNome: l.bordaNome, massaNome: l.massaNome, precoUnitario: l.unit })),
        }),
      })
      if (!r.ok || rodada !== rodadaConferencia.current) return []
      const j = (await r.json()) as { linhas: ConferenciaLinha[] }
      const mapa = Object.fromEntries(j.linhas.map((x) => [x.chave, x]))
      setConferencia(mapa)
      // Preço mudou: atualiza a linha e avisa (o pedido sairia pelo preço novo de qualquer jeito).
      const mudaram = j.linhas.filter((x) => x.ok && x.precoAnterior !== undefined && x.precoAtual !== undefined)
      if (mudaram.length > 0) {
        setCart((prev) => prev.map((l) => { const c = mapa[l.key]; return c?.ok && c.precoAnterior !== undefined && c.precoAtual !== undefined ? { ...l, unit: c.precoAtual } : l }))
        const linha = linhas.find((l) => l.key === mudaram[0].chave)
        showToast(mudaram.length === 1 && linha ? `O preço de ${nomeLimpo(linha.name)} mudou para ${brl(mudaram[0].precoAtual!)}.` : 'Alguns preços da sacola mudaram e já foram atualizados.')
      }
      return j.linhas
    } catch { return [] }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, agendadoParaAtual])
  const assinaturaSacola = cart.map((l) => `${l.key}:${l.qty}`).join('|')
  useEffect(() => {
    if (!cartRestaurado) return
    const t = setTimeout(() => { void conferirSacola() }, 400)
    return () => clearTimeout(t)
  }, [assinaturaSacola, cartRestaurado, conferirSacola, tab])
  const linhasIndisponiveis = cart.filter((l) => conferencia[l.key] && !conferencia[l.key].ok)
  const bloqueioSacola = motivoBloqueioSacola(linhasIndisponiveis.length)
  function removerLinha(key: string) { setCart((prev) => prev.filter((l) => l.key !== key)) }
  /** Aviso com "Remover item e continuar" (revisão e passos do checkout). */
  const avisoIndisponivel = () => linhasIndisponiveis.length === 0 ? null : (
    <div className="mb-[10px] rounded-[8px] border border-[#F3B4AE] bg-[#FDECEC] px-[12px] py-[10px]" data-testid="revise-indisponivel">
      <p className="text-[13px] font-semibold text-[#B42318]">
        {linhasIndisponiveis.length === 1 ? `"${nomeLimpo(linhasIndisponiveis[0].name)}" ficou indisponível.` : `${linhasIndisponiveis.length} itens ficaram indisponíveis.`}
      </p>
      <p className="mt-[2px] text-[12.5px] text-[#7A271A]">{conferencia[linhasIndisponiveis[0].key]?.motivo} O resto do pedido continua.</p>
      <button onClick={removerIndisponiveis} className="mt-[8px] w-full rounded-[8px] bg-[#B42318] px-[14px] py-[10px] text-[14px] font-semibold text-white hover:bg-[#912018]" data-testid="remover-e-continuar">
        {linhasIndisponiveis.length === 1 ? 'Remover item e continuar' : 'Remover itens e continuar'}
      </button>
    </div>
  )
  function removerIndisponiveis() {
    const fora = new Set(linhasIndisponiveis.map((l) => l.key))
    setCart((prev) => prev.filter((l) => !fora.has(l.key)))
    setCheckoutError(null)
    if (cart.length === fora.size) { setCheckoutOpen(false); setTab('home') }
  }
  useEffect(() => {
    if (!checkoutOpen || (!restaurante?.podeAgendar && prazoEncomenda === null)) return
    let vivo = true
    // Sacola só de encomenda: horários a partir de agora + prazo (valem mesmo com o agendamento da loja desligado).
    if (prazoEncomenda !== null) { setAgDias(null); setAgHora('') }
    fetch(prazoEncomenda !== null ? `/api/loja/${slug}/agendamento?encomenda=${prazoEncomenda}` : `/api/loja/${slug}/agendamento`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((d: { dias?: DiaAgendamento[] }) => {
        if (!vivo) return
        const dias = d.dias ?? []
        setAgDias(dias)
        setAgData((atual) => (dias.some((x) => x.data === atual) ? atual : dias[0]?.data ?? ''))
      })
      .catch(() => { if (vivo) setAgDias([]) })
    return () => { vivo = false }
  }, [checkoutOpen, restaurante?.podeAgendar, slug, prazoEncomenda])
  const encomendaSemData = soEncomenda && agDias !== null && agDias.length === 0
  function tirarLinhas(encomenda: boolean) {
    setCart((prev) => prev.filter((l) => !!encomendaPorItem.get(l.itemId) !== encomenda))
    setCheckoutError(null)
  }
  /** Sacola com encomenda + pronta entrega: aviso com os dois atalhos (o "Continuar" fica bloqueado). */
  const avisoMista = () => !sacolaMista ? null : (
    <div className="mb-[10px] rounded-[8px] border border-[#D8B4FE] bg-[#F3E8FF] px-[12px] py-[10px]" data-testid="aviso-sacola-mista">
      <p className="text-[13px] font-semibold leading-[18px] text-[#6B21A8]">{avisoSacolaMista(cart.filter((l) => encomendaDaLinha(l)).map((l) => nomeLimpo(l.name)))}</p>
      <div className="mt-[8px] grid grid-cols-2 gap-[8px]">
        <button type="button" onClick={() => tirarLinhas(true)} className="rounded-[8px] bg-[#7E22CE] px-[10px] py-[10px] text-[13px] font-semibold text-white hover:bg-[#6B21A8]" data-testid="tirar-encomendas">Tirar as encomendas</button>
        <button type="button" onClick={() => tirarLinhas(false)} className="rounded-[8px] border border-[#D8B4FE] bg-white px-[10px] py-[10px] text-[13px] font-semibold text-[#6B21A8] hover:bg-[#FAF5FF]" data-testid="tirar-outros">Tirar os outros itens</button>
      </div>
    </div>
  )
  // Menu inferior SEMPRE visível (P8, 2026-10-04 — acabou o "some ao rolar"). A altura do que fica
  // fixo embaixo (sacola + WhatsApp + menu, já com a área segura do celular) é medida e vira o
  // espaço abaixo do último item: nem lacuna, nem item escondido atrás da barra.
  const [alturaRodape, setAlturaRodape] = useState(0)
  const observadorRodape = useRef<ResizeObserver | null>(null)
  const rodapeRef = useCallback((el: HTMLDivElement | null) => {
    observadorRodape.current?.disconnect()
    observadorRodape.current = null
    if (!el) return
    const medir = () => setAlturaRodape(Math.ceil(el.getBoundingClientRect().height))
    medir()
    if (typeof ResizeObserver === 'undefined') return
    observadorRodape.current = new ResizeObserver(medir)
    observadorRodape.current.observe(el)
  }, [])
  const fimSucessoResgate = useCallback(() => { setSucessoResgate(null); setTab('cart') }, [])

  // Destaque dos disponíveis na aba Cupons por ~2,5 s depois do clique na faixa.
  useEffect(() => {
    if (!destacarCupons) return
    const t = setTimeout(() => setDestacarCupons(false), 2500)
    return () => clearTimeout(t)
  }, [destacarCupons])

  // Sacola esvaziada (tinha itens e ficou vazia): o cupom/prêmio volta para a aba Cupons.
  const tinhaItens = useRef(false)
  useEffect(() => {
    if (cart.length > 0) { tinhaItens.current = true; return }
    if (tinhaItens.current && (cupomAplicado || recompensaSelecionada)) {
      setCupomAplicado(null)
      setRecompensaSelecionada(null)
      setCupomCodigoInput('')
    }
    tinhaItens.current = false
  }, [cart.length, cupomAplicado, recompensaSelecionada])

  // Checkout no documento (celular): abre no topo e, ao fechar, devolve o cliente para onde
  // ele estava no cardápio.
  const rolagemAntesDoCheckout = useRef(0)
  useEffect(() => {
    if (typeof window === 'undefined' || window.matchMedia('(min-width: 1024px)').matches) return
    if (checkoutOpen) {
      rolagemAntesDoCheckout.current = window.scrollY
      window.scrollTo(0, 0)
    } else if (rolagemAntesDoCheckout.current) {
      const y = rolagemAntesDoCheckout.current
      rolagemAntesDoCheckout.current = 0
      requestAnimationFrame(() => window.scrollTo(0, y))
    }
  }, [checkoutOpen])
  // Cada etapa começa do topo (antes a camada rolava sozinha e já abria no topo).
  useEffect(() => {
    if (checkoutOpen && !window.matchMedia('(min-width: 1024px)').matches) window.scrollTo(0, 0)
  }, [checkoutStep, checkoutOpen])

  // ── Analytics da vitrine ──────────────────────────────────────────────────
  // Alimenta o funil do Dashboard (Visitas → Visualizações → Sacola →
  // Checkout → Pedidos) e a lista de cliques. Ver lib/vitrine-rastreio.ts.
  const rastreio = useRef<Rastreador | null>(null)
  useEffect(() => {
    if (!slug) return
    const r = criarRastreador(slug)
    rastreio.current = r
    return () => {
      r.encerrar()
      if (rastreio.current === r) rastreio.current = null
    }
  }, [slug])

  useEffect(() => {
    if (!productSheet) return
    rastreio.current?.registrar('visualizacao', { itemId: productSheet.id })
    const preco = productSheet.promocaoPreco ?? productSheet.preco
    rastrearConversao('ViewContent', parametrosDoCarrinho([{ itemId: productSheet.id, qty: 1, unit: Number(preco) || 0 }]), novoEventId('vc'))
  }, [productSheet])

  // Sacola: só conta quando a quantidade SOBE — restaurar a sacola salva ou
  // tirar um item não é "adicionar".
  const qtdSacolaAnterior = useRef<number | null>(null)
  useEffect(() => {
    if (!cartRestaurado) return
    const antes = qtdSacolaAnterior.current
    qtdSacolaAnterior.current = cartCount
    if (antes !== null && cartCount > antes) {
      const ultima = cart[cart.length - 1]
      rastreio.current?.registrar('sacola', { itemId: ultima?.itemId ?? null })
      if (ultima) rastrearConversao('AddToCart', parametrosDoCarrinho([{ itemId: ultima.itemId, qty: cartCount - antes, unit: ultima.unit }]), novoEventId('atc'))
    }
  }, [cartCount, cartRestaurado, cart])

  // Valor e itens do checkout, lidos no momento do evento (sem refazer o efeito a cada tecla).
  const sacolaPixel = useRef({ cart, total })
  sacolaPixel.current = { cart, total }
  useEffect(() => {
    if (!checkoutOpen) return
    rastreio.current?.registrar('checkout')
    const { cart: c, total: t } = sacolaPixel.current
    rastrearConversao('InitiateCheckout', parametrosDoCarrinho(c.map((l) => ({ itemId: l.itemId, qty: l.qty, unit: l.unit })), t), novoEventId('ic'))
  }, [checkoutOpen])

  // Confirmação pós-pedido + link wa.me para o cliente avisar a loja (conversa
  // bidirecional reduz risco de bloqueio dos disparos da loja).
  const [confirmacaoAberta, setConfirmacaoAberta] = useState(false)
  // Encomenda (pedido do dono 23/11): a confirmação diz "Pedido encomendado com sucesso".
  const [confirmacaoEncomenda, setConfirmacaoEncomenda] = useState(false)
  // Guarda de saída do botão voltar — ver "Botão voltar do celular" mais abaixo.
  const [saidaAberta, setSaidaAberta] = useState(false)
  const [pedidoWa, setPedidoWa] = useState<string | null>(null)
  const [cliente, setCliente] = useState({ nome: '', telefone: '' })
  const [pedidoDetalhe, setPedidoDetalhe] = useState<PedidoCliente | null>(null)
  /** Conferência do "Pedir de novo", antes de mexer na sacola. */
  const [repetirModal, setRepetirModal] = useState<{ pedido: PedidoCliente; resultado: ResultadoRepeticao } | null>(null)

  // ── Lock background scroll while a full-screen overlay is open ────────────
  useEffect(() => {
    // No celular o checkout rola no próprio documento (a home some): travar o body ali
    // travaria o checkout. No desktop ele segue como janela por cima e trava o fundo.
    const checkoutPorCima = checkoutOpen && window.matchMedia('(min-width: 1024px)').matches
    const open = !!productSheet || checkoutPorCima || freteOpen || contaOpen || infoOpen || !!pedidoDetalhe || confirmacaoAberta || saidaAberta || !!premioModal || !!repetirModal
    document.body.style.overflow = open ? 'hidden' : ''
    return () => { document.body.style.overflow = '' }
  }, [productSheet, checkoutOpen, freteOpen, contaOpen, infoOpen, pedidoDetalhe, confirmacaoAberta, saidaAberta, premioModal, repetirModal])

  // ── Histórico de pedidos do cliente logado ────────────────────────────────
  const [meusPedidos, setMeusPedidos] = useState<PedidoCliente[]>([])
  /**
   * Relógio do acompanhamento. Não dá para chamar `Date.now()` direto no render:
   * o servidor e o cliente pintariam horas diferentes e a hidratação quebraria.
   * Começa em 0 (nada é velho ainda) e passa a valer no primeiro efeito.
   */
  const [agoraAcompanhamento, setAgoraAcompanhamento] = useState(0)
  useEffect(() => {
    setAgoraAcompanhamento(Date.now())
    const t = setInterval(() => setAgoraAcompanhamento(Date.now()), 60000)
    return () => clearInterval(t)
  }, [])
  const [pedidosLoading, setPedidosLoading] = useState(false)
  const detalheAberto = pedidoDetalhe !== null
  const entregaRolando = meusPedidos.some((p) => p.tipo === 'entrega' && ['recebido', 'preparando', 'pronto', 'em_rota'].includes(p.status))
  // Pedido ativo = último status lido ainda não é final (ou o pedido recém-feito ainda não apareceu na lista).
  // Só para de consultar depois que a leitura trouxe "Entregue"/"Cancelado" e a tela mostrou.
  const temPedidoAtivo = meusPedidos.some((p) => pedidoEstaEmAndamento(p, agoraAcompanhamento))
    || (ultimoPedidoId !== null && !meusPedidos.some((p) => p.id === ultimoPedidoId))
  const abaPedidosAberta = tab === 'pedidos'
  const ritmo = ritmoPedidos({ abaPedidosAberta, detalheAberto, temPedidoAtivo, entregaEmCurso: entregaRolando })

  useEffect(() => {
    // Os pedidos são carregados com a sessão, não só na aba Pedidos: a faixa de
    // acompanhamento no cardápio depende deles. Fora da aba o intervalo é longo
    // (só precisa saber que existe pedido rolando); dentro dela, curto.
    if (!clienteSessao) { setMeusPedidos([]); return }
    let active = true
    // Hidrata do cache local (salvo no celular do cliente) pra consulta imediata/offline.
    try {
      const cached = localStorage.getItem(`menuzia_pedidos_${slug}`)
      if (cached && active) setMeusPedidos(pedidosComNomesLimpos(JSON.parse(cached) as PedidoCliente[]))
    } catch { /* cache corrompido — ignora */ }
    const load = async (showSpinner: boolean) => {
      // Sem código confirmado (fallback): só os pedidos feitos neste aparelho, com o status
      // da rota pública do pedido — o histórico do telefone não é desta sessão.
      if (!clienteSessao.token) {
        let locais: PedidoCliente[] = []
        try { locais = JSON.parse(localStorage.getItem(`menuzia_pedidos_${slug}`) ?? '[]') as PedidoCliente[] } catch { locais = [] }
        const atualizados = await atualizarStatusLocais(locais, async (id) => {
          const res = await fetch(`/api/loja/${slug}/pedido/${encodeURIComponent(id)}`)
          return res.ok ? ((await res.json()) as { status: PedidoCliente['status'] }) : null
        })
        if (!active) return
        setMeusPedidos(pedidosComNomesLimpos(atualizados))
        try { localStorage.setItem(`menuzia_pedidos_${slug}`, JSON.stringify(atualizados)) } catch { /* quota/privado */ }
        return
      }
      if (showSpinner && active) setPedidosLoading(true)
      try {
        const res = await fetch(`/api/loja/${slug}/conta/pedidos?telefone=${encodeURIComponent(clienteSessao.telefone)}&token=${encodeURIComponent(clienteSessao.token)}`)
        if (res.ok && active) {
          const data = (await res.json()) as PedidoCliente[]
          setMeusPedidos(pedidosComNomesLimpos(data))
          // Salva no celular pra consultar sempre que quiser.
          try { localStorage.setItem(`menuzia_pedidos_${slug}`, JSON.stringify(data)) } catch { /* quota/privado */ }
        }
      } catch { /* mantém lista atual (cache) */ }
      finally { if (active) setPedidosLoading(false) }
    }
    load(abaPedidosAberta)
    // Item 57: com o detalhe aberto ou uma entrega em andamento, o status (e a ilustração, e o aviso de
    // "saiu para entrega") chegam em até 15 s mesmo fora da aba Pedidos.
    // Desempenho (10/10): com a aba escondida (celular bloqueado) não consulta; ao voltar, consulta na hora.
    // Sem pedido ativo e sem a aba aberta (ritmo null): nenhum relógio; a leitura de cima já trouxe o estado.
    // Ritmo null: sem relógio, mas ainda lê UMA vez ao voltar à aba (cliente que pagou o Pix no app do banco).
    const interval = ritmo === null ? null : setInterval(() => { if (document.visibilityState !== 'hidden') load(false) }, ritmo)
    const aoVoltar = () => { if (leAoVoltar(!!clienteSessao) && document.visibilityState === 'visible') load(false) }
    document.addEventListener('visibilitychange', aoVoltar)
    return () => { active = false; if (interval) clearInterval(interval); document.removeEventListener('visibilitychange', aoVoltar) }
  }, [abaPedidosAberta, clienteSessao, slug, ritmo])

  // Item 57: "Seu pedido saiu para entrega!" — uma vez por pedido; espera checkout/ficha fecharem.
  const [pedidoSaiu, marcarSaiuVisto] = usePedidoSaiuParaAvisar(meusPedidos, slug, checkoutOpen || productSheet !== null)

  // Mantém o modal de detalhe sincronizado com os dados mais recentes (status ao vivo).
  useEffect(() => {
    setPedidoDetalhe((prev) => (prev ? meusPedidos.find((p) => p.id === prev.id) ?? prev : null))
  }, [meusPedidos])

  // Pedido que VIROU "entregue" no polling → re-busca a fidelidade (o pedido
  // acabou de contar pra campanha: progresso/prêmio podem ter mudado agora).
  const statusPedidosRef = useRef<Map<string, string>>(new Map())
  useEffect(() => {
    const anterior = statusPedidosRef.current
    const atual = new Map<string, string>()
    let entregou = false
    for (const p of meusPedidos) {
      atual.set(p.id, p.status)
      const antes = anterior.get(p.id)
      if (antes && antes !== 'entregue' && p.status === 'entregue') entregou = true
    }
    statusPedidosRef.current = atual
    if (entregou) setFidelidadeVersao((v) => v + 1)
  }, [meusPedidos])

  /**
   * Miniaturas de cada pedido da lista, casadas com o cardápio de agora. Fica em
   * `useMemo` porque a lista redesenha a cada tick do polling de status, e
   * refazer o casamento nome→item de todos os pedidos a cada segundo seria
   * trabalho jogado fora.
   */
  const fotosPorPedido = useMemo(
    () => new Map(meusPedidos.map((p) => [p.id, fotosDoPedido(p, allItems)])),
    [meusPedidos, allItems],
  )

  useEffect(() => {
    if (!checkoutOpen) return
    let vivo = true
    fetch(`/api/loja/${slug}/pix-online`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { ativo?: boolean } | null) => { if (vivo) setPixOnline(Boolean(j?.ativo)) })
      .catch(() => { if (vivo) setPixOnline(false) })
    fetch(`/api/loja/${slug}/cartao-online`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { ativo?: boolean } | null) => { if (vivo) setCartaoOnline(Boolean(j?.ativo)) })
      .catch(() => { if (vivo) setCartaoOnline(false) })
    return () => { vivo = false }
  }, [checkoutOpen, slug])

  // Formas aceitas no Perfil para este canal (0217); nulo = como sempre. O online só com o MP conectado agora.
  const formasCanal = useMemo(() => formasDoCanal(restaurante?.formasPagamento ?? null, tipoPedido, { pixOnline, cartaoOnline }), [restaurante?.formasPagamento, tipoPedido, pixOnline, cartaoOnline])
  const pixAgora = formasCanal.includes('pix_online')
  const cartaoAgora = formasCanal.includes('cartao_online')
  const pixChave = formasCanal.includes('pix')
  const cartaoCredito = formasCanal.includes('credito')
  const cartaoDebito = formasCanal.includes('debito')
  const bandeirasVale = formasCanal.includes('vale') ? (restaurante?.formasPagamento?.vale_bandeiras ?? []) : []
  // "Pix" = Pix online quando a loja oferece; com os dois, o Pix pela chave vira "Pix na entrega".
  const idsPagamento = useMemo(() => [
    ...(pixAgora || pixChave ? ['Pix'] : []), ...(cartaoAgora ? ['Cartão online'] : []), ...(pixAgora && pixChave ? ['Pix na entrega'] : []),
    ...(cartaoCredito || cartaoDebito ? ['Cartão na entrega'] : []), ...(formasCanal.includes('dinheiro') ? ['Dinheiro'] : []), ...(bandeirasVale.length ? ['Vale'] : []),
  // Encomenda com pagamento antecipado (0250): só as formas online.
  ].filter((m) => !pagamentoAntecipado || m === 'Cartão online' || (m === 'Pix' && pixAgora)), [pixAgora, pixChave, cartaoAgora, cartaoCredito, cartaoDebito, formasCanal, bandeirasVale.length, pagamentoAntecipado])
  // A forma escolhida saiu (outro canal, cartão online desligado...): volta para a primeira aceita.
  useEffect(() => { if (idsPagamento.length && !idsPagamento.includes(payMethod)) setPayMethod(idsPagamento[0]) }, [idsPagamento, payMethod])

  // "Como prefere pagar?" (26/10/2026): com formas online E na entrega, o cliente escolhe o jeito primeiro
  // (dois cartões grandes) e só então vê as formas daquele jeito.
  // Cor de ação do checkout = a do rodapé ("Ver sacola"/"Continuar"), para o caminho todo ter uma cor só.
  const estiloAcao = restaurante?.corRodape === 'takeat' ? ({ '--tema-primaria': VERMELHO_TAKEAT } as React.CSSProperties) : undefined
  const metodosOnline = idsPagamento.filter((m) => m === 'Cartão online' || (m === 'Pix' && pixAgora))
  const metodosEntrega = idsPagamento.filter((m) => !metodosOnline.includes(m))
  const escolheModo = metodosOnline.length > 0 && metodosEntrega.length > 0
  const encomendaSemOnline = pagamentoAntecipado && metodosOnline.length === 0
  const [modoPagamento, setModoPagamento] = useState<'online' | 'entrega' | null>(null)
  const etapaEscolhaPagamento = escolheModo && modoPagamento === null
  function escolherModo(m: 'online' | 'entrega') {
    setModoPagamento(m)
    const lista = m === 'online' ? metodosOnline : metodosEntrega
    if (!lista.includes(payMethod)) setPayMethod(lista[0])
    setCheckoutError(null)
  }

  const PAY_MAP: Record<string, 'pix' | 'cartao' | 'dinheiro' | 'vale'> = {
    Pix: 'pix',
    'Pix na entrega': 'pix',
    Vale: 'vale',
    'Cartão online': 'cartao',
    'Cartão na entrega': 'cartao',
    Dinheiro: 'dinheiro',
  }

  function parseMoney(value: string): number | null {
    const n = Number(value.replace(/[^\d,.-]/g, '').replace(/\./g, '').replace(',', '.').trim())
    return Number.isFinite(n) && n > 0 ? n : null
  }

  /** Telefone da loja em formato wa.me (só dígitos, com DDI 55). '' se inválido. */
  const linkDuvidasWa = `https://wa.me/${numeroWaLojaDe(restaurante?.telefone)}?text=${encodeURIComponent('Olá! Vim pelo cardápio online e tenho uma dúvida.')}`
  function numeroWaLoja(): string {
    const d = (restaurante?.telefone ?? '').replace(/\D/g, '')
    if (d.length < 10) return ''
    return d.startsWith('55') ? d : `55${d}`
  }

  /** Mensagem que o cliente envia pro WhatsApp da loja com o resumo do pedido. */
  function montarAvisoLoja(): string {
    const linhas: string[] = ['Acabei de fazer um pedido agora mesmo! 🛎️', '']
    for (const l of cart) {
      const variacao = [l.tamanhoNome, l.saborNome].filter(Boolean).join(' - ')
      linhas.push(`• ${l.qty}x ${nomeLimpo(l.name)}${variacao ? ` (${nomeLimpo(variacao)})` : ''}`)
      const contagem = new Map<string, number>()
      for (const a of l.addons) contagem.set(a.nome, (contagem.get(a.nome) ?? 0) + 1)
      for (const [nome, qtd] of contagem) linhas.push(`   + ${qtd > 1 ? `${qtd}x ` : ''}${nome}`)
      if (l.obs?.trim()) linhas.push(`   obs: ${l.obs.trim()}`)
    }
    linhas.push('')
    if (desconto > 0) linhas.push(`Desconto${cupomAplicado ? ` (cupom ${cupomAplicado.codigo})` : ' (prêmio fidelidade)'}: -${brl(desconto)}`)
    if (cashbackPreview > 0) linhas.push(`Cashback: -${brl(cashbackPreview)}`)
    if (beneficio?.tipo === 'item_gratis') linhas.push(`Item grátis: ${nomeLimpo(beneficio.itemNome) || 'prêmio'}`)
    linhas.push(`Total: ${brl(total)}`)
    linhas.push(`Pagamento: ${payMethod === 'Vale' ? `Vale · ${valeBandeira ?? ''}` : rotuloPagamento(payMethod, tipoPedido)}`)
    linhas.push(tipoPedido === 'retirada' ? 'Retirada no local' : 'Entrega')
    if (cliente.nome.trim()) linhas.push(`Cliente: ${cliente.nome.trim()}`)
    return linhas.join('\n')
  }

  // Chave da tentativa de pedido: repetir o envio do MESMO pedido (resposta perdida na
  // rede do celular, toque duplo) devolve o que já foi criado. Mudou o pedido, chave nova.
  const tentativaPedido = useRef<{ assinatura: string; chave: string } | null>(null)

  async function submitOrder() {
    setSubmitting(true)
    setCheckoutError(null)
    try {
      const payload = {
        tipo: tipoPedido,
        cliente: { nome: cliente.nome.trim(), telefone: clienteSessao?.telefone ?? cliente.telefone.trim() },
        // Retirada não tem endereço: mandar o do último pedido de entrega
        // sujaria a comanda com um endereço que ninguém vai usar.
        endereco: tipoPedido === 'retirada' ? ENDERECO_VAZIO : endereco,
        pagamento: PAY_MAP[payMethod] ?? 'pix',
        // Pix online: o pedido espera o pagamento pelo QR; o servidor confere se a loja oferece.
        pixOnline: pixAgora && payMethod === 'Pix' ? true : undefined,
        // Cartão online: o pedido espera o pagamento na tela do cartão (Mercado Pago).
        cartaoOnline: cartaoAgora && payMethod === 'Cartão online' ? true : undefined,
        // Loja que aceita só crédito ou só débito na maquininha (0217): o pedido já diz qual.
        cartaoTipo: payMethod === 'Cartão na entrega' && cartaoCredito !== cartaoDebito ? (cartaoCredito ? 'credito' : 'debito') : undefined,
        valeBandeira: payMethod === 'Vale' ? valeBandeira : undefined,
        trocoPara: payMethod === 'Dinheiro' ? parseMoney(changeFor) : null,
        taxaEntrega: fee,
        itens: cart.map((l) => ({
          itemId: l.itemId,
          quantidade: l.qty,
          observacao: l.obs,
          complementos: l.addons.map((a) => a.nome),
          tamanhoNome: l.tamanhoNome || undefined,
          saborNome: l.saborNome || undefined,
          bordaNome: l.bordaNome || undefined,
          massaNome: l.massaNome || undefined,
        })),
        // Cupom OU prêmio — mutuamente exclusivos; o servidor valida e recalcula
        // o desconto (o preview do client nunca é enviado).
        cupomCodigo: recompensaSelecionada ? undefined : cupomAplicado?.codigo,
        recompensaId: recompensaSelecionada?.id,
        // Cashback (Etapa 7): só a vontade de usar viaja; o servidor confere token e saldo e abate o que der.
        usarCashback: cashbackPreview > 0 ? true : undefined,
        // Token do cadastro (código confirmado): o servidor só marca "verificado" com ele.
        clienteToken: clienteSessao?.token || undefined,
        agendadoPara: agendando && agData && agHora ? instanteDoHorario(agData, agHora) : undefined,
        // Pedido feito até 48 h depois de tocar numa notificação push (relatório da loja).
        origemPush: origemPushRecente(slug) ?? undefined,
      }
      const assinatura = JSON.stringify(payload)
      if (tentativaPedido.current?.assinatura !== assinatura) tentativaPedido.current = { assinatura, chave: novaChavePedido() }
      const res = await fetch(`/api/loja/${slug}/pedido`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        // meta: _fbp/_fbc (sem dado pessoal) para a API de Conversões casar a compra com o anúncio.
        // origemVisita: a ATRIBUÍDA ao pedido (item 55) — o servidor recalcula o canal a partir dela.
        // ("origem" é campo interno da rota: canal PDV/cardápio.)
        body: JSON.stringify({ ...payload, chavePedido: tentativaPedido.current.chave, meta: { ...idsMetaDoNavegador(), url: window.location.href.slice(0, 500) }, origemVisita: rastreio.current?.origem() ?? null, origemPrimeira: rastreio.current?.origemPrimeira() ?? null }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'Não foi possível enviar o pedido.')
      tentativaPedido.current = null
      if (data?.aguardandoPagamento && data?.pix && typeof data.id === 'string') {
        setPixAguardando({ id: data.id, numero: Number(data.numero) || 0, valor: Number(data.pix.valor), qrCode: data.pix.qrCode ?? null, qrCodeBase64: data.pix.qrCodeBase64 ?? null, expiraEm: String(data.pix.expiraEm), concluir: () => concluirPedido(data, payload) })
        setCheckoutOpen(false)
        return
      }
      if (data?.aguardandoPagamento && data?.cartao?.publicKey && typeof data.id === 'string') {
        setCartaoAguardando({ id: data.id, numero: Number(data.numero) || 0, valor: Number(data.cartao.valor), publicKey: String(data.cartao.publicKey), parcelasMax: Number(data.cartao.parcelasMax) || 1, expiraEm: String(data.cartao.expiraEm), concluir: () => concluirPedido(data, payload) })
        setCheckoutOpen(false)
        return
      }
      concluirPedido(data, payload)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Não foi possível enviar o pedido.'
      setCheckoutError(msg)
      // Ficou indisponível entre a sacola e o "Fazer pedido": a conferência marca a linha e a
      // revisão oferece "Remover item e continuar".
      if (/disponível|outro horário|não encontrado|neste canal|opção/i.test(msg)) void conferirSacola()
    } finally {
      setSubmitting(false)
    }
  }

  /** Pedido feito (e, no Pix online, já pago): conversão, guarda no aparelho, confirmação e sacola limpa. */
  function concluirPedido(data: { id?: unknown; numero?: unknown }, payload: { pagamento: string; agendadoPara?: string }) {
    {
      rastreio.current?.registrar('pedido')
      if (typeof data?.id === 'string') {
        // Mesmo event_id que o servidor manda pela API de Conversões: o Meta conta uma compra só.
        rastrearConversao('Purchase', parametrosDoCarrinho(cart.map((l) => ({ itemId: l.itemId, qty: l.qty, unit: l.unit })), total),
          eventIdDoPedido(data.id), { transactionId: String(data.numero ?? data.id), formaPagamento: payload.pagamento })
      }
      if (typeof data?.id === 'string') setUltimoPedidoId(data.id)
      limparOrigemPush(slug)
      // Sessão sem código confirmado: o aparelho guarda o pedido para acompanhar o status.
      if (!clienteSessao?.token && typeof data?.id === 'string') {
        const novo = pedidoLocal({
          id: data.id, numero: Number(data.numero) || 0, tipo: tipoPedido, formaPagamento: payload.pagamento as PedidoCliente['formaPagamento'],
          subtotal, desconto, taxaEntrega: tipoPedido === 'retirada' ? 0 : fee, total,
          itens: cart.map((l) => ({ nome: l.name, quantidade: l.qty, tamanhoNome: l.tamanhoNome, saborNome: l.saborNome, precoUnitario: l.unit, descricao: '', complementos: l.addons.map((a) => a.nome), observacao: l.obs, imagemUrl: l.imagemUrl })),
          agendadoPara: payload.agendadoPara ?? null,
        })
        try {
          const antes = JSON.parse(localStorage.getItem(`menuzia_pedidos_${slug}`) ?? '[]') as PedidoCliente[]
          localStorage.setItem(`menuzia_pedidos_${slug}`, JSON.stringify([novo, ...antes.filter((x) => x.id !== novo.id)].slice(0, 20)))
        } catch { /* quota/privado */ }
        setMeusPedidos((prev) => [novo, ...prev.filter((x) => x.id !== novo.id)])
      }
      // Endereço confirmado: guarda no aparelho e no perfil (se logado) pra
      // próxima compra já vir preenchida.
      try {
        // Numa retirada o `endereco` do estado é o que sobrou de antes (ou nada):
        // não vale sobrescrever o endereço bom que o aparelho já guardava.
        if (tipoPedido === 'entrega') {
          localStorage.setItem(
            `menuzia_endereco_${slug}`,
            JSON.stringify({ endereco, nome: cliente.nome.trim(), telefone: (clienteSessao?.telefone ?? cliente.telefone).trim() })
          )
        }
      } catch { /* quota/navegação privada */ }
      if (clienteSessao?.token) {
        // Numa retirada o perfil guarda só o nome — o endereço que ele já tinha
        // fica como está, senão um pedido de balcão apagaria o endereço de casa.
        const enderecoPerfil = tipoPedido === 'entrega' ? endereco : (perfilCliente?.endereco ?? contaEndereco)
        fetch(`/api/loja/${slug}/conta`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ telefone: clienteSessao.telefone, token: clienteSessao.token, nome: cliente.nome.trim() || contaNome, endereco: enderecoPerfil }),
        })
          .then((r) => (r.ok ? r.json() : null))
          .then((perfil: ClientePerfil | null) => {
            if (!perfil) return
            setPerfilCliente(perfil)
            setContaNome(perfil.nome)
            setContaEndereco(perfil.endereco)
          })
          .catch(() => { /* melhor esforço — o pedido já foi */ })
      }
      // Monta o link de aviso pro WhatsApp da loja ANTES de limpar o carrinho.
      const numero = numeroWaLoja()
      setPedidoWa(numero ? `https://wa.me/${numero}?text=${encodeURIComponent(montarAvisoLoja())}` : null)
      setConfirmacaoEncomenda(soEncomenda)
      setConfirmacaoAberta(true)
      setCheckoutOpen(false)
      setCart([])
      // Benefício consumido pelo pedido: limpa e re-busca a fidelidade (prêmio
      // resgatado some da lista de disponíveis).
      removerBeneficio()
      setFidelidadeVersao((v) => v + 1)
      setTab('pedidos')
    }
  }

  function checkoutNext() {
    // Encomenda tem data marcada: pode ser pedida com a loja fechada (o servidor aceita).
    if (!restaurante?.lojaAberta && !restaurante?.somenteAgendado && !soEncomenda) {
      setCheckoutError('A loja está fechada no momento. Tente novamente durante o horário de funcionamento.')
      return
    }
    if (sacolaMista) {
      setCheckoutError(avisoSacolaMista(cart.filter((l) => encomendaDaLinha(l)).map((l) => nomeLimpo(l.name))))
      return
    }
    if (checkoutStep === 1 && encomendaSemOnline) {
      setCheckoutError('Esta encomenda precisa de pagamento online, indisponível agora. Fale com a loja.')
      return
    }
    // Dá pra esvaziar a sacola pelas linhas do resumo — não deixa seguir vazio.
    if (checkoutStep === 0 && cart.length === 0) {
      setCheckoutError('Sua sacola está vazia.')
      return
    }
    // Troco pedido tem que cobrir a conta: senão o entregador sai sem o troco
    // combinado e o caixa dele fecha errado (lib/troco.ts). O servidor confere de
    // novo — aqui o cliente descobre antes de mandar o pedido.
    if (checkoutStep === 1 && escolheModo && modoPagamento === null) {
      setCheckoutError('Escolha como prefere pagar: online ou na entrega.')
      return
    }
    if (checkoutStep === 1 && payMethod === 'Vale' && !(valeBandeira && bandeirasVale.includes(valeBandeira))) {
      setCheckoutError('Escolha a bandeira do vale.')
      return
    }
    if (checkoutStep === 1 && payMethod === 'Dinheiro') {
      const erroTroco = erroDoTroco(total, parseMoney(changeFor))
      if (erroTroco) {
        setCheckoutError(erroTroco)
        return
      }
    }
    if (checkoutStep === 2) {
      if (!cliente.nome.trim()) {
        setCheckoutError('Informe seu nome para continuar.')
        return
      }
      // Retirada não tem endereço: o passo 2 pede só o nome.
      if (tipoPedido === 'entrega') {
        if (!endereco.rua.trim() || !endereco.numero.trim() || !endereco.bairro.trim()) {
          setCheckoutError('Preencha rua, número e bairro para continuar.')
          return
        }
        if (listaFechada && !bairroValido) {
          setCheckoutError('Escolha um bairro da lista de bairros atendidos pela loja.')
          return
        }
        if (!entregavel) {
          setCheckoutError(freteCalc?.motivo || 'Não entregamos nesse endereço.')
          return
        }
      }
    }
    // Agendamento fica na etapa de entrega ("quando você quer receber").
    if (checkoutStep === 2 && agendando) {
      if (encomendaSemData) {
        setCheckoutError('Sem datas disponíveis para encomenda agora. Fale com a loja.')
        return
      }
      if (!agData || !agHora) {
        setCheckoutError(soEncomenda ? 'Escolha o dia e o horário da encomenda.' : 'Escolha o dia e o horário do agendamento.')
        return
      }
      const ag = restaurante?.agendamento
      // Encomenda vale para entrega e retirada (configAgendamentoEncomenda), mesmo com o agendamento da loja restrito.
      if (!soEncomenda && ag && ((tipoPedido === 'entrega' && !ag.entrega) || (tipoPedido === 'retirada' && !ag.retirada))) {
        setCheckoutError(tipoPedido === 'entrega' ? 'Agendamento não vale para entrega nesta loja.' : 'Agendamento não vale para retirada nesta loja.')
        return
      }
    }
    setCheckoutError(null)
    if (checkoutStep === 1) {
      rastrearConversao('AddPaymentInfo', parametrosDoCarrinho(cart.map((l) => ({ itemId: l.itemId, qty: l.qty, unit: l.unit })), total), novoEventId('api'),
        { formaPagamento: PAY_MAP[payMethod] ?? undefined })
    }
    if (bloqueioSacola) { setCheckoutError(bloqueioSacola); return }
    if (checkoutStep !== 3) { setCheckoutStep(proximaEtapa(checkoutStep)); return }
    submitOrder()
  }

  function checkoutBack() {
    if (ORDEM_CHECKOUT.indexOf(checkoutStep) > ORDEM_CHECKOUT.indexOf(checkoutMinStep)) { setCheckoutError(null); setCheckoutStep(etapaAnterior(checkoutStep)); return }
    setCheckoutOpen(false)
  }

  /** "Continuar" da sacola (celular): a sacola já é o resumo — entra na entrega. */
  function continuarDaSacola() {
    if (bloqueioSacola) { showToast(bloqueioSacola); return }
    if (sacolaMista) { showToast('Peça os itens de encomenda e os de pronta entrega em pedidos separados.'); return }
    if (!clienteSessao) { checkoutAposLogin.current = 2; setContaOpen(true); showToast('Entre com seu telefone para finalizar o pedido.'); return }
    setCheckoutOpen(true); setCheckoutMinStep(2); setCheckoutStep(2); setCheckoutError(null)
  }

  // ── Botão voltar do celular ───────────────────────────────────────────────
  //
  // A vitrine é uma página só: abrir produto, sacola, checkout e acompanhamento
  // nunca tocava no histórico. O resultado é que o voltar do Android jogava o
  // cliente PRA FORA do cardápio em um toque, de qualquer ponto da compra.
  //
  // A solução é uma entrada-sentinela: empurramos uma no histórico e, a cada
  // "voltar", consumimos ela para fechar a camada de cima e empurramos outra no
  // lugar. Assim cada toque desce um nível — sem precisar contar profundidade
  // nem espelhar estado na URL, que é onde esse tipo de código costuma quebrar.
  //
  // Na raiz (cardápio aberto, nada por cima) o voltar não sai: abre a confirmação.
  const saindoRef = useRef(false)

  /** Fecha a camada mais alta. Devolve false quando já estamos na raiz. */
  const fecharCamadaDoTopo = (): boolean => {
    if (saidaAberta) { setSaidaAberta(false); return true }
    if (confirmarLimpar) { setConfirmarLimpar(false); return true }
    if (premioModal) { fecharPremioModal(); return true }
    if (confirmacaoAberta) { setConfirmacaoAberta(false); return true }
    if (productSheet) { closeProductSheet(); return true }
    if (checkoutOpen) { checkoutBack(); return true }
    // Antes do detalhe do pedido: a conferência do "pedir de novo" abre por
    // cima dele, então é ela que o voltar do celular fecha primeiro.
    if (repetirModal) { setRepetirModal(null); return true }
    if (pedidoDetalhe) { setPedidoDetalhe(null); return true }
    if (freteOpen) { setFreteOpen(false); return true }
    if (contaOpen) { setContaOpen(false); return true }
    if (infoOpen) { setInfoOpen(false); return true }
    // Fechar a busca também limpa o termo: a barra só existe enquanto
    // `searchOpen`, então um termo mantido ficaria invisível e continuaria
    // filtrando o cardápio (no modo gaveta, trocando a loja inteira de modo)
    // sem nada na tela explicando o porquê.
    if (searchOpen) { setSearchOpen(false); setSearch(''); return true }
    if (tab !== 'home') { setTab('home'); return true }
    // Categoria aberta no modo gaveta é uma camada de navegação como as outras:
    // o voltar tem que devolver pra grade de categorias, não jogar o cliente
    // fora do cardápio.
    if (categoriaAberta) { setCategoriaAberta(null); return true }
    // Promoções no modo gaveta também é uma camada: sem as chips de categoria,
    // o voltar do celular é o irmão do "‹ Todas as categorias" que a vista
    // mostra. Fora da gaveta as chips continuam sendo a saída, e o
    // comportamento de antes fica intacto.
    if (gavetaAtiva && activeCategory === '__promos__') { setActiveCategory(null); return true }
    return false
  }
  // O listener é recriado a cada render pra enxergar o estado atual das camadas;
  // a ref evita prender um closure velho dentro do addEventListener.
  const fecharTopoRef = useRef(fecharCamadaDoTopo)
  fecharTopoRef.current = fecharCamadaDoTopo

  useEffect(() => {
    const marcar = () => window.history.pushState({ menuziaVitrine: true }, '')

    // A sentinela NÃO pode ser plantada no carregamento. O Chrome tem uma
    // "history manipulation intervention": entradas que a página cria antes de
    // receber qualquer interação do usuário são marcadas como puláveis, e o
    // voltar passa por cima delas — foi exatamente o que aconteceu no teste,
    // o primeiro voltar saía do site como se nada tivesse sido empurrado.
    // Depois do primeiro toque a ativação fica "grudada" no documento e todos
    // os pushes seguintes (inclusive os do handler abaixo) valem.
    //
    // Efeito colateral aceitável: quem abriu o cardápio e não tocou em nada
    // ainda sai com um voltar. Não há pedido em risco nesse estado, e prender
    // alguém que nem interagiu seria hostil.
    let armado = false
    const armar = () => {
      if (armado) return
      armado = true
      marcar()
    }

    const aoVoltar = () => {
      // Sem sentinela plantada não há nada nosso pra consumir; e saída
      // autorizada pelo próprio cliente deixa o navegador seguir.
      if (!armado || saindoRef.current) return
      const fechou = fecharTopoRef.current()
      marcar()
      if (!fechou) setSaidaAberta(true)
    }

    // Num celular lento o cliente costuma tocar/rolar ANTES do JS hidratar —
    // esse toque não passa pelo listener abaixo, mas deixa a ativação registrada
    // no documento. Se ela já existe, dá pra plantar a sentinela na hora.
    // (`userActivation` é do Chrome/Edge, que é onde o problema aparece.)
    if (navigator.userActivation?.hasBeenActive) armar()

    window.addEventListener('pointerdown', armar, true)
    window.addEventListener('keydown', armar, true)
    window.addEventListener('popstate', aoVoltar)
    return () => {
      window.removeEventListener('pointerdown', armar, true)
      window.removeEventListener('keydown', armar, true)
      window.removeEventListener('popstate', aoVoltar)
    }
  }, [])

  /** "Sair mesmo assim": libera a guarda e sai de verdade. */
  function sairDaVitrine() {
    setSaidaAberta(false)
    saindoRef.current = true
    // -2 = a sentinela MAIS a entrada da própria vitrine. Um -1 só desfaria a
    // sentinela e devolveria o cliente pra mesma página — ele acharia que o
    // botão não funcionou.
    window.history.go(-2)
    // Cardápio aberto direto num link (sem histórico anterior): não há pra onde
    // ir e a navegação não acontece. Rearma a guarda pra ela não ficar
    // desligada no resto da sessão.
    window.setTimeout(() => { saindoRef.current = false }, 1000)
  }

  // ── Blocos reutilizados no carrinho (aba mobile + painel lateral desktop) ──
  // Numa retirada não existe frete pra ficar grátis — o banner só confunde.
  /**
   * Aviso de entrega grátis: duas linhas, não quatro. Antes eram o título, a
   * barra e mais uma frase repetindo o mesmo — três alturas de texto num cartão
   * que fica em cima da sacola, empurrando os itens para fora da tela no
   * celular. O que o cliente precisa saber é quanto FALTA; o valor do gatilho é
   * detalhe e cabe na mesma linha, em cinza.
   */
  // Repaginado em 2026-10-06: verde da tag de desconto de sempre (fundo #EAFFF5, ícone e barra #24A96A),
  // moto de entrega cheia no estilo do ícone do WhatsApp do rodapé. O texto usa um verde mais fechado do
  // mesmo tom (#137547, 5,5:1) — o #24A96A dá 2,9:1 e não passa no contraste mínimo de 4,5:1.
  const freteGratisBanner = freteGratisAtivo && cart.length > 0 && tipoPedido === 'entrega' ? (
    // 26/10/2026: cartão branco (o bloco verde-menta destoava da sacola), moto em selo redondo, o que falta em
    // negrito e a barra "líquida" da aba Cupons (BarraFluida). Garantida: selo de check, sem barra.
    <div data-testid="frete-gratis" data-atingido={ganhouFreteGratis ? 'sim' : 'nao'} className="mb-3 flex items-center gap-[12px] rounded-[12px] border border-[#E5E8EC] bg-white px-[14px] py-[12px]">
      <span className="flex h-[40px] w-[40px] flex-shrink-0 items-center justify-center rounded-full bg-[#ECFDF3] text-[#16A34A]" aria-hidden="true">
        {ganhouFreteGratis ? <PhSealCheck weight="fill" size={24} /> : <IconeEntregador tamanho={17} />}
      </span>
      <div className="min-w-0 flex-1">
        {ganhouFreteGratis ? (
          <>
            <p className="text-[14px] font-semibold leading-[18px] text-[#1F1F1F]">Entrega grátis garantida</p>
            <p className="mt-[2px] text-[12px] leading-[16px] text-[#5C5C5C]">Seu pedido passou de {brl(freteGratisMinimo ?? 0)}.</p>
          </>
        ) : (
          <>
            <p className="text-[14px] leading-[18px] text-[#3D3D3D]">
              Faltam <span className="font-semibold text-[#15803D]">{brl(Math.max(0, (freteGratisMinimo ?? 0) - subtotal))}</span> para a entrega grátis
            </p>
            <div className="mt-[8px]">
              <BarraFluida fina percentual={(subtotal / (freteGratisMinimo || 1)) * 100} rotulo="Progresso até a entrega grátis" />
            </div>
            <p className="mt-[4px] text-right text-[11px] tabular-nums leading-[14px] text-[#5C5C5C]">{brl(subtotal)} de {brl(freteGratisMinimo ?? 0)}</p>
          </>
        )}
      </div>
    </div>
  ) : null

  /**
   * "Como você quer receber?" — só aparece quando a loja aceita os dois canais.
   * Com um canal só não há decisão a tomar, e um seletor de uma opção só é ruído
   * entre o cliente e o botão de finalizar.
   */
  const canalSelector = aceitaEntrega && aceitaRetirada ? (
    <div className="mb-4">
      <div className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-text-subtle">Como você quer receber?</div>
      <div className="grid grid-cols-2 gap-2">
        {([
          { id: 'entrega' as const, titulo: 'Entrega', desc: 'A gente leva até você' },
          { id: 'retirada' as const, titulo: 'Retirada', desc: 'Você retira no local' },
        ]).map((op) => (
          <button
            key={op.id}
            onClick={() => setTipoPedido(op.id)}
            className={[
              'rounded-lg border p-3 text-left transition-all active:scale-[0.98]',
              tipoPedido === op.id
                ? 'border-[var(--tema-primaria)] bg-[var(--tema-primaria)]/5'
                : 'border-border bg-white hover:border-[var(--tema-primaria)]/40',
            ].join(' ')}
            aria-pressed={tipoPedido === op.id}
          >
            <div className={['text-[14px] font-semibold', tipoPedido === op.id ? 'text-[var(--tema-primaria)]' : 'text-text-main'].join(' ')}>{op.titulo}</div>
            <div className="mt-0.5 text-[12px] leading-snug text-text-subtle">{op.desc}</div>
          </button>
        ))}
      </div>
    </div>
  ) : null

  // Linha do frete nos quatro resumos (sacola mobile, painel desktop, resumo do
  // checkout e revisão). `freteRotulo` só é null quando o número é confiável —
  // é o que impede o "R$ 0,00" aparecer como se fosse entrega grátis.
  const rotuloLinhaFrete = tipoPedido === 'retirada' ? 'Retirada no balcão' : 'Taxa de entrega'
  const valorLinhaFrete = freteRotulo ? (
    <span className="text-text-subtle">{freteRotulo}</span>
  ) : fee === 0 ? (
    <span className="font-semibold text-[#0B7A3E]">{tipoPedido === 'retirada' ? 'Sem taxa' : 'Grátis'}</span>
  ) : (
    <span className="text-text-subtle">{brl(fee)}</span>
  )

  /**
   * Benefício de entrega grátis numa RETIRADA não desconta nada — não existe taxa
   * para zerar —, mas o uso é gasto do mesmo jeito: o cupom conta como usado e o
   * prêmio de fidelidade é resgatado para sempre. O cliente precisa saber antes
   * de fechar o pedido; a escolha continua sendo dele.
   */
  const beneficioInutilNaRetirada =
    tipoPedido === 'retirada' && (recompensaSelecionada?.premioTipo === 'entrega_gratis' || cupomAplicado?.tipo === 'entrega_gratis')

  // Chip do benefício ativo (cupom ou prêmio) — sacola mobile + painel desktop.
  const beneficioBanner = (recompensaSelecionada || cupomAplicado) ? (
    <div className={`mb-4 flex items-center gap-2.5 rounded-lg border px-3.5 py-3 ${beneficioInutilNaRetirada ? 'border-warn bg-warn-bg' : 'border-[#16A34A]/30 bg-[#F0FDF4]'}`}>
      <Gift className={`h-5 w-5 flex-shrink-0 ${beneficioInutilNaRetirada ? 'text-warn' : 'text-[#16A34A]'}`} strokeWidth={2} />
      <div className="min-w-0 flex-1">
        <div className="truncate text-[13px] font-semibold text-[#15803D]">
          {recompensaSelecionada
            ? `Prêmio: ${premioLabelCampanha({ premioTipo: recompensaSelecionada.premioTipo, premioValor: recompensaSelecionada.premioValor }, recompensaSelecionada.premioItemNome)}`
            : `Cupom ${cupomAplicado?.codigo} aplicado${desconto > 0 ? ` – ${brl(desconto)}` : ''}`}
        </div>
        <div className={`text-[12px] ${beneficioInutilNaRetirada ? 'font-semibold text-text-main' : 'truncate text-[#15803D]/80'}`}>
          {beneficioInutilNaRetirada
            ? 'Na retirada não há taxa de entrega, então este benefício não vai descontar nada — e mesmo assim seria consumido. Troque para Entrega ou remova aqui ao lado.'
            : beneficio?.tipo === 'item_gratis'
              ? `Brinde: ${nomeLimpo(beneficio.itemNome) || 'prêmio'}`
              : beneficio?.tipo === 'entrega_gratis'
                ? 'Entrega grátis neste pedido'
                : beneficio?.tipo === 'desconto_percentual'
                  ? `${beneficio.valor ?? 0}% de desconto (-${brl(desconto)})`
                  : `Desconto de ${brl(desconto)}`}
        </div>
      </div>
      <button onClick={removerBeneficio} aria-label="Remover cupom ou prêmio" className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-white text-[13px] text-text-subtle shadow-sm transition-colors hover:text-danger">✕</button>
    </div>
  ) : null

  // "Peça também" (sacola + resumo do checkout desktop): carrossel com foto, preço e "+".
  const orderBumpsBlock = orderBumps.length > 0 ? (
    <div className="mb-[24px]" data-testid="peca-tambem">
      <TituloSecao>Peça também</TituloSecao>
      <div className="-mx-[16px] flex gap-[12px] overflow-x-auto px-[16px] pb-[4px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {orderBumps.map((item) => {
          const preco = item.promocaoPreco ?? item.preco
          const comDesconto = item.promocaoPreco !== null && item.promocaoPreco !== undefined && item.promocaoPreco < item.preco
          const nome = nomeLimpo(item.nomeFormatado ?? item.nome)
          return (
            <div key={item.id} className="w-[120px] flex-shrink-0" data-bump>
              <button onClick={() => quickAddOrderBump(item)} aria-label={`Adicionar ${nome}`} data-canto className="relative block h-[120px] w-[120px] overflow-hidden rounded-[8px] border border-[#EFEFEF]">
                <ProductThumb item={item} size={120} />
                <span className="absolute bottom-[6px] right-[6px] flex h-[30px] w-[30px] items-center justify-center rounded-full bg-white text-[20px] font-semibold leading-none text-[var(--tema-dark)] shadow-md">+</span>
              </button>
              <div className="mt-[6px] flex flex-wrap items-baseline gap-x-[4px]">
                <span className="text-[14px] font-semibold" style={{ color: comDesconto ? VERDE_DESCONTO : '#3D3D3D' }}>{brl(preco)}</span>
                {comDesconto && <span className="text-[11px] line-through" style={{ color: '#737373' }}>{brl(item.preco)}</span>}
              </div>
              <div className="mt-[2px] line-clamp-2 text-[12px] leading-[16px] text-[#5C5C5C]"><NomeItem texto={item.nomeFormatado ?? item.nome} /></div>
            </div>
          )
        })}
      </div>
    </div>
  ) : null

  // Cupons e prêmios que o cliente pode usar agora, aplicáveis com 1 toque na própria sacola.
  // Prêmio de fidelidade = benefício do clube (diamante/selo roxo); cupom da loja = código.
  const premiosSacola = fidelidade?.recompensas.filter((r) => r.podeResgatarHoje) ?? []
  const cuponsSacola = fidelidade?.cuponsPublicos ?? []
  const cuponsBlock = cart.length > 0 && (premiosSacola.length > 0 || cuponsSacola.length > 0) ? (
    <div className="mb-[24px]" data-testid="cupons-sacola">
      <TituloSecao>Cupons disponíveis</TituloSecao>
      <div className="-mx-[16px] flex gap-[10px] overflow-x-auto px-[16px] pb-[4px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {/* 26/10/2026: cartão de uma linha (selo + texto + botão) — antes tinha ~140px de altura.
            Cor pelo tipo do benefício (COR_BENEFICIO); prêmio do clube mantém o diamante roxo. */}
        {premiosSacola.map((r) => {
          const aplicado = recompensaSelecionada?.id === r.id
          const cor = COR_BENEFICIO[r.premioTipo] ?? COR_BENEFICIO.desconto_percentual
          return (
            <div key={r.id} data-cupom-sacola="premio" className={['flex w-[264px] flex-shrink-0 items-center gap-[10px] rounded-[12px] border bg-white p-[10px]', aplicado ? '' : 'border-[#E5E5E5]'].join(' ')} style={aplicado ? { borderColor: cor.forte } : undefined}>
              <span className="flex h-[40px] w-[40px] flex-shrink-0 items-center justify-center rounded-[10px]" style={{ background: cor.claro }} aria-hidden="true"><DiamanteRoxo tamanho={18} /></span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13.5px] font-semibold leading-[18px] text-[#1F1F1F] first-letter:uppercase">{premioLabelCampanha({ premioTipo: r.premioTipo, premioValor: r.premioValor }, r.premioItemNome)}</div>
                <div className="truncate text-[12px] leading-[16px] text-[#5C5C5C]">Clube · {r.campanhaNome}</div>
              </div>
              <button
                onClick={() => (aplicado ? removerBeneficio() : usarRecompensa(r))}
                data-testid={aplicado ? 'cupom-sacola-remover' : 'cupom-sacola-aplicar'}
                className="h-[32px] flex-shrink-0 rounded-full px-[12px] text-[12.5px] font-semibold transition-opacity hover:opacity-90"
                style={aplicado ? { color: cor.forte, boxShadow: `inset 0 0 0 1px ${cor.forte}` } : { background: cor.forte, color: '#fff' }}
              >
                {aplicado ? 'Remover' : 'Aplicar'}
              </button>
            </div>
          )
        })}
        {cuponsSacola.map((c) => {
          const aplicado = cupomAplicado?.codigo === c.codigo
          const cor = COR_BENEFICIO[c.tipo] ?? COR_BENEFICIO.desconto_percentual
          return (
            <div key={c.id} data-cupom-sacola="cupom" className={['flex w-[264px] flex-shrink-0 items-center gap-[10px] rounded-[12px] border bg-white p-[10px]', aplicado ? '' : 'border-[#E5E5E5]'].join(' ')} style={aplicado ? { borderColor: cor.forte } : undefined}>
              <span className="flex h-[40px] w-[40px] flex-shrink-0 items-center justify-center rounded-[10px]" style={{ background: cor.claro, color: cor.forte }} aria-hidden="true">
                <Ticket className="h-[19px] w-[19px]" strokeWidth={2} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13.5px] font-semibold leading-[18px] text-[#1F1F1F]">{labelCupom(c)}</div>
                <div className="truncate text-[12px] leading-[16px] text-[#5C5C5C]">
                  <span className="font-semibold tracking-[0.06em]" style={{ color: cor.texto }}>{c.codigo}</span>
                  {c.valorMinimoPedido != null ? ` · mín. ${brl(c.valorMinimoPedido)}` : ''}
                </div>
              </div>
              <button
                onClick={() => (aplicado ? removerBeneficio() : void aplicarCupomDaAba(c.codigo))}
                disabled={resgatando === c.codigo}
                data-testid={aplicado ? 'cupom-sacola-remover' : 'cupom-sacola-aplicar'}
                className="h-[32px] flex-shrink-0 rounded-full px-[12px] text-[12.5px] font-semibold transition-opacity hover:opacity-90 disabled:opacity-60"
                style={aplicado ? { color: cor.forte, boxShadow: `inset 0 0 0 1px ${cor.forte}` } : { background: cor.forte, color: '#fff' }}
              >
                {resgatando === c.codigo ? '…' : aplicado ? 'Remover' : 'Aplicar'}
              </button>
            </div>
          )
        })}
      </div>
    </div>
  ) : null

  // Benefício já mostrado num cartão "Aplicado" acima: a faixa verde só repetiria (fica só o aviso da retirada).
  const beneficioNosCartoes = Boolean((recompensaSelecionada && premiosSacola.some((r) => r.id === recompensaSelecionada.id)) || (cupomAplicado && cuponsSacola.some((c) => c.codigo === cupomAplicado.codigo)))

  // Quanto o cliente economiza: desconto dos itens em promoção + cupom/prêmio.
  const economiaItens = cart.reduce((soma, l) => { const o = originalDaLinha(l); return o === null ? soma : soma + (o - l.unit * l.qty) }, 0)
  const economia = economiaItens + desconto + cashbackPreview
  const resumoValores = (
    <div className="mb-[16px]" data-testid="resumo-valores">
      <TituloSecao>Resumo de valores</TituloSecao>
      <LinhaValor rotulo="Subtotal" valor={brl(subtotal + economiaItens)} testid="linha-subtotal" />
      {economiaItens > 0 && <LinhaValor rotulo="Descontos nos itens" valor={`-${brl(economiaItens)}`} verde testid="linha-desconto-itens" />}
      {desconto > 0 && (
        <LinhaValor
          rotulo={<span className="inline-flex items-center gap-[4px]">{recompensaSelecionada && <DiamanteRoxo />}{cupomAplicado ? `Cupom ${cupomAplicado.codigo}` : 'Prêmio do clube'}</span>}
          valor={`-${brl(desconto)}`}
          verde
          testid="linha-desconto-cupom"
        />
      )}
      {beneficio?.tipo === 'item_gratis' && <LinhaValor rotulo="Item grátis" valor={nomeLimpo(beneficio.itemNome) || 'prêmio'} verde />}
      {cashbackSaldo > 0 && (
        <LinhaValor
          rotulo={(
            <span className="inline-flex items-center gap-[6px]">
              <span>Cashback{cashbackPreview > 0 ? '' : ' (guardado)'}</span>
              <button type="button" onClick={() => setUsarCashback((v) => !v)} className="text-[11px] font-semibold underline" data-testid="cashback-alternar">
                {usarCashback ? 'não usar agora' : 'usar'}
              </button>
            </span>
          )}
          valor={cashbackPreview > 0 ? `-${brl(cashbackPreview)}` : `${brl(cashbackSaldo)} disponível`}
          verde={cashbackPreview > 0}
          testid="linha-cashback"
        />
      )}
      <LinhaValor rotulo={rotuloLinhaFrete} valor={valorLinhaFrete} testid="linha-frete" />
      <div className="mt-[6px] border-t border-[#EFEFEF] pt-[8px]"><LinhaValor rotulo="Total" valor={brl(total)} forte testid="linha-total" /></div>
    </div>
  )
  const legendaTotal = tipoPedido === 'entrega' && !freteRotulo ? 'Total com entrega' : 'Total'

  // ── Contagens de fidelidade (banner de resgate + badge do ícone Cupons) ───
  const premiosProntosHoje = fidelidade?.recompensas.filter((r) => r.podeResgatarHoje).length ?? 0
  const recompensasDisponiveis = fidelidade?.recompensas.length ?? 0
  const cuponsPublicosCount = fidelidade?.cuponsPublicos.length ?? 0
  // Texto agregado do banner amarelo (UM retângulo só, singular/plural correto).
  const bannerResgateTexto = (() => {
    const partes: string[] = []
    if (premiosProntosHoje > 0) partes.push(`${premiosProntosHoje} ${premiosProntosHoje === 1 ? 'prêmio' : 'prêmios'}`)
    if (cuponsPublicosCount > 0) partes.push(`${cuponsPublicosCount} ${cuponsPublicosCount === 1 ? 'cupom' : 'cupons'}`)
    return partes.length > 0 ? `${partes.join(' e ')} pra resgatar` : null
  })()

  /**
   * Total ORIGINAL da linha quando o item está com desconto (preço riscado na sacola).
   * Só item de preço único: tamanho/sabor têm preço próprio e o desconto não se aplica.
   */
  function originalDaLinha(line: CartLine): number | null {
    if (line.tamanhoNome || line.saborNome) return null
    const it = allItems.find((x) => x.id === line.itemId)
    if (!it || it.promocaoPreco === null || it.promocaoPreco === undefined || !(it.promocaoPreco < it.preco)) return null
    return (line.unit + (it.preco - it.promocaoPreco)) * line.qty
  }

  /**
   * Linha da sacola (padrão iFood): foto, nome, detalhes e preço (o antigo riscado ao lado);
   * à direita o lápis (edita complementos/observação) e o − 1 + — com 1 unidade o − vira lixeira.
   */
  const renderCartLine = (line: CartLine, hasBorder: boolean) => {
    const nome = nomeLimpo(line.name)
    const original = originalDaLinha(line)
    const adicionais = (() => {
      if (line.addons.length === 0) return null
      const contagem = new Map<string, number>()
      for (const a of line.addons) contagem.set(a.nome, (contagem.get(a.nome) ?? 0) + 1)
      return nomeLimpo([...contagem].map(([n, qtd]) => (qtd > 1 ? `${qtd}x ${n}` : n)).join(', '))
    })()
    const conf = conferencia[line.key]
    const fora = !!conf && !conf.ok
    return (
      // 26/10/2026: foto de 72px, nome → detalhes → (preço | lápis + quantidade) numa linha só embaixo.
      <div key={line.key} data-linha-sacola data-indisponivel={fora ? 'sim' : undefined} className={['flex items-stretch gap-[12px] py-[14px]', hasBorder ? 'border-b border-[#EFEFEF]' : ''].join(' ')}>
        <button onClick={() => editCartLine(line)} aria-label={`Editar ${nome}`} disabled={fora} className={['h-[72px] w-[72px] flex-shrink-0 overflow-hidden rounded-[10px] border border-[#EFEFEF]', fora ? 'opacity-40 grayscale' : ''].join(' ')}>
          <ProductThumb item={{ nome, imagemUrl: line.imagemUrl }} size={72} />
        </button>
        <div className="flex min-w-0 flex-1 flex-col">
          <div className={`line-clamp-2 text-[15px] font-semibold leading-[19px] ${fora ? 'text-[#5C5C5C] line-through' : 'text-[#1F1F1F]'}`}>{nome}</div>
          {fora && (
            <div className="mt-[4px] inline-flex rounded-[6px] bg-[#FDECEC] px-[8px] py-[2px] text-[12px] font-semibold text-[#B42318]" data-testid="linha-indisponivel">
              {conf.tipo === 'indisponivel' ? 'Indisponível no momento' : conf.motivo}
            </div>
          )}
          {(line.tamanhoNome || line.saborNome) && (
            <div className="mt-[2px] truncate text-[12px] leading-[16px] text-[#5C5C5C]">{nomeLimpo([line.tamanhoNome, line.saborNome].filter(Boolean).join(' · '))}</div>
          )}
          {(line.bordaNome || line.massaNome) && (
            <div className="mt-[2px] truncate text-[12px] leading-[16px] text-[#5C5C5C]">{nomeLimpo([line.bordaNome, line.massaNome].filter(Boolean).join(', '))}</div>
          )}
          {adicionais && <div className="mt-[2px] line-clamp-2 text-[12px] leading-[16px] text-[#5C5C5C]">{adicionais}</div>}
          {line.obs && <div className="mt-[2px] truncate text-[12px] italic leading-[16px] text-[#5C5C5C]">&ldquo;{line.obs}&rdquo;</div>}
          <div className="mt-auto flex items-center justify-between gap-[8px] pt-[8px]">
            <div className="flex min-w-0 flex-wrap items-baseline gap-x-[6px]">
              <span className="text-[15px] font-semibold" style={{ color: original !== null ? VERDE_DESCONTO : '#1F1F1F' }} data-preco-linha>{brl(line.unit * line.qty)}</span>
              {original !== null && <span className="text-[12px] line-through" style={{ color: '#737373' }} data-preco-antigo>{brl(original)}</span>}
            </div>
            {fora ? (
              <button onClick={() => removerLinha(line.key)} className="flex-shrink-0 rounded-[8px] border border-[#B42318] px-[12px] py-[6px] text-[13px] font-semibold text-[#B42318] hover:bg-[#FDECEC]" data-testid="remover-indisponivel">
                Remover
              </button>
            ) : (
              <div className="flex flex-shrink-0 items-center gap-[6px]">
                <button onClick={() => editCartLine(line)} aria-label={`Editar ${nome}`} data-editar-linha className="flex h-[32px] w-[32px] items-center justify-center rounded-full border border-[#E5E5E5] text-[var(--tema-dark)] hover:bg-[var(--tema-light)]">
                  <Pencil className="h-[15px] w-[15px]" strokeWidth={2} />
                </button>
                <StepperRedondo qtd={line.qty} onMenos={() => changeLineQty(line.key, -1)} onMais={() => changeLineQty(line.key, 1)} lixeiraNoUm rotulo={nome} tamanho={32} />
              </div>
            )}
          </div>
        </div>
      </div>
    )
  }

  // ── Erro ───────────────────────────────────────────────────────────────────
  // Não há mais tela de "carregando" cobrindo tudo: o restaurante chega pronto do
  // servidor, então capa, logo, nome e status pintam já na primeira renderização.
  // Só a área do cardápio espera as queries — ver `cardapioCarregando` abaixo.
  if (error || !restaurante) {
    return (
      <div className="font-loja flex min-h-dvh items-center justify-center bg-[#F3F4F6] p-6">
        <div className="max-w-sm rounded border border-border bg-white p-5 text-center">
          <h1 className="text-sm font-semibold text-danger">Loja indisponível</h1>
          <p className="mt-2 text-[13px] leading-relaxed text-text-subtle">{error}</p>
        </div>
      </div>
    )
  }

  const storeName = restaurante.nome

  // Pedido que ainda está rolando — vira a faixa de acompanhamento no cardápio.
  const pedidoEmAndamento = meusPedidos.find((pedido) => pedidoEstaEmAndamento(pedido, agoraAcompanhamento)) ?? null

  // Prêmio que o cliente já conquistou e pode usar hoje, ainda não aplicado no
  // pedido. É o que o lembrete da sacola oferece em um clique.
  const premioParaUsarNoCarrinho = (!recompensaSelecionada && !cupomAplicado)
    ? (fidelidade?.recompensas.find((r) => r.podeResgatarHoje) ?? null)
    : null

  // Menor taxa de entrega da loja — a informação que o cliente procura primeiro
  // ao abrir "Sobre a loja" ("de quanto sai daqui?").
  const menorTaxaEntrega = bairros.length > 0
    ? Math.min(restaurante.taxaEntregaPadrao, ...bairros.map((b) => b.taxa))
    : restaurante.taxaEntregaPadrao

  // Horário de funcionamento resumido numa pílula: aberta mostra até quando
  // atende; fechada mostra quando volta. Sem grade configurada, some.
  const horarioTexto = restaurante.lojaAberta
    ? restaurante.fechamentoHoraTexto
      ? `Até ${restaurante.fechamentoHoraTexto}`
      : null
    : abreviarProximaAbertura(restaurante.proximaAberturaTexto)

  // Modo gaveta no comando da Home. Uma única flag decide: a grade de
  // categorias renderiza com ela ligada e a lista de seções com ela desligada,
  // então as duas não podem aparecer juntas nem por descuido de condição.
  // A busca desliga a gaveta de propósito — é a saída de quem não quer navegar
  // e precisa varrer o cardápio inteiro.
  const gavetaAtiva = restaurante.layoutCardapio === 'gaveta' && !search.trim()
  // Busca (26/10/2026): sem acento e sem caixa, no nome e na descrição ("hamburguer" acha "Hambúrguer").
  const termoBusca = normalizarBusca(search.trim())
  const gruposDaBusca = termoBusca
    ? groups
        .map((g) => ({ ...g, itens: g.itens.filter((i) => normalizarBusca(`${i.nome} ${i.descricao ?? ''}`).includes(termoBusca)) }))
        .filter((g) => g.itens.length > 0)
    : groups
  const itensDaBusca = termoBusca ? gruposDaBusca.flatMap((g) => g.itens) : []
  // Lado da foto na lista: Ajustes (0152) ou, sem escolha, o tamanho de antes.
  const tamanhoImagem = restaurante.imagemTamanho ?? (restaurante.imagemGrande ? 140 : 120)

  // Categoria aberta já resolvida no grupo (null = grade de cartões, ou modo sem
  // gaveta). Resolver aqui, e não dentro do bloco de render, é o que deixa o
  // rodapé de fim de cardápio enxergar a mesma resposta. Grupo que não existe
  // mais (cardápio recarregado, categoria removida no admin) cai em null e a
  // grade volta — derivado, sem setState durante o render.
  const catGaveta = gavetaAtiva && categoriaAberta !== null
    ? (groups.find((g) => g.id === categoriaAberta) ?? null)
    : null

  // "Dentro" da gaveta: categoria aberta, ou a vista de Promoções. Nessas duas
  // telas o cliente pediu UMA seção do cardápio, e é só isso que ele vê —
  // sem capa, sem barra da loja, sem banner de promoção, sem destaques. O topo
  // inteiro volta quando ele volta pra grade de categorias.
  const gavetaEmTela = gavetaAtiva && (catGaveta !== null || activeCategory === '__promos__')

  // Abrir e fechar cartão volta ao topo: quem rolou a grade e tocou no último
  // cartão cairia no meio da lista da categoria nova, parecendo que a tela não
  // trocou.
  const abrirGaveta = (id: string) => {
    const g = groups.find((x) => x.id === id)
    // Categoria de um item só não tem lista pra mostrar. É o caso das pizzas
    // deste cardápio: a categoria inteira é um produto, e a escolha de verdade
    // é tamanho + sabor. Uma tela intermediária com um cartão sozinho seria um
    // toque a mais pro mesmo lugar, então a ficha abre direto — levando a capa
    // da categoria como foto do topo, que é a imagem que o cliente acabou de
    // tocar.
    if (g && g.itens.length === 1) {
      // A ficha tem foto própria porque o recorte é o oposto do cartão: lá é
      // 5:2, aqui é quase um retrato. Sem foto própria cai na do cartão, que é
      // como funcionava antes de existir a segunda.
      const usaFicha = g.imagemFichaUrl !== null
      openProduct(g.itens[0], {
        capaUrl: usaFicha ? g.imagemFichaUrl : g.imagemUrl,
        capaFoco: usaFicha ? g.imagemFichaFoco : g.imagemFoco,
      })
      return
    }
    setCategoriaAberta(id)
    window.scrollTo({ top: 0 })
  }
  const fecharGaveta = () => { setCategoriaAberta(null); window.scrollTo({ top: 0 }) }

  // Sair da vista de Promoções no modo gaveta. Sem as chips de categoria não
  // há outro botão que devolva o cliente pra grade, então a vista ganha o
  // mesmo "voltar" de uma categoria aberta. `null` basta: o efeito que
  // sincroniza a categoria ativa repõe a primeira do cardápio.
  const fecharPromos = () => { setActiveCategory(null); window.scrollTo({ top: 0 }) }

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <LojaEtiquetasContext.Provider value={etiquetasLoja}>
    <VitrineNovaContext.Provider value={true}>
    <div
      className={`font-loja min-h-dvh bg-[var(--v-fundo)] text-[var(--v-texto)]${restaurante.fonteVitrine !== 'atual' ? ` vitrine-fonte-${restaurante.fonteVitrine}` : ''}${restaurante.designVitrine === 'simples' ? ' vitrine-simples' : ''}`}
      data-fonte-vitrine={restaurante.fonteVitrine}
      style={{ '--tema-primaria': paleta.primaria, '--tema-dark': paleta.dark, '--tema-light': paleta.light, '--tema-from': paleta.from } as React.CSSProperties}
    >
      <style>{`@keyframes toast-pop-top{from{opacity:0;transform:translateY(-10px) scale(.96)}to{opacity:1;transform:translateY(0) scale(1)}}@keyframes ponto-aberta{0%,100%{opacity:1}50%{opacity:.3}}@keyframes cupons-piscar{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.35;transform:scale(1.15)}}`}</style>

      {/* ── Desktop top nav ──────────────────────────────────────────────── */}
      <header className="sticky top-0 z-30 hidden border-b border-border bg-white lg:block">
        <div className="mx-auto flex h-16 max-w-[1280px] items-center gap-2 px-8">
          <div className="flex items-center gap-2.5 font-semibold tracking-tight">
            {restaurante.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={restaurante.logoUrl} alt={storeName} loading="eager" decoding="async" width={32} height={32} className="h-8 w-8 rounded object-cover" />
            ) : (
              <div className="flex h-8 w-8 items-center justify-center rounded bg-gradient-to-br from-[var(--tema-primaria)] to-[var(--tema-dark)] text-sm font-semibold text-white">
                {storeName.charAt(0).toUpperCase()}
              </div>
            )}
            <span className="text-[15px]">{storeName}</span>
          </div>
          <nav className="ml-6 flex items-center gap-1">
            {([
              { id: 'home' as Tab, label: 'Cardápio' },
              { id: 'pedidos' as Tab, label: 'Pedidos' },
              { id: 'cupons' as Tab, label: 'Cupons' },
            ] as const).map((item) => (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={['inline-flex items-center gap-1.5 rounded px-3.5 py-2 text-[13px] font-semibold transition-colors', tab === item.id ? 'bg-[#F3F4F6] text-[var(--tema-primaria)]' : 'text-text-subtle hover:text-text-main'].join(' ')}
              >
                {item.label}
                {/* Badge: prêmios de fidelidade prontos pra resgatar */}
                {item.id === 'cupons' && recompensasDisponiveis > 0 && (
                  <span className="flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#EF4444] px-1 text-[10px] font-semibold leading-none text-white">
                    {recompensasDisponiveis}
                  </span>
                )}
              </button>
            ))}
          </nav>
          <button
            onClick={() => setTab('cart')}
            className={['ml-auto flex items-center gap-2.5 rounded border px-4 py-2 text-[13px] font-semibold transition-colors', tab === 'cart' ? 'border-[var(--tema-primaria)] bg-[var(--tema-primaria)] text-white' : 'border-border bg-white text-text-main hover:border-[var(--tema-primaria)]'].join(' ')}
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current"><path d="M7 18c-1.1 0-1.99.9-1.99 2S5.9 22 7 22s2-.9 2-2-.9-2-2-2zM1 2v2h2l3.6 7.59-1.35 2.45c-.16.28-.25.61-.25.96C5 16.1 6.9 18 9 18h12v-2H9.42c-.14 0-.25-.11-.25-.25l.03-.12.9-1.63H19c.75 0 1.41-.41 1.75-1.03l3.58-6.49c.08-.14.12-.31.12-.48 0-.55-.45-1-1-1H5.21l-.94-2H1zm16 16c-1.1 0-1.99.9-1.99 2s.89 2 1.99 2 2-.9 2-2-.9-2-2-2z" /></svg>
            Sacola
            {cartCount > 0 && <span className="rounded bg-white/20 px-1.5 py-0.5 text-[11px]">{cartCount}</span>}
            {cartCount > 0 && <span>{brl(total)}</span>}
          </button>
        </div>
      </header>

      {/* Espaço embaixo = altura medida do rodapé fixo (celular) ou do botão do WhatsApp (desktop). */}
      <div
        className={["relative mx-auto min-h-dvh max-w-[600px] bg-[#F3F4F6] pb-[var(--rodape-vitrine)] lg:max-w-[1280px]", numeroWaLoja() ? "lg:pb-[64px]" : "lg:pb-6", checkoutOpen ? "max-lg:hidden" : ""].join(" ")}
        style={{ '--rodape-vitrine': `${alturaRodape}px` } as React.CSSProperties}
      >

        {/* ── HOME header: cover banner + profile + search + category nav ── */}
        {tab === 'home' && (
          <>
            {/* Cover banner — no desktop ganha uma faixa colorida (cor do tema da loja) atrás
                e uma moldura branca ao redor, tipo vitrine premium; no mobile fica como sempre foi.
                No modo gaveta a capa não aparece: a primeira tela ali é a
                escolha da categoria, e a capa empurrava os cartões pra baixo
                da dobra sem acrescentar nada à decisão que o cliente precisa
                tomar. A identidade da loja continua na barra logo abaixo. */}
            {!gavetaAtiva && semCapa && (
              // Loja que trabalha sem capa: em vez de inventar uma (colagem de
              // produtos ou degradê do tema), o cardápio começa direto no
              // cabeçalho. Só o que a loja de fato cadastrou aparece.
              <div className="h-[12px] lg:h-10" />
            )}
            {!gavetaAtiva && !semCapa && (
            <div className="relative">
              <div className="absolute inset-x-0 top-0 hidden h-44 bg-gradient-to-br from-[var(--tema-from)] via-[var(--tema-primaria)] to-[var(--tema-dark)] lg:block" />
              <div className="relative lg:mx-8 lg:mt-10 lg:rounded-menuzia lg:bg-white lg:p-1.5 lg:shadow-md">
                {/* 2:1 no celular: a capa é o primeiro contato do cliente com a
                    loja, e a tarja de 112px que havia aqui (3,5:1) não cumpria
                    esse papel. O desktop segue na altura fixa de sempre. */}
                {/* A proporção fixa só vale enquanto a tela é estreita: num
                    tablet de 768 px o 2:1 daria 384 px de capa e empurraria o
                    primeiro produto pra fora da tela. De 640 px pra cima a
                    altura passa a ser fixa. */}
                <div className="relative z-0 aspect-[2/1] w-full overflow-hidden sm:aspect-auto sm:h-64 lg:h-80 lg:rounded-menuzia">
                  {/* Capa da loja: é o LCP da vitrine — carrega cedo e com
                      prioridade alta. Só existe aqui porque `semCapa` já tirou
                      o bloco inteiro quando a loja não cadastrou banner. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={restaurante.bannerUrl!}
                    // Celular estreito baixa a variante de 800 px; o desktop
                    // continua na de 1600 px. Loja sem a variante cai no src.
                    {...(srcSetCapa(restaurante.bannerUrl, restaurante.bannerMobileUrl) ? { srcSet: srcSetCapa(restaurante.bannerUrl, restaurante.bannerMobileUrl), sizes: TAMANHOS_CAPA } : {})}
                    alt={storeName}
                    loading="eager"
                    decoding="async"
                    fetchPriority="high"
                    className="h-full w-full object-cover"
                    style={{ objectPosition: objectPosition(restaurante.bannerFoco) }}
                  />
                </div>
              </div>
            </div>
            )}

            {/* Barra única da loja: logo + nome/status + busca/info (de ponta a ponta).
                Dentro de uma categoria da gaveta ela some junto com o resto do
                topo — ali a tela é só os itens daquela seção. */}
            {/* No celular, tudo abaixo da capa vive sobre uma folha branca única
                de cantos arredondados, que sobe 24px sobre a foto — é o gesto da
                referência, e é ele que emenda loja, categorias e cardápio num
                bloco só em vez de ilhas brancas sobre cinza. No desktop a folha
                não existe: lá a página é de duas colunas. */}
            {!gavetaEmTela && (
            <div className={[
              'relative z-10 px-[16px] lg:px-8',
              // Sem capa não há o que encavalar: a folha começa rente ao topo.
              gavetaAtiva ? '' : semCapa ? 'bg-white pt-[16px] lg:bg-transparent lg:pt-0' : '-mt-[24px] rounded-t-[24px] bg-white pt-[12px] lg:mt-0 lg:rounded-none lg:bg-transparent lg:pt-0',
            ].join(' ')}>
              {/* Logo grande e o texto do lado ocupando a mesma altura: nome,
                  status, tempo/nota e endereço somam a altura da logo. */}
              <div className={[
                'flex items-center gap-[12px] sm:gap-4',
                // Sobre a folha branca o cartão seria um branco dentro de outro:
                // a moldura só volta no desktop, onde não há folha.
                'lg:rounded-[12px] lg:border lg:border-[var(--v-borda)] lg:bg-white lg:p-3.5 lg:shadow-sm',
                gavetaAtiva ? 'mt-3 rounded-[12px] border border-[var(--v-borda)] bg-white p-[12px] shadow-sm' : semCapa ? '' : 'lg:-mt-10',
              ].join(' ')}>
                <div className="h-[64px] w-[64px] flex-shrink-0 overflow-hidden rounded-[14px] bg-[var(--v-placeholder)] ring-1 ring-black/[0.06] sm:h-[88px] sm:w-[88px] sm:rounded-[12px] lg:h-[96px] lg:w-[96px]">
                  {restaurante.logoUrl ? (
                    // Logo da loja fica acima da dobra em todos os breakpoints: sem lazy.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={restaurante.logoUrl} alt={storeName} loading="eager" decoding="async" className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[var(--tema-primaria)] to-[var(--tema-dark)] text-2xl font-semibold text-white sm:text-3xl">
                      {storeName.charAt(0).toUpperCase()}
                    </div>
                  )}
                </div>
                {/* Hierarquia (26/10/2026): nome em destaque → endereço → etiqueta de status (+ tempo/nota).
                    Antes o status vinha acima do nome, em 11px, e o nome tinha o mesmo corpo de um item. */}
                <div className="min-w-0 flex-1">
                  <h1 className="line-clamp-2 text-[18px] font-semibold leading-[22px] tracking-[-0.01em] text-[var(--v-texto)] sm:text-[20px] sm:leading-[26px] lg:text-[24px] lg:leading-[30px]">{storeName}</h1>
                  {/* Cabeçalho configurável (0214): o que a loja desligou em Perfil some, sem deixar buraco. */}
                  {cab.endereco && (restaurante.bairro || restaurante.cidade) && (
                    <p className="mt-[4px] flex min-w-0 items-center gap-[4px] text-[13px] leading-[18px] text-[var(--v-secundario)]">
                      <MapPin className="h-[14px] w-[14px] flex-shrink-0" strokeWidth={2} aria-hidden="true" />
                      <span className="truncate">{capitalizarTexto([restaurante.bairro, restaurante.cidade].filter(Boolean).join(', '))}</span>
                    </p>
                  )}
                  {(cab.status || cab.tempo || (cab.avaliacao && restaurante.avaliacaoNota !== null && restaurante.avaliacaoQtd !== null)) && (
                  <div className="mt-[8px] flex flex-wrap items-center gap-x-[10px] gap-y-[6px] text-[12px] leading-[16px]">
                    {/* Aberta: verde, com o ponto pulsando. Fechada: vermelho, com a próxima abertura, sem pulsar. */}
                    {!cab.status ? null : restaurante.lojaAberta ? (
                      <span className="inline-flex items-center gap-[6px] rounded-full bg-[#E9F7EF] px-[8px] py-[3px] font-semibold text-[var(--v-aberto)]" data-testid="status-aberta">
                        {/* Pontinho verde piscando suave (para com "reduzir movimento"). */}
                        <span className="inline-flex h-[7px] w-[7px] flex-shrink-0 rounded-full bg-[var(--v-aberto)] [animation:ponto-aberta_1.6s_ease-in-out_infinite] motion-reduce:[animation:none]" />
                        {restaurante.fechamentoHoraTexto ? `Aberta até ${restaurante.fechamentoHoraTexto}` : 'Aberta agora'}
                      </span>
                    ) : restaurante.somenteAgendado ? (
                      <span className="inline-flex min-w-0 items-center gap-[6px] rounded-full bg-[var(--v-acao-bg)] px-[8px] py-[3px] font-semibold text-[var(--v-acao)]" data-testid="status-somente-agendado">
                        <span className="h-[7px] w-[7px] flex-shrink-0 rounded-full bg-[var(--v-acao)]" />
                        <span className="truncate">Só pedidos agendados{restaurante.abrimosTexto ? ` · ${restaurante.abrimosTexto}` : ''}</span>
                      </span>
                    ) : (
                      <span className="inline-flex min-w-0 items-center gap-[6px] rounded-full bg-[#FDECEC] px-[8px] py-[3px] font-semibold text-[#B91C1C]">
                        <span className="h-[7px] w-[7px] flex-shrink-0 rounded-full bg-[#B91C1C]" />
                        <span className="truncate">{/* Abertura no mesmo dia já vem como "Abre 18:30" (a pílula do rodapé usa
                            assim); aqui o verbo é nosso, então tira o dele pra não virar "abre abre". */}
                        {horarioTexto ? `Fechada · abre ${horarioTexto.toLowerCase().replace(/^abre\s+/, '')}` : 'Fechada agora'}</span>
                      </span>
                    )}
                    {cab.tempo && (
                      <span className="inline-flex flex-shrink-0 items-center gap-1 font-medium text-petrol">
                        <Truck className="h-3.5 w-3.5 flex-shrink-0" strokeWidth={2.5} /> 30–45 min
                      </span>
                    )}
                    {cab.avaliacao && restaurante.avaliacaoNota !== null && restaurante.avaliacaoQtd !== null && (
                      <span className="inline-flex flex-shrink-0 items-center gap-1 font-medium text-petrol">
                        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 flex-shrink-0 fill-petrol"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" /></svg>
                        {formatarNota(restaurante.avaliacaoNota)}
                        <span className="font-medium text-text-subtle">({restaurante.avaliacaoQtd})</span>
                      </span>
                    )}
                  </div>
                  )}
                </div>
                {/* Lado a lado e redondos, no topo do bloco: o nome agora quebra em duas linhas em vez de ser cortado. */}
                <div className="flex flex-shrink-0 items-center gap-[8px] self-start">
                  <button
                    // Fechar pelo mesmo botão limpa o termo, igual ao × da barra:
                    // termo invisível seguiria filtrando o cardápio.
                    onClick={() => { if (searchOpen) setSearch(''); setSearchOpen(!searchOpen) }}
                    className="flex h-[38px] w-[38px] items-center justify-center rounded-full border border-[var(--v-borda)] bg-white transition-colors hover:bg-[#F3F4F6] sm:h-10 sm:w-10"
                    aria-label="Buscar no cardápio"
                  >
                    <svg viewBox="0 0 24 24" className="h-[17px] w-[17px] flex-shrink-0 fill-text-subtle/70">
                      <path d="M15.5 14h-.79l-.28-.27a6.5 6.5 0 10-.7.7l.27.28v.79l5 4.99L20.49 19zm-6 0A4.5 4.5 0 119.5 5a4.5 4.5 0 010 9z" />
                    </svg>
                  </button>
                  <button
                    onClick={() => setInfoOpen(true)}
                    className="flex h-[38px] w-[38px] items-center justify-center rounded-full border border-[var(--v-borda)] bg-white transition-colors hover:bg-[#F3F4F6] sm:h-10 sm:w-10"
                    aria-label="Informações da loja"
                  >
                    <svg viewBox="0 0 24 24" className="h-[17px] w-[17px] flex-shrink-0 fill-text-subtle/70">
                      <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z" />
                    </svg>
                  </button>
                </div>
              </div>

              {/* Linha de conta: entrar fica à esquerda, logo abaixo dos dados da
                  loja, e a chamada de benefícios à direita. É o primeiro pedido
                  que a tela faz ao cliente — identificar-se agora é o que traz
                  endereço salvo, histórico e cupom, e evita o login no meio do
                  checkout, onde ele desiste. Some quando já está identificado. */}
              {/* Menu de 4 botões não tem Perfil: quem já entrou acha a conta aqui. */}
              {perfilCliente && (restaurante.menuVitrine === 'botoes' || bannerResgateTexto) && (
                <div className="mt-[12px] flex items-center justify-between gap-[12px]">
                  {restaurante.menuVitrine === 'botoes' ? (
                    <button
                      onClick={() => setContaOpen(true)}
                      className="-ml-1 inline-flex flex-shrink-0 items-center gap-[6px] rounded px-1 py-1 text-[12px] font-semibold leading-[16px] text-[var(--v-acao)] transition-opacity hover:opacity-80 lg:invisible"
                      data-testid="minha-conta"
                    >
                      Minha conta
                      <ChevronRight className="h-3.5 w-3.5" strokeWidth={2.5} />
                    </button>
                  ) : <span />}
                  {bannerResgateTexto && (
                    <FaixaResgate onClick={() => { setTab('cupons'); setDestacarCupons(true); window.scrollTo({ top: 0 }) }}>
                      {bannerResgateTexto}
                    </FaixaResgate>
                  )}
                </div>
              )}
              {!perfilCliente && (
                <div className="mt-[12px] flex items-center justify-between gap-[12px]">
                  <button
                    onClick={() => setContaOpen(true)}
                    className="-ml-1 inline-flex items-center gap-[6px] rounded px-1 py-1 text-[12px] font-semibold leading-[16px] text-[var(--v-acao)] transition-opacity hover:opacity-80"
                  >
                    Fazer login
                    <ChevronRight className="h-3.5 w-3.5" strokeWidth={2.5} />
                  </button>
                  {recompensasDisponiveis + cuponsPublicosCount > 0 && (
                    <button
                      onClick={() => setTab('cupons')}
                      className="inline-flex items-center gap-[6px] rounded-full bg-[var(--v-acao-bg)] px-[12px] py-[6px] text-[12px] font-semibold leading-[16px] text-[var(--v-acao)]"
                    >
                      <Gift className="h-3.5 w-3.5" strokeWidth={2.2} />
                      Aproveite benefícios!
                    </button>
                  )}
                </div>
              )}
            </div>
            )}

            {/* Busca (26/10/2026): pílula fixa no topo enquanto aberta, texto em 16px (sem zoom no iPhone),
                limpar dentro do campo e "Cancelar" ao lado. Vazia, sugere os pratos mais pedidos. */}
            {searchOpen && (
              <div className="sticky top-0 z-20 bg-white px-[16px] pb-[10px] pt-[10px] lg:top-16 lg:bg-transparent lg:px-8" data-testid="busca-vitrine">
                <div className="flex items-center gap-[10px]">
                  <label className="flex h-[44px] min-w-0 flex-1 items-center gap-[8px] rounded-full bg-[#F2F3F5] px-[14px] ring-[var(--tema-primaria)] focus-within:bg-white focus-within:ring-2">
                    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] flex-shrink-0 fill-[#6B7280]" aria-hidden="true">
                      <path d="M15.5 14h-.79l-.28-.27a6.5 6.5 0 10-.7.7l.27.28v.79l5 4.99L20.49 19zm-6 0A4.5 4.5 0 119.5 5a4.5 4.5 0 010 9z" />
                    </svg>
                    <input
                      autoFocus
                      type="search"
                      enterKeyHint="search"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Buscar pratos e bebidas"
                      aria-label="Buscar no cardápio"
                      className="h-full min-w-0 flex-1 border-none bg-transparent text-[16px] text-[var(--v-texto)] outline-none placeholder:text-[#8A8F98] [&::-webkit-search-cancel-button]:hidden"
                    />
                    {search && (
                      <button type="button" onClick={() => setSearch('')} aria-label="Limpar busca" className="flex h-[22px] w-[22px] flex-shrink-0 items-center justify-center rounded-full bg-[#9CA3AF] text-white">
                        <svg viewBox="0 0 16 16" className="h-[10px] w-[10px]" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" /></svg>
                      </button>
                    )}
                  </label>
                  <button type="button" onClick={() => { setSearch(''); setSearchOpen(false) }} className="flex-shrink-0 text-[14px] font-semibold text-[var(--v-texto)]">
                    Cancelar
                  </button>
                </div>
                {!search.trim() && destaques.length > 0 && (
                  <div className="mt-[12px]">
                    <div className="mb-[8px] text-[12px] font-semibold text-[#6B7280]">Destaques</div>
                    <div className="flex flex-wrap gap-[8px]">
                      {destaques.slice(0, 6).map((i) => (
                        <button key={i.id} type="button" onClick={() => setSearch(nomeLimpo(i.nome))} className="rounded-full border border-[var(--v-borda)] bg-white px-[12px] py-[6px] text-[13px] text-[var(--v-texto)] transition-colors hover:bg-[#F3F4F6]">
                          {nomeLimpo(i.nome)}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {search.trim() && (
                  <div className="mt-[10px] text-[12px] text-[#6B7280]" aria-live="polite" data-testid="busca-contagem">
                    {itensDaBusca.length === 0 ? 'Nenhum resultado' : `${itensDaBusca.length} ${itensDaBusca.length === 1 ? 'resultado' : 'resultados'} para “${search.trim()}”`}
                  </div>
                )}
              </div>
            )}

            {/* Duas colunas no desktop: cardápio à esquerda + sacola fixa à direita */}
            <div className="lg:flex lg:items-start lg:gap-8 lg:px-8">
            {/* No celular o cardápio é uma folha branca contínua da barra de
                categorias até o último item — como na referência. Alternar
                branco e cinza a cada seção cortava a lista em faixas e fazia
                cada categoria parecer um bloco solto. No desktop o fundo volta
                a ser o da página, porque ali a sacola divide a tela. */}
            <div className="min-w-0 flex-1 bg-white lg:bg-transparent">
            {/* Category nav.
                No modo gaveta as chips de categoria somem: quem escolhe
                categoria ali é o cartão, e repetir a mesma lista numa barra
                horizontal em cima duplica a navegação. A chip de Promoções
                fica — sem ela os itens em promoção não teriam nenhuma porta de
                entrada nesse modo — e a barra inteira some quando a loja não
                tem promoção. */}
            {!searchOpen && (!gavetaAtiva || (promoItems.length > 0 && !gavetaEmTela)) && (
            <div className="sticky top-0 z-10 flex gap-[20px] overflow-x-auto border-b border-[var(--v-borda)] bg-white px-[16px] pt-[8px] [scrollbar-width:none] lg:top-16 lg:mt-3 lg:px-0">
              {promoItems.length > 0 && (
                <button
                  onClick={() => setActiveCategory('__promos__')}
                  // Cores da tag de desconto (ESTILO_DESCONTO: #EAFFF5 / #24A96A); acende só quando ativa.
                  data-chip-promocoes
                  className={[ABA, activeCategory === '__promos__' ? ABA_ATIVA : ABA_INATIVA].join(' ')}
                >
                  <span className="inline-flex -rotate-45 text-[#24A96A]"><IconeTagSvg nome="ticket" tamanho={15} /></span>
                  Promoções
                </button>
              )}
              {!gavetaAtiva && groups.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => {
                    setActiveCategory(cat.nome)
                    document.getElementById(`sec-${cat.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                  }}
                  className={[ABA, activeCategory === cat.nome ? ABA_ATIVA : ABA_INATIVA].join(' ')}
                >
                  {cat.nome}
                </button>
              ))}
            </div>
            )}

            {/* Faixa promocional — DEPOIS das categorias, não antes. Acima dela,
                empurrava o trilho de categorias e o primeiro produto para baixo
                da dobra: o cliente abria o cardápio e via um anúncio no lugar da
                comida. Aqui ela é a primeira coisa dentro do cardápio, que é
                onde um anúncio é lido sem atrapalhar quem já sabe o que quer. */}
            {(bannerPromo.tipo !== 'nenhum' || slidesPromo.length > 0) && !gavetaEmTela && !searchOpen && (
              <div className="mx-[16px] mt-[16px] lg:mx-8">
                {slidesPromo.length === 0 && bannerPromo.tipo === 'texto' ? (
                  // Aviso escrito pela loja, para quem não tem arte pronta. Usa a
                  // cor do tema para pertencer à loja, e não parecer erro do app.
                  <AvisoVitrine texto={bannerPromo.texto} estilo={restaurante.avisoEstilo ?? AVISO_PADRAO} />
                ) : (
                  <CarrosselPromo
                    slides={slidesPromo}
                    foco={objectPosition(restaurante.bannerPromoFoco)}
                    ratio={(FORMATOS_BANNER.find((f) => f.valor === restaurante.bannerPromoFormato) ?? FORMATOS_BANNER[0]!).ratio}
                  />
                )}
              </div>
            )}

            {/* Pedido em andamento: enquanto a cozinha trabalha, o cliente
                acompanha sem sair do cardápio (e volta a pedir sem perder o fio). */}
            {pedidoEmAndamento && !gavetaEmTela && (
              <div className="px-4 pt-3 lg:px-0">
                <button
                  onClick={() => setPedidoDetalhe(pedidoEmAndamento)}
                  className="flex w-full items-center gap-3 rounded-md border border-border bg-white px-3.5 py-3 text-left shadow-sm transition-all hover:shadow-md active:scale-[0.99]"
                >
                  <span className={['flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full', (STATUS_PEDIDO_INFO[pedidoEmAndamento.status]?.cls ?? 'bg-[#F3F4F6]')].join(' ')}>
                    <Truck className="h-[18px] w-[18px]" strokeWidth={2.2} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13.5px] font-semibold leading-tight text-text-main">
                      Pedido #{pedidoEmAndamento.numero} · {STATUS_PEDIDO_INFO[pedidoEmAndamento.status]?.label ?? 'Em andamento'}
                    </span>
                    <span className="mt-0.5 block text-[12px] text-text-subtle">
                      {pedidoEmAndamento.status === 'pronto' && pedidoEmAndamento.tipo === 'retirada'
                        ? 'Pronto para retirada — pode vir buscar'
                        : pedidoEmAndamento.status === 'em_rota'
                          ? 'Saiu para entrega — chega já'
                          : 'Acompanhe o preparo em tempo real'}
                    </span>
                  </span>
                  <span className="flex-shrink-0 text-[12px] font-semibold uppercase tracking-wide text-[var(--tema-primaria)]">Ver</span>
                </button>
              </div>
            )}

            <ConviteApp slug={slug} nomeLoja={restaurante.nome} visivel={tab === 'home' && !checkoutOpen && !productSheet && !search.trim() && catGaveta === null} />

            {/* Destaques. Dentro de uma categoria aberta da gaveta não aparece:
                ali a tela é daquela categoria, e os destaques ficariam por cima
                dela como se fossem parte da lista (mesma razão do rodapé). */}
            {destaques.length > 0 && activeCategory !== '__promos__' && !search.trim() && catGaveta === null && (
              <div className="pb-1 pt-[4px] lg:px-0" data-testid="mais-pedidos">
                {/* REF-DESTAQUES: título centralizado como os das seções; carrossel horizontal,
                    foto quadrada do MESMO tamanho da foto da lista (120 px; 140 com "imagem
                    grande" — pedido do dono, 2026-10-01), nome em até 2 linhas e "A partir de"
                    quando o preço varia. */}
                <h2 className="my-[16px] px-[16px] text-center text-[16px] font-semibold leading-[24px] text-[var(--v-titulo)]">{ROTULO_DESTAQUES}</h2>
                <div className={`flex snap-x snap-mandatory scroll-px-[16px] items-start gap-[10px] overflow-x-auto scroll-smooth px-[16px] pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:grid lg:snap-none lg:gap-4 lg:overflow-visible lg:px-0 ${restaurante.imagemGrande ? 'lg:grid-cols-[repeat(auto-fill,140px)]' : 'lg:grid-cols-[repeat(auto-fill,120px)]'}`}>
                  {destaques.map((item) => (
                    <ProductCard key={item.id} item={item} onClick={() => openProduct(item)} className="w-[150px] flex-shrink-0 snap-start" compact />
                  ))}
                </div>
              </div>
            )}

            {/* Promo filter view */}
            {activeCategory === '__promos__' && (
              <div className="px-4 pb-1 pt-4 lg:px-0">
                {gavetaAtiva && (
                  <button
                    onClick={fecharPromos}
                    className="mb-3 flex items-center gap-1.5 text-[13px] font-semibold text-text-subtle"
                  >
                    <span aria-hidden>‹</span> Todas as categorias
                  </button>
                )}
                <div className="mb-3 flex items-center gap-2">
                  <h2 className="text-[17px] font-semibold tracking-tight">Promoções</h2>
                  <span className="text-[12px] font-semibold text-[#15803D]" data-contador-promocoes>{promoItems.length} {promoItems.length === 1 ? 'item' : 'itens'}</span>
                </div>
                <ItemsGrid items={promoItems} layout={restaurante.layoutCardapio} onSelect={(i) => openProduct(i, gavetaAtiva ? { capaUrl: null, capaFoco: FOCO_PADRAO } : undefined)} tamanhoImagem={tamanhoImagem} />
              </div>
            )}

            {/* Cardápio ainda a caminho: o cabeçalho acima já está pintado. */}
            {loading && (
              <div className="px-4 py-16 text-center text-sm text-text-subtle lg:px-0">Carregando cardápio…</div>
            )}

            {/* Cardápio sem nenhum item visível hoje (todos fora do dia/horário, só do salão
                ou sem categoria): antes a página ficava em branco e o lojista achava que o
                cadastro tinha falhado (Ferraz, 02/11). */}
            {!loading && groups.length === 0 && (
              <div className="px-4 py-16 text-center text-[14px] leading-[20px] text-[#5C5C5C] lg:px-0">Nenhum item disponível no cardápio hoje.</div>
            )}

            {/* Modo gaveta: a grade de categorias ocupa o lugar da lista de
                seções, e abrir um cartão troca a grade pelos itens daquela
                categoria. */}
            {!loading && activeCategory !== '__promos__' && gavetaAtiva && (
              catGaveta === null ? (
                <CategoriasGaveta grupos={groups} onAbrir={abrirGaveta} />
              ) : (
                <div className="px-4 pb-1 pt-4 lg:px-0">
                  <button
                    onClick={fecharGaveta}
                    className="mb-3 flex items-center gap-1.5 text-[13px] font-semibold text-text-subtle"
                  >
                    <span aria-hidden>‹</span> Todas as categorias
                  </button>
                  <h2 className="mb-3 text-[17px] font-semibold tracking-tight">{catGaveta.nome}</h2>
                  {/* `layout="categoria"` fixo: dentro da categoria aberta a
                      grade de cartões é a apresentação certa. 'gaveta' é modo de
                      navegação, não layout de grade de itens. */}
                  {/* Item aberto de dentro de uma categoria da gaveta também
                      recebe a ficha do modo gaveta — só que com a foto do
                      próprio item, que aqui o cliente acabou de ver no cartão. */}
                  <ItemsGrid items={catGaveta.itens} layout="categoria" onSelect={(i) => openProduct(i, { capaUrl: null, capaFoco: FOCO_PADRAO })} tamanhoImagem={tamanhoImagem} />
                </div>
              )
            )}

            {/* Regular categories (or search results) */}
            {!loading && activeCategory !== '__promos__' && !gavetaAtiva &&
              gruposDaBusca.map((cat) => (
                <div key={cat.id} id={`sec-${cat.id}`} className="pb-1 pt-2 lg:px-0">
                  {/* Título centralizado, 16/600: na referência ele funciona como
                      divisória entre blocos de produtos, não como manchete. */}
                  <h2 className="my-[16px] px-[16px] text-center text-[16px] font-semibold leading-[24px] text-[var(--v-titulo)]">{cat.nome}</h2>
                  <ItemsGrid items={cat.itens} layout={restaurante.layoutCardapio} onSelect={openProduct} tamanhoImagem={tamanhoImagem} />
                </div>
              ))}
            {termoBusca && itensDaBusca.length === 0 && (
              <div className="flex flex-col items-center px-[24px] py-[48px] text-center" data-testid="busca-vazia">
                <span className="flex h-[56px] w-[56px] items-center justify-center rounded-full bg-[#F2F3F5]" aria-hidden="true">
                  <svg viewBox="0 0 24 24" className="h-[26px] w-[26px] fill-[#9CA3AF]"><path d="M15.5 14h-.79l-.28-.27a6.5 6.5 0 10-.7.7l.27.28v.79l5 4.99L20.49 19zm-6 0A4.5 4.5 0 119.5 5a4.5 4.5 0 010 9z" /></svg>
                </span>
                <p className="mt-[14px] text-[15px] font-semibold text-[var(--v-texto)]">Nada encontrado para “{search.trim()}”</p>
                <p className="mt-[4px] max-w-[280px] text-[13px] leading-[19px] text-[var(--v-secundario)]">Confira a grafia ou tente uma palavra mais curta, como “burger” ou “batata”.</p>
                <button type="button" onClick={() => setSearch('')} className="mt-[16px] rounded-full border border-[var(--v-borda)] px-[16px] py-[8px] text-[13px] font-semibold text-[var(--v-texto)] hover:bg-[#F3F4F6]">
                  Limpar busca
                </button>
              </div>
            )}

            {/* Sem bloco de "fim do cardápio" (P8, 2026-10-04): a lista termina no último
                item e o espaço abaixo é só a altura medida do que fica fixo embaixo
                (sacola + WhatsApp + menu, com a área segura) — ver `alturaRodape`. */}
            </div>

            {/* Sacola fixa à direita (desktop) */}
            <aside className="hidden w-[380px] flex-shrink-0 lg:block">
              <div className="sticky top-20 pt-4">
                <div className="overflow-hidden rounded-lg border border-border bg-white shadow-sm">
                  <div className="flex items-center justify-between border-b border-border px-4 py-3.5">
                    <span className="text-[15px] font-semibold">Sua sacola</span>
                    {cartCount > 0 && (
                      <span className="rounded-full bg-[var(--tema-primaria)] px-2.5 py-0.5 text-[11px] font-semibold text-white">
                        {cartCount} {cartCount === 1 ? 'item' : 'itens'}
                      </span>
                    )}
                  </div>
                  {cart.length === 0 ? (
                    <div className="px-4 py-12 text-center">
                      <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#F3F4F6] text-2xl">🛍️</div>
                      <p className="text-[13px] font-semibold text-text-main">Sua sacola está vazia</p>
                      <p className="mt-1 text-[12px] text-text-subtle">Adicione itens do cardápio ao lado.</p>
                    </div>
                  ) : (
                    <>
                      <div className="max-h-[34vh] overflow-y-auto">
                        {cart.map((line, i) => renderCartLine(line, i < cart.length - 1))}
                      </div>
                      <div className="border-t border-border p-4">
                        {canalSelector}
                        {freteGratisBanner}
                        {beneficioBanner}
                        <div className="mb-3 space-y-1.5 text-[13px]">
                          <div className="flex items-center justify-between text-text-subtle"><span>Subtotal</span><span>{brl(subtotal)}</span></div>
                          {desconto > 0 && (
                            <div className="flex items-center justify-between font-semibold text-[#16A34A]"><span>Desconto</span><span>-{brl(desconto)}</span></div>
                          )}
                          <div className="flex items-center justify-between">
                            <span className="text-text-subtle">{rotuloLinhaFrete}</span>
                            {valorLinhaFrete}
                          </div>
                          <div className="flex items-center justify-between pt-1 text-[15px] font-semibold"><span>Total</span><span className="text-[#16A34A]">{brl(total)}</span></div>
                        </div>
                        {tipoPedido === 'entrega' && freteRotulo !== null && (
                        <button
                          onClick={() => setFreteOpen(true)}
                          className="mb-2.5 flex w-full items-center justify-center gap-2 rounded-lg border border-border bg-white px-4 py-2.5 text-[12px] font-semibold text-text-main transition-all hover:border-[var(--tema-primaria)] hover:text-[var(--tema-primaria)] active:scale-[0.98]"
                        >
                          <Truck className="h-4 w-4" strokeWidth={2} />
                          Calcular taxa de entrega
                        </button>
                        )}
                        {avisoMista()}
                        {bloqueioSacola && <p className="mb-2 rounded-[6px] bg-[#FDECEC] px-3 py-2 text-[12.5px] font-semibold text-[#B42318]" data-testid="bloqueio-sacola">{bloqueioSacola}</p>}
                        <button
                          disabled={(!restaurante.lojaAberta && !restaurante.somenteAgendado && !soEncomenda) || !!bloqueioSacola || sacolaMista}
                          onClick={() => {
                            if (!clienteSessao) { checkoutAposLogin.current = 0; setContaOpen(true); showToast('Entre com seu telefone para finalizar o pedido.'); return }
                            // Desktop entra pelo resumo (step 0) — inclui o "Peça também".
                            setCheckoutOpen(true); setCheckoutMinStep(0); setCheckoutStep(0); setCheckoutError(null)
                          }}
                          className="flex w-full items-center justify-between rounded-lg bg-[#0B7A3E] px-4 py-3.5 text-[14px] font-semibold text-white shadow-sm transition-all hover:bg-[#096634] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <span>Continuar</span>
                          <span>{brl(total)}</span>
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </aside>
            </div>
          </>
        )}

        {/* ── Topo da sacola (padrão iFood): voltar, "SACOLA" e "Limpar" ── */}
        {tab === 'cart' && (
          <div className="flex h-[56px] items-center border-b border-[#EFEFEF] bg-white px-[8px] lg:mx-auto lg:mt-[24px] lg:max-w-[600px] lg:rounded-t-[12px] lg:border lg:border-[#EFEFEF]" data-testid="topo-sacola">
            <button onClick={() => setTab('home')} aria-label="Voltar ao cardápio" className="flex h-[40px] w-[40px] items-center justify-center rounded-full text-[var(--tema-dark)] hover:bg-[var(--tema-light)]">
              <ChevronLeft className="h-[24px] w-[24px]" strokeWidth={2.2} />
            </button>
            <h1 className="flex-1 text-center text-[14px] font-semibold uppercase tracking-[0.08em] text-[#3D3D3D]">Sacola</h1>
            {cart.length > 0 ? (
              <button onClick={() => setConfirmarLimpar(true)} className="h-[40px] min-w-[56px] px-[8px] text-[14px] font-semibold text-[var(--tema-dark)]" data-testid="limpar-sacola">Limpar</button>
            ) : <span className="w-[56px]" />}
          </div>
        )}

        {/* Loja fechada: aviso no ALTO da sacola, grudado, e não espremido entre
            os dois botões do rodapé. Lá embaixo ele só era lido depois de o
            cliente montar o pedido inteiro e tentar finalizar — tarde demais.
            Aqui ele é a primeira coisa da tela, e continua visível enquanto o
            cliente rola a sacola. */}
        {tab === 'cart' && !restaurante.lojaAberta && restaurante.somenteAgendado && (
          <div className="sticky top-0 z-20 flex items-start gap-2.5 border-b border-[var(--v-acao)]/25 bg-[var(--v-acao-bg)] px-4 py-3 shadow-sm" data-testid="faixa-somente-agendado">
            <Clock className="mt-[1px] h-4 w-4 flex-shrink-0 text-[var(--v-acao)]" strokeWidth={2.4} />
            <p className="text-[12px] font-semibold leading-[16px] text-[var(--v-acao)]">
              Somente pedidos agendados — você escolhe o dia e o horário ao finalizar.
              {restaurante.abrimosTexto ? ` ${restaurante.abrimosTexto}.` : ''}
            </p>
          </div>
        )}
        {tab === 'cart' && !restaurante.lojaAberta && !restaurante.somenteAgendado && !soEncomenda && (
          <div className="sticky top-0 z-20 flex items-start gap-2.5 border-b border-danger/30 bg-danger-bg px-4 py-3 shadow-sm">
            <Clock className="mt-[1px] h-4 w-4 flex-shrink-0 text-danger" strokeWidth={2.4} />
            <p className="text-[12px] font-semibold leading-[16px] text-danger">
              A loja está fechada agora — dá para montar a sacola, mas o pedido só pode ser enviado quando ela abrir
              {restaurante.proximaAberturaTexto ? `: ${restaurante.proximaAberturaTexto.toLowerCase()}` : '.'}
            </p>
          </div>
        )}

        {tab === 'pedidos' && (
          <div className="flex h-14 items-center border-b border-border bg-white px-4 lg:hidden">
            <h2 className="text-base font-semibold">Meus pedidos</h2>
          </div>
        )}
        {tab === 'cupons' && (
          <div className="flex h-14 items-center border-b border-border bg-white px-4 lg:hidden">
            <h2 className="text-base font-semibold">Cupons</h2>
          </div>
        )}

        {/* ── Sacola (padrão iFood) ─────────────────────────────────────── */}
        {tab === 'cart' && (
          <div className="bg-white lg:mx-auto lg:mb-[24px] lg:max-w-[600px] lg:rounded-b-[12px] lg:border lg:border-t-0 lg:border-[#EFEFEF]">
            {cart.length === 0 ? (
              <EstadoVazio
                emoji="🛍️"
                titulo="Sua sacola está vazia"
                texto="Escolha seus itens favoritos no cardápio e eles aparecem aqui."
                acao={{ label: 'Ver cardápio', onClick: () => setTab('home') }}
              />
            ) : (
              <div className="px-[16px] pb-[24px]" data-testid="sacola">
                <div className="flex items-center gap-[12px] border-b border-[#EFEFEF] py-[16px]" data-testid="sacola-loja">
                  <div className="h-[48px] w-[48px] flex-shrink-0 overflow-hidden rounded-[8px] border border-[#EFEFEF] bg-[#F5F5F5]">
                    {restaurante.logoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={restaurante.logoUrl} alt={storeName} loading="eager" decoding="async" className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-[var(--tema-dark)] text-[18px] font-semibold text-white">{storeName.charAt(0).toUpperCase()}</div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[16px] font-semibold leading-[20px] text-[#1F1F1F]">{storeName}</div>
                    <button onClick={() => setTab('home')} className="mt-[2px] text-[14px] font-semibold text-[var(--tema-dark)]" data-testid="adicionar-mais-itens">Adicionar mais itens</button>
                  </div>
                </div>

                {freteGratisBanner && <div className="mt-[16px]">{freteGratisBanner}</div>}

                <div className="pt-[16px]">
                  <TituloSecao>Itens adicionados</TituloSecao>
                  <div className="mb-[16px]">
                    {cart.map((line, i) => renderCartLine(line, i < cart.length - 1))}
                  </div>
                </div>

                {orderBumpsBlock}
                {cuponsBlock}
                {(!beneficioNosCartoes || beneficioInutilNaRetirada) && beneficioBanner}
                {resumoValores}

                {tipoPedido === 'entrega' && freteRotulo !== null && (
                  <button
                    onClick={() => setFreteOpen(true)}
                    className="mb-[16px] flex w-full items-center justify-center gap-[8px] rounded-[8px] border border-[#E5E5E5] bg-white px-[16px] py-[12px] text-[14px] font-semibold text-[#3D3D3D] transition-colors hover:border-[var(--tema-primaria)]"
                  >
                    <Truck className="h-[18px] w-[18px]" strokeWidth={2} />
                    Calcular taxa de entrega
                  </button>
                )}

                {/* Desktop: a barra fixa do celular mora no rodapé (lg:hidden); aqui ela vai no fim. */}
                <div className="hidden border-t border-[#EFEFEF] pt-[16px] lg:block">
                  <>{avisoMista()}{bloqueioSacola && <p className="mb-[8px] rounded-[6px] bg-[#FDECEC] px-[12px] py-[8px] text-[13px] font-semibold text-[#B42318]" data-testid="bloqueio-sacola">{bloqueioSacola}</p>}<BarraTotal total={brl(total)} legenda={`${legendaTotal} · ${cartCount} ${cartCount === 1 ? 'item' : 'itens'}`} economia={economia > 0 ? brl(economia) : null} botao="Continuar" onClick={continuarDaSacola} desabilitado={(!restaurante.lojaAberta && !restaurante.somenteAgendado && !soEncomenda) || !!bloqueioSacola || sacolaMista} /></>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── PEDIDOS tab ───────────────────────────────────────────────── */}
        {tab === 'pedidos' && (
          <div className="px-4 pt-6 lg:mx-auto lg:max-w-2xl lg:px-8 lg:pt-10">
            {!clienteSessao ? (
              <EstadoVazioIlustrado
                src={ILUSTRACOES.pedidosVazio}
                titulo="Entre para ver seus pedidos"
                texto="Confirme seu telefone para acompanhar o status e o histórico dos seus pedidos nesta loja."
                acao={{ label: 'Entrar com WhatsApp', onClick: () => setContaOpen(true) }}
                acaoSecundaria={{ label: 'Ver cardápio', onClick: () => setTab('home') }}
                testid="pedidos-deslogado"
              />
            ) : pedidosLoading && meusPedidos.length === 0 ? (
              <div className="py-20 text-center text-[13px] text-text-subtle">Carregando seus pedidos…</div>
            ) : meusPedidos.length === 0 ? (
              <EstadoVazioIlustrado
                src={ILUSTRACOES.pedidosVazio}
                titulo="Você ainda não fez nenhum pedido"
                texto="Escolha seus favoritos no cardápio. Quando você pedir, o acompanhamento aparece aqui."
                acao={{ label: 'Ver cardápio', onClick: () => setTab('home') }}
                testid="pedidos-vazio"
              />
            ) : (
              // 26/10/2026: em andamento primeiro (com a linha do tempo), depois os anteriores. Cada cartão:
              // fotos + número/data + status em etiqueta; rodapé numa linha só com total, Detalhes e Pedir de novo.
              <div className="pb-4">
                {(() => {
                  const emAndamento = meusPedidos.filter((p) => pedidoEstaEmAndamento(p, agoraAcompanhamento))
                  const anteriores = meusPedidos.filter((p) => !pedidoEstaEmAndamento(p, agoraAcompanhamento))
                  const cartao = (p: typeof meusPedidos[number]) => {
                    const info = infoStatusPedido(p)
                    const ativo = pedidoEstaEmAndamento(p, agoraAcompanhamento)
                    const data = new Date(p.criadoEm).toLocaleString('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }).replace('.', '')
                    const resumo = p.itens.map((i) => `${i.quantidade}× ${nomeLimpo(i.nome)}`).join(', ')
                    const fotos = fotosPorPedido.get(p.id) ?? []
                    return (
                      <div key={p.id} data-canto className={['overflow-hidden rounded-[14px] border bg-white', ativo ? 'border-[var(--tema-primaria)]/30 shadow-[0_2px_10px_rgba(16,24,40,0.06)]' : 'border-[#ECEEF1]'].join(' ')} data-testid="pedido-cartao">
                        <button type="button" onClick={() => setPedidoDetalhe(p)} className="block w-full p-[14px] text-left active:bg-[#FAFAFA]">
                          <div className="flex items-start gap-[12px]">
                            {/* As fotos vêm do cardápio de hoje: um pedido reconhecido pela imagem é pedido de novo mais rápido. */}
                            {fotos.length > 0 ? (
                              <span className="flex flex-shrink-0 -space-x-3">
                                {fotos.slice(0, 3).map((url) => (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img key={url} src={url} alt="" loading="lazy" decoding="async" className="h-[48px] w-[48px] rounded-[10px] border-2 border-white object-cover shadow-sm" />
                                ))}
                              </span>
                            ) : (
                              <span className="flex h-[48px] w-[48px] flex-shrink-0 items-center justify-center rounded-[10px] bg-[#F3F4F6]" aria-hidden="true"><PhReceipt size={22} className="text-[#9CA3AF]" /></span>
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="flex items-start justify-between gap-[8px]">
                                <div className="min-w-0">
                                  <div className="text-[15px] font-semibold leading-[20px] text-[#1F1F1F]">Pedido #{p.numero}</div>
                                  <div className="text-[12px] leading-[16px] text-[#6B7280]">{data} · {p.tipo === 'retirada' ? 'Retirada' : 'Entrega'}</div>
                                </div>
                                <span className={['flex-shrink-0 rounded-[6px] px-[8px] py-[3px] text-[12px] font-semibold', info.cls].join(' ')}>{info.label}</span>
                              </div>
                              <p className="mt-[6px] line-clamp-2 text-[13px] leading-[18px] text-[#5C5C5C]">{resumo}</p>
                            </div>
                          </div>
                          {ativo && <div className="mt-[12px]"><PedidoTimeline status={p.status} tipo={p.tipo} semConfirmacao={p.saidaSemConfirmacao} /></div>}
                        </button>
                        {p.status === 'cancelado' && (
                          <div className="border-t border-danger/30 bg-danger-bg px-[14px] py-[8px] text-[12px] font-medium text-danger">Este pedido foi cancelado.</div>
                        )}
                        <div className="flex items-center gap-[8px] border-t border-[#F1F2F4] px-[14px] py-[10px]">
                          <span className="min-w-0 flex-1 text-[15px] font-semibold text-[#1F1F1F]">{brl(p.total)}</span>
                          <button type="button" onClick={() => setPedidoDetalhe(p)} className="h-[36px] flex-shrink-0 rounded-full px-[12px] text-[13px] font-semibold text-[#3D3D3D] hover:bg-[#F3F4F6]">
                            Detalhes
                          </button>
                          {/* Repetir só faz sentido em pedido encerrado — o que está em andamento o cliente ainda vai receber. */}
                          {!ativo && (
                            <button
                              type="button"
                              onClick={() => abrirRepeticao(p)}
                              className="flex h-[36px] flex-shrink-0 items-center gap-[6px] rounded-full bg-[var(--tema-primaria)] px-[14px] text-[13px] font-semibold text-white transition-[filter] hover:brightness-110 active:scale-[0.98]"
                            >
                              <RotateCcw className="h-[14px] w-[14px]" strokeWidth={2.5} />
                              Pedir de novo
                            </button>
                          )}
                        </div>
                      </div>
                    )
                  }
                  return (
                    <>
                      {emAndamento.length > 0 && (
                        <section className="mb-[24px]">
                          <h2 className="mb-[10px] text-[17px] font-semibold tracking-tight text-[#1F1F1F]">Em andamento</h2>
                          <div className="space-y-[12px]">{emAndamento.map(cartao)}</div>
                        </section>
                      )}
                      {anteriores.length > 0 && (
                        <section>
                          <h2 className="mb-[10px] text-[17px] font-semibold tracking-tight text-[#1F1F1F]">{emAndamento.length > 0 ? 'Pedidos anteriores' : 'Seus pedidos'}</h2>
                          <div className="space-y-[12px]">{anteriores.map(cartao)}</div>
                        </section>
                      )}
                    </>
                  )
                })()}
              </div>
            )}
          </div>
        )}

        {/* ── Item 57: aviso central "Seu pedido saiu para entrega!" ─────── */}
        <ModalSaiuParaEntrega
          pedido={pedidoSaiu}
          onFechar={() => { if (pedidoSaiu) marcarSaiuVisto(pedidoSaiu.id) }}
          onVerResumo={() => { if (pedidoSaiu) { marcarSaiuVisto(pedidoSaiu.id); setPedidoDetalhe(pedidoSaiu) } }}
          tema={{
            className: `${fonteVitrineCss.variable} font-loja${restaurante.fonteVitrine !== 'atual' ? ` vitrine-fonte-${restaurante.fonteVitrine}` : ''}${restaurante.designVitrine === 'simples' ? ' vitrine-simples' : ''}`,
            style: { '--tema-primaria': paleta.primaria, '--tema-dark': paleta.dark, '--tema-light': paleta.light } as React.CSSProperties,
          }}
        />

        {/* ── Modal: detalhes do pedido ─────────────────────────────────── */}
        {pedidoDetalhe && (() => {
          const p = pedidoDetalhe
          const info = infoStatusPedido(p)
          const ativo = pedidoEstaEmAndamento(p, agoraAcompanhamento)
          const pontos = Math.max(0, Math.floor(p.subtotal))
          const waDigits = (restaurante?.telefone ?? '').replace(/\D/g, '')
          const waLink = waDigits
            ? `https://wa.me/${waDigits.length <= 11 ? '55' + waDigits : waDigits}?text=${encodeURIComponent(`Olá! Sobre meu pedido #${p.numero}`)}`
            : null
          return (
            <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/50 sm:items-center sm:p-4" style={estiloAcao} onClick={() => setPedidoDetalhe(null)}>
              <div className="flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-t-2xl bg-white sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center justify-between border-b border-border px-5 py-4">
                  <h2 className="text-[17px] font-semibold text-text-main">Pedido #{p.numero}</h2>
                  <button onClick={() => setPedidoDetalhe(null)} className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F3F4F6] text-[15px] text-text-subtle transition-colors hover:bg-border">✕</button>
                </div>

                <div className="flex-1 overflow-y-auto px-5 py-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className={['rounded-[6px] px-[10px] py-[4px] text-[13px] font-semibold', info.cls].join(' ')}>{info.label}</span>
                    <span className="text-[12px] text-text-subtle">
                      {new Date(p.criadoEm).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  {p.agendadoPara && (
                    <p className="mt-2 rounded-md bg-[var(--v-acao-bg)] px-3 py-2 text-[13px] font-semibold text-[var(--v-acao)]" data-testid="pedido-agendado-para">
                      Agendado para {textoAgendado(p.agendadoPara)}
                    </p>
                  )}
                  {ativo && (
                    // Item 57: ilustração da ÚLTIMA atualização no canto direito; troca sozinha com o status.
                    <div className="mt-4 flex items-start gap-3" data-testid="detalhe-acompanhamento">
                      <div className="min-w-0 flex-1"><PedidoTimeline status={p.status} tipo={p.tipo} semConfirmacao={p.saidaSemConfirmacao} /></div>
                      <IlustracaoStatus pedido={p} className="mt-[26px] w-[100px] min-[400px]:w-[116px] sm:w-[132px]" />
                    </div>
                  )}
                  {!ativo && (p.status === 'cancelado' || p.status === 'entregue') && (
                    <div className="mt-4 flex items-center gap-3" data-testid="detalhe-acompanhamento">
                      <IlustracaoStatus pedido={p} className="w-[96px]" />
                      <p className={['text-[14px] font-semibold leading-[20px]', p.status === 'cancelado' ? 'text-danger' : 'text-[#15803D]'].join(' ')}>
                        {p.status === 'cancelado'
                          ? 'Este pedido foi cancelado.'
                          : p.tipo === 'entrega' && p.saidaSemConfirmacao ? 'Seu pedido saiu para entrega.' : p.tipo === 'retirada' ? 'Pedido retirado. Bom apetite!' : 'Pedido entregue. Bom apetite!'}
                      </p>
                    </div>
                  )}

                  <div className="my-4 border-t border-border" />
                  <h3 className="text-[15px] font-semibold text-text-main">Itens do pedido</h3>

                  <ul className="mt-3 space-y-3">
                    {p.itens.map((i, idx) => {
                      const variacao = nomeLimpo([i.tamanhoNome, i.saborNome].filter(Boolean).join(' - '))
                      return (
                        <li key={idx} className="flex gap-3 border-b border-border pb-3 last:border-none">
                          <FotoItemPedido src={i.imagemUrl} quantidade={i.quantidade} />
                          <div className="min-w-0 flex-1">
                            <p className="text-[14px] font-semibold text-text-main">{i.nome}</p>
                            {(variacao || i.descricao) && (
                              <p className="mt-0.5 text-[12px] leading-relaxed text-text-subtle">{[variacao, nomeLimpo(i.descricao)].filter(Boolean).join(' · ')}</p>
                            )}
                            {i.complementos.length > 0 && (
                              <p className="mt-0.5 text-[12px] text-text-subtle">+ {nomeLimpo(i.complementos.join(', '))}</p>
                            )}
                            {i.observacao && (
                              <p className="mt-1 text-[12px] font-semibold uppercase text-text-main">OBS: {i.observacao}</p>
                            )}
                          </div>
                          <span className="flex-shrink-0 text-[15px] font-semibold text-text-main">{brl(i.precoUnitario * i.quantidade)}</span>
                        </li>
                      )
                    })}
                  </ul>
                  {p.observacao && (
                    <p className="mt-2 rounded bg-[#F3F4F6] px-3 py-2 text-[12px] font-medium text-text-main">OBS do pedido: {p.observacao}</p>
                  )}

                  <div className="mt-4 space-y-1.5 border-t border-border pt-4 text-[14px]">
                    <div className="flex justify-between text-text-subtle"><span>Subtotal</span><span>{brl(p.subtotal)}</span></div>
                    {p.desconto > 0 && (
                      <div className="flex justify-between text-[#16A34A]"><span>Desconto</span><span>-{brl(p.desconto)}</span></div>
                    )}
                    {p.tipo === 'entrega' && (
                      <div className="flex justify-between text-text-subtle"><span>Taxa de entrega</span><span>{brl(p.taxaEntrega)}</span></div>
                    )}
                    <div className="flex justify-between text-[15px] font-semibold text-text-main"><span>Total</span><span>{brl(p.total)}</span></div>
                    <div className="flex justify-between pt-1 text-[13px] font-semibold text-[#16A34A]"><span>Pontuação deste pedido</span><span>{pontos} pontos</span></div>
                  </div>
                </div>

                {waLink && (
                  <div className="border-t border-border p-4 pb-[max(env(safe-area-inset-bottom),1rem)]">
                    <a
                      href={waLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex h-[50px] w-full items-center justify-center gap-2 rounded-[12px] bg-[var(--tema-primaria)] text-[15px] font-semibold text-white transition-[filter] hover:brightness-110"
                    >
                      <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current">
                        <path d="M6.62 10.79c1.44 2.83 3.76 5.14 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1C10.61 21 3 13.39 3 4c0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z" />
                      </svg>
                      Falar com o estabelecimento
                    </a>
                  </div>
                )}
              </div>
            </div>
          )
        })()}

        {/* ── CUPONS tab ────────────────────────────────────────────────── */}
        {tab === 'cupons' && (() => {
          if (!fidelidade) {
            if (fidelidadeErro) {
              return (
                <div className="flex flex-col items-center gap-3 py-20 text-center">
                  <div className="text-[13px] text-text-subtle">Não conseguimos carregar seus cupons.</div>
                  <button
                    onClick={() => { setFidelidadeErro(false); setFidelidadeVersao((v) => v + 1) }}
                    className="rounded-md border border-border bg-white px-4 py-2 text-[12px] font-semibold uppercase tracking-wide text-text-main shadow-sm transition-colors hover:border-[var(--tema-primaria)]"
                  >
                    Tentar de novo
                  </button>
                </div>
              )
            }
            return <div className="py-20 text-center text-[13px] text-text-subtle">Carregando cupons…</div>
          }
          const recompensas = [...fidelidade.recompensas].sort(
            (a, b) => Number(b.podeResgatarHoje) - Number(a.podeResgatarHoje)
          )
          const missoes = fidelidade.campanhas
          const cuponsLoja = fidelidade.cuponsPublicos
          const cashbackVitrine = fidelidade.cashback && fidelidade.cashback.saldo > 0 ? fidelidade.cashback : null
          const nadaParaMostrar = recompensas.length === 0 && missoes.length === 0 && cuponsLoja.length === 0 && !cashbackVitrine
          return (
            <div className="space-y-6 px-4 pb-8 pt-5 lg:mx-auto lg:max-w-2xl lg:px-8 lg:pt-10">
              {/* Não logado: cupons públicos aparecem, progresso exige sessão. Sem nada para mostrar,
                  o estado vazio ilustrado (abaixo) já traz o "Entrar". */}
              {!clienteSessao && !nadaParaMostrar && (
                <button
                  onClick={() => setContaOpen(true)}
                  className="flex w-full items-center gap-3.5 rounded-md border border-border bg-white p-4 text-left shadow-sm transition-all hover:border-[var(--tema-primaria)] active:scale-[0.99]"
                >
                  <span className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full bg-[var(--tema-light)]">
                    <Gift className="h-5 w-5 text-[var(--tema-primaria)]" strokeWidth={2} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14px] font-semibold text-text-main">Entre pra ver seu progresso</span>
                    <span className="mt-0.5 block text-[12px] leading-relaxed text-text-subtle">Confirme seu telefone e acompanhe suas missões e prêmios de fidelidade nesta loja.</span>
                  </span>
                  <span className="flex-shrink-0 text-text-subtle">→</span>
                </button>
              )}

              {/* Cashback (Etapa 7, 20/10): saldo do cliente, até quando vale e de onde veio. Entra sozinho no próximo pedido. */}
              {cashbackVitrine && (
                <section data-testid="cashback-vitrine" className="rounded-md border border-[#BBF7D0] bg-[#F0FDF4] p-4 shadow-sm">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-[12px] font-semibold uppercase tracking-wide text-[#15803D]">Seu cashback</div>
                      <div className="mt-0.5 text-[24px] font-semibold leading-none text-[#15803D]">{brl(cashbackVitrine.saldo)}</div>
                      {cashbackVitrine.proximaExpiracao && (
                        <div className="mt-1.5 text-[12px] text-text-subtle">Use até {diaMesSaoPaulo(cashbackVitrine.proximaExpiracao)} — é descontado sozinho no seu próximo pedido.</div>
                      )}
                    </div>
                    <button onClick={() => setTab('home')} className="flex-shrink-0 rounded-md bg-[#15803D] px-3 py-2 text-[12px] font-semibold text-white">Pedir agora</button>
                  </div>
                  {cashbackVitrine.creditos.length > 0 && (
                    <ul className="mt-3 space-y-1 border-t border-[#BBF7D0] pt-2.5 text-[12px] text-text-subtle">
                      {cashbackVitrine.creditos.slice(0, 4).map((c) => (
                        <li key={c.id} className="flex items-center justify-between gap-2"><span className="min-w-0 truncate">{nomeLimpo(c.itemNome)}</span><span className="flex-shrink-0">{brl(c.saldo)} · até {diaMesSaoPaulo(c.expiraEm)}</span></li>
                      ))}
                    </ul>
                  )}
                </section>
              )}

              {/* Prêmios prontos pra resgatar */}
              {recompensas.length > 0 && (
                <section>
                  <h2 className="mb-2.5 flex items-center gap-2 text-[17px] font-semibold tracking-tight">
                    <Gift className="h-[19px] w-[19px] text-[#6D28D9]" strokeWidth={2} />
                    Prêmios prontos
                  </h2>
                  <div className="space-y-3">
                    {recompensas.map((r) => {
                      const label = premioLabelCampanha({ premioTipo: r.premioTipo, premioValor: r.premioValor }, r.premioItemNome)
                      const diasTexto = r.diasSemanaResgate.length > 0 ? diasSemanaTexto(r.diasSemanaResgate) : null
                      // 26/10/2026: cor do tipo do prêmio (COR_BENEFICIO), selo em frase, foto menor e botão ao lado.
                      const cor = COR_BENEFICIO[r.premioTipo] ?? COR_BENEFICIO.item_gratis
                      return (
                        <div
                          key={r.id}
                          data-canto
                          className={['overflow-hidden rounded-[14px] border bg-white p-[14px]', r.podeResgatarHoje ? '' : 'border-[#ECEEF1] opacity-90', destacarCupons && r.podeResgatarHoje ? 'ring-2 ring-[#0369A1] ring-offset-2' : ''].join(' ')}
                          style={r.podeResgatarHoje ? { borderColor: cor.forte, boxShadow: `0 0 0 1px ${cor.forte}` } : undefined}
                        >
                          <div className="flex items-center gap-[12px]">
                            {r.premioItemImagemUrl
                              ? <ProductThumb item={{ nome: r.premioItemNome ?? r.campanhaNome, imagemUrl: r.premioItemImagemUrl }} size={72} />
                              : <SeloPremio tipo={r.premioTipo} tamanho={72} />}
                            <div className="min-w-0 flex-1">
                              <span className="inline-flex items-center gap-[5px] rounded-full px-[8px] py-[2px] text-[11.5px] font-semibold" style={{ background: cor.claro, color: cor.texto }}>
                                <DiamanteRoxo tamanho={11} />
                                {r.podeResgatarHoje ? 'Pronto para usar hoje' : 'Prêmio desbloqueado'}
                              </span>
                              <div className="mt-[6px] text-[15px] font-semibold leading-[20px] text-text-main first-letter:uppercase">{label}</div>
                              <div className="text-[12px] text-text-subtle">{r.campanhaNome}</div>
                              {diasTexto && <div className="mt-[2px] text-[12px] font-medium text-text-subtle">Resgate {diasTexto}</div>}
                            </div>
                          </div>
                          <div className="mt-[12px] flex justify-end">
                            {recompensaSelecionada?.id === r.id ? (
                              <button onClick={removerBeneficio} className="h-[38px] rounded-full px-[16px] text-[13px] font-semibold" style={{ color: cor.forte, boxShadow: `inset 0 0 0 1px ${cor.forte}` }} data-testid="resgate-na-sacola">
                                Na sacola · remover
                              </button>
                            ) : (
                              <button
                                onClick={() => usarRecompensa(r)}
                                disabled={!r.podeResgatarHoje}
                                data-testid="resgatar-premio"
                                className="h-[38px] rounded-full px-[18px] text-[13px] font-semibold text-white transition-[filter] hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:!bg-[#F3F4F6] disabled:text-text-subtle"
                                style={{ background: cor.forte }}
                              >
                                Resgatar
                              </button>
                            )}
                          </div>
                          {!r.podeResgatarHoje && diasTexto && (
                            <p className="mt-2 rounded border border-warn bg-warn-bg px-2.5 py-1.5 text-[12px] font-medium text-[#92400E]">
                              Hoje não é dia de resgate — este prêmio vale {diasTexto}.
                            </p>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </section>
              )}

              {/* Missões em andamento (campanhas de fidelidade) */}
              {missoes.length > 0 && (
                <section>
                  <h2 className="mb-2.5 text-[17px] font-semibold tracking-tight">Suas missões</h2>
                  <div className="space-y-3">
                    {missoes.map(({ campanha, progresso, resumo }) => {
                      const label = premioLabelCampanha(campanha, campanha.premioItemNome)
                      const progressoTexto = campanha.tipoMeta === 'valor_gasto'
                        ? `${brl(progresso.progressoValor)} / ${brl(campanha.metaValor ?? 0)}`
                        : `${fracaoProgresso(campanha, progresso)} ${campanha.tipoMeta === 'qtd_pedidos' ? 'pedidos' : 'itens'}`
                      const diasContam = campanha.diasSemanaContam.length > 0 ? diasSemanaTexto(campanha.diasSemanaContam) : null
                      return (
                        <div key={campanha.id} data-canto className="rounded-[12px] bg-white p-[14px] shadow-[0_1px_3px_rgba(16,24,40,0.08)]">
                          <div className="flex items-center gap-3">
                            {campanha.premioItemImagemUrl
                              ? <ProductThumb item={{ nome: campanha.premioItemNome ?? campanha.nome, imagemUrl: campanha.premioItemImagemUrl }} size={56} />
                              : <SeloPremio tipo={campanha.premioTipo} />}
                            <div className="min-w-0 flex-1">
                              <div className="text-[15px] font-semibold leading-snug text-text-main first-letter:uppercase">{campanha.nome}</div>
                              <div className="mt-0.5 text-[12px] text-text-subtle first-letter:uppercase">Prêmio: {label}</div>
                            </div>
                          </div>
                          {/* 26/10/2026: barra "líquida" (cupons-visuais.tsx) no lugar da faixa verde reta. */}
                          <div className="mt-[14px]">
                            <BarraFluida percentual={resumo.percentual} rotulo={`Progresso da missão ${campanha.nome}`} />
                          </div>
                          <div className="mt-[8px] flex items-center justify-between gap-2 text-[12px]">
                            <span className="font-semibold text-[#047857]">{progressoTexto}</span>
                            <span className="font-medium text-text-subtle">{resumo.faltaTexto}</span>
                          </div>
                          {diasContam && <p className="mt-1.5 text-[11px] text-text-subtle">Contam pedidos feitos {diasContam}.</p>}
                        </div>
                      )
                    })}
                  </div>
                </section>
              )}

              {/* Cupons públicos da loja */}
              {cuponsLoja.length > 0 && (
                <section>
                  <h2 className="mb-2.5 flex items-center gap-2 text-[17px] font-semibold tracking-tight">
                    <Ticket className="h-[19px] w-[19px] text-[#6D28D9]" strokeWidth={2} />
                    Cupons da loja
                  </h2>
                  <div className="space-y-3">
                    {cuponsLoja.map((c) => (
                      // 26/10/2026: cartão em forma de ticket — canhoto com o valor grande + picote, no lugar
                      // da miniatura cinza com "%". A foto do item entra quando o cupom é de item grátis.
                      <div key={c.id} data-resgate-disponivel data-canto style={MASCARA_TICKET} className={['flex overflow-hidden rounded-[12px] border bg-white', destacarCupons ? 'border-[#0369A1]' : 'border-[#E5E8EC]'].join(' ')}>
                        <CanhotoCupom tipo={c.tipo} valor={c.valor ?? null} />
                        <div className="min-w-0 flex-1 p-[14px]">
                          <div className="flex items-start gap-[10px]">
                            <div className="min-w-0 flex-1">
                              <div className="text-[15px] font-semibold leading-[20px] text-text-main first-letter:uppercase">{labelCupom(c)}</div>
                              {c.descricao && <div className="mt-[2px] line-clamp-2 text-[12px] leading-[16px] text-text-subtle">{c.descricao}</div>}
                            </div>
                            {c.tipo === 'item_gratis' && c.itemImagemUrl && (
                              <ProductThumb item={{ nome: nomeLimpo(c.itemNome) || labelCupom(c), imagemUrl: c.itemImagemUrl }} size={44} />
                            )}
                          </div>
                          {(c.valorMinimoPedido != null || c.validadeFim) && (
                            <div className="mt-[6px] text-[11px] leading-[15px] text-text-subtle">
                              {[
                                c.valorMinimoPedido != null ? `Pedido mínimo ${brl(c.valorMinimoPedido)}` : null,
                                c.validadeFim ? `Válido até ${new Date(`${c.validadeFim}T12:00:00`).toLocaleDateString('pt-BR')}` : null,
                              ].filter(Boolean).join(' · ')}
                            </div>
                          )}
                          <div className="mt-[12px] flex items-center gap-[8px]">
                            <span className="min-w-0 truncate rounded-[6px] border border-dashed border-[#CBD2DA] bg-[#F8FAFC] px-[8px] py-[6px] text-[12px] font-semibold tracking-[0.12em] text-text-main">{c.codigo}</span>
                            {cupomAplicado?.codigo === c.codigo ? (
                              <button onClick={removerBeneficio} className="ml-auto flex-shrink-0 rounded-[8px] border border-promo px-[12px] py-[8px] text-[12px] font-semibold text-promo" data-testid="resgate-na-sacola">
                                Na sacola · remover
                              </button>
                            ) : (
                              <button
                                onClick={() => void aplicarCupomDaAba(c.codigo)}
                                disabled={resgatando === c.codigo}
                                data-testid="resgatar-cupom"
                                className="ml-auto flex-shrink-0 rounded-full px-[16px] py-[8px] text-[13px] font-semibold text-white transition-opacity hover:opacity-90 active:scale-[0.98] disabled:opacity-60"
                                style={{ background: (COR_BENEFICIO[c.tipo] ?? COR_BENEFICIO.desconto_percentual).forte }}
                              >
                                {resgatando === c.codigo ? 'Conferindo…' : 'Resgatar'}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Estado vazio */}
              {nadaParaMostrar && !clienteSessao && (
                <EstadoVazioIlustrado
                  src={ILUSTRACOES.cuponsVazio}
                  titulo="Entre para ver seus cupons"
                  texto="Confirme seu telefone para ver os cupons e os prêmios de fidelidade desta loja."
                  acao={{ label: 'Entrar com WhatsApp', onClick: () => setContaOpen(true) }}
                  acaoSecundaria={{ label: 'Ver cardápio', onClick: () => setTab('home') }}
                  testid="cupons-deslogado"
                />
              )}
              {nadaParaMostrar && clienteSessao && (
                <EstadoVazioIlustrado
                  src={ILUSTRACOES.cuponsVazio}
                  titulo="Nenhum cupom disponível agora"
                  texto="Fique de olho: quando a loja lançar cupons ou campanhas de fidelidade, eles aparecem aqui."
                  acao={{ label: 'Ver cardápio', onClick: () => setTab('home') }}
                  testid="cupons-vazio"
                />
              )}
            </div>
          )
        })()}

        {/* Desktop: botão do WhatsApp flutuando embaixo, no centro (o espaço abaixo do último item já o considera). */}
        {numeroWaLoja() && !checkoutOpen && !productSheet && (
          <a
            href={linkDuvidasWa}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="tirar-duvidas-whatsapp-desktop"
            className="camada-propria fixed inset-x-0 bottom-[16px] z-20 mx-auto hidden w-fit items-center gap-[8px] rounded-full border border-[var(--v-borda)] bg-white px-[18px] py-[9px] text-[13px] font-medium text-[#6B7280] shadow-md lg:flex"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/vitrine/whatsapp.svg" alt="" width={16} height={16} className="h-[16px] w-[16px]" />
            <span>Tirar dúvidas no WhatsApp</span>
            <svg viewBox="0 0 24 24" className="h-[14px] w-[14px] fill-[#9CA3AF]" aria-hidden><path d="M8.6 5.4 7.2 6.8 12.4 12l-5.2 5.2 1.4 1.4L15.2 12z" /></svg>
          </a>
        )}

        {/* ── Rodapé fixo (celular): sacola, WhatsApp e menu, um em cima do outro ─────
            Um bloco só, SEMPRE visível (P8, 2026-10-04): nada se esconde ao rolar e nada se
            sobrepõe — a sacola fica acima do WhatsApp, que fica acima dos botões do menu. A
            altura do bloco (com a área segura) é medida e vira o espaço abaixo do cardápio. */}
        <div ref={rodapeRef} data-testid="rodape-fixo" className="camada-propria pointer-events-none fixed inset-x-0 bottom-0 z-30 mx-auto w-full max-w-[600px] lg:hidden" style={restaurante.corRodape === 'takeat' ? { '--tema-primaria': VERMELHO_TAKEAT } as React.CSSProperties : undefined}>
        {cartCount > 0 && tab !== 'cart' && (
          <button
            onClick={() => setTab('cart')}
            className={`pointer-events-auto mx-auto mb-[8px] flex w-[calc(100%-2rem)] max-w-[568px] items-center justify-between rounded-md px-4 py-3.5 text-white shadow-lg ${restaurante.corRodape === 'takeat' ? 'bg-[var(--tema-primaria)]' : 'bg-[#111827]'}`}
            data-testid="barra-sacola"
          >
            <span className="flex items-center gap-2.5 text-sm font-semibold">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white/15 text-[12px] font-semibold">{cartCount}</span>
              Ver sacola
            </span>
            <span className="text-sm font-semibold">{brl(total)}</span>
          </button>
        )}
        {tab === 'cart' && cart.length > 0 && (
          <div className="pointer-events-auto border-t border-[#EFEFEF] bg-white px-[16px] py-[12px] shadow-[0_-4px_20px_rgba(0,0,0,0.07)]" data-testid="barra-sacola-continuar">
            <>{avisoMista()}{bloqueioSacola && <p className="mb-[8px] rounded-[6px] bg-[#FDECEC] px-[12px] py-[8px] text-[13px] font-semibold text-[#B42318]" data-testid="bloqueio-sacola">{bloqueioSacola}</p>}<BarraTotal total={brl(total)} legenda={`${legendaTotal} · ${cartCount} ${cartCount === 1 ? 'item' : 'itens'}`} economia={economia > 0 ? brl(economia) : null} botao="Continuar" onClick={continuarDaSacola} desabilitado={(!restaurante.lojaAberta && !restaurante.somenteAgendado && !soEncomenda) || !!bloqueioSacola || sacolaMista} /></>
          </div>
        )}
        <nav
          className={`nav-rodape pointer-events-auto w-full bg-white ${restaurante.menuVitrine === 'botoes' ? '[--nav-respiro:0px]' : 'border-t border-border pt-1 shadow-[0_-4px_20px_rgba(0,0,0,0.07)]'}`}
          data-testid="nav-rodape"
          data-oculta="nao"
        >
          {/* Menu "Barra com 4 botões" (0221): Promoções abre a vista de promoções do cardápio; Perfil fica no
              link do topo ("Fazer login" / "Minha conta"). */}
          {restaurante.menuVitrine === 'botoes' ? (
          <BarraNavBotoes itens={[
            { id: 'inicio', label: 'Início', onClick: () => { setTab('home'); if (activeCategory === '__promos__') setActiveCategory(null) }, active: !contaOpen && tab === 'home' && activeCategory !== '__promos__' },
            { id: 'promocoes', label: 'Promoções', onClick: () => { if (promoItems.length === 0) { showToast('Nenhuma promoção no momento.'); return } setTab('home'); setActiveCategory('__promos__'); window.scrollTo({ top: 0 }) }, active: !contaOpen && tab === 'home' && activeCategory === '__promos__' },
            { id: 'desconto', label: 'Desconto', onClick: () => setTab('cupons'), active: !contaOpen && tab === 'cupons' },
            { id: 'pedidos', label: 'Pedidos', onClick: () => setTab('pedidos'), active: !contaOpen && tab === 'pedidos' },
          ]} />
          ) : (
          /* Barra com a bolha da referência (21/10/2026): ícones de linha finos; o ativo sobe numa bolha na cor da loja. */
          <BarraNav itens={[
            { id: 'home', label: 'Home', onClick: () => setTab('home'), active: !contaOpen && tab === 'home', icon: <PhHouse weight="light" /> },
            { id: 'pedidos', label: 'Pedidos', onClick: () => setTab('pedidos'), active: !contaOpen && tab === 'pedidos', icon: <PhReceipt weight="light" /> },
            { id: 'cupons', label: 'Cupons', onClick: () => setTab('cupons'), active: !contaOpen && tab === 'cupons', icon: <PhTicket weight="light" />, badge: recompensasDisponiveis, piscar: cuponsPiscando },
            // Perfil: sempre o bonequinho (nunca a inicial do nome).
            { id: 'perfil', label: perfilCliente ? 'Perfil' : 'Entrar', onClick: () => setContaOpen(true), active: contaOpen, icon: <PhUser weight="light" /> },
          ]} />
          )}
        </nav>
        </div>
      </div>

      {/* ── Conferência do "Pedir de novo" ─────────────────────────────── */}
      {repetirModal && (() => {
        const { pedido, resultado } = repetirModal
        const total = resultado.linhas.reduce(
          (s, l) => s + (l.unit + l.addons.reduce((a, x) => a + x.preco, 0)) * l.qty,
          0,
        )
        const aviso = avisoRepeticao(resultado)
        return (
          <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/50 sm:items-center" onClick={() => setRepetirModal(null)}>
            <div
              className="flex max-h-[88dvh] w-full flex-col rounded-t-2xl bg-white sm:max-w-[420px] sm:rounded-2xl"
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-label={`Repetir o pedido ${pedido.numero}`}
            >
              <div className="flex items-center justify-between border-b border-border px-4 py-3">
                <div>
                  <div className="text-[15px] font-semibold text-[var(--v-texto)]">Pedir de novo</div>
                  <div className="text-[12px] text-[var(--v-secundario)]">Do seu pedido #{pedido.numero}</div>
                </div>
                <button onClick={() => setRepetirModal(null)} aria-label="Fechar" className="grid h-9 w-9 place-items-center rounded-full text-[18px] text-text-subtle hover:bg-[#F3F4F6]">×</button>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
                {resultado.linhas.map((l) => (
                  <div key={l.key} className="flex items-center gap-3 border-b border-border py-2.5 last:border-0">
                    {l.imagemUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={l.imagemUrl} alt="" loading="lazy" className="h-12 w-12 flex-shrink-0 rounded-[8px] object-cover" />
                    ) : (
                      <span className="grid h-12 w-12 flex-shrink-0 place-items-center rounded-[8px] bg-[var(--v-placeholder)]">
                        <HandPlatter className="h-5 w-5 text-[#9CA3AF]" strokeWidth={1.75} />
                      </span>
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] font-semibold leading-[17px] text-[var(--v-texto)]">
                        {l.qty}× {nomeLimpo(l.name)}
                      </span>
                      {(l.tamanhoNome || l.saborNome || l.addons.length > 0 || l.obs) && (
                        <span className="mt-0.5 block text-[11px] leading-[15px] text-[var(--v-secundario)]">
                          {nomeLimpo([l.tamanhoNome, l.saborNome, ...l.addons.map((a) => a.nome), l.obs].filter(Boolean).join(' · '))}
                        </span>
                      )}
                    </span>
                    <span className="flex-shrink-0 text-[13px] font-semibold text-[var(--v-texto)]">
                      {brl((l.unit + l.addons.reduce((a, x) => a + x.preco, 0)) * l.qty)}
                    </span>
                  </div>
                ))}

                {/* O que mudou desde aquele pedido: preço já vem recalculado, mas
                    item que saiu do cardápio o cliente precisa saber ANTES. */}
                {aviso && (
                  <p className="mt-3 rounded-lg border border-warn bg-warn-bg px-3 py-2 text-[12px] leading-[16px] text-text-main">
                    {aviso}
                  </p>
                )}
              </div>

              <div className="border-t border-border p-4">
                <div className="mb-2.5 flex items-baseline justify-between">
                  <span className="text-[12px] text-[var(--v-secundario)]">Subtotal com os preços de hoje</span>
                  <span className="text-[17px] font-semibold text-[var(--v-texto)]">{brl(total)}</span>
                </div>
                <button
                  onClick={confirmarRepeticao}
                  className="w-full rounded-lg bg-[var(--tema-primaria)] py-3 text-[13px] font-semibold uppercase tracking-wide text-white transition-opacity active:opacity-90"
                >
                  Adicionar à sacola
                </button>
                <button
                  onClick={() => setRepetirModal(null)}
                  className="mt-1.5 w-full py-2 text-[12px] font-semibold text-text-subtle"
                >
                  Cancelar
                </button>
              </div>
            </div>
          </div>
        )
      })()}

      {/* ── Guarda de saída: o voltar na raiz pergunta antes de largar a loja ── */}
      {saidaAberta && (
        <>
          <div className="fixed inset-0 z-[80] bg-[#111827]/60" onClick={() => setSaidaAberta(false)} />
          <div className="fixed inset-x-0 bottom-0 z-[80] mx-auto w-full max-w-[600px] rounded-t-2xl bg-white p-6 pb-[max(env(safe-area-inset-bottom),1.5rem)] shadow-2xl">
            <h2 className="text-center text-lg font-semibold text-text-main">Sair do cardápio?</h2>
            <p className="mx-auto mt-1.5 max-w-[320px] text-center text-[13px] leading-relaxed text-text-subtle">
              {cartCount > 0
                ? `Você tem ${cartCount} ${cartCount === 1 ? 'item' : 'itens'} na sacola. Guardamos tudo neste aparelho, mas o pedido ainda não foi enviado.`
                : `Você ainda não finalizou nenhum pedido em ${restaurante?.nome ?? 'nossa loja'}.`}
            </p>
            <div className="mt-5 flex flex-col gap-2.5">
              <button
                onClick={() => setSaidaAberta(false)}
                className="w-full rounded-lg bg-[var(--tema-primaria)] px-5 py-3.5 text-[15px] font-semibold text-white transition-colors hover:bg-[var(--tema-dark)] active:scale-[0.99]"
              >
                {cartCount > 0 ? 'Continuar meu pedido' : 'Continuar no cardápio'}
              </button>
              <button
                onClick={sairDaVitrine}
                className="w-full rounded-lg border border-border px-5 py-3 text-[14px] font-semibold text-text-subtle transition-colors hover:bg-page"
              >
                Sair mesmo assim
              </button>
            </div>
          </div>
        </>
      )}

      {/* ── Confirmação pós-pedido + aviso pra loja no WhatsApp ───────── */}
      {pixAguardando && (
        <TelaPixOnline
          slug={slug}
          pix={pixAguardando}
          onPago={() => { const p = pixAguardando; setPixAguardando(null); p.concluir() }}
          onRefazer={() => { setPixAguardando(null); tentativaPedido.current = null; setCheckoutOpen(true) }}
          onFechar={() => setPixAguardando(null)}
        />
      )}
      {cartaoAguardando && (
        <TelaCartaoOnline
          slug={slug}
          cartao={cartaoAguardando}
          onPago={() => { const c = cartaoAguardando; setCartaoAguardando(null); c.concluir() }}
          onTrocar={() => { setCartaoAguardando(null); tentativaPedido.current = null; setCheckoutOpen(true) }}
          onRefazer={() => { setCartaoAguardando(null); tentativaPedido.current = null; setCheckoutOpen(true) }}
        />
      )}
      {confirmacaoAberta && (
        <>
          <div className="fixed inset-0 z-[60] bg-[#111827]/60" onClick={() => setConfirmacaoAberta(false)} />
          <div className="fixed inset-x-0 bottom-0 z-[60] mx-auto w-full max-w-[600px] rounded-t-2xl bg-white p-6 pb-[max(env(safe-area-inset-bottom),1.5rem)] shadow-2xl">
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-[#DCFCE7]">
              <svg viewBox="0 0 24 24" className="h-7 w-7 fill-[#16A34A]"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" /></svg>
            </div>
            <h2 className="text-center text-lg font-semibold text-text-main">{confirmacaoEncomenda ? 'Pedido encomendado com sucesso!' : 'Pedido enviado!'}</h2>
            <p className="mx-auto mt-1 max-w-[300px] text-center text-[13px] text-text-subtle">
              A loja já recebeu seu pedido. Acompanhe o status na aba Pedidos.
            </p>
            <ConvitePushPosPedido slug={slug} lojaNome={restaurante?.nome ?? 'loja'} vinculo={{ telefone: clienteSessao?.telefone, token: clienteSessao?.token, pedidoId: ultimoPedidoId ?? undefined }} />
            <div className="mt-5 flex flex-col gap-2.5">
              {pedidoWa && (
                <a
                  href={pedidoWa}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-2 rounded-xl bg-[#25D366] py-3.5 text-[14px] font-semibold text-white transition-transform active:scale-[0.99]"
                >
                  <svg viewBox="0 0 24 24" className="h-5 w-5 fill-white"><path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2 22l5.25-1.38c1.45.79 3.08 1.21 4.79 1.21h.01c5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2zm0 18.15h-.01c-1.52 0-3.01-.41-4.3-1.18l-.31-.18-3.12.82.83-3.04-.2-.31a8.2 8.2 0 0 1-1.26-4.36c0-4.54 3.7-8.24 8.25-8.24 2.2 0 4.27.86 5.83 2.42a8.18 8.18 0 0 1 2.41 5.83c0 4.54-3.7 8.24-8.24 8.24zm4.52-6.16c-.25-.12-1.47-.72-1.69-.81-.23-.08-.39-.12-.56.12-.16.25-.64.81-.79.97-.14.17-.29.19-.54.06-.25-.12-1.05-.39-1.99-1.23-.74-.66-1.23-1.47-1.38-1.72-.14-.25-.01-.38.11-.51.11-.11.25-.29.37-.43.12-.14.16-.25.25-.41.08-.17.04-.31-.02-.43-.06-.12-.56-1.34-.76-1.84-.2-.48-.41-.42-.56-.42-.14 0-.31-.02-.48-.02-.16 0-.43.06-.66.31-.23.25-.86.85-.86 2.07 0 1.22.89 2.4 1.01 2.56.12.17 1.75 2.67 4.23 3.74.59.26 1.05.41 1.41.52.59.19 1.13.16 1.56.1.48-.07 1.47-.6 1.68-1.18.21-.58.21-1.07.14-1.18-.06-.1-.22-.16-.47-.28z" /></svg>
                  Avisar a loja no WhatsApp
                </a>
              )}
              <button
                onClick={() => setConfirmacaoAberta(false)}
                className="rounded-xl bg-[var(--tema-primaria)] py-3.5 text-[14px] font-semibold text-white transition-transform active:scale-[0.99]"
              >
                Acompanhar pedido
              </button>
            </div>
          </div>
        </>
      )}

      {/* ── Product sheet overlay ─────────────────────────────────────── */}
      {/* Aberta de dentro do checkout ("Peça também" ou o lápis do resumo, no desktop): a ficha e o fundo dela
          sobem acima do checkout (z-60). Antes abriam ATRÁS dele e não dava para escolher os complementos. */}
      {productSheet && <div className={['fixed inset-0 bg-[#111827]/60', checkoutOpen ? 'z-[66]' : 'z-40'].join(' ')} onClick={closeProductSheet} data-testid="ficha-fundo" />}
      {/* Fechada, a ficha fica `invisible` além de abaixo da tela (23/10): ela é h-dvh e z-50; quando a barra do
          navegador recolhe na rolagem, a tela cresce antes do dvh/transição alcançarem e uma faixa branca dela
          cobria o menu inferior. */}
      <div data-testid="ficha-produto" className={[checkoutOpen ? 'z-[67]' : 'z-50', 'fixed inset-y-0 left-1/2 flex h-dvh w-full max-w-[600px] -translate-x-1/2 flex-col overflow-hidden bg-white transition-all duration-300 lg:inset-y-auto lg:bottom-auto lg:top-1/2 lg:h-auto lg:max-h-[85vh] lg:max-w-[520px] lg:-translate-y-1/2 lg:rounded', productSheet ? 'translate-y-0 lg:opacity-100 lg:scale-100' : 'invisible translate-y-full lg:opacity-0 lg:scale-95 lg:pointer-events-none'].join(' ')}>
        {productSheet && (
          <>
            <button onClick={closeProductSheet} className="absolute right-3.5 top-3 z-10 flex h-[34px] w-[34px] items-center justify-center rounded-full bg-white/90 text-xl font-light shadow-md">×</button>
            <div className="flex-1 overflow-y-auto">
              {/* Aberta direto do cartão da gaveta, a ficha mantém a foto da
                  capa da categoria: é a imagem que o cliente acabou de tocar, e
                  trocá-la por outra no mesmo gesto parece que ele foi parar em
                  outro lugar. Nos demais caminhos manda a foto do item. */}
              {/* "Novidades em teste" (0178): com mais de 1 foto (e sem a capa da gaveta), carrossel. */}
              {!sheetGaveta?.capaUrl && (midiasDaFicha(fotosDaVitrine(productSheet), productSheet.video ?? null).length > 1 || productSheet.video?.carrossel)
                ? <FotosCarrossel midias={midiasDaFicha(fotosDaVitrine(productSheet), productSheet.video ?? null)} nome={productSheet.nome} />
                : (sheetGaveta?.capaUrl ?? productSheet.imagemUrl)
                // O sheet só é montado depois do clique, então não concorre com o
                // carregamento inicial — aqui a foto é o conteúdo principal.
                // eslint-disable-next-line @next/next/no-img-element
                ? <FotoDaFicha
                    src={sheetGaveta?.capaUrl ?? productSheet.imagemUrl!}
                    alt={productSheet.nome}
                    style={sheetGaveta?.capaUrl ? { objectPosition: objectPosition(sheetGaveta.capaFoco) } : undefined}
                  />
                : <div className="flex h-[min(85vw,510px)] items-center justify-center bg-[#F3F4F6] lg:h-[260px]"><HandPlatter className="h-20 w-20 text-[#9CA3AF]" strokeWidth={1.5} /></div>
              }
              <div className="p-4.5">
                <NomeComEtiquetas item={productSheet}>
                  <h2 className="text-xl font-semibold tracking-tight"><NomeItem texto={productSheet.nomeFormatado ?? productSheet.nome} /></h2>
                </NomeComEtiquetas>
                <DescricaoItem texto={productSheet.descricao} className="my-2 text-[13px] leading-[19px] text-[var(--v-secundario)]" />
                <EtiquetasUtilitarias item={productSheet} className="mb-2" />
                {productSheet.encomenda && (
                  <div className="mb-[8px]" data-testid="ficha-encomenda">
                    <SeloEncomenda item={productSheet} />
                    <div className="mt-[8px] rounded-[8px] border border-[#D8B4FE] bg-[#F3E8FF] px-[12px] py-[10px] text-[13px] leading-[18px] text-[#6B21A8]">
                      <p>Feito por encomenda · pronto em {textoPrazoEncomenda(productSheet.encomenda.prazoHoras)}. Peça separado dos itens de pronta entrega.</p>
                      {productSheet.encomenda.pagamentoAntecipado && <p className="mt-[4px] font-semibold">Pagamento antecipado (Pix ou cartão online).</p>}
                    </div>
                  </div>
                )}
                {productSheet.tipoItem !== 'pizza' && productSheet.tamanhos.length === 0 && (
                  <PriceTag price={productSheet.promocaoPreco ?? productSheet.preco} originalPrice={productSheet.promocaoPreco ? productSheet.preco : null} />
                )}

                {productSheet.tipoItem === 'pizza' && (
                  <div className="mt-1">
                    <GrupoHeader titulo="Tamanho" regra="Escolha 1" obrigatorio contador={selectedTamanhoPizzaId ? '1/1' : '0/1'} atendido={!!selectedTamanhoPizzaId} grudado={fichaGaveta} />
                    {tamanhosDoItem.map((tamanho) => {
                      const isSelected = selectedTamanhoPizzaId === tamanho.id
                      const aPartirDe = precoMinimoPorTamanho.get(tamanho.id)
                      return (
                        <button key={tamanho.id} onClick={() => setSelectedTamanhoPizzaId(tamanho.id)} className={['relative -mx-2 flex w-[calc(100%+1rem)] items-center gap-3 overflow-hidden rounded border-b border-border px-2 text-left last:border-none', fichaGaveta ? 'py-3.5' : 'py-2.5'].join(' ')}>
                          <FlashSelecao ativo={isSelected} />
                          <span className="relative flex-1 text-[14.5px] font-semibold">{nomeLimpo(tamanho.nome)} <span className="font-normal text-text-subtle">({tamanho.fatias} fatias)</span>
                            {/* Quantos sabores cabem é o que decide o tamanho pra
                                quem quer meio a meio, e estava escrito só depois,
                                no cabeçalho da lista de sabores. */}
                            {fichaGaveta && tamanho.maxSabores > 1 && (
                              <span className="mt-0.5 block text-[12px] font-normal text-text-subtle">até {tamanho.maxSabores} sabores</span>
                            )}
                          </span>
                          {fichaGaveta && aPartirDe !== undefined && (
                            <span className="relative flex-shrink-0 text-right text-[11px] leading-tight text-text-subtle">
                              a partir de<br />
                              <span className={['text-[14px] font-semibold transition-colors', isSelected ? 'text-promo' : 'text-text-main'].join(' ')}>{brl(aPartirDe)}</span>
                            </span>
                          )}
                          <span className={['relative flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full border-2 transition-colors', isSelected ? 'border-promo bg-promo' : 'border-border'].join(' ')}>
                            {isSelected && <span className="h-2 w-2 rounded-full bg-white" />}
                          </span>
                        </button>
                      )
                    })}

                    <div className="mt-5" />
                    <GrupoHeader
                      titulo={maxSaboresAtual > 1 ? 'Sabores' : 'Sabor'}
                      regra={maxSaboresAtual > 1 ? `Escolha até ${maxSaboresAtual}` : 'Escolha 1'}
                      obrigatorio={!pizzaSemSaborNoTamanho}
                      contador={`${selectedSabores.length}/${maxSaboresAtual}`}
                      atendido={selectedSabores.length > 0 || pizzaSemSaborNoTamanho}
                      grudado={fichaGaveta}
                    />
                    {saboresDisponiveis.map((sabor) => {
                      // A posição vira o número do indicador e a ordem do nome gravado.
                      const posicao = selectedSabores.findIndex((s) => s.id === sabor.id)
                      const isSelected = posicao >= 0
                      const cheio = selectedSabores.length >= maxSaboresAtual
                      const preco = precoDoSabor(sabor.id)
                      return (
                        <button
                          key={sabor.id}
                          disabled={!isSelected && cheio}
                          onClick={() =>
                            setSelectedSaborIds((prev) => {
                              // Tamanho de um sabor só: escolher outro troca o
                              // anterior e clicar no já marcado não desmarca —
                              // é um radio, igual ao tamanho logo acima.
                              if (maxSaboresAtual === 1) return [sabor.id]
                              if (prev.includes(sabor.id)) return prev.filter((id) => id !== sabor.id)
                              if (prev.length >= maxSaboresAtual) return prev
                              return [...prev, sabor.id]
                            })
                          }
                          className={`${linhaOpcao} disabled:opacity-40`}
                        >
                          <FlashSelecao ativo={isSelected} />
                          <div className="relative flex-1">
                            <div className="text-[14.5px] font-semibold leading-snug">{nomeLimpo(sabor.nome)}</div>
                            {sabor.descricao && <div className="mt-0.5 text-[12px] leading-snug text-text-subtle">{nomeLimpo(sabor.descricao)}</div>}
                          </div>
                          <span className={['relative flex-shrink-0 text-[14px] font-semibold transition-colors', isSelected ? 'text-promo' : 'text-text-main'].join(' ')}>{brl(preco)}</span>
                          <span
                            className={[
                              'relative flex h-5 w-5 flex-shrink-0 items-center justify-center border-2 text-[11px] font-semibold text-white transition-colors',
                              // Quadrado numerado quando dá pra escolher vários: o número
                              // mostra a ordem em que o sabor entra no nome da pizza.
                              maxSaboresAtual > 1 ? 'rounded-menuzia' : 'rounded-full',
                              isSelected ? 'border-promo bg-promo' : 'border-border',
                            ].join(' ')}
                          >
                            {isSelected && (maxSaboresAtual > 1 ? posicao + 1 : <span className="h-2 w-2 rounded-full bg-white" />)}
                          </span>
                        </button>
                      )
                    })}
                    {pizzaSemSaborNoTamanho && (
                      <p className="py-2.5 text-[13px] text-text-subtle" data-sem-sabores>Este tamanho não tem sabores para escolher — a pizza sai como no cardápio.</p>
                    )}
                    {maxSaboresAtual > 1 && selectedSabores.length > 1 && (
                      <p className="mt-2 rounded-menuzia bg-alert-bg px-3 py-2 text-[12px] font-medium leading-relaxed text-alert-text">
                        {selectedSabores.length} sabores — o preço é {restaurante?.pizzaCalculoPreco === 'maior' ? 'o do sabor mais caro' : 'a média dos sabores escolhidos'}.
                      </p>
                    )}

                    {bordasPizza.length > 0 && (
                      <>
                        <GrupoHeader titulo="Borda" regra="Escolha 1" obrigatorio={false} atendido grudado={fichaGaveta} />
                        <button onClick={() => setSelectedBordaId(null)} className={linhaOpcao}>
                          <FlashSelecao ativo={!selectedBordaId} />
                          <span className="relative flex-1 text-[14.5px] font-semibold">Sem borda</span>
                          <span className={['relative flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full border-2 transition-colors', !selectedBordaId ? 'border-promo bg-promo' : 'border-border'].join(' ')}>
                            {!selectedBordaId && <span className="h-2 w-2 rounded-full bg-white" />}
                          </span>
                        </button>
                        {bordasPizza.map((borda) => {
                          const isSelected = selectedBordaId === borda.id
                          return (
                            <button key={borda.id} onClick={() => setSelectedBordaId(borda.id)} className={linhaOpcao}>
                              <FlashSelecao ativo={isSelected} />
                              <span className="relative flex-1 text-[14.5px] font-semibold">{nomeLimpo(borda.nome)}</span>
                              <span className={['relative flex-shrink-0 text-[14px] font-semibold transition-colors', isSelected ? 'text-promo' : 'text-text-main'].join(' ')}>+ {brl(borda.preco)}</span>
                              <span className={['relative flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full border-2 transition-colors', isSelected ? 'border-promo bg-promo' : 'border-border'].join(' ')}>
                                {isSelected && <span className="h-2 w-2 rounded-full bg-white" />}
                              </span>
                            </button>
                          )
                        })}
                      </>
                    )}

                    {massasPizza.length > 0 && (
                      <>
                        <GrupoHeader titulo="Massa" regra="Escolha 1" obrigatorio={false} atendido grudado={fichaGaveta} />
                        <button onClick={() => setSelectedMassaId(null)} className={linhaOpcao}>
                          <FlashSelecao ativo={!selectedMassaId} />
                          <span className="relative flex-1 text-[14.5px] font-semibold">Massa tradicional</span>
                          <span className={['relative flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full border-2 transition-colors', !selectedMassaId ? 'border-promo bg-promo' : 'border-border'].join(' ')}>
                            {!selectedMassaId && <span className="h-2 w-2 rounded-full bg-white" />}
                          </span>
                        </button>
                        {massasPizza.map((massa) => {
                          const isSelected = selectedMassaId === massa.id
                          return (
                            <button key={massa.id} onClick={() => setSelectedMassaId(massa.id)} className={linhaOpcao}>
                              <FlashSelecao ativo={isSelected} />
                              <span className="relative flex-1 text-[14.5px] font-semibold">{nomeLimpo(massa.nome)}</span>
                              <span className={['relative flex-shrink-0 text-[14px] font-semibold transition-colors', isSelected ? 'text-promo' : 'text-text-main'].join(' ')}>+ {brl(massa.preco)}</span>
                              <span className={['relative flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full border-2 transition-colors', isSelected ? 'border-promo bg-promo' : 'border-border'].join(' ')}>
                                {isSelected && <span className="h-2 w-2 rounded-full bg-white" />}
                              </span>
                            </button>
                          )
                        })}
                      </>
                    )}
                  </div>
                )}

                {productSheet.tamanhos.length > 0 && (
                  <div className="mt-1">
                    <GrupoHeader titulo="Tamanho" regra="Escolha 1" obrigatorio contador={selectedTamanhoId ? '1/1' : '0/1'} atendido={!!selectedTamanhoId} grudado={fichaGaveta} />
                    {productSheet.tamanhos.map((tamanho) => {
                      const isSelected = selectedTamanhoId === tamanho.id
                      return (
                        <button key={tamanho.id} onClick={() => setSelectedTamanhoId(tamanho.id)} className="relative -mx-2 flex w-[calc(100%+1rem)] items-center gap-3 overflow-hidden rounded border-b border-border px-2 py-3 text-left last:border-none">
                          <FlashSelecao ativo={isSelected} />
                          <span className="relative flex-1 text-[14.5px] font-semibold">{nomeLimpo(tamanho.nome)}</span>
                          <span className={['relative text-[14px] font-semibold transition-colors', isSelected ? 'text-promo' : 'text-text-main'].join(' ')}>{brl(tamanho.preco)}</span>
                          <span className={['relative flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full border-2 transition-colors', isSelected ? 'border-promo bg-promo' : 'border-border'].join(' ')}>
                            {isSelected && <span className="h-2 w-2 rounded-full bg-white" />}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                )}

                {productSheet.grupos.map((grupo) => {
                  const sel = groupSelections.get(grupo.id) ?? new Map<string, number>()
                  const totalSel = totalGrupo(sel)
                  const isRadio = grupo.maxEscolhas === 1 && !grupo.permiteQuantidade
                  const comStepper = grupo.permiteQuantidade && !isRadio
                  const showError = grupo.obrigatorio && totalSel > 0 && totalSel < grupo.minEscolhas
                  return (
                    <div key={grupo.id} className="mt-5">
                      <GrupoHeader
                        titulo={grupo.nome}
                        regra={
                          grupo.obrigatorio
                            ? grupo.maxEscolhas === 0 ? `No mínimo ${grupo.minEscolhas}` : grupo.minEscolhas === grupo.maxEscolhas ? `Escolha ${grupo.minEscolhas}` : `Escolha ${grupo.minEscolhas}–${grupo.maxEscolhas}`
                            : grupo.maxEscolhas === 0 ? 'Quantos quiser' : grupo.maxEscolhas === 1 ? 'Opcional' : `Até ${grupo.maxEscolhas}`
                        }
                        obrigatorio={grupo.obrigatorio}
                        contador={grupo.maxEscolhas > 0 ? `${totalSel}/${grupo.maxEscolhas}` : totalSel > 0 ? `${totalSel}` : undefined}
                        atendido={grupo.obrigatorio ? totalSel >= grupo.minEscolhas : totalSel > 0}
                        grudado={fichaGaveta}
                      />
                      {grupo.complementos.map((comp) => {
                        const qtdSel = sel.get(comp.id) ?? 0
                        const isSelected = qtdSel > 0
                        const conteudo = (
                          <>
                            {comp.imagemUrl && (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={comp.imagemUrl} alt={comp.nome} loading="lazy" decoding="async" width={56} height={56} className="relative h-14 w-14 flex-shrink-0 rounded border border-border object-cover" />
                            )}
                            <span className={['relative min-w-0 flex-1 text-[14.5px] leading-snug transition-colors', isSelected ? 'font-semibold text-promo-dark' : 'font-semibold'].join(' ')}>{nomeLimpo(comp.nome)}</span>
                            {comp.preco > 0
                              ? <span className={['relative flex-shrink-0 text-[14px] font-semibold transition-colors', isSelected ? 'text-promo' : 'text-text-main'].join(' ')}>+ {brl(comp.preco)}</span>
                              : <span className={['relative flex-shrink-0 rounded px-1.5 py-0.5 text-[11px] font-semibold transition-colors', isSelected ? 'bg-promo-bg text-promo' : 'bg-[#F3F4F6] text-text-subtle'].join(' ')}>Grátis</span>
                            }
                          </>
                        )
                        if (comStepper) {
                          const podeMais = grupo.maxEscolhas === 0 || totalSel < grupo.maxEscolhas
                          return (
                            <div key={comp.id} className="relative -mx-2 flex w-[calc(100%+1rem)] items-center gap-3 overflow-hidden rounded border-b border-border px-2 py-2.5 last:border-none">
                              <FlashSelecao ativo={isSelected} chave={qtdSel} />
                              {conteudo}
                              <div className="relative">
                                <StepperRedondo
                                  qtd={qtdSel}
                                  onMenos={() => changeCompQty(grupo.id, comp.id, -1, grupo.maxEscolhas)}
                                  onMais={() => changeCompQty(grupo.id, comp.id, 1, grupo.maxEscolhas)}
                                  desabilitaMenos={qtdSel === 0}
                                  desabilitaMais={!podeMais}
                                  rotulo={nomeLimpo(comp.nome)}
                                  tamanho={32}
                                />
                              </div>
                            </div>
                          )
                        }
                        return (
                          <button key={comp.id} onClick={() => isRadio ? selectRadio(grupo.id, comp.id) : toggleCheckbox(grupo.id, comp.id, grupo.maxEscolhas)} className={linhaOpcao}>
                            <FlashSelecao ativo={isSelected} chave={qtdSel} />
                            {conteudo}
                            {isRadio ? (
                              <span className={['relative flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full border-2 transition-colors', isSelected ? 'border-promo bg-promo' : 'border-border'].join(' ')}>
                                {isSelected && <span className="h-2 w-2 rounded-full bg-white" />}
                              </span>
                            ) : (
                              <span className={['relative flex h-5 w-5 flex-shrink-0 items-center justify-center rounded border-2 transition-colors', isSelected ? 'border-promo bg-promo' : 'border-border'].join(' ')}>
                                {isSelected && <svg viewBox="0 0 24 24" className="h-3 w-3 fill-white"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" /></svg>}
                              </span>
                            )}
                          </button>
                        )
                      })}
                      {showError && (
                        <div className="mt-1.5 rounded border border-danger/30 bg-danger-bg px-2.5 py-1.5 text-[11px] font-medium text-danger">
                          Selecione ao menos {grupo.minEscolhas} item{grupo.minEscolhas > 1 ? 's' : ''}
                        </div>
                      )}
                    </div>
                  )
                })}

                {productSheet.complementos.length > 0 && (
                  <div className="mt-5">
                    <GrupoHeader titulo="Adicionais" regra="Quantos quiser" obrigatorio={false} contador={selectedAddons.size > 0 ? `${selectedAddons.size}` : undefined} atendido={selectedAddons.size > 0} grudado={fichaGaveta} />
                    {productSheet.complementos.map((addon) => (
                      <button key={addon.id} onClick={() => toggleAddon(addon.nome)} className={linhaOpcao}>
                        <FlashSelecao ativo={selectedAddons.has(addon.nome)} />
                        {addon.imagemUrl && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={addon.imagemUrl} alt={addon.nome} loading="lazy" decoding="async" width={56} height={56} className="relative h-14 w-14 flex-shrink-0 rounded border border-border object-cover" />
                        )}
                        <span className={['relative min-w-0 flex-1 text-[14.5px] leading-snug transition-colors', selectedAddons.has(addon.nome) ? 'font-semibold text-promo-dark' : 'font-semibold'].join(' ')}>{nomeLimpo(addon.nome)}</span>
                        {addon.preco > 0
                          ? <span className={['relative flex-shrink-0 text-[14px] font-semibold transition-colors', selectedAddons.has(addon.nome) ? 'text-promo' : 'text-text-main'].join(' ')}>+ {brl(addon.preco)}</span>
                          : <span className={['relative flex-shrink-0 rounded px-1.5 py-0.5 text-[11px] font-semibold transition-colors', selectedAddons.has(addon.nome) ? 'bg-promo-bg text-promo' : 'bg-[#F3F4F6] text-text-subtle'].join(' ')}>Grátis</span>
                        }
                        <span className={['relative flex h-5 w-5 flex-shrink-0 items-center justify-center rounded border-2 transition-colors', selectedAddons.has(addon.nome) ? 'border-promo bg-promo' : 'border-border'].join(' ')}>
                          {selectedAddons.has(addon.nome) && <svg viewBox="0 0 24 24" className="h-3 w-3 fill-white"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" /></svg>}
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                <div className="mt-5">
                  <h3 className="mb-2.5 text-[15px] font-semibold">Observações</h3>
                  <textarea value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Ex: sem cebola, ponto da batata…" className="min-h-[60px] w-full resize-none rounded border border-border p-2.5 text-sm outline-none focus:border-[var(--tema-primaria)]" />
                </div>
              </div>
            </div>
            <div className="flex flex-shrink-0 flex-col gap-2 border-t border-border p-4.5 pb-[max(env(safe-area-inset-bottom),1.125rem)]">
              {!gruposValidos && <p className="text-center text-[11px] font-medium text-danger">Preencha todos os campos obrigatórios para continuar.</p>}
              {cabeNaFicha !== null && cabeNaFicha <= 5 && <p className="text-center text-[12px] font-semibold text-[#B45309]" data-testid="ficha-restam">{cabeNaFicha > 0 ? `Só restam ${cabeNaFicha} unidade${cabeNaFicha > 1 ? 's' : ''}` : 'Você já tem na sacola todas as unidades disponíveis.'}</p>}
              <div className="flex items-center gap-3.5">
                <StepperRedondo qtd={qty} onMenos={() => setQty((q) => Math.max(1, q - 1))} onMais={() => setQty((q) => (cabeNaFicha !== null && q >= cabeNaFicha ? q : q + 1))} desabilitaMais={cabeNaFicha !== null && qty >= cabeNaFicha} desabilitaMenos={qty <= 1} rotulo="quantidade" tamanho={40} />
                <button
                  onClick={addToCart}
                  disabled={!gruposValidos || cabeNaFicha === 0}
                  className={['flex flex-1 items-center justify-between rounded-lg px-5 py-3.5 text-[15px] font-semibold text-white transition-all', gruposValidos && cabeNaFicha !== 0 ? 'bg-[var(--tema-dark)] shadow-sm hover:brightness-90 active:scale-[0.98]' : 'cursor-not-allowed bg-border'].join(' ')}
                >
                  <span>{editingLineKey ? 'Salvar alterações' : 'Adicionar'}</span>
                  <span>{brl(unitPrice * qty)}</span>
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* ── Checkout (padrão iFood): entrega → pagamento → "Revise o seu pedido" ─────
          No celular o checkout aberto rola no PRÓPRIO documento (a home fica escondida): é
          isso que deixa a barra do navegador recolher ao rolar. Fechado, ou no desktop, segue
          como camada fixa por cima (2026-10-01). */}
      <div className={`fixed inset-0 z-[60] overflow-y-auto bg-[#F3F4F6] transition-all duration-300 lg:flex lg:items-center lg:justify-center lg:overflow-hidden lg:bg-black/50 lg:p-6 lg:translate-x-0 ${checkoutOpen ? 'translate-x-0 max-lg:relative max-lg:overflow-visible lg:opacity-100' : 'translate-x-full lg:opacity-0 lg:pointer-events-none'}`} data-testid="checkout" style={estiloAcao}>
        <div className="mx-auto flex min-h-dvh max-w-[600px] flex-col bg-white lg:block lg:min-h-0 lg:max-h-[85vh] lg:w-full lg:overflow-y-auto lg:rounded lg:pb-0 lg:shadow-2xl">
          <div className="sticky top-0 z-10 flex h-[56px] items-center gap-[8px] border-b border-[#EFEFEF] bg-white px-[8px]">
            <button onClick={checkoutBack} aria-label="Voltar" className="flex h-[40px] w-[40px] items-center justify-center rounded-full text-[var(--tema-dark)] hover:bg-[var(--tema-light)]">
              <ChevronLeft className="h-[24px] w-[24px]" strokeWidth={2.2} />
            </button>
            <span className="flex-1 text-center text-[16px] font-semibold text-[#1F1F1F]" data-testid="titulo-etapa">
              {checkoutStep === 0 ? 'Resumo do pedido' : checkoutStep === 2 ? (tipoPedido === 'retirada' ? 'Retirada' : 'Entrega') : 'Pagamento'}
            </span>
            <span className="w-[40px]" />
          </div>
          <div className="flex gap-[6px] px-[16px] py-[12px]">
            {(checkoutMinStep === 0 ? ORDEM_CHECKOUT : ORDEM_CHECKOUT.slice(1)).map((step) => (
              <div key={step} className={`h-[4px] flex-1 rounded-full ${ORDEM_CHECKOUT.indexOf(checkoutStep) >= ORDEM_CHECKOUT.indexOf(step) ? 'bg-[var(--tema-primaria)]' : 'bg-[#E5E5E5]'}`} />
            ))}
          </div>

          {/* Etapas só com o checkout aberto: fechado ele fica fora da tela, e campos escondidos
              (o telefone de "Seus dados") disputavam com os da janela da conta. */}
          {checkoutOpen && checkoutStep === 0 && (
            <div className="px-[16px] pb-[20px]" data-testid="etapa-resumo">
              <TituloSecao>Itens adicionados</TituloSecao>
              <div className="mb-[16px]">
                {cart.map((line, i) => renderCartLine(line, i < cart.length - 1))}
              </div>
              {orderBumpsBlock}
              {cuponsBlock}
              {resumoValores}
            </div>
          )}

          {checkoutOpen && checkoutStep === 2 && (
            <div className="px-[16px] pb-[20px]" data-testid="etapa-entrega">
              {tipoPedido === 'entrega' && (
                enderecoSalvoOrigem && !mostrarFormEndereco && endereco.rua && endereco.numero && endereco.bairro ? (
                  <section className="mb-[20px]">
                    <TituloSecao>Entregar no endereço</TituloSecao>
                    <div className="flex items-start gap-[12px] rounded-[8px] border border-[#E5E5E5] bg-white p-[14px]" data-testid="endereco-resumo">
                      <span className="flex h-[40px] w-[40px] flex-shrink-0 items-center justify-center rounded-[10px] bg-[#FDECEC] text-[#B91C1C]"><PhMapPin weight="duotone" size={22} aria-hidden /></span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[14px] font-semibold leading-[18px] text-[#3D3D3D]">{endereco.rua}, {endereco.numero}</p>
                        <p className="mt-[2px] text-[12px] leading-[16px] text-[#5C5C5C]">
                          {[endereco.complemento, endereco.bairro, endereco.cep ? `CEP ${endereco.cep}` : ''].filter(Boolean).join(' · ')}
                        </p>
                      </div>
                      <button onClick={() => setMostrarFormEndereco(true)} className="flex-shrink-0 px-[4px] text-[14px] font-semibold text-[var(--tema-dark)]" data-testid="trocar-endereco">Trocar</button>
                    </div>
                  </section>
                ) : (
              <div className="mt-4 rounded-lg border border-border bg-white p-4">
                <h3 className="mb-[12px] text-[16px] font-semibold leading-[20px] text-[#1F1F1F]">Entregar no endereço</h3>
                {/* CEP primeiro: ao preencher, busca rua/bairro/cidade sozinho */}
                <div>
                  <label className="mb-1.5 block text-[13px] font-semibold text-text-main">CEP</label>
                  <input
                    value={endereco.cep}
                    onChange={(e) => { const v = e.target.value; setEndereco((a) => ({ ...a, cep: v })); setCepSemBairro(false); autofillCep(v) }}
                    placeholder="00000-000"
                    inputMode="numeric"
                    className="w-full rounded-md border border-border p-3 text-[15px] outline-none focus:border-[var(--tema-primaria)]" />
                  <p className="mt-1.5 text-[12px] text-text-subtle">{cepBuscando ? 'Buscando endereço…' : 'Informe o CEP que preenchemos rua e bairro pra você.'}</p>
                </div>
                {/* Bairro logo abaixo do CEP: é o que decide o frete/área de entrega */}
                <div className="mt-3">
                  <label className="mb-1.5 block text-[13px] font-semibold text-text-main">Bairro *</label>
                  {bairros.length > 0 ? (
                    <BairroAutocomplete
                      value={endereco.bairro}
                      onChange={(v) => { setEndereco((a) => ({ ...a, bairro: v })); setCepSemBairro(false) }}
                      opcoes={bairros.map((b) => b.bairro)}
                      estrito={listaFechada}
                      semMatchTexto={bairroSemMatchTexto}
                    />
                  ) : (
                    <input value={endereco.bairro} onChange={(e) => setEndereco((a) => ({ ...a, bairro: e.target.value }))} placeholder="Bairro"
                      className="w-full rounded-md border border-border p-3 text-[15px] outline-none focus:border-[var(--tema-primaria)]" />
                  )}
                  {cepSemBairro && endereco.bairro.trim() === '' && (
                    <p className="mt-1.5 text-[12px] font-medium text-warn">
                      O bairro do seu CEP não está na lista da loja — toque na setinha acima e escolha o bairro mais próximo.
                    </p>
                  )}
                </div>
                <div className="mt-3 flex gap-3">
                  <div className="flex-[2]">
                    <label className="mb-1.5 block text-[13px] font-semibold text-text-main">Rua *</label>
                    <input value={endereco.rua} onChange={(e) => setEndereco((a) => ({ ...a, rua: e.target.value }))} placeholder="Nome da rua"
                      className="w-full rounded-md border border-border p-3 text-[15px] outline-none focus:border-[var(--tema-primaria)]" />
                  </div>
                  <div className="flex-1">
                    <label className="mb-1.5 block text-[13px] font-semibold text-text-main">Número *</label>
                    <input value={endereco.numero} onChange={(e) => setEndereco((a) => ({ ...a, numero: e.target.value }))} placeholder="123" inputMode="numeric"
                      className="w-full rounded-md border border-border p-3 text-[15px] outline-none focus:border-[var(--tema-primaria)]" />
                  </div>
                </div>
                <div className="mt-3 flex gap-3">
                  <div className="flex-1">
                    <label className="mb-1.5 block text-[13px] font-semibold text-text-main">Complemento</label>
                    <input value={endereco.complemento} onChange={(e) => setEndereco((a) => ({ ...a, complemento: e.target.value }))} placeholder="Apto, bloco"
                      className="w-full rounded-md border border-border p-3 text-[15px] outline-none focus:border-[var(--tema-primaria)]" />
                  </div>
                  {/* Cidade: já vem com a da loja, mas fica editável pra quem
                      mora na cidade vizinha. Ela é o que impede o cálculo de
                      distância de cair numa rua homônima de outro município. */}
                  <div className="flex-1">
                    <label className="mb-1.5 block text-[13px] font-semibold text-text-main">Cidade</label>
                    <input value={endereco.cidade} onChange={(e) => setEndereco((a) => ({ ...a, cidade: e.target.value }))} placeholder="Cidade"
                      className="w-full rounded-md border border-border p-3 text-[15px] outline-none focus:border-[var(--tema-primaria)]" />
                  </div>
                </div>
                <div className="mt-3">
                  <label className="mb-1.5 block text-[13px] font-semibold text-text-main">Ponto de referência</label>
                  <input value={endereco.referencia} onChange={(e) => setEndereco((a) => ({ ...a, referencia: e.target.value }))} placeholder="Ex: ao lado da padaria, portão azul"
                    className="w-full rounded-md border border-border p-3 text-[15px] outline-none focus:border-[var(--tema-primaria)]" />
                  <p className="mt-1.5 text-[12px] text-text-subtle">Opcional — ajuda quem vai entregar a achar você mais rápido.</p>
                </div>
              </div>
                )
              )}
              {/* Status do frete calculado */}
              {tipoPedido === 'entrega' && (endereco.bairro.trim() || endereco.cep.replace(/\D/g, '').length === 8) && (
                freteStatus === 'calculando' ? (
                  <div className="mt-3 rounded border border-border bg-page/60 px-3 py-2.5 text-[13px] text-text-subtle">Calculando a taxa de entrega…</div>
                ) : freteStatus === 'erro' ? (
                  <div className="mt-3 rounded border border-warn bg-warn-bg px-3 py-3">
                    <p className="text-[13px] font-semibold text-text-main">Não conseguimos calcular a taxa agora.</p>
                    <p className="mt-1 text-[12px] text-text-subtle">Você pode seguir com o pedido — a loja confirma o valor da entrega com você.</p>
                  </div>
                ) : entregavel ? (
                  <div className="mt-3 flex items-center justify-between gap-2 rounded border border-price-bg bg-price-bg/40 px-3 py-2.5 text-[13px]">
                    <span className="font-medium text-text-main">
                      Frete{freteCalc?.fonte === 'raio' && freteCalc.distanciaKm != null ? ` · ~${freteCalc.distanciaKm} km` : ''}
                    </span>
                    <span className="font-semibold text-[#0B7A3E]">{fee === 0 ? 'Grátis' : brl(fee)}</span>
                  </div>
                ) : (
                  <div className="mt-3 rounded border border-danger bg-danger/10 px-3 py-3">
                    <p className="text-[13px] font-semibold text-danger">{freteCalc?.motivo || 'A loja não entrega neste endereço.'}</p>
                    <p className="mt-1 text-[12px] text-text-subtle">Entre em contato com a loja para combinar a entrega.</p>
                    {restaurante?.telefone?.trim() && (
                      <div className="mt-2.5 flex flex-col gap-2 sm:flex-row sm:items-center">
                        <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-text-main">
                          <Phone className="h-4 w-4 flex-shrink-0" strokeWidth={2} />
                          {restaurante.telefone}
                        </span>
                        {numeroWaLoja() && (
                          <a
                            href={`https://wa.me/${numeroWaLoja()}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center justify-center gap-1.5 rounded bg-[#16A34A] px-3 py-2 text-[12px] font-semibold text-white transition-colors hover:bg-[#15803D]"
                          >
                            Falar com a loja no WhatsApp
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                )
              )}

              {tipoPedido === 'retirada' && (
                <section className="mb-[20px]" data-testid="retirada-local">
                  <TituloSecao>Retirar na loja</TituloSecao>
                  <div className="flex items-start gap-[12px] rounded-[8px] border border-[#E5E5E5] bg-white p-[14px]">
                    <span className="flex h-[40px] w-[40px] flex-shrink-0 items-center justify-center rounded-[10px]" style={{ background: iconeFormaPagamento('retirada').fundo }}>{iconeFormaPagamento('retirada').icone}</span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[14px] font-semibold leading-[18px] text-[#3D3D3D]">{restaurante?.nome}</p>
                      <p className="mt-[2px] text-[12px] leading-[16px] text-[#5C5C5C]">{restaurante?.endereco?.trim() || 'Confirme o endereço com a loja.'}</p>
                      <p className="mt-[6px] text-[12px] leading-[16px] text-[#5C5C5C]">Avisaremos quando o pedido estiver pronto. Não há taxa de entrega.</p>
                    </div>
                  </div>
                </section>
              )}

              {(aceitaEntrega || aceitaRetirada) && (
                <section className="mt-[20px] mb-[12px]" data-testid="opcoes-entrega">
                  <TituloSecao>Opções de entrega</TituloSecao>
                  {aceitaEntrega && (
                    <OpcaoRadio
                      ativo={tipoPedido === 'entrega'}
                      onClick={() => setTipoPedido('entrega')}
                      titulo="Padrão"
                      subtitulo={agendando ? 'Entrega agendada' : `Hoje, ${PRAZO_ENTREGA}`}
                      direita={tipoPedido === 'entrega' ? (freteRotulo ?? (fee === 0 ? 'Grátis' : brl(fee))) : undefined}
                      icone={<span className="text-[#15803D]"><IconeEntregador tamanho={17} /></span>}
                      fundoIcone="#ECFDF3"
                      testid="opcao-entrega-padrao"
                    />
                  )}
                  {aceitaRetirada && (
                    <OpcaoRadio
                      ativo={tipoPedido === 'retirada'}
                      onClick={() => setTipoPedido('retirada')}
                      titulo="Retirar na loja"
                      subtitulo="Você busca no balcão"
                      direita="Grátis"
                      icone={iconeFormaPagamento('retirada').icone}
                      fundoIcone={iconeFormaPagamento('retirada').fundo}
                      testid="opcao-retirada"
                    />
                  )}
                </section>
              )}
              {aceitaEntrega && aceitaRetirada && tipoPedido === 'entrega' && (
                <button onClick={() => setTipoPedido('retirada')} className="mb-[20px] flex w-full items-center justify-between gap-[8px] rounded-[10px] border border-dashed border-[#00466F]/30 bg-[#F2F7FB] px-[14px] py-[12px] text-left text-[13px] font-semibold text-[#00466F]" data-testid="atalho-retirada">
                  <span>Taxa grátis retirando o seu pedido na loja</span>
                  <ChevronRight className="h-[18px] w-[18px] flex-shrink-0" strokeWidth={2} />
                </button>
              )}

              {(restaurante.podeAgendar || soEncomenda) && (
                <div className="mb-[20px] rounded-[8px] border border-[#E5E5E5] bg-white p-[14px]" data-testid="checkout-agendamento">
                  <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-text-subtle">{soEncomenda ? 'Quando você quer a encomenda?' : `Quando você quer ${tipoPedido === 'retirada' ? 'retirar' : 'receber'}?`}</h3>
                  {!restaurante.somenteAgendado && !soEncomenda && (
                    <div className="mb-3 grid grid-cols-2 gap-2">
                      {[{ v: false, t: 'Agora' }, { v: true, t: 'Agendar' }].map((o) => (
                        <button
                          key={o.t}
                          type="button"
                          onClick={() => setAgendarEscolhido(o.v)}
                          className={['rounded-lg border px-3 py-2.5 text-[14px] font-semibold transition-colors', agendarEscolhido === o.v ? 'border-[var(--tema-primaria)] bg-[var(--tema-light)] text-[var(--tema-dark)]' : 'border-border text-text-main'].join(' ')}
                        >
                          {o.t}
                        </button>
                      ))}
                    </div>
                  )}
                  {agendando && (
                    agDias === null ? (
                      <p className="text-[13px] text-text-subtle">Carregando horários…</p>
                    ) : agDias.length === 0 ? (
                      <p className="text-[13px] font-semibold text-danger">{soEncomenda ? 'Sem datas disponíveis para encomenda agora. Fale com a loja.' : 'Não há horários disponíveis para agendar agora.'}</p>
                    ) : (
                      <div className="grid grid-cols-2 gap-2">
                        <label className="text-[12px] text-text-subtle">
                          Dia
                          <select value={agData} onChange={(e) => { setAgData(e.target.value); setAgHora('') }} className="mt-1 w-full rounded-lg border border-border bg-white px-3 py-2.5 text-[15px] text-text-main" data-testid="agendamento-dia">
                            {agDias.map((d) => <option key={d.data} value={d.data}>{d.rotulo}</option>)}
                          </select>
                        </label>
                        <label className="text-[12px] text-text-subtle">
                          Horário
                          <select value={agHora} onChange={(e) => setAgHora(e.target.value)} className="mt-1 w-full rounded-lg border border-border bg-white px-3 py-2.5 text-[15px] text-text-main" data-testid="agendamento-hora">
                            <option value="">Escolha</option>
                            {(agDias.find((d) => d.data === agData)?.horarios ?? []).map((h) => <option key={h} value={h}>{h}</option>)}
                          </select>
                        </label>
                      </div>
                    )
                  )}
                </div>
              )}

              {/* Só se chega aqui logado (o telefone vem da sessão): "Seus dados" não aparece.
                  Perfil ainda sem nome (cliente novo ou sem o código confirmado): pede só o nome. */}
              {!perfilCliente?.nome?.trim() && (
                <section className="mt-[8px]" data-testid="checkout-nome">
                  <TituloSecao>Como podemos te chamar?</TituloSecao>
                  <div className="rounded-[8px] border border-[#E5E5E5] bg-white p-[14px]">
                    <label className="mb-1.5 block text-[13px] font-semibold text-text-main">Nome *</label>
                    <input value={cliente.nome} onChange={(e) => setCliente((c) => ({ ...c, nome: e.target.value }))} placeholder="Seu nome" autoComplete="name"
                      className="w-full rounded-md border border-border p-3 text-[15px] outline-none focus:border-[var(--tema-primaria)]" />
                  </div>
                </section>
              )}
            </div>
          )}

          {checkoutOpen && (checkoutStep === 1 || checkoutStep === 3) && (
            <div className="px-[16px] pb-[20px]" data-testid="etapa-pagamento">
              {/* Etapa própria (26/10/2026): enquanto o cliente não escolhe online × na entrega, só os dois
                  cartões grandes aparecem; escolhido, vêm as formas daquele jeito, com "Trocar" para voltar. */}
              {etapaEscolhaPagamento ? (
                <section className="pt-[4px]" data-testid="modo-pagamento">
                  <h2 className="text-[20px] font-semibold leading-[26px] text-[#1F1F1F]">Como prefere pagar?</h2>
                  <p className="mt-[4px] text-[13.5px] leading-[19px] text-[#5C5C5C]">Escolha agora e, em seguida, a forma de pagamento.</p>
                  <div className="mt-[18px] grid grid-cols-2 gap-[12px]">
                    <CartaoModoPagamento tipo="online" titulo="Pagar online" texto="Pix ou cartão, agora pelo app" ativo={false} onClick={() => escolherModo('online')} testid="modo-online" selo="Mais rápido" />
                    <CartaoModoPagamento tipo="entrega" titulo={tipoPedido === 'retirada' ? 'Pagar na retirada' : 'Pagar na entrega'} texto={tipoPedido === 'retirada' ? 'No balcão, ao retirar' : 'Ao receber o pedido'} ativo={false} onClick={() => escolherModo('entrega')} testid="modo-entrega" />
                  </div>
                </section>
              ) : escolheModo && (
                <div className="mb-[16px] flex items-center gap-[12px] rounded-[12px] border border-[#E5E7EB] bg-white p-[10px]" data-testid="modo-escolhido">
                  <span className="flex h-[48px] w-[48px] flex-shrink-0 overflow-hidden rounded-[10px]" style={{ background: modoPagamento === 'online' ? '#EEF4FF' : '#F2F9E6' }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={modoPagamento === 'online' ? '/vitrine/ilustracoes/pagar-online.webp' : '/vitrine/ilustracoes/pagar-entrega.webp'} alt="" className="h-full w-full object-contain mix-blend-multiply" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[14.5px] font-semibold text-[#1F1F1F]">{modoPagamento === 'online' ? 'Pagar online' : tipoPedido === 'retirada' ? 'Pagar na retirada' : 'Pagar na entrega'}</div>
                    <div className="text-[12px] text-[#5C5C5C]">{modoPagamento === 'online' ? 'Pix ou cartão, agora pelo app' : 'Você paga quando receber'}</div>
                  </div>
                  <button type="button" onClick={() => { setModoPagamento(null); setCheckoutError(null) }} className="flex-shrink-0 px-[6px] text-[14px] font-semibold text-[var(--tema-primaria)]" data-testid="trocar-modo">Trocar</button>
                </div>
              )}
              {(pixAgora || cartaoAgora) && (!escolheModo || modoPagamento === 'online') && (
                <section className="mb-[20px]" data-testid="pagar-agora">
                  <TituloSecao>{escolheModo ? 'Escolha a forma' : 'Pagar agora'}</TituloSecao>
                  {pixAgora && <OpcaoRadio
                    ativo={payMethod === 'Pix'}
                    onClick={() => setPayMethod('Pix')}
                    titulo={rotuloPagamento('Pix', tipoPedido)}
                    subtitulo="Pix online: pague agora pelo app do banco (QR Code ou copia e cola)"
                    icone={<PixIcon className="h-[22px] w-[22px]" />}
                    fundoIcone="#E6F7F4"
                    testid="pagamento-pix-online"
                  />}
                  {cartaoAgora && (
                    <OpcaoRadio
                      ativo={payMethod === 'Cartão online'}
                      onClick={() => setPayMethod('Cartão online')}
                      titulo="Cartão online"
                      subtitulo="Crédito ou débito, pago agora pelo Mercado Pago"
                      icone={iconeFormaPagamento('cartao_online').icone}
                      fundoIcone={iconeFormaPagamento('cartao_online').fundo}
                      testid="pagamento-cartao-online"
                    />
                  )}
                </section>
              )}
              {encomendaSemOnline && (
                <p className="mb-[20px] rounded-[8px] border border-[#D8B4FE] bg-[#F3E8FF] px-[12px] py-[10px] text-[13px] font-semibold leading-[18px] text-[#6B21A8]" data-testid="encomenda-sem-online">
                  Esta encomenda precisa de pagamento online, indisponível agora. Fale com a loja.
                </p>
              )}
              {(!escolheModo || modoPagamento === 'entrega') && !pagamentoAntecipado && (
              <section className="mb-[20px]" data-testid="pagar-na-entrega">
                <TituloSecao>{escolheModo ? 'Escolha a forma' : tipoPedido === 'retirada' ? 'Pagar na retirada' : 'Pagar na entrega'}</TituloSecao>
                {pixChave && (
                  <OpcaoRadio ativo={payMethod === (pixAgora ? 'Pix na entrega' : 'Pix')} onClick={() => setPayMethod(pixAgora ? 'Pix na entrega' : 'Pix')} titulo={rotuloPagamento('Pix', tipoPedido)} subtitulo="Pagamento instantâneo e seguro" icone={<PixIcon className="h-[22px] w-[22px]" />} fundoIcone="#E6F7F4" testid="pagamento-pix" />
                )}
                {(cartaoCredito || cartaoDebito) && <OpcaoRadio
                  ativo={payMethod === 'Cartão na entrega'}
                  onClick={() => setPayMethod('Cartão na entrega')}
                  titulo={rotuloPagamento('Cartão na entrega', tipoPedido)}
                  subtitulo={`${cartaoCredito && cartaoDebito ? 'Crédito ou débito' : cartaoCredito ? 'Só crédito' : 'Só débito'} na maquininha${tipoPedido === 'retirada' ? ', ao retirar' : ''}`}
                  icone={iconeFormaPagamento('maquininha').icone}
                  fundoIcone={iconeFormaPagamento('maquininha').fundo}
                  testid="pagamento-cartao"
                />}
                {idsPagamento.includes('Dinheiro') && <OpcaoRadio
                  ativo={payMethod === 'Dinheiro'}
                  onClick={() => setPayMethod('Dinheiro')}
                  titulo={rotuloPagamento('Dinheiro', tipoPedido)}
                  subtitulo={tipoPedido === 'retirada' ? 'Pague em espécie ao retirar' : 'Pague em espécie na entrega'}
                  icone={iconeFormaPagamento('dinheiro').icone}
                  fundoIcone={iconeFormaPagamento('dinheiro').fundo}
                  testid="pagamento-dinheiro"
                />}
                {bandeirasVale.length > 0 && (
                  <OpcaoRadio
                    ativo={payMethod === 'Vale'}
                    onClick={() => setPayMethod('Vale')}
                    titulo="Vale-refeição / alimentação"
                    subtitulo={bandeirasVale.join(', ')}
                    icone={iconeFormaPagamento('vale').icone}
                    fundoIcone={iconeFormaPagamento('vale').fundo}
                    testid="pagamento-vale"
                  />
                )}
              {payMethod === 'Vale' && bandeirasVale.length > 0 && (
                <div className="mt-1 rounded-lg border border-border bg-white p-4" data-testid="vale-bandeiras">
                  <p className="mb-2 text-[13px] font-semibold text-text-main">Qual bandeira?</p>
                  <div className="flex flex-wrap gap-[8px]">
                    {bandeirasVale.map((b) => (
                      <button key={b} type="button" onClick={() => setValeBandeira(b)} aria-pressed={valeBandeira === b}
                        className={`rounded-full border px-[12px] py-[6px] text-[13px] font-medium ${valeBandeira === b ? 'border-[var(--tema-primaria)] bg-[var(--tema-primaria)] text-white' : 'border-border bg-white text-text-main'}`}>{b}</button>
                    ))}
                  </div>
                </div>
              )}
              {payMethod === 'Dinheiro' && (
                <div className="mt-1 rounded-lg border border-border bg-white p-4">
                  <label className="mb-1.5 block text-[13px] font-semibold text-text-main">Troco para quanto?</label>
                  <p className="mb-2 text-[12px] text-text-subtle">Deixe em branco se não precisar de troco.</p>
                  <input value={changeFor} onChange={(e) => setChangeFor(e.target.value)} placeholder="Ex: 50,00" inputMode="decimal"
                    className="w-full rounded-md border border-border p-3 text-[15px] outline-none focus:border-[var(--tema-primaria)]" />
                </div>
              )}

              </section>
              )}
              {/* Cupom ou prêmio de fidelidade */}
              {!etapaEscolhaPagamento && (<>
              <div className="mb-[20px] rounded-[8px] border border-[#E5E5E5] bg-white p-[14px]" data-testid="cupom-codigo">
                <h3 className="mb-[10px] text-[16px] font-semibold leading-[20px] text-[#1F1F1F]">Cupom</h3>
                {recompensaSelecionada || cupomAplicado ? (
                  <div className="flex items-center gap-2.5 rounded border border-[#16A34A]/40 bg-[#DCFCE7] px-3 py-2.5">
                    <Gift className="h-5 w-5 flex-shrink-0 text-[#16A34A]" strokeWidth={2} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13px] font-semibold text-[#15803D]">
                        {recompensaSelecionada
                          ? `Prêmio: ${premioLabelCampanha({ premioTipo: recompensaSelecionada.premioTipo, premioValor: recompensaSelecionada.premioValor }, recompensaSelecionada.premioItemNome)}`
                          : `Cupom ${cupomAplicado?.codigo}`}
                      </div>
                      <div className="truncate text-[12px] text-[#15803D]/80">
                        {beneficio?.tipo === 'item_gratis'
                          ? `Item grátis: ${nomeLimpo(beneficio.itemNome) || 'prêmio'}`
                          : beneficio?.tipo === 'entrega_gratis'
                            ? 'Entrega grátis neste pedido'
                            : `-${brl(desconto)} no pedido`}
                        {!recompensaSelecionada && cupomAplicado?.descricao ? ` · ${cupomAplicado.descricao}` : ''}
                      </div>
                    </div>
                    <button onClick={removerBeneficio} aria-label="Remover cupom ou prêmio" className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-white text-[13px] text-text-subtle shadow-sm transition-colors hover:text-danger">✕</button>
                  </div>
                ) : (
                  <>
                    <div className="flex gap-2">
                      <input
                        value={cupomCodigoInput}
                        onChange={(e) => { setCupomCodigoInput(e.target.value.toUpperCase()); setCupomErro(null) }}
                        placeholder="Código do cupom"
                        autoCapitalize="characters"
                        autoCorrect="off"
                        spellCheck={false}
                        className="w-full rounded-md border border-border p-3 text-[14px] font-semibold uppercase tracking-widest outline-none placeholder:font-normal placeholder:normal-case placeholder:tracking-normal focus:border-[var(--tema-primaria)]"
                      />
                      <button
                        onClick={() => validarCupomCheckout()}
                        disabled={cupomValidando || !cupomCodigoInput.trim()}
                        className="flex-shrink-0 rounded-[10px] bg-[var(--tema-primaria)] px-[18px] text-[14px] font-semibold text-white transition-[filter] hover:brightness-110 disabled:bg-[#EEF0F3] disabled:text-[#8A8F98]"
                      >
                        {cupomValidando ? 'Validando…' : 'Aplicar'}
                      </button>
                    </div>
                    {cupomErro && (
                      <div className="mt-2 rounded border border-danger/30 bg-danger-bg px-2.5 py-2 text-[12px] font-medium text-danger">
                        {cupomErro}
                        {cupomErro === MOTIVO_LOGIN_CUPOM && (
                          <button
                            onClick={() => setContaOpen(true)}
                            className="mt-1.5 block w-full rounded bg-[var(--tema-dark)] px-3 py-2 text-center text-[12px] font-semibold text-white transition-colors hover:brightness-90"
                          >
                            Entrar com meu telefone
                          </button>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>


              {resumoValores}
              </>)}
            </div>
          )}

          {/* Barra do botão: sticky no fim da área que rola, não fixed. Dentro de uma camada com
              transform (a gaveta desliza), fixed vira relativo à camada: no celular, quando a
              barra de endereço do navegador some/aparece ao rolar, o botão subia, abria um vão
              branco embaixo e cobria os campos — e a mensagem de erro, que cresce a barra,
              ficava por cima do conteúdo (o espaço reservado era fixo). Na revisão (3) quem
              tem o botão é o painel "Revise o seu pedido". */}
          {checkoutStep !== 3 && (
            <div className="sticky bottom-0 z-10 mt-auto w-full border-t border-[#EFEFEF] bg-white p-[16px] pb-[max(env(safe-area-inset-bottom),16px)] lg:pb-[16px]" data-barra-checkout>
              {avisoMista()}
              {linhasIndisponiveis.length > 0 ? avisoIndisponivel() : !sacolaMista && checkoutError && <div className="mb-[10px] rounded-[6px] border border-danger bg-danger-bg px-[12px] py-[8px] text-[13px] font-medium text-danger">{checkoutError}</div>}
              <BarraTotal
                total={brl(total)}
                legenda={`${legendaTotal} · ${cartCount} ${cartCount === 1 ? 'item' : 'itens'}`}
                economia={economia > 0 ? brl(economia) : null}
                botao={submitting ? 'Enviando…' : checkoutStep === 1 ? (etapaEscolhaPagamento ? 'Escolha acima' : 'Revisar pedido') : 'Continuar'}
                onClick={checkoutNext}
                desabilitado={submitting || linhasIndisponiveis.length > 0 || (checkoutStep === 1 && etapaEscolhaPagamento) || sacolaMista || (checkoutStep === 2 && encomendaSemData) || (checkoutStep === 1 && encomendaSemOnline)}
              />
            </div>
          )}
        </div>
      </div>

      {/* ── "Revise o seu pedido" (etapa 3): painel por cima do pagamento ──
          Fora da camada do checkout de propósito: ela tem transform, e um fixed lá dentro
          ficaria preso a ela em vez de à tela. */}
      {checkoutOpen && checkoutStep === 3 && (
        <div className="fixed inset-0 flex items-end justify-center bg-[rgba(17,24,39,0.55)] lg:items-center lg:p-6" style={{ zIndex: CAMADA_MAXIMA, ...estiloAcao }} onClick={checkoutBack} data-testid="revise-pedido">
          <div role="dialog" aria-modal="true" aria-labelledby="titulo-revise" onClick={(e) => e.stopPropagation()} className="flex max-h-[92dvh] w-full max-w-[600px] flex-col rounded-t-[16px] bg-white shadow-2xl lg:max-w-[480px] lg:rounded-[12px]">
            <div className="flex-1 overflow-y-auto px-[20px] pt-[12px]">
              <div className="mx-auto mb-[12px] h-[4px] w-[40px] rounded-full bg-[#D4D4D4] lg:hidden" />
              {/* 26/10/2026: ícones coloridos por assunto, "Alterar" em entrega e pagamento, fotos dos itens. */}
              <h2 id="titulo-revise" className="text-[19px] font-semibold leading-[24px] text-[#1F1F1F]">Revise o seu pedido</h2>
              <p className="mb-[6px] text-[13px] leading-[18px] text-[#5C5C5C]">Confira tudo antes de enviar para a loja.</p>
              <div className="divide-y divide-[#EFEFEF]">
                <div className="flex items-start gap-[12px] py-[12px]" data-testid="revise-entrega">
                  <span className="flex h-[40px] w-[40px] flex-shrink-0 items-center justify-center rounded-[10px]" style={{ background: tipoPedido === 'retirada' ? '#E6EFF5' : '#FDECEC' }}>{tipoPedido === 'retirada' ? iconeFormaPagamento('retirada').icone : <PhMapPin weight="duotone" size={22} color="#B91C1C" aria-hidden />}</span>
                  <div className="min-w-0 flex-1 text-[14px] leading-[18px]">
                    <div className="font-semibold text-[#3D3D3D]">
                      {agendando && agData && agHora
                        ? `Agendado: ${agDias?.find((d) => d.data === agData)?.rotulo ?? agData} às ${agHora}`
                        : tipoPedido === 'retirada' ? 'Retirar na loja' : `Entrega hoje · ${PRAZO_ENTREGA}`}
                    </div>
                    <div className="mt-[2px] text-[12px] leading-[16px] text-[#5C5C5C]">
                      {tipoPedido === 'retirada'
                        ? (restaurante?.endereco?.trim() || restaurante?.nome)
                        : `${endereco.rua}, ${endereco.numero}${endereco.complemento ? ` · ${endereco.complemento}` : ''} · ${endereco.bairro}`}
                    </div>
                    {tipoPedido === 'entrega' && endereco.referencia.trim() && <div className="text-[12px] leading-[16px] text-[#5C5C5C]">Ref.: {endereco.referencia}</div>}
                  </div>
                  {ORDEM_CHECKOUT.indexOf(2) >= ORDEM_CHECKOUT.indexOf(checkoutMinStep) && (
                    <button type="button" onClick={() => { setCheckoutError(null); setCheckoutStep(2) }} className="flex-shrink-0 text-[13px] font-semibold text-[var(--tema-primaria)]">Alterar</button>
                  )}
                </div>
                <div className="flex items-start gap-[12px] py-[12px]" data-testid="revise-pagamento">
                  {(() => {
                    const f = payMethod.startsWith('Pix') ? null : iconeFormaPagamento(payMethod === 'Dinheiro' ? 'dinheiro' : payMethod === 'Vale' ? 'vale' : payMethod === 'Cartão online' ? 'cartao_online' : 'maquininha')
                    return (
                      <span className="flex h-[40px] w-[40px] flex-shrink-0 items-center justify-center rounded-[10px]" style={{ background: f ? f.fundo : '#E6F7F4' }}>
                        {f ? f.icone : <PixIcon className="h-[21px] w-[21px]" />}
                      </span>
                    )
                  })()}
                  <div className="min-w-0 flex-1 text-[14px] leading-[18px]">
                    <div className="font-semibold text-[#3D3D3D]">{payMethod === 'Pix' && pixAgora ? 'Pagar agora · Pix online' : payMethod === 'Cartão online' ? 'Pagar agora · Cartão online' : payMethod === 'Vale' ? `Vale · ${valeBandeira ?? ''}` : rotuloPagamento(payMethod === 'Pix na entrega' ? 'Pix' : payMethod, tipoPedido)}</div>
                    <div className="mt-[2px] text-[12px] leading-[16px] text-[#5C5C5C]">
                      {payMethod === 'Dinheiro' ? (changeFor ? `Troco para R$ ${changeFor}` : 'Sem troco')
                        : payMethod === 'Pix' ? (pixAgora ? 'O QR Code aparece logo depois de fazer o pedido' : 'Pagamento instantâneo')
                        : payMethod === 'Pix na entrega' ? 'Pagamento instantâneo'
                        : payMethod === 'Vale' ? (tipoPedido === 'retirada' ? 'Na maquininha, ao retirar' : 'Na maquininha, na entrega')
                        : payMethod === 'Cartão online' ? 'Você digita o cartão logo depois de fazer o pedido'
                        : tipoPedido === 'retirada' ? 'Na maquininha, ao retirar' : 'Na maquininha, na entrega'}
                    </div>
                  </div>
                  <button type="button" onClick={() => { setCheckoutError(null); setCheckoutStep(1) }} className="flex-shrink-0 text-[13px] font-semibold text-[var(--tema-primaria)]">Alterar</button>
                </div>
                <div className="flex items-start gap-[12px] py-[12px]" data-testid="revise-itens">
                  <span className="flex h-[40px] w-[40px] flex-shrink-0 items-center justify-center rounded-[10px] bg-[#FFF6E5]"><HandPlatter className="h-[20px] w-[20px] text-[#B45309]" strokeWidth={2} /></span>
                  <div className="min-w-0 flex-1 text-[14px] leading-[18px]">
                    <div className="font-semibold text-[#3D3D3D]">{cartCount} {cartCount === 1 ? 'item' : 'itens'}</div>
                    <div className="mt-[2px] line-clamp-2 text-[12px] leading-[16px] text-[#5C5C5C]">{cart.map((l) => `${l.qty}× ${nomeLimpo(l.name)}`).join(', ')}</div>
                    {cart.some((l) => l.imagemUrl) && (
                      <div className="mt-[8px] flex gap-[6px]">
                        {cart.filter((l) => l.imagemUrl).slice(0, 5).map((l) => (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img key={l.key} src={l.imagemUrl!} alt="" loading="lazy" className="h-[44px] w-[44px] rounded-[8px] border border-[#EFEFEF] object-cover" />
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex items-start gap-[12px] py-[12px]" data-testid="revise-dados">
                  <span className="flex h-[40px] w-[40px] flex-shrink-0 items-center justify-center rounded-[10px] bg-[#EEF4FF]"><User className="h-[20px] w-[20px] text-[#1D4ED8]" strokeWidth={2} /></span>
                  <div className="min-w-0 flex-1 text-[14px] leading-[18px]">
                    <div className="font-semibold text-[#3D3D3D]">{cliente.nome}</div>
                    {cliente.telefone && <div className="mt-[2px] text-[12px] leading-[16px] text-[#5C5C5C]">{cliente.telefone}</div>}
                  </div>
                </div>
              </div>
              <div className="border-t border-[#EFEFEF] py-[12px]">
                {economia > 0 && <LinhaValor rotulo="Economia" valor={brl(economia)} verde testid="revise-economia" />}
                <LinhaValor rotulo={legendaTotal} valor={brl(total)} forte testid="revise-total" />
              </div>
            </div>
            <div className="border-t border-[#EFEFEF] bg-white p-[16px] pb-[max(env(safe-area-inset-bottom),16px)]" data-barra-checkout>
              {linhasIndisponiveis.length > 0 ? avisoIndisponivel() : checkoutError && <div className="mb-[10px] rounded-[6px] border border-danger bg-danger-bg px-[12px] py-[8px] text-[13px] font-medium text-danger">{checkoutError}</div>}
              <button onClick={checkoutNext} disabled={submitting || linhasIndisponiveis.length > 0 || sacolaMista || encomendaSemOnline || encomendaSemData} className="flex h-[52px] w-full items-center justify-center rounded-[12px] bg-[var(--tema-primaria)] px-[20px] text-[16px] font-semibold text-white shadow-sm transition-[filter] hover:brightness-110 active:scale-[0.98] disabled:opacity-60" data-testid="fazer-pedido">
                {submitting ? 'Enviando…' : 'Fazer pedido'}
              </button>
              <button onClick={checkoutBack} disabled={submitting} className="mt-[8px] w-full py-[10px] text-[14px] font-semibold text-[var(--tema-dark)]" data-testid="alterar-pedido">Alterar pedido</button>
            </div>
          </div>
        </div>
      )}

      {/* ── Confirmação do "Limpar" da sacola ── */}
      {confirmarLimpar && (
        <div className="fixed inset-0 flex items-center justify-center bg-[rgba(17,24,39,0.55)] p-[16px]" style={{ zIndex: CAMADA_MAXIMA }} onClick={() => setConfirmarLimpar(false)} data-testid="confirmar-limpar">
          <div role="dialog" aria-modal="true" aria-labelledby="titulo-limpar" onClick={(e) => e.stopPropagation()} className="w-full max-w-[360px] rounded-[12px] bg-white p-[20px] shadow-2xl">
            <h2 id="titulo-limpar" className="text-[16px] font-semibold text-[#1F1F1F]">Limpar a sacola?</h2>
            <p className="mt-[6px] text-[14px] leading-[20px] text-[#5C5C5C]">{cartCount === 1 ? 'O item sai' : `Os ${cartCount} itens saem`} da sacola.</p>
            <div className="mt-[16px] flex gap-[8px]">
              <button onClick={() => setConfirmarLimpar(false)} className="flex-1 rounded-[8px] border border-[#E5E5E5] py-[12px] text-[14px] font-semibold text-[#3D3D3D]">Cancelar</button>
              <button onClick={() => { setCart([]); setConfirmarLimpar(false) }} className="flex-1 rounded-[8px] bg-[#B91C1C] py-[12px] text-[14px] font-semibold text-white" data-testid="confirmar-limpar-sim">Limpar</button>
            </div>
          </div>
        </div>
      )}

      {/* ── Frete calculator overlay ──────────────────────────────────── */}
      {freteOpen && <div className="fixed inset-0 z-[64] bg-[#111827]/60" onClick={() => setFreteOpen(false)} />}
      {/* Modal centralizado também no celular: como sheet embaixo, o teclado
          subia junto do CEP e cobria o resultado do cálculo. */}
      <div className={['fixed left-1/2 top-1/2 z-[65] flex max-h-[86dvh] w-[calc(100%-2rem)] max-w-[420px] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-md bg-white shadow-2xl transition-all duration-200', freteOpen ? 'scale-100 opacity-100' : 'pointer-events-none scale-95 opacity-0'].join(' ')}>
        {freteOpen && (
          <>
            <div className="flex items-center justify-between border-b border-border p-4.5">
              <h2 className="text-base font-semibold">Calcular frete</h2>
              <button onClick={() => setFreteOpen(false)} className="flex h-[34px] w-[34px] items-center justify-center rounded-full bg-[#F3F4F6] text-xl font-light">×</button>
            </div>
            <div className="flex-1 overflow-y-auto p-4.5 pb-[max(env(safe-area-inset-bottom),1.125rem)]">
              <label className="mb-1.5 block text-xs font-semibold text-text-subtle">CEP</label>
              <div className="flex gap-2">
                <input
                  value={freteCep}
                  onChange={(e) => setFreteCep(e.target.value)}
                  placeholder="00000-000"
                  inputMode="numeric"
                  className="w-full rounded border border-border p-2.5 text-sm outline-none focus:border-[var(--tema-primaria)]"
                />
                <button onClick={calcularFrete} disabled={freteLoading} className="flex-shrink-0 rounded bg-[var(--tema-primaria)] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[var(--tema-dark)] disabled:opacity-60">
                  {freteLoading ? '...' : 'Calcular'}
                </button>
              </div>
              {freteError && <p className="mt-2.5 text-[13px] font-medium text-danger">{freteError}</p>}
              {freteResult && (
                <div className="mt-4 rounded border border-border p-3.5">
                  <p className="text-sm font-semibold">{freteResult.rua || 'Endereço encontrado'}</p>
                  <p className="text-[13px] text-text-subtle">{freteResult.bairro}{freteResult.bairro && freteResult.cidade ? ' · ' : ''}{freteResult.cidade}</p>
                  <div className="mt-2.5 flex items-center justify-between rounded bg-[#DCFCE7] px-3 py-2">
                    <span className="text-[13px] font-semibold text-[#16A34A]">Taxa de entrega</span>
                    <span className="text-sm font-semibold text-[#16A34A]">{ganhouFreteGratis ? 'Grátis' : brl(freteResult.taxa)}</span>
                  </div>
                  {freteGratisAtivo && !ganhouFreteGratis && (
                    <p className="mt-2 text-[12px] font-medium text-[#16A34A]">Pedidos acima de {brl(freteGratisMinimo ?? 0)} têm entrega grátis.</p>
                  )}
                  <button onClick={usarEnderecoDoFrete} className="mt-3 w-full rounded bg-[var(--tema-primaria)] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[var(--tema-dark)]">
                    Usar este endereço no pedido
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* ── Conta do cliente overlay ──────────────────────────────────── */}
      {contaOpen && (
        <div className="fixed inset-0 z-[65] flex items-center justify-center bg-[#111827]/60 p-4" onClick={() => setContaOpen(false)} data-testid="janela-conta">
          <div className="flex max-h-[88dvh] w-full max-w-[480px] flex-col overflow-hidden rounded-md bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-border p-4.5">
              <h2 className="text-base font-semibold">Minha conta</h2>
              <button onClick={() => setContaOpen(false)} className="flex h-[34px] w-[34px] items-center justify-center rounded-full bg-[#F3F4F6] text-xl font-light">×</button>
            </div>
            <div className="flex-1 overflow-y-auto p-4.5 pb-[max(env(safe-area-inset-bottom),1.125rem)]">
              {!perfilCliente ? (
                contaStep === 'telefone' ? (
                  <div className="py-1 text-center">
                    <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-[var(--tema-light)]">
                      <Phone className="h-6 w-6 text-[var(--tema-primaria)]" strokeWidth={2} />
                    </div>
                    <h3 className="text-[17px] font-semibold tracking-tight">Informe seu telefone</h3>
                    <p className="mx-auto mt-1 max-w-[300px] text-[13px] leading-relaxed text-text-subtle">
                      É com ele que a loja te reconhece: seus pedidos, endereço e cupons ficam salvos pra próxima vez.
                    </p>
                    <input
                      value={contaTelefone}
                      onChange={(e) => setContaTelefone(mascararTelefoneBR(e.target.value))}
                      onKeyDown={(e) => { if (e.key === 'Enter' && telefoneCompleto(contaTelefone) && !contaLoading) void enviarCodigoConta() }}
                      placeholder="(00) 00000-0000"
                      inputMode="tel"
                      autoComplete="tel"
                      autoFocus
                      maxLength={16}
                      className="mt-4 w-full rounded border-2 border-border p-3 text-center text-[17px] font-semibold tracking-wide outline-none focus:border-[var(--tema-primaria)]"
                    />
                    {contaError && <p className="mt-2.5 text-[13px] font-medium text-danger">{contaError}</p>}
                    <button onClick={enviarCodigoConta} disabled={contaLoading || !telefoneCompleto(contaTelefone)}
                      className="mt-4 w-full rounded bg-[var(--tema-primaria)] px-4 py-3.5 text-sm font-semibold uppercase tracking-wide text-white transition-colors hover:bg-[var(--tema-dark)] disabled:opacity-60">
                      {contaLoading ? 'Enviando…' : 'Continuar'}
                    </button>
                    <p className="mt-3 text-[12px] leading-relaxed text-text-subtle">
                      Enviamos um código pelo WhatsApp só pra confirmar que o número é seu.
                    </p>
                  </div>
                ) : (
                  <div className="py-1 text-center">
                    <h3 className="text-[17px] font-semibold tracking-tight">Confirme o código</h3>
                    <p className="mx-auto mt-1 max-w-[300px] text-[13px] leading-relaxed text-text-subtle">
                      Enviamos 6 dígitos pelo WhatsApp para <span className="font-semibold text-text-main">{contaTelefone}</span>.
                    </p>
                    <input value={contaCodigo} onChange={(e) => setContaCodigo(e.target.value.replace(/\D/g, ''))}
                      onKeyDown={(e) => { if (e.key === 'Enter' && contaCodigo.length === 6 && !contaLoading) void confirmarCodigoConta() }}
                      placeholder="000000" inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus
                      className="mt-4 w-full rounded border-2 border-border p-3 text-center text-xl font-semibold tracking-[0.5em] outline-none focus:border-[var(--tema-primaria)]" />
                    {contaError && <p className="mt-2.5 text-[13px] font-medium text-danger">{contaError}</p>}
                    <button onClick={confirmarCodigoConta} disabled={contaLoading || contaCodigo.length < 6}
                      className="mt-4 w-full rounded bg-[var(--tema-primaria)] px-4 py-3.5 text-sm font-semibold uppercase tracking-wide text-white transition-colors hover:bg-[var(--tema-dark)] disabled:opacity-60">
                      {contaLoading ? 'Confirmando…' : 'Confirmar código'}
                    </button>
                    <button onClick={() => { setContaStep('telefone'); setContaCodigo(''); setContaError(null) }} className="mt-3 w-full text-center text-[13px] font-semibold text-[var(--tema-primaria)]">
                      Trocar número / reenviar código
                    </button>
                  </div>
                )
              ) : contaEditando ? (
                <>
                  <div className="mb-4 rounded-[12px] border border-[#EFEFEF] bg-[#FAFAFA] p-[14px]" data-testid="perfil-telefone-fixo">
                    <div className="flex items-center justify-between gap-[12px]">
                      <div>
                        <p className="text-[12px] leading-[16px] text-[#5C5C5C]">
                          {clienteSessao?.verificado === false ? 'Seu telefone' : 'Telefone confirmado'}
                        </p>
                        <p className="text-[15px] font-semibold text-[#1F1F1F]">{mascararTelefoneBR(perfilCliente.telefone)}</p>
                      </div>
                      <button onClick={sairConta} className="min-h-[40px] px-[4px] text-[13px] font-semibold text-[#B42318]">Sair</button>
                    </div>
                    <p className="mt-[6px] text-[12px] leading-[16px] text-[#5C5C5C]">O telefone é confirmado pelo WhatsApp e não muda aqui. Para usar outro número, saia e entre com ele.</p>
                  </div>

                  <label className="mb-1.5 block text-xs font-semibold text-text-subtle">Nome</label>
                  <input value={contaNome} onChange={(e) => setContaNome(e.target.value)} placeholder="Seu nome"
                    className="mb-3 w-full rounded border border-border p-2.5 text-sm outline-none focus:border-[var(--tema-primaria)]" />

                  <h3 className="mb-2.5 mt-4 text-xs font-semibold uppercase tracking-wide text-text-subtle">Endereço salvo</h3>
                  {/* CEP primeiro: ao preencher, busca rua/bairro sozinho */}
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-text-subtle">CEP</label>
                    <input
                      value={contaEndereco.cep}
                      onChange={(e) => { const v = e.target.value; setContaEndereco((a) => ({ ...a, cep: v })); setCepSemBairro(false); autofillCep(v, 'conta') }}
                      placeholder="00000-000"
                      inputMode="numeric"
                      className="w-full rounded border border-border p-2.5 text-sm outline-none focus:border-[var(--tema-primaria)]" />
                    <p className="mt-1.5 text-[12px] text-text-subtle">{cepBuscando ? 'Buscando endereço…' : 'Informe o CEP que preenchemos rua e bairro pra você.'}</p>
                  </div>
                  <div className="mt-3 flex gap-3">
                    <div className="flex-[2]">
                      <label className="mb-1.5 block text-xs font-semibold text-text-subtle">Rua</label>
                      <input value={contaEndereco.rua} onChange={(e) => setContaEndereco((a) => ({ ...a, rua: e.target.value }))} placeholder="Nome da rua"
                        className="w-full rounded border border-border p-2.5 text-sm outline-none focus:border-[var(--tema-primaria)]" />
                    </div>
                    <div className="flex-1">
                      <label className="mb-1.5 block text-xs font-semibold text-text-subtle">Número</label>
                      <input value={contaEndereco.numero} onChange={(e) => setContaEndereco((a) => ({ ...a, numero: e.target.value }))} placeholder="123"
                        className="w-full rounded border border-border p-2.5 text-sm outline-none focus:border-[var(--tema-primaria)]" />
                    </div>
                  </div>
                  <div className="mt-3">
                    <label className="mb-1.5 block text-xs font-semibold text-text-subtle">Bairro</label>
                    {bairros.length > 0 ? (
                      <BairroAutocomplete
                        value={contaEndereco.bairro}
                        onChange={(v) => setContaEndereco((a) => ({ ...a, bairro: v }))}
                        opcoes={bairros.map((b) => b.bairro)}
                        estrito={listaFechada}
                        semMatchTexto={bairroSemMatchTexto}
                        compacto
                      />
                    ) : (
                      <input value={contaEndereco.bairro} onChange={(e) => setContaEndereco((a) => ({ ...a, bairro: e.target.value }))} placeholder="Bairro"
                        className="w-full rounded border border-border p-2.5 text-sm outline-none focus:border-[var(--tema-primaria)]" />
                    )}
                  </div>
                  <div className="mt-3 flex gap-3">
                    <div className="flex-1">
                      <label className="mb-1.5 block text-xs font-semibold text-text-subtle">Complemento</label>
                      <input value={contaEndereco.complemento} onChange={(e) => setContaEndereco((a) => ({ ...a, complemento: e.target.value }))} placeholder="Apto, bloco"
                        className="w-full rounded border border-border p-2.5 text-sm outline-none focus:border-[var(--tema-primaria)]" />
                    </div>
                    <div className="flex-1">
                      <label className="mb-1.5 block text-xs font-semibold text-text-subtle">Cidade</label>
                      <input value={contaEndereco.cidade} onChange={(e) => setContaEndereco((a) => ({ ...a, cidade: e.target.value }))} placeholder="Cidade"
                        className="w-full rounded border border-border p-2.5 text-sm outline-none focus:border-[var(--tema-primaria)]" />
                    </div>
                  </div>
                  <div className="mt-3">
                    <label className="mb-1.5 block text-xs font-semibold text-text-subtle">Ponto de referência</label>
                    <input value={contaEndereco.referencia} onChange={(e) => setContaEndereco((a) => ({ ...a, referencia: e.target.value }))} placeholder="Ex: ao lado da padaria"
                      className="w-full rounded border border-border p-2.5 text-sm outline-none focus:border-[var(--tema-primaria)]" />
                  </div>

                  {contaError && <p className="mt-2.5 text-[13px] font-medium text-danger">{contaError}</p>}
                  <button onClick={salvarPerfilConta} disabled={contaLoading}
                    className="mt-4 w-full rounded bg-[var(--tema-primaria)] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[var(--tema-dark)] disabled:opacity-60">
                    {contaLoading ? 'Salvando…' : 'Salvar'}
                  </button>
                  {(perfilCliente.nome || perfilCliente.endereco.rua) && (
                    <button onClick={cancelarEdicaoConta} className="mt-2.5 w-full text-center text-[13px] font-semibold text-text-subtle">
                      Cancelar
                    </button>
                  )}
                </>
              ) : (
                <div data-testid="perfil-cliente">
                  <div className="flex items-center gap-[14px] rounded-[12px] border border-[#EFEFEF] bg-white p-[16px]" data-testid="perfil-cabecalho">
                    <span className="flex h-[56px] w-[56px] flex-shrink-0 items-center justify-center rounded-full bg-[var(--tema-light)] text-[22px] font-semibold text-[var(--tema-primaria)]" aria-hidden>
                      {(perfilCliente.nome.trim().charAt(0) || '?').toUpperCase()}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[17px] font-semibold leading-[22px] text-[#1F1F1F]">{perfilCliente.nome || 'Cliente'}</p>
                      <div className="mt-[4px] flex flex-wrap items-center gap-[8px]">
                        <span className="text-[13px] text-[#5C5C5C]">{mascararTelefoneBR(perfilCliente.telefone)}</span>
                        {clienteSessao?.verificado !== false && (
                          <span className="inline-flex items-center gap-[4px] rounded-full bg-[#E8F5EE] px-[8px] py-[2px] text-[11.5px] font-semibold text-[#0B7A3E]">
                            <Check className="h-[12px] w-[12px]" strokeWidth={3} /> Confirmado
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {contaSaved && <p className="mt-[10px] text-[13px] font-semibold text-[#0B7A3E]" data-testid="perfil-salvo">Dados salvos!</p>}

                  <div className="mt-[12px] divide-y divide-[#EFEFEF] overflow-hidden rounded-[12px] border border-[#EFEFEF] bg-white">
                    <div className="flex items-start gap-[12px] px-[14px] py-[12px]">
                      <span className="flex h-[36px] w-[36px] flex-shrink-0 items-center justify-center rounded-[10px] bg-[#F5F5F5]"><User className="h-[18px] w-[18px] text-[#3D3D3D]" strokeWidth={2} /></span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[12px] leading-[16px] text-[#5C5C5C]">Nome</p>
                        <p className="truncate text-[14px] font-semibold leading-[20px] text-[#1F1F1F]">{perfilCliente.nome || 'Não informado'}</p>
                      </div>
                    </div>
                    <div className="flex items-start gap-[12px] px-[14px] py-[12px]" data-testid="perfil-endereco">
                      <span className="flex h-[36px] w-[36px] flex-shrink-0 items-center justify-center rounded-[10px] bg-[#F5F5F5]"><MapPin className="h-[18px] w-[18px] text-[#3D3D3D]" strokeWidth={2} /></span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[12px] leading-[16px] text-[#5C5C5C]">Endereço de entrega</p>
                        <p className="text-[14px] font-semibold leading-[20px] text-[#1F1F1F]">
                          {perfilCliente.endereco.rua
                            ? `${perfilCliente.endereco.rua}, ${perfilCliente.endereco.numero}${perfilCliente.endereco.complemento ? ` · ${perfilCliente.endereco.complemento}` : ''}`
                            : 'Nenhum endereço salvo'}
                        </p>
                        {(perfilCliente.endereco.bairro || perfilCliente.endereco.cep) && (
                          <p className="mt-[2px] text-[13px] leading-[18px] text-[#5C5C5C]">
                            {[perfilCliente.endereco.bairro, perfilCliente.endereco.cidade, perfilCliente.endereco.cep].filter(Boolean).join(' · ')}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  <button
                    onClick={() => { setContaSaved(false); setContaEditando(true) }}
                    className="mt-[16px] flex min-h-[48px] w-full items-center justify-center gap-[8px] rounded-[10px] bg-[var(--tema-dark)] px-[16px] text-[15px] font-semibold text-white transition-all hover:brightness-95 active:scale-[0.99]"
                    data-testid="perfil-editar"
                  >
                    <Pencil className="h-[16px] w-[16px]" strokeWidth={2.2} /> Editar dados
                  </button>
                  <button onClick={sairConta} className="mt-[8px] min-h-[44px] w-full text-center text-[14px] font-semibold text-[#B42318]" data-testid="perfil-sair">
                    Sair da conta
                  </button>
                </div>
              )}
              {/* Perfil › Notificações (push do app, 0127): só aparece se a loja oferece. */}
              <div className="mt-4">
                <PainelNotificacoesPush slug={slug} vinculo={{ telefone: clienteSessao?.telefone, token: clienteSessao?.token, pedidoId: ultimoPedidoId ?? undefined }} />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Sobre a loja (ficha nova, 2026-10-07) ───────────────────────── */}
      {infoOpen && (
        <FichaLoja
          nome={storeName}
          logoUrl={restaurante.logoUrl}
          aberta={restaurante.lojaAberta}
          horarioTexto={horarioTexto}
          endereco={restaurante.endereco}
          telefone={restaurante.telefone}
          whatsapp={numeroWaLoja()}
          instagramUrl={restaurante.instagramUrl}
          aceitaEntrega={restaurante.aceitaEntrega}
          aceitaRetirada={restaurante.aceitaRetirada}
          prazoEntrega={PRAZO_ENTREGA}
          freteGratisAcima={freteGratisMinimo}
          taxaPadrao={restaurante.taxaEntregaPadrao}
          menorTaxa={menorTaxaEntrega}
          bairros={bairros}
          onFechar={() => setInfoOpen(false)}
          onCalcularFrete={() => { setInfoOpen(false); setFreteOpen(true) }}
        />
      )}

      {/* ── Lembrete de prêmio na sacola: usar agora é um clique ────────── */}
      {premioCarrinhoAberto && premioParaUsarNoCarrinho && (
        <>
          <div className="fixed inset-0 z-[85] bg-[#111827]/70" onClick={() => setPremioCarrinhoAberto(false)} />
          <div className="fixed left-1/2 top-1/2 z-[86] w-[calc(100%-2.5rem)] max-w-[340px] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-lg bg-white shadow-2xl">
            <div className="border-b border-border px-5 pb-4 pt-5 text-center">
              {/* 26/10/2026: cor do tipo do prêmio (COR_BENEFICIO) no selo, no texto e no botão; sem caixa alta. */}
              <span className="mx-auto mb-2.5 flex"><SeloPremio tipo={premioParaUsarNoCarrinho.premioTipo} tamanho={56} /></span>
              <h2 className="text-[17px] font-semibold leading-tight text-text-main">Você tem um prêmio pra usar</h2>
              <p className="mt-1 text-[13px] leading-relaxed text-text-subtle">Aplique agora e ele entra no total deste pedido.</p>
            </div>
            <div className="px-5 pb-5 pt-4 text-center">
              <p className="text-[16px] font-semibold leading-snug first-letter:uppercase" style={{ color: (COR_BENEFICIO[premioParaUsarNoCarrinho.premioTipo] ?? COR_BENEFICIO.item_gratis).texto }}>
                {premioLabelCampanha(
                  { premioTipo: premioParaUsarNoCarrinho.premioTipo, premioValor: premioParaUsarNoCarrinho.premioValor },
                  premioParaUsarNoCarrinho.premioItemNome
                )}
              </p>
              <p className="mt-0.5 text-[12px] text-text-subtle">{premioParaUsarNoCarrinho.campanhaNome}</p>
              <button
                onClick={() => { setPremioCarrinhoAberto(false); usarRecompensa(premioParaUsarNoCarrinho) }}
                className="mt-4 h-[48px] w-full rounded-full px-4 text-[15px] font-semibold text-white transition-[filter] hover:brightness-110 active:scale-[0.99]"
                style={{ background: (COR_BENEFICIO[premioParaUsarNoCarrinho.premioTipo] ?? COR_BENEFICIO.item_gratis).forte }}
              >
                Usar meu prêmio
              </button>
              <button onClick={() => setPremioCarrinhoAberto(false)} className="mt-2 w-full py-2 text-[12.5px] font-semibold text-text-subtle">
                Agora não
              </button>
            </div>
          </div>
        </>
      )}

      {/* ── Prêmio de boas-vindas: o que o cliente já tem antes de comprar ── */}
      {premioModal && (
        <>
          <div className="fixed inset-0 z-[85] bg-[#111827]/70" onClick={fecharPremioModal} />
          <div className="fixed left-1/2 top-1/2 z-[86] w-[calc(100%-2.5rem)] max-w-[360px] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-lg bg-white shadow-2xl">
            <div className="relative bg-gradient-to-br from-[var(--tema-primaria)] to-[var(--tema-dark)] px-5 pb-8 pt-7 text-center">
              <button
                onClick={fecharPremioModal}
                aria-label="Fechar"
                className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-white/20 text-lg font-light text-white"
              >
                ×
              </button>
              <span className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-full bg-white/20 text-[34px] leading-none">🎁</span>
              <h2 className="text-[19px] font-semibold leading-tight text-white">{premioModal.titulo}</h2>
              <p className="mx-auto mt-1 max-w-[240px] text-[13px] leading-relaxed text-white/85">
                {premioModal.origem === 'fidelidade'
                  ? 'Você conquistou este prêmio nesta loja.'
                  : 'A loja liberou este cupom pra você usar hoje.'}
              </p>
            </div>

            <div className="-mt-4 rounded-t-lg bg-white px-5 pb-5 pt-5 text-center">
              <p className="text-[17px] font-semibold leading-snug text-promo">{premioModal.descricao}</p>
              {premioModal.codigo && (
                <div className="mt-3 rounded-md border border-dashed border-[var(--tema-primaria)] bg-[var(--tema-light)] px-3 py-2.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-text-subtle">Código</div>
                  <div className="text-[17px] font-semibold tracking-[0.18em] text-[var(--tema-primaria)]">{premioModal.codigo}</div>
                </div>
              )}
              <button
                onClick={() => { fecharPremioModal(); setTab('cupons') }}
                className="mt-4 w-full rounded-md bg-[var(--tema-primaria)] px-4 py-3.5 text-[13px] font-semibold uppercase tracking-wide text-white transition-colors hover:bg-[var(--tema-dark)] active:scale-[0.99]"
              >
                Ver meus prêmios
              </button>
              <button
                onClick={fecharPremioModal}
                className="mt-2 w-full py-2 text-[12.5px] font-semibold text-text-subtle"
              >
                Continuar no cardápio
              </button>
            </div>
          </div>
        </>
      )}

      {/* Efeito de sucesso do resgate; ao terminar, leva para a sacola. */}
      {sucessoResgate && (
        <SucessoResgate texto={sucessoResgate} onFim={fimSucessoResgate} />
      )}

      {/* ── Toast container ───────────────────────────────────────────── */}
      <div className="pointer-events-none fixed right-3 top-3 z-[95] flex w-[min(260px,calc(100%-5rem))] flex-col items-end gap-2">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className="flex w-full items-center gap-2 rounded-md bg-[#111827]/95 px-3 py-2 text-[12.5px] font-semibold text-white shadow-2xl backdrop-blur-sm"
            style={{ animation: 'toast-pop-top 0.25s ease-out both' }}
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4 flex-shrink-0 fill-status-ready">
              <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" />
            </svg>
            <span className="line-clamp-1">{toast.message}</span>
          </div>
        ))}
      </div>
    </div>
    </VitrineNovaContext.Provider>
    </LojaEtiquetasContext.Provider>
  )
}
