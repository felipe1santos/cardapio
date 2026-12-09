'use client'

import { Children, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRealtimeComFallback } from '@/lib/realtime-fallback'
import type { RealtimePostgresChangesPayload } from '@supabase/supabase-js'
import { aplicarNoQuadro, criarColetorEventos, heartbeatDoKanbanRoda, criarFila, idsDoEvento, mesclarConcluidos, novosSemItens, QUADRO_VAZIO, type LoteEventos, type Quadro } from '@/lib/kanban-quadro'
import {
  type LucideIcon,
  Bell,
  BellRing,
  BellOff,
  ChevronDown,
  MoreHorizontal,
  Volume2,
  Columns3,
  Maximize2,
  Minimize2,
  Inbox,
  ChefHat,
  HandPlatter,
  Eye,
  EyeOff,
  Zap,
  ZapOff,
  Route,
  Bike,
  DoorOpen,
  Plus,
} from 'lucide-react'
import { PainelPedido } from '@/components/pedidos/painel-pedido'
import { PEDIDO_SELECT, buscarPedidosPorIds, mapPedido } from '@/lib/queries/pedidos'
import { TopBar } from '@/components/layout/topbar'
import { Badge } from '@/components/ui/badge'
import { RotaPanel } from '@/components/pedidos/rota-panel'
import { DespacharNoCard } from '@/components/pedidos/despachar-card'
import { CancelarPedidoModal } from '@/components/pedidos/cancelar-modal'
import { getBrowserSupabase } from '@/lib/supabase/client'
import { buscarRestauranteIdDoUsuario } from '@/lib/queries/cardapio'
import { atualizarConfigLoja, buscarFluxoLoja, buscarStatusELoja, definirStatusLoja, FLUXO_LOJA_PADRAO, usaDespachoDeRotas } from '@/lib/queries/ajustes'
import { lojaEstaAberta, type HorarioFuncionamento, type StatusLoja } from '@/lib/timezone'
import { notificarPedido } from '@/lib/notificar'
import { Capacete } from '@/components/icones/capacete'
import { ChamarLalamove, CorridaLalamoveNoCard, ParceiroPixNoCard } from '@/components/pedidos/lalamove-no-card'
import { precisaPixAntes } from '@/lib/entregas/parceiro-pix'
import { pedidoDeApp } from '@/lib/pedido-editavel'
import { CORRIDA_ATIVA, ENTREGA_PROVEDOR_SELECT, mapEntregaProvedor, type EntregaProvedorLinha } from '@/lib/entregas/lalamove-status'
import { CardPedido, CARD_BOTAO_PRINCIPAL, type AcoesCard } from '@/components/pedidos/card-pedido'
import { classeBadge, classeBotao, DINHEIRO } from '@/components/ui/botoes'
import { IcoSeguir } from '@/components/icones/sistema'
import { MenuMaisInfo, ModalInfoPedido, type AbaInfo } from '@/components/pedidos/mais-info'
import { EditarPedidoModal } from '@/components/pedidos/editar-pedido'
import { mapSolicitacaoCard, SOLICITACAO_SELECT, SolicitacaoNoCard, type SolicitacaoCard } from '@/components/pedidos/solicitacao-no-card'
import { avisarStatusLoja } from '@/lib/status-loja-cliente'
import { Dica, Flutuante } from '@/components/ui/flutuante'
import { pedidoParado, tempoParado } from '@/lib/pedido-parado'
import { AvisosPedidos, type Aviso } from '@/components/pedidos/avisos-pedidos'
import { useAlarme } from '@/components/admin/alarme-global'
import { cancelarPedidoRequest, ehNaoEntregue, rotuloCancelamento } from '@/lib/cancelamento'
import { pode, podeNotificarCanal } from '@/lib/auth/permissoes'
import { atualizarConfigImpressao, buscarConfigImpressao, solicitarReimpressao } from '@/lib/queries/impressao'
import {
  avancarStatusPedido,
  entregarPedidoEmRota,
  listarPedidosConcluidos,
  listarPedidosKanban,
  listarPedidosLogistica,
  marcarPedidoEntregue,
  proximoStatusKanban,
  type Pedido,
  type StatusPedido,
} from '@/lib/queries/pedidos'
import { formatarReal } from '@/lib/moeda'
import { ICONES } from '@/lib/icones-painel'
import { pedidoLiberado, textoAgendado } from '@/lib/agendamento'
import { avisoSemMotoboy } from '@/lib/motoboy/aviso'
import { filtrarEncomendas, lerFiltro, type FiltroEncomendas } from '@/lib/encomenda-filtro'
import { FiltroEncomendasBotao, SeloFiltroEncomendas } from '@/components/pedidos/filtro-encomendas'
import { carregarCatalogoNovoPedido, NovoPedidoModal, type CatalogoNovoPedido } from '@/components/pedidos/novo-pedido-modal'
import { CarregandoPagina } from '@/components/admin/barra-carregamento'

/** Janela que junta os eventos de um pedido (status, notificação, coordenadas…) numa busca só (achado #5). */
const ESPERA_EVENTOS_MS = 400
/** Acima disso, mais barato reler as listas do que buscar pedido a pedido. */
const MAX_PEDIDOS_POR_EVENTO = 25

function inicioDoDiaISO() {
  const d = new Date()
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).toISOString()
}

type Coluna = 'recebido' | 'preparando' | 'pronto'

interface ColunaConfig {
  label: string
  headerBg: string
  Icon: LucideIcon
  emptyTitle: string
  EmptyIcon: LucideIcon
}

const COLUNA_CONFIG: Record<Coluna, ColunaConfig> = {
  recebido: {
    label: 'Pedido Recebido',
    headerBg: 'bg-status-pending',
    Icon: Inbox,
    emptyTitle: 'Nenhum pedido novo',
    EmptyIcon: Inbox,
  },
  preparando: {
    label: 'Preparando',
    headerBg: 'bg-[#024A7D]',
    Icon: ChefHat,
    emptyTitle: 'Nada em preparo',
    EmptyIcon: ChefHat,
  },
  pronto: {
    label: 'Pronto p/ Despacho',
    headerBg: 'bg-status-ready',
    Icon: HandPlatter,
    emptyTitle: 'Nada pronto ainda',
    EmptyIcon: HandPlatter,
  },
}

/** Coluna das encomendas (0250): cabeçalho roxo; só aparece com encomenda ativa. */
const COLUNA_ENCOMENDAS: ColunaConfig = {
  label: 'Encomendas',
  headerBg: 'bg-[#7E22CE]',
  Icon: Inbox,
  emptyTitle: 'Nenhuma encomenda',
  EmptyIcon: Inbox,
}
// Classes inteiras (o Tailwind só gera o que aparece escrito): 3 a 5 colunas, com e sem o painel do pedido aberto.
const GRADE: Record<number, string> = { 3: 'lg:grid-cols-3', 4: 'lg:grid-cols-4', 5: 'lg:grid-cols-5' }
const GRADE_COM_PAINEL: Record<number, string> = {
  3: 'lg:grid-cols-[repeat(3,minmax(240px,1fr))]', 4: 'lg:grid-cols-[repeat(4,minmax(240px,1fr))]', 5: 'lg:grid-cols-[repeat(5,minmax(240px,1fr))]',
}




// Milhar com ponto ("R$ 4.088,00"): função única do painel, ver lib/moeda.ts.
const brl = formatarReal

function tempoDecorrido(iso: string, now: number) {
  const totalSec = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 1000))
  const mins = Math.floor(totalSec / 60)
  const secs = totalSec % 60
  return { mins, label: `${mins}:${secs.toString().padStart(2, '0')}` }
}

/** Com o aceite automático ligado, o pedido toca o alarme por esse tempo antes de ir sozinho pra "Preparando". */
const AUTO_ACEITE_DELAY_MS = 5_000



function SubSecao({ titulo, cor, vazio, children }: { titulo: string; cor: string; vazio: string; children: React.ReactNode }) {
  const count = Children.count(children)
  return (
    <div>
      <div className={`mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide ${cor}`}>
        <span>{titulo}</span>
        <span className="rounded-full bg-page px-1.5 text-text-subtle">{count}</span>
      </div>
      {count === 0 ? (
        <div className="rounded-menuzia border border-dashed border-border py-3 text-center text-[11px] text-text-subtle">{vazio}</div>
      ) : (
        <div className="space-y-2">{children}</div>
      )}
    </div>
  )
}

/** Estado vazio de uma coluna do Kanban: ilustração cinza-clara em vez de texto solto. */
function ColunaVazia({ Icon, titulo }: { Icon: LucideIcon; titulo: string }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 py-12 text-center">
      <div className="flex h-20 w-20 items-center justify-center rounded-full bg-page">
        <Icon className="h-9 w-9 text-gray-300" strokeWidth={1.5} />
      </div>
      <span className="text-xs font-medium text-gray-400">{titulo}</span>
    </div>
  )
}

/** Cores por status do 4º kanban: barra lateral acentuada + tint leve (sem poluir). */
const FLUXO_TONE: Record<'transit' | 'done' | 'failed', { accent: string; bg: string; badge: 'preparing' | 'ok' | 'danger'; label: string }> = {
  transit: { accent: 'border-l-status-preparing', bg: 'bg-status-preparing/5', badge: 'preparing', label: 'Em rota' },
  done: { accent: 'border-l-status-ready', bg: 'bg-status-ready/5', badge: 'ok', label: 'Entregue' },
  failed: { accent: 'border-l-danger', bg: 'bg-danger/5', badge: 'danger', label: 'Cancelado' },
}

/**
 * Card das listas da 4ª coluna. `onConcluir` só chega para os pedidos em rota de
 * uma loja que não usa a Logística: é a única tela onde ela fecha a entrega, então
 * o botão precisa estar aqui. O corpo continua sendo um botão (abre os detalhes),
 * mas o container virou div — botão dentro de botão é HTML inválido.
 */
function FluxoCard({ order, tone, onClick, onConcluir, rotulo, acoes, corrida, onCorridaMudou, onErro }: {
  order: Pedido; tone: 'transit' | 'done' | 'failed'; onClick: (card: HTMLElement) => void; onConcluir?: () => void; rotulo?: string
  /** Em trânsito (17/10): tocar no card abre Entregue / Não entregue — as MESMAS chamadas da tela Pedidos. */
  acoes?: { onEntregue?: () => void; onNaoEntregue?: (motivo: string) => void }
  /** Lalamove (0199): corrida do pedido (status, entregador, rastreio). */
  corrida?: EntregaProvedorLinha
  onCorridaMudou?: () => void
  onErro?: (m: string) => void
}) {
  const t = FLUXO_TONE[tone]
  const [aberto, setAberto] = useState(false)
  const [naoEntregue, setNaoEntregue] = useState<string | null>(null)
  const temAcoes = !!(acoes?.onEntregue || acoes?.onNaoEntregue)
  return (
    // Redesign 18/10 (pedido do dono): o mesmo padrão do card das outras colunas — branco, sombra, nº · cliente em
    // negrito, valor verde à direita, linha cinza com tipo · bairro · hora, etiqueta de situação.
    <div className={`rounded-[2px] border border-[#DFE3E8] bg-white shadow-[0_2px_4px_rgba(16,24,40,0.10),0_1px_2px_rgba(16,24,40,0.06)] transition-[border-color] hover:border-[#C9CED6] ${t.accent} border-l-[3px]`} data-testid={`fluxo-${order.numero}`}>
      <button onClick={(e) => (temAcoes ? setAberto((v) => !v) : onClick(e.currentTarget))} aria-expanded={temAcoes ? aberto : undefined} className="w-full px-2.5 pb-1.5 pt-2 text-left">
        <div className="flex items-start justify-between gap-2">
          <span className="min-w-0 truncate text-[12.5px] font-semibold leading-[16px] text-[#111827]"><span className="text-[#374151]">#{order.numero}</span> · {order.clienteNome || 'Cliente'}</span>
          <span className={`whitespace-nowrap text-[12.5px] font-semibold leading-[16px] tabular-nums ${DINHEIRO}`}>{brl(order.total)}</span>
        </div>
        <div className="mt-0.5 flex items-center justify-between gap-2 text-[11.5px] leading-[15px] text-[#6B7280]">
          <span className="min-w-0 truncate">{order.tipo === 'entrega' ? 'Entrega' : order.canal === 'mesa' ? 'Mesa' : 'Retirada'}{order.tipo === 'entrega' && order.enderecoBairro ? ` · ${order.enderecoBairro}` : ''}{order.entregadorNome ? ` · ${order.entregadorNome}` : ''}</span>
          <span className="flex-shrink-0 tabular-nums">{new Date(order.criadoEm).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
        </div>
        {/* Bloco B (19/10): cancelado mostra quem cancelou + motivo; "Não entregue" só quando saiu e não chegou. */}
        {order.status === 'cancelado' && (() => { const r = rotuloCancelamento(order); return (
          <p className="mt-1 truncate text-[11px] leading-[15px] text-[#B91C1C]" title={`${r.titulo} ${r.quem} · ${r.motivo}`} data-testid="fluxo-cancelamento">{r.quem} · {r.motivo}</p>
        ) })()}
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <Badge tone={t.badge}>{rotulo ?? (order.status === 'cancelado' ? rotuloCancelamento(order).titulo : t.label)}</Badge>
          {/* Em rota há dias é pedido esquecido, não entrega em andamento. */}
          {pedidoParado(order, Date.now()) && (
            <Badge tone="danger" title="Ninguém fechou este pedido. Conclua ou cancele.">Parado há {tempoParado(order.criadoEm, Date.now())}</Badge>
          )}
        </div>
      </button>
      {corrida && (
        <div className="px-3 pb-2">
          <CorridaLalamoveNoCard corrida={corrida} compacto={!CORRIDA_ATIVA.includes(corrida.status)} onMudou={() => onCorridaMudou?.()} onErro={(m) => onErro?.(m)} />
        </div>
      )}
      {onConcluir && !temAcoes && (
        <div className="px-3 pb-3">
          <button type="button" className={`${classeBotao('verde', 'normal')} w-full`} onClick={onConcluir}>
            Entregue
          </button>
        </div>
      )}
      {temAcoes && aberto && (
        <div className="space-y-2 px-3 pb-3" data-testid={`fluxo-acoes-${order.numero}`}>
          {naoEntregue === null ? (
            <div className="flex gap-2">
              {acoes?.onEntregue && <button type="button" className={`${classeBotao('verde', 'normal')} flex-1`} onClick={acoes.onEntregue} data-testid="fluxo-entregue">Entregue</button>}
              {acoes?.onNaoEntregue && (
                <button type="button" onClick={() => setNaoEntregue('')} data-testid="fluxo-nao-entregue"
                  className="flex-1 rounded-menuzia border border-border bg-white px-2 text-[11px] font-semibold uppercase tracking-wide text-[#B91C1C] hover:border-[#FCA5A5] hover:bg-[#FEF2F2]">
                  Não entregue
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              <input autoFocus value={naoEntregue} onChange={(e) => setNaoEntregue(e.target.value)} maxLength={200} placeholder="Motivo (ex.: cliente não atendeu)"
                aria-label="Motivo de não entregue" data-testid="fluxo-motivo" className="h-[36px] w-full rounded-menuzia border border-border bg-white px-2 text-[13px]" />
              <div className="flex gap-2">
                <button type="button" onClick={() => setNaoEntregue(null)} className="flex-1 rounded-menuzia border border-border bg-white px-2 py-2 text-[11px] font-semibold uppercase tracking-wide text-text-subtle">Voltar</button>
                <button type="button" disabled={naoEntregue.trim().length < 3} onClick={() => acoes?.onNaoEntregue?.(naoEntregue.trim())} data-testid="fluxo-confirmar-nao-entregue"
                  className="flex-1 rounded-menuzia bg-[#B91C1C] px-2 py-2 text-[11px] font-semibold uppercase tracking-wide text-white hover:bg-[#991B1B] disabled:opacity-50">Confirmar</button>
              </div>
            </div>
          )}
          <button type="button" onClick={(e) => onClick(e.currentTarget)} className="w-full text-[12px] font-semibold text-primary hover:underline">Ver pedido</button>
        </div>
      )}
    </div>
  )
}


export default function PedidosPage() {
  const supabase = useMemo(() => getBrowserSupabase(), [])
  const [restauranteId, setRestauranteId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  // Recado curto depois da saída sem entregador: diz se o cliente foi avisado.
  const [avisoSaida, setAvisoSaida] = useState<{ tom: 'ok' | 'alerta'; texto: string } | null>(null)
  const [orders, setOrders] = useState<Pedido[]>([])
  // Agendados (0121) que ainda não entraram no fluxo: ficam numa faixa à parte, sem
  // alarme, sem aceite automático e sem impressão até `liberaMin` antes do horário.
  const [agendados, setAgendados] = useState<Pedido[]>([])
  const liberaMinRef = useRef(30)
  const [transit, setTransit] = useState<Pedido[]>([])
  const [concluded, setConcluded] = useState<Pedido[]>([])
  // Painel do pedido (2026-10-03): guarda o pedido aberto e acompanha as listas em tempo real.
  const [detail, setDetailSnap] = useState<Pedido | null>(null)
  const [editandoPag, setEditandoPag] = useState(false)
  useEffect(() => { setEditandoPag(false) }, [detail?.id])
  const [cancelando, setCancelando] = useState<Pedido | null>(null)
  const [reimpEstado, setReimpEstado] = useState<'idle' | 'enviando' | 'ok' | 'erro'>('idle')
  const [now, setNow] = useState(() => Date.now())
  const [showCol4, setShowCol4] = useState(false)
  // Encomendas (0250): entram no Kanban na hora e ficam até a loja avançar; o operador esconde para não atrapalhar
  // os pedidos do dia (preferência do aparelho).
  const [mostrarEncomendas, setMostrarEncomendas] = useState(true)
  // Filtro por data da coluna Encomendas (09/12): só filtra o que já está carregado; guardado na aba.
  const [filtroEnc, setFiltroEnc] = useState<FiltroEncomendas>({ tipo: 'todas' })
  const [showStats, setShowStats] = useState(true)
  // Realtime e o poll de 8s podem disparar refetch() quase ao mesmo tempo; sem
  // isso, a resposta mais lenta pode resolver depois e sobrescrever o estado
  // com dados desatualizados (card sumindo, alarme disparando fora de hora).
  const refetchSeq = useRef(0)
  // O alarme vive no layout (toca em qualquer tela do painel); aqui ficam só os controles.
  const alarme = useAlarme()!
  const [autoAceitar, setAutoAceitar] = useState(false)
  const autoAceitarRef = useRef(false)
  const autoAceiteTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map())
  const ordersRef = useRef<Pedido[]>([])
  const avancarRef = useRef<(p: Pedido) => void>(() => {})
  const [focusMode, setFocusMode] = useState(false)
  const [rotaOpen, setRotaOpen] = useState(false)
  // Estável: o relógio de 1 s re-renderiza esta página; o RotaPanel (memo) e os mapas não podem ir junto.
  const fecharRota = useCallback(() => setRotaOpen(false), [])
  const mapsKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY
  const [lojaStatus, setLojaStatus] = useState<{ statusLoja: StatusLoja; horarioFuncionamento: HorarioFuncionamento | null } | null>(null)
  // Loja sem entregador fecha a entrega aqui mesmo (Ajustes › Entrega). Começa
  // no default antigo pra não mostrar botões que a loja não pediu.
  const [fluxo, setFluxo] = useState(FLUXO_LOJA_PADRAO)
  // Lalamove (0199): corridas por pedido (realtime em entregas_provedor) e se o botão aparece (módulo + chaves + ligada).
  const [corridas, setCorridas] = useState<Record<string, EntregaProvedorLinha>>({})
  // Solicitações do cliente pendentes (Fase 2, 18/10): por pedido; realtime em pedido_solicitacoes.
  const [solicitacoes, setSolicitacoes] = useState<Record<string, SolicitacaoCard>>({})
  async function decidirSolicitacao(s: SolicitacaoCard, acao: 'aplicar' | 'recusar' | 'concluir', motivo?: string | null) {
    const r = await fetch(`/api/admin/pedidos/${s.pedidoId}/solicitacao`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ acao, solicitacaoId: s.id, motivo }) }).catch(() => null)
    const j = (await r?.json().catch(() => ({}))) as { error?: string; codigo?: string; mudancas?: string[] }
    if (r?.ok) { setSolicitacoes((m) => { const c = { ...m }; delete c[s.pedidoId]; return c }); if (acao === 'aplicar') setAvisoSaida({ tom: 'ok', texto: `Solicitação do cliente aplicada${j.mudancas?.length ? `: ${j.mudancas.join(' · ')}` : ''}.` }); if (restauranteId) refetch(restauranteId) }
    return { ok: !!r?.ok, semProposta: j.codigo === 'sem_proposta', erro: j.error }
  }
  // Entregadores (0199 Lalamove; 0208 iFood Sob Demanda e Foody): o servidor diz quais botões mostrar (módulo + ligado + credenciais).
  const [entregadoresAtivos, setEntregadoresAtivos] = useState<('lalamove' | 'ifood' | 'foody' | 'uber')[]>([])
  // 21/10: sem Pix online, parceiro que não recebe na entrega some dos pedidos a receber (com a dica).
  const [pixOnlineLoja, setPixOnlineLoja] = useState(false)
  useEffect(() => {
    if (!restauranteId) { setEntregadoresAtivos([]); return }
    let vivo = true
    fetch('/api/admin/entregas/ativos', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((j) => { if (vivo) { setEntregadoresAtivos(Array.isArray(j?.ativos) ? j.ativos : []); setPixOnlineLoja(j?.pixOnline === true) } }).catch(() => {})
    return () => { vivo = false }
  }, [restauranteId])
  const aoChamarLalamove = useCallback((c: EntregaProvedorLinha) => { setCorridas((m) => ({ ...m, [c.pedidoId]: c })) }, [])
  // "Mais informações" do card (redesign 18/10): menu sobre o card e modal central por assunto.
  const [maisInfo, setMaisInfo] = useState<{ pedidoId: string; ancora: HTMLButtonElement } | null>(null)
  const maisInfoAncora = useRef<HTMLButtonElement | null>(null)
  const [modalInfo, setModalInfo] = useState<{ pedidoId: string; aba: AbaInfo } | null>(null)
  // Editar pedido (18/10): lápis do card e botão do painel abrem a mesma janela (itens, endereço, pagamento).
  const [editando, setEditando] = useState<string | null>(null)
  const fecharMaisInfo = useCallback(() => setMaisInfo(null), [])
  const [lojaMenuOpen, setLojaMenuOpen] = useState(false)
  const [maisAberto, setMaisAberto] = useState(false)
  // Item 58: "Despacho aberto" e "Entregar sem entregador" vieram da Logística para o menu "⋯".
  // Item 61: "Despacho automático" (no lugar do "Despacho aberto"). Liga/desliga pelo servidor (auditado).
  const [despachoAuto, setDespachoAuto] = useState(false)
  const [semMotoboy, setSemMotoboy] = useState(0)
  const [motoboysCadastrados, setMotoboysCadastrados] = useState(0)
  const [confirmaSemEntregador, setConfirmaSemEntregador] = useState(false)
  // Menus do topo (Mais e status da loja): portal por cima de tudo; Esc e clique fora fecham.
  const botaoStatus = useRef<HTMLButtonElement>(null)
  const botaoMais = useRef<HTMLButtonElement>(null)
  const fecharMenuLoja = useCallback(() => setLojaMenuOpen(false), [])
  const fecharMais = useCallback(() => setMaisAberto(false), [])

  // restaura preferências (4º kanban e barra de métricas; o som é restaurado em use-alarme)
  useEffect(() => {
    setShowCol4(localStorage.getItem('menuzia:kanban-col4') === '1')
    setShowStats(localStorage.getItem('menuzia:kanban-stats') !== '0')
    setMostrarEncomendas(localStorage.getItem('menuzia:kanban-encomendas') !== '0')
    setFiltroEnc(lerFiltro(sessionStorage.getItem('menuzia:kanban-encomendas-filtro')))
  }, [])


  // ── Aceite automático de pedidos ──────────────────────────────────────────
  /** Cancela o timer de aceite automático de um pedido (ou de todos, sem argumento). */
  const cancelarAutoAceite = useCallback((pedidoId?: string) => {
    const timers = autoAceiteTimersRef.current
    if (pedidoId) {
      const t = timers.get(pedidoId)
      if (t) {
        clearTimeout(t)
        timers.delete(pedidoId)
      }
      return
    }
    for (const t of timers.values()) clearTimeout(t)
    timers.clear()
  }, [])

  /**
   * Agenda o aceite automático dos pedidos "recebido" ainda sem timer.
   * O pedido fica alguns segundos tocando o alarme/piscando e então avança
   * sozinho para "Preparando" — a menos que alguém aceite/recuse antes
   * (o timer confere o status atual na hora de disparar).
   */
  const agendarAutoAceite = useCallback(
    (pedidos: Pedido[]) => {
      if (!autoAceitarRef.current) return
      const timers = autoAceiteTimersRef.current
      for (const p of pedidos) {
        if (p.status !== 'recebido' || p.preparandoNotificado || timers.has(p.id)) continue
        const timer = setTimeout(() => {
          timers.delete(p.id)
          if (!autoAceitarRef.current) return
          const atual = ordersRef.current.find((o) => o.id === p.id)
          if (atual && atual.status === 'recebido') avancarRef.current(atual)
        }, AUTO_ACEITE_DELAY_MS)
        timers.set(p.id, timer)
      }
    },
    []
  )

  function toggleStats() {
    setShowStats((v) => {
      const next = !v
      localStorage.setItem('menuzia:kanban-stats', next ? '1' : '0')
      return next
    })
  }

  function toggleSom() {
    alarme.setSomAtivo(!alarme.somAtivo)
  }

  // modo tela cheia: esconde a sidebar e entra em fullscreen do navegador
  async function toggleFocus() {
    const next = !focusMode
    setFocusMode(next)
    window.dispatchEvent(new CustomEvent('menuzia:focus-mode', { detail: next }))
    try {
      if (next) await document.documentElement.requestFullscreen?.()
      else if (document.fullscreenElement) await document.exitFullscreen?.()
    } catch {
      /* navegador bloqueou fullscreen — modo foco continua valendo */
    }
  }

  // sincroniza quando o usuário sai do fullscreen pelo Esc + restaura sidebar ao sair da página
  useEffect(() => {
    const onFs = () => {
      if (!document.fullscreenElement) {
        setFocusMode(false)
        window.dispatchEvent(new CustomEvent('menuzia:focus-mode', { detail: false }))
      }
    }
    document.addEventListener('fullscreenchange', onFs)
    return () => {
      document.removeEventListener('fullscreenchange', onFs)
      window.dispatchEvent(new CustomEvent('menuzia:focus-mode', { detail: false }))
    }
  }, [])

  useEffect(() => {
    if (!focusMode) return
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('[data-modal-central], [data-flutuante]')) void toggleFocus() }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusMode])

  useEffect(() => {
    if (!restauranteId) return
    fetch('/api/admin/despacho/automatico', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((j) => { if (j) setDespachoAuto(j.ligado === true) }).catch(() => {})
  }, [restauranteId])

  async function alternarDespachoAuto() {
    if (!restauranteId) return
    const v = !despachoAuto
    setDespachoAuto(v)
    try {
      const r = await fetch('/api/admin/despacho/automatico', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ligado: v }) })
      if (!r.ok) throw new Error()
      const j = await r.json().catch(() => ({}))
      setSemMotoboy(v ? Number(j.semMotoboy ?? 0) : 0)
      setMotoboysCadastrados(Number(j.cadastrados ?? 0))
    } catch { setDespachoAuto(!v); setError('Não foi possível salvar o despacho automático.') }
  }

  // Despacho automático ligado: pedido de entrega que ficou pronto vai para um motoboy disponível.
  // O servidor também despacha (cozinha, PDV, app do motoboy e cron); aqui é a passagem na hora.
  const prontosSemMotoboy = orders.filter((o) => o.status === 'pronto' && o.tipo === 'entrega' && !o.entregadorId).map((o) => o.id).join(',')
  useEffect(() => {
    if (!despachoAuto || !prontosSemMotoboy) { setSemMotoboy(0); return }
    let vivo = true
    const rodar = () => fetch('/api/admin/despacho/automatico', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ acao: 'rodar' }) })
      .then((r) => (r.ok ? r.json() : null)).then((j) => { if (vivo && j) { setSemMotoboy(Number(j.semMotoboy ?? 0)); setMotoboysCadastrados(Number(j.cadastrados ?? 0)) } }).catch(() => {})
    void rodar()
    const t = setInterval(() => { if (document.visibilityState === 'visible') void rodar() }, 30_000)
    return () => { vivo = false; clearInterval(t) }
  }, [despachoAuto, prontosSemMotoboy])

  /** Modo "entrega sem entregador" (o mesmo da Logística): bloqueado com pedido em rota. */
  async function mudarModoEntrega(semEntregador: boolean) {
    if (!restauranteId) return
    if (semEntregador && transit.length > 0) { setError(`Há ${transit.length} pedido(s) em rota. Conclua antes de entregar sem entregador.`); setConfirmaSemEntregador(false); return }
    try {
      await atualizarConfigLoja(supabase, restauranteId, { entregaSemEntregador: semEntregador })
      setFluxo((f) => ({ ...f, entregaSemEntregador: semEntregador }))
    } catch {
      setError('Não foi possível mudar o modo de entrega.')
    }
    setConfirmaSemEntregador(false)
    setMaisAberto(false)
  }

  /** Despacho pelo card (item 58): sai das colunas na hora e entra em "Em trânsito". */
  function aoDespachar(p: Pedido, entregadorId: string | null) {
    setOrders((prev) => prev.filter((o) => o.id !== p.id))
    setTransit((prev) => (prev.some((o) => o.id === p.id) ? prev : [...prev, { ...p, status: 'em_rota', entregadorId }]))
    if (restauranteId) refetch(restauranteId)
  }

  function alternarEncomendas() {
    setMostrarEncomendas((v) => {
      const next = !v
      localStorage.setItem('menuzia:kanban-encomendas', next ? '1' : '0')
      return next
    })
  }

  function mudarFiltroEnc(f: FiltroEncomendas) {
    setFiltroEnc(f)
    sessionStorage.setItem('menuzia:kanban-encomendas-filtro', JSON.stringify(f))
  }

  function toggleCol4() {
    setShowCol4((v) => {
      const next = !v
      localStorage.setItem('menuzia:kanban-col4', next ? '1' : '0')
      return next
    })
  }

  // Achado #5 (25/10): o evento não relê mais o quadro inteiro. As quatro listas ficam também numa ref para o pedido que
  // mudou ser encaixado sobre o estado mais recente; recargas e encaixes rodam em fila, um de cada vez, para uma resposta
  // antiga nunca sobrescrever uma nova.
  const quadroRef = useRef<Quadro>(QUADRO_VAZIO)
  const filaRef = useRef<ReturnType<typeof criarFila> | null>(null)
  if (!filaRef.current) filaRef.current = criarFila()
  // Recargas colapsadas na fila (criarFila): se alguma delas pediu os concluídos inteiros, a que roda pede inteiros.
  const concluidosInteirosRef = useRef(false)
  const rebuscadosRef = useRef(new Set<string>())
  // Maior `atualizado_em` dos concluídos da última leitura (lista ou delta): o relógio só baixa o que mudou depois.
  const ultimoConcluidoRef = useRef<string | null>(null)
  const aplicarQuadro = useCallback((q: Quadro) => {
    quadroRef.current = q
    setOrders(q.orders)
    setAgendados(q.agendados)
    setTransit(q.transit)
    setConcluded(q.concluded)
  }, [])
  const naFila = useCallback((trabalho: () => Promise<void>) => filaRef.current!.rodar(trabalho), [])

  const buscarCorridas = useCallback(async (id: string) => {
    // Corridas da Lalamove: as ativas (de qualquer dia) e as de hoje (para o card concluído). Falha aqui não derruba o Kanban.
    const corridasHoje = await supabase.from('entregas_provedor').select(ENTREGA_PROVEDOR_SELECT).eq('restaurante_id', id)
      .or(`status.in.(${CORRIDA_ATIVA.join(',')}),criado_em.gte.${inicioDoDiaISO()}`).order('criado_em', { ascending: false }).limit(300)
      .then((r) => (r.error ? [] : (r.data ?? []).map((l) => mapEntregaProvedor(l as Record<string, unknown>))), () => [] as EntregaProvedorLinha[])
    // Uma corrida por pedido: a ativa vence; senão a mais recente (a lista vem da mais nova para a mais antiga).
    const porPedido: Record<string, EntregaProvedorLinha> = {}
    for (const c of corridasHoje) if (!porPedido[c.pedidoId] || (CORRIDA_ATIVA.includes(c.status) && !CORRIDA_ATIVA.includes(porPedido[c.pedidoId].status))) porPedido[c.pedidoId] = c
    setCorridas(porPedido)
  }, [supabase])

  const buscarSolicitacoes = useCallback(async (id: string) => {
    // Solicitações pendentes do cliente (uma por pedido). Falha aqui não derruba o Kanban.
    const { data: sols } = await supabase.from('pedido_solicitacoes').select(SOLICITACAO_SELECT).eq('restaurante_id', id).eq('status', 'pendente').limit(100)
    setSolicitacoes(Object.fromEntries(((sols ?? []) as Record<string, unknown>[]).map(mapSolicitacaoCard).map((s) => [s.pedidoId, s])))
  }, [supabase])

  /** Recarga das listas. `concluidosDelta` (relógio): dos concluídos, só os que mudaram desde a última leitura. */
  const refetch = useCallback(
    (id: string, opcoes?: { concluidosDelta?: boolean }) => {
      if (!opcoes?.concluidosDelta) concluidosInteirosRef.current = true
      return filaRef.current!.rodarCompleto(async () => {
      const seq = ++refetchSeq.current
      const soDelta = !concluidosInteirosRef.current
      concluidosInteirosRef.current = false
      try {
        const inicio = inicioDoDiaISO()
        const ultimo = ultimoConcluidoRef.current
        // Margem de 2 min: transação gravada um pouco depois do próprio `atualizado_em` não escapa do delta.
        const desdeDelta = soDelta && ultimo ? new Date(Date.parse(ultimo) - 120_000).toISOString() : null
        const desdeConcluidos = desdeDelta && desdeDelta > inicio ? desdeDelta : inicio
        const [kanban, logistica, finalizados] = await Promise.all([
          listarPedidosKanban(supabase, id),
          listarPedidosLogistica(supabase, id),
          listarPedidosConcluidos(supabase, id, desdeConcluidos),
          buscarCorridas(id),
        ])
        // uma chamada mais nova já começou e vai vencer — descarta esta resposta
        // desatualizada em vez de deixá-la sobrescrever o estado por último.
        if (seq !== refetchSeq.current) return

        if (finalizados.length) ultimoConcluidoRef.current = finalizados.reduce((m, p) => (p.atualizadoEm > m ? p.atualizadoEm : m), finalizados[0].atualizadoEm)
        else if (desdeConcluidos === inicio) ultimoConcluidoRef.current = null
        const idsAtivos = new Set([...kanban, ...logistica].map((p) => p.id))
        const concluidos = desdeConcluidos === inicio ? finalizados : mesclarConcluidos(quadroRef.current.concluded, finalizados, inicio, idsAtivos)

        const agora = new Date()
        const esperando = kanban.filter((p) => p.status === 'recebido' && !p.encomenda && !pedidoLiberado(p.agendadoPara, liberaMinRef.current, agora, p.liberarEm))
        const idsEsperando = new Set(esperando.map((p) => p.id))
        const ativos = kanban.filter((p) => !idsEsperando.has(p.id))
        aplicarQuadro({
          orders: ativos,
          agendados: esperando.sort((a, b) => String(a.agendadoPara).localeCompare(String(b.agendadoPara))),
          transit: logistica.filter((p) => p.status === 'em_rota'),
          concluded: concluidos,
        })
        await buscarSolicitacoes(id)

        // com o aceite automático ligado, agenda o avanço dos pedidos pendentes
        agendarAutoAceite(ativos)
      } catch {
        if (seq === refetchSeq.current) setError('Não foi possível carregar os pedidos.')
      }
      })
    },
    [supabase, agendarAutoAceite, aplicarQuadro, buscarCorridas, buscarSolicitacoes]
  )

  /** Eventos juntados pelo coletor: busca só os pedidos que mudaram e encaixa cada um na coluna certa. */
  const descarregarEventos = useCallback(
    (id: string, lote: LoteEventos) => {
      if (lote.completo) return refetch(id)
      return naFila(async () => {
        try {
          const pedir = [...lote.alterados]
          const vieram = await buscarPedidosPorIds(supabase, id, pedir)
          const voltaram = new Set(vieram.map((p) => p.id))
          // Pedido que não voltou saiu do alcance da tela (ex.: virou outra loja pela RLS): sai do quadro.
          const removidos = [...lote.removidos, ...pedir.filter((pid) => !voltaram.has(pid))]
          if (vieram.length || removidos.length) {
            const q = aplicarNoQuadro(quadroRef.current, vieram, removidos, { agora: new Date(), liberaMin: liberaMinRef.current, inicioDia: inicioDoDiaISO() })
            aplicarQuadro(q)
            agendarAutoAceite(q.orders)
            // Pedido novo que chegou antes dos itens (revisão 26/10): busca de novo em 1,5 s, uma vez por pedido.
            const rebuscar = novosSemItens(vieram).filter((pid) => !rebuscadosRef.current.has(pid))
            if (rebuscar.length) {
              for (const pid of rebuscar) rebuscadosRef.current.add(pid)
              setTimeout(() => { for (const pid of rebuscar) coletorRef.current?.pedido({ alterado: pid }) }, 1500)
            }
          }
          if (lote.corridas) await buscarCorridas(id)
          if (lote.solicitacoes) await buscarSolicitacoes(id)
        } catch {
          // Falhou a busca curta: a recarga completa resolve (e mostra o erro, se também falhar).
          void refetch(id)
        }
      })
    },
    [supabase, refetch, naFila, aplicarQuadro, agendarAutoAceite, buscarCorridas, buscarSolicitacoes]
  )
  const descarregarRef = useRef(descarregarEventos)
  descarregarRef.current = descarregarEventos
  const restauranteIdRef = useRef<string | null>(null)
  restauranteIdRef.current = restauranteId
  const coletorRef = useRef<ReturnType<typeof criarColetorEventos> | null>(null)
  if (!coletorRef.current) {
    coletorRef.current = criarColetorEventos({
      esperaMs: ESPERA_EVENTOS_MS,
      maxIds: MAX_PEDIDOS_POR_EVENTO,
      descarregar: (lote) => { const id = restauranteIdRef.current; if (id) void descarregarRef.current(id, lote) },
    })
  }
  useEffect(() => () => coletorRef.current?.cancelar(), [])

  // O alarme tem a própria fonte dos pedidos "recebido" (components/admin/alarme-global.tsx).
  useEffect(() => {
    ordersRef.current = orders
  }, [orders])
  // As ações da tela (despachar, entregar, cancelar) mexem direto nas listas: o encaixe do próximo evento parte delas.
  useEffect(() => {
    quadroRef.current = { orders, agendados, transit, concluded }
  }, [orders, agendados, transit, concluded])

  // Cleanup no unmount: timers do aceite automático (o alarme cuida de si em use-alarme).
  useEffect(() => {
    const timers = autoAceiteTimersRef.current
    return () => {
      for (const t of timers.values()) clearTimeout(t)
      timers.clear()
    }
  }, [])

  useEffect(() => {
    let active = true
    ;(async () => {
      const id = await buscarRestauranteIdDoUsuario(supabase)
      if (!active) return
      if (!id) {
        setError('Não encontramos uma loja vinculada ao seu usuário.')
        setLoading(false)
        return
      }
      setRestauranteId(id)
      // carrega o aceite automático ANTES do primeiro fetch, para os pedidos
      // pendentes já entrarem na fila de aceite se a chave estiver ligada.
      try {
        const { data: ag } = await supabase.from('restaurantes').select('agendamento_libera_min').eq('id', id).maybeSingle()
        if (typeof ag?.agendamento_libera_min === 'number') liberaMinRef.current = ag.agendamento_libera_min
      } catch {
        /* sem a coluna (antes da 0121) — fica o padrão */
      }
      try {
        const cfg = await buscarConfigImpressao(supabase, id)
        const ligado = cfg?.aceitarPedidosAutomaticamente ?? false
        autoAceitarRef.current = ligado
        setAutoAceitar(ligado)
      } catch {
        /* sem config — segue com aceite manual */
      }
      try {
        const status = await buscarStatusELoja(supabase, id)
        if (active && status) setLojaStatus(status)
      } catch {
        /* sem status — assume automático (fallback do próprio lojaEstaAberta) */
      }
      try {
        const f = await buscarFluxoLoja(supabase, id)
        if (!active) return
        setFluxo(f)
        // Sem Logística, a coluna "Entregas & concluídos" deixa de ser um extra:
        // é onde o pedido em rota vive até ser marcado como entregue. Abre por
        // padrão, mas respeita quem já escolheu explicitamente.
        if ((!f.usaLogistica || f.entregaSemEntregador) && localStorage.getItem('menuzia:kanban-col4') === null) setShowCol4(true)
      } catch {
        /* sem config — mantém o fluxo com Logística, que é como sempre foi */
      }
      if (!active) return
      await refetch(id)
      setLoading(false)
    })()
    return () => {
      active = false
    }
  }, [supabase, refetch])

  // Canal Realtime num effect próprio (fora da IIFE assíncrona acima): o
  // cleanup retornado por uma função async nunca é chamado pelo React — o
  // canal ficava aberto pra sempre a cada remontagem da página, vazando
  // conexões e concorrendo com o poll de 8s (ver refetchSeq acima).
  const { intervaloMs } = useRealtimeComFallback({
    supabase,
    canal: restauranteId ? `pedidos-kanban-${restauranteId}` : null,
    tabelas: useMemo(
      () => [
        { tabela: 'pedidos', filtro: restauranteId ? `restaurante_id=eq.${restauranteId}` : undefined },
        // Lalamove (0199): o webhook grava aqui; o card muda na hora, sem consultar a API.
        { tabela: 'entregas_provedor', filtro: restauranteId ? `restaurante_id=eq.${restauranteId}` : undefined },
        { tabela: 'pedido_solicitacoes', filtro: restauranteId ? `restaurante_id=eq.${restauranteId}` : undefined },
      ],
      [restauranteId]
    ),
    // Achado #5: o evento entra no coletor (janela curta) e vira uma busca só dos pedidos que mudaram.
    aoEvento: useCallback((payload: RealtimePostgresChangesPayload<Record<string, unknown>>) => {
      const coletor = coletorRef.current
      if (!coletor) return
      if (payload.table === 'entregas_provedor' || payload.table === 'pedido_solicitacoes') coletor.tabela(payload.table)
      else coletor.pedido(idsDoEvento(payload))
    }, []),
    aoSincronizar: useCallback(() => { if (restauranteId) refetch(restauranteId) }, [refetch, restauranteId]),
  })

  // Rede de segurança, não fonte primária: com o canal saudável basta um
  // heartbeat lento; se ele cair, o poll volta ao ritmo antigo de 8s. Dos
  // concluídos do dia (a maior parte do peso), o relógio só baixa o que mudou.
  useEffect(() => {
    if (!restauranteId) return
    // Escondida não lê (ao voltar, o visibilitychange abaixo busca), EXCETO com aceite automático ligado:
    // ele roda aqui no navegador, então um evento perdido deixaria o pedido parado em "recebido".
    const interval = setInterval(() => { if (heartbeatDoKanbanRoda(document.visibilityState === 'visible', autoAceitarRef.current)) refetch(restauranteId, { concluidosDelta: true }) }, intervaloMs)
    return () => clearInterval(interval)
  }, [restauranteId, refetch, intervaloMs])

  // Internet voltou ou a aba voltou a ficar visível: busca na hora o que entrou nesse meio
  // tempo (o alarme toca o que chegou), sem esperar o poll nem o tempo real reconectar.
  useEffect(() => {
    if (!restauranteId) return
    const buscar = () => refetch(restauranteId)
    const vis = () => { if (document.visibilityState === 'visible') buscar() }
    window.addEventListener('online', buscar)
    document.addEventListener('visibilitychange', vis)
    return () => { window.removeEventListener('online', buscar); document.removeEventListener('visibilitychange', vis) }
  }, [restauranteId, refetch])

  // relógio para os tempos decorridos (ticando a cada segundo)
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])

  const lojaAberta = useMemo(() => (lojaStatus ? lojaEstaAberta(lojaStatus) : true), [lojaStatus, now])

  async function mudarStatusLoja(status: StatusLoja) {
    if (!restauranteId) return
    setLojaMenuOpen(false)
    const anterior = lojaStatus
    setLojaStatus((prev) => (prev ? { ...prev, statusLoja: status } : prev))
    try {
      await definirStatusLoja(supabase, restauranteId, status)
      // A tag Aberto/Fechado do menu (redesign 18/10) acompanha na hora.
      avisarStatusLoja(status)
    } catch {
      setLojaStatus(anterior)
      setError('Não foi possível atualizar o status da loja.')
    }
  }

  function colunaDe(p: Pedido): Coluna | null {
    if (p.status === 'recebido') return 'recebido'
    if (p.status === 'preparando') return 'preparando'
    if (p.status === 'pronto') return 'pronto'
    return null
  }

  /**
   * Move o pedido para `novo`. `avancar` usa o passo natural do card; a ação
   * "Entregue" do pedido pronto pula o "em rota" (loja que entrega na hora, sem
   * rota nenhuma pra registrar).
   */
  // Papel de quem está no painel (17/10): só mostra Entregue / Não entregue a quem pode (a mesma regra do servidor).
  const [papelPainel, setPapelPainel] = useState<string | null>(null)
  useEffect(() => {
    void supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) return
      const { data: u } = await supabase.from('usuarios').select('papel').eq('id', data.user.id).maybeSingle()
      setPapelPainel((u?.papel as string | undefined) ?? null)
    })
  }, [supabase])
  const podeEntregarRota = !!papelPainel && podeNotificarCanal(papelPainel, 'delivery')
  const podeNaoEntregar = !!papelPainel && pode(papelPainel, 'pedidos.delivery.cancelar')
  // Novo pedido (09/12): atalho do balcão do PDV — mesmas permissões de abrir e lançar no balcão.
  const podeNovoPedido = !!papelPainel && pode(papelPainel, 'balcao.abrir') && pode(papelPainel, 'balcao.lancar')
  const [novoPedidoAberto, setNovoPedidoAberto] = useState(false)
  const [catalogoNovo, setCatalogoNovo] = useState<CatalogoNovoPedido | null>(null)
  const [erroCatalogoNovo, setErroCatalogoNovo] = useState<string | null>(null)
  const carregandoCatalogoNovo = useRef(false)

  /** Abre o Novo pedido; o cardápio é lido só na primeira vez (fica em memória enquanto a tela estiver aberta). */
  function abrirNovoPedido() {
    setNovoPedidoAberto(true)
    if (catalogoNovo || carregandoCatalogoNovo.current) return
    carregandoCatalogoNovo.current = true
    setErroCatalogoNovo(null)
    carregarCatalogoNovoPedido(supabase)
      .then(setCatalogoNovo)
      .catch(() => setErroCatalogoNovo('Não foi possível carregar o cardápio. Feche e abra de novo.'))
      .finally(() => { carregandoCatalogoNovo.current = false })
  }

  function aoLancarNovoPedido(numero: number, aviso: string | null) {
    setNovoPedidoAberto(false)
    setAvisoSaida(aviso ? { tom: 'alerta', texto: aviso } : { tom: 'ok', texto: `Pedido #${numero} lançado.` })
    if (restauranteId) refetch(restauranteId)
  }

  /** Em trânsito → Entregue: a MESMA chamada da tela Pedidos (entregarPedidoEmRota + aviso ao cliente). */
  async function entregueDaRota(p: Pedido) {
    setTransit((prev) => prev.filter((o) => o.id !== p.id))
    setConcluded((prev) => (prev.some((o) => o.id === p.id) ? prev : [{ ...p, status: 'entregue' }, ...prev]))
    try {
      // Já entregue pelo motoboy: não avisa o cliente de novo.
      if (await entregarPedidoEmRota(supabase, p.id)) notificarPedido(p.id, 'entregue')
    } catch {
      setError('Não foi possível marcar como entregue.')
    } finally {
      if (restauranteId) refetch(restauranteId)
    }
  }

  /** Em trânsito → Não entregue: a MESMA rota de cancelamento da tela Pedidos (motivo nao_entregue + observação). */
  async function naoEntregueDaRota(p: Pedido, motivo: string) {
    setTransit((prev) => prev.filter((o) => o.id !== p.id))
    setConcluded((prev) => (prev.some((o) => o.id === p.id) ? prev : [{ ...p, status: 'cancelado' }, ...prev]))
    try {
      await cancelarPedidoRequest(p.id, 'nao_entregue', motivo)
      notificarPedido(p.id, 'cancelado')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível marcar como não entregue.')
    } finally {
      if (restauranteId) refetch(restauranteId)
    }
  }

  async function moverPara(p: Pedido, novo: StatusPedido | null) {
    if (!novo || !restauranteId) return
    cancelarAutoAceite(p.id)

    // Otimista. `entregue` e `em_rota` tiram o pedido das três colunas do
    // Kanban, então ele precisa aparecer na lista certa da 4ª coluna na mesma
    // hora — senão some da tela até o próximo refetch.
    setOrders((prev) => (novo === 'entregue' || novo === 'em_rota' ? prev.filter((o) => o.id !== p.id) : prev.map((o) => (o.id === p.id ? { ...o, status: novo } : o))))
    if (novo === 'em_rota') {
      setTransit((prev) => (prev.some((o) => o.id === p.id) ? prev : [...prev, { ...p, status: 'em_rota' }]))
    }
    if (novo === 'entregue') {
      setTransit((prev) => prev.filter((o) => o.id !== p.id))
      setConcluded((prev) => (prev.some((o) => o.id === p.id) ? prev : [{ ...p, status: 'entregue' }, ...prev]))
    }
    try {
      // Compare-and-set com o status que o card mostrava: aba velha perde para quem
      // mexeu antes, cai no catch e o refetch devolve o card ao estado real.
      if (novo === 'entregue') await marcarPedidoEntregue(supabase, p.id, p.status)
      else await avancarStatusPedido(supabase, p.id, novo, p.status)
      notificarPedido(p.id, novo)
    } catch {
      setError('Não foi possível atualizar o pedido.')
      refetch(restauranteId)
    }
  }

  /**
   * Entrega sem entregador: um toque avisa o cliente ("saiu para entrega") e
   * conclui o pedido, tudo no servidor (/api/admin/pedidos/[id]/saiu-entrega).
   * Não passa por moverPara: lá o cliente receberia também a mensagem de
   * "entregue", que ninguém confirmou.
   */
  async function saiuSemEntregador(p: Pedido) {
    if (!restauranteId) return
    cancelarAutoAceite(p.id)
    setOrders((prev) => prev.filter((o) => o.id !== p.id))
    setConcluded((prev) => (prev.some((o) => o.id === p.id) ? prev : [{ ...p, status: 'entregue' }, ...prev]))
    try {
      const res = await fetch(`/api/admin/pedidos/${p.id}/saiu-entrega`, { method: 'POST' })
      const data = (await res.json().catch(() => ({}))) as { error?: string; mensagem?: string; concluido?: boolean }
      if (!res.ok) throw new Error(data.error ?? 'Não foi possível registrar a saída.')
      const avisado = data.mensagem === 'enviada'
      setAvisoSaida({
        tom: avisado ? 'ok' : 'alerta',
        texto: avisado
          ? `Pedido #${p.numero} saiu para entrega — cliente avisado no WhatsApp.`
          : data.mensagem === 'sem_whatsapp'
            ? `Pedido #${p.numero} saiu para entrega. O WhatsApp da loja não está conectado, então o cliente não foi avisado.`
            : `Pedido #${p.numero} saiu para entrega, mas o aviso ao cliente não saiu (telefone inválido ou WhatsApp fora do ar).`,
      })
      if (!data.concluido) refetch(restauranteId)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível registrar a saída.')
      refetch(restauranteId)
    }
  }

  // O recado some sozinho; um novo substitui o anterior.
  useEffect(() => {
    if (!avisoSaida) return
    const t = setTimeout(() => setAvisoSaida(null), 6000)
    return () => clearTimeout(t)
  }, [avisoSaida])

  async function avancar(p: Pedido) {
    // Sem motoboy, a entrega termina em "Saiu p/ entrega" (servidor avisa e conclui).
    if (p.status === 'pronto' && p.tipo === 'entrega' && !usaDespachoDeRotas(fluxo)) return saiuSemEntregador(p)
    await moverPara(p, proximoStatusKanban(p.status, p.tipo, fluxo.usaLogistica))
  }

  // Mantém a ref apontando pro avancar mais recente — os timers de aceite
  // automático chamam via ref para não prender um closure com estado velho.
  useEffect(() => {
    avancarRef.current = avancar
  })

  /** Liga/desliga o aceite automático — mesma chave da página Impressão. */
  async function toggleAutoAceite() {
    if (!restauranteId) return
    const next = !autoAceitar
    setAutoAceitar(next)
    autoAceitarRef.current = next
    if (next) agendarAutoAceite(ordersRef.current)
    else cancelarAutoAceite()
    try {
      await atualizarConfigImpressao(supabase, restauranteId, { aceitarPedidosAutomaticamente: next })
    } catch {
      const volta = !next
      setAutoAceitar(volta)
      autoAceitarRef.current = volta
      if (!volta) cancelarAutoAceite()
      setError('Não foi possível salvar o aceite automático de pedidos.')
    }
  }

  const setDetail = useCallback((p: Pedido | null) => { setDetailSnap(p); setEditandoPag(false) }, [])
  const fecharPainel = useCallback(() => setDetail(null), [setDetail])
  // Lado do painel (redesign 18/10): o oposto ao card clicado, para não cobrir os cards que a pessoa quer usar.
  const [ladoPainel, setLadoPainel] = useState<'direita' | 'esquerda'>('direita')
  const abrirPainel = useCallback((p: Pedido, el: HTMLElement) => {
    const r = el.getBoundingClientRect()
    setLadoPainel(r.left + r.width / 2 > window.innerWidth / 2 ? 'esquerda' : 'direita')
    setDetail(p)
  }, [setDetail])
  // Clique fora do painel fecha — menos em outro card (que troca o pedido), nas janelas por cima e na barra do topo.
  useEffect(() => {
    if (!detail) return
    const fora = (e: MouseEvent) => {
      const t = e.target as HTMLElement | null
      if (!t || t.closest('[data-testid="painel-pedido"], [data-testid^="pedido-"], [data-testid^="fluxo-"], [role="dialog"], [data-flutuante], [data-modal-central], [data-testid="topo"], [data-testid="kanban-despachar"]')) return
      fecharPainel()
    }
    document.addEventListener('mousedown', fora)
    return () => document.removeEventListener('mousedown', fora)
  }, [detail, fecharPainel])
  // O painel acompanha o pedido em tempo real: a cada atualização das listas pega a versão
  // nova; se o pedido saiu delas (cancelado, concluído antigo), relê do banco.
  const detalheId = detail?.id ?? null
  useEffect(() => {
    if (!detalheId) return
    const atual = [...orders, ...agendados, ...transit, ...concluded].find((o) => o.id === detalheId)
    if (atual) { setDetailSnap((antes) => (antes && antes.id === atual.id ? atual : antes)); return }
    let vivo = true
    supabase.from('pedidos').select(PEDIDO_SELECT).eq('id', detalheId).maybeSingle()
      .then(({ data }) => { if (vivo && data) setDetailSnap((antes) => (antes && antes.id === detalheId ? mapPedido(data as never) : antes)) })
    return () => { vivo = false }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orders, agendados, transit, concluded])

  // Link direto para um pedido (ex.: extrato do Fluxo de Caixa): /admin/pedidos?pedido=<id> abre o painel.
  // A RLS da loja manda: pedido de outra loja simplesmente não vem.
  useEffect(() => {
    if (!restauranteId) return
    const id = new URLSearchParams(window.location.search).get('pedido')
    if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return
    let vivo = true
    supabase.from('pedidos').select(PEDIDO_SELECT).eq('id', id).eq('restaurante_id', restauranteId).maybeSingle()
      .then(({ data }) => { if (vivo && data) setDetail(mapPedido(data as never)) })
    return () => { vivo = false }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restauranteId])

  // Zera o feedback de reimpressão ao abrir/trocar de pedido no drawer.
  useEffect(() => setReimpEstado('idle'), [detail?.id])

  async function reimprimir(p: Pedido) {
    setReimpEstado('enviando')
    try {
      await solicitarReimpressao(supabase, p.id)
      setReimpEstado('ok')
    } catch {
      setReimpEstado('erro')
    }
  }

  /** Abre o modal de motivo. Pausa o aceite automático para o pedido não avançar sozinho. */
  function pedirCancelamento(p: Pedido) {
    cancelarAutoAceite(p.id)
    setCancelando(p)
  }

  /** Chamado depois que o servidor confirmou o cancelamento. */
  function aoCancelar(pedidoId: string) {
    setOrders((prev) => prev.filter((o) => o.id !== pedidoId))
    setCancelando(null)
    setDetail(null)
    notificarPedido(pedidoId, 'cancelado')
    if (restauranteId) refetch(restauranteId)
  }

  const abertos = orders.length
  const emEntrega = transit.length
  // Pedido que ninguém fechou continua aqui para sempre (o #95 ficou em rota desde
  // julho). Nada se fecha sozinho — mas a tela cobra, senão ninguém vê (lib/pedido-parado.ts).
  const tempoMedioMin = orders.length
    ? Math.round(orders.reduce((s, o) => s + tempoDecorrido(o.criadoEm, now).mins, 0) / orders.length)
    : 0
  const faturamentoTurno =
    orders.reduce((s, o) => s + o.total, 0) +
    concluded.filter((o) => o.status === 'entregue').reduce((s, o) => s + o.total, 0)

  // ── Barra do topo (2026-10-03) ──────────────────────────────────────────────
  // Controles logo depois do título (esquerda), separados dos botões do sistema (direita).
  // 44 px, ícone + texto, estado ligado/desligado visível e no tooltip. Abaixo de xl, os menos
  // usados (Métricas, Entregas, Tela cheia) vão para "Mais ⋯".
  const parados = [...orders, ...transit].filter((p) => pedidoParado(p, now))
  const pendentesSol = Object.values(solicitacoes)
  const avisos: Aviso[] = [...(pendentesSol.length ? [{
        id: 'solicitacoes',
        titulo: pendentesSol.length === 1 ? '1 cliente pediu alteração ou cancelamento' : `${pendentesSol.length} clientes pediram alteração ou cancelamento`,
        texto: 'Veja a faixa amarela no card e toque em Aplicar ou Recusar. Sem resposta em 5 min, a conversa vai para o atendente.',
        pedidos: pendentesSol.map((s) => { const p = [...orders, ...agendados].find((o) => o.id === s.pedidoId); return { id: s.pedidoId, numero: p?.numero ?? 0, cliente: `${p?.clienteNome ?? ''} — ${s.tipo === 'cancelar' ? 'cancelar' : s.texto}`.slice(0, 120), status: p?.status ?? '', aberto: `${Math.max(0, Math.round((now - new Date(s.criadoEm).getTime()) / 60_000))} min` } }),
      }] : []), ...(parados.length
    ? [{
        id: 'parados',
        titulo: parados.length === 1 ? '1 pedido aberto há mais de 12 horas' : `${parados.length} pedidos abertos há mais de 12 horas`,
        texto: 'Marque como entregue, não entregue ou cancele. Enquanto isso, contam como pendentes na taxa de conclusão.',
        pedidos: parados.map((p) => ({ id: p.id, numero: p.numero, cliente: p.clienteNome, status: p.status, aberto: tempoParado(p.criadoEm, now) })),
      }]
    : [])]
  const acharPedido = (id: string) => [...orders, ...transit].find((o) => o.id === id)
  /** "Ver no kanban": abre a coluna certa, rola até o card e pisca a borda. */
  function verNoKanban(id: string) {
    const p = acharPedido(id)
    if (!p) return
    if (p.status === 'em_rota' && !showCol4) toggleCol4()
    setTimeout(() => {
      const el = document.querySelector<HTMLElement>(`[data-testid="pedido-${p.numero}"], [data-testid="fluxo-${p.numero}"]`)
      if (!el) return
      el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' })
      el.setAttribute('data-destaque', '1')
      el.animate?.([{ boxShadow: '0 0 0 0 rgba(245,158,11,0)' }, { boxShadow: '0 0 0 4px rgba(245,158,11,0.9)' }, { boxShadow: '0 0 0 0 rgba(245,158,11,0)' }], { duration: 900, iterations: 3 })
      setTimeout(() => el.removeAttribute('data-destaque'), 3000)
    }, 150)
  }
  async function avisoNaoEntregue(id: string) {
    try {
      // Bloco B (19/10): "Não entregue" só para quem saiu para entrega; o resto é cancelado (motivo "outro").
      const saiu = transit.some((o) => o.id === id)
      await cancelarPedidoRequest(id, saiu ? 'nao_entregue' : 'outro', saiu ? 'Pedido em rota há mais de 12 horas — marcado como não entregue no aviso do painel.' : 'Pedido aberto há mais de 12 horas — encerrado no aviso do painel.')
      setOrders((prev) => prev.filter((o) => o.id !== id))
      setTransit((prev) => prev.filter((o) => o.id !== id))
      if (restauranteId) refetch(restauranteId)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível marcar como não entregue.')
    }
  }

  // Topo do Kanban (v2, 2026-10-03): status com texto; o resto só ícone, quadrado, mesma altura.
  // Ligado = cor viva sólida com ícone claro; desligado = cinza-escuro com ícone claro (riscado
  // quando faz sentido). A dica (tooltip por cima de tudo) diz o estado e o que o clique faz.
  // Item 58: estilo dos cards do Fluxo de caixa — fundo clarinho e ícone colorido (contraste ≥ 4,5:1).
  const QUAD = 'relative inline-flex h-[36px] w-[36px] flex-shrink-0 items-center justify-center rounded-[4px] transition-[filter] hover:brightness-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0688D4] sm:h-[40px] sm:w-[40px]'
  const ICONE = 'h-[20px] w-[20px]'
  const DESLIGADO = 'bg-[#F1F2F4] text-[#4B5563]'
  const ITEM = 'flex w-full items-center gap-2 px-3 py-2.5 text-left text-[13px] font-medium text-text-main hover:bg-page'
  const estadoChip = (ligado: boolean) => (
    <span className={`ml-auto rounded-full px-1.5 py-[1px] text-[10.5px] font-semibold text-white ${ligado ? 'bg-[#15803D]' : 'bg-[#4B5563]'}`}>{ligado ? 'Ligado' : 'Desligado'}</span>
  )
  const statusTexto = lojaStatus && lojaStatus.statusLoja !== 'automatico' ? 'Manual' : 'Automático'
  const dicaStatus = `${lojaAberta ? 'Recebendo pedidos' : 'Loja fechada'} (${statusTexto}) – clique para abrir ou fechar a loja`
  const dicaSom = alarme.somAtivo ? 'Som de pedido novo ligado – clique para desligar' : 'Som de pedido novo desligado – clique para ligar'
  const dicaAceite = autoAceitar
    ? 'Aceite automático ligado – pedido novo vai sozinho para Preparando. Clique para desligar'
    : 'Aceite automático desligado – pedidos novos esperam alguém aceitar. Clique para ligar'
  const comRotas = usaDespachoDeRotas(fluxo)
  const controles = (
    <>
      <Dica texto={dicaStatus}>
        <button
          ref={botaoStatus}
          onClick={() => setLojaMenuOpen((v) => !v)}
          aria-expanded={lojaMenuOpen}
          aria-haspopup="menu"
          aria-label={dicaStatus}
          className={`inline-flex h-[36px] flex-shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[4px] px-2 text-[13px] font-semibold transition-[filter] hover:brightness-95 sm:h-[40px] sm:px-3 ${lojaAberta ? 'bg-[#DCFCE7] text-[#15803D]' : 'bg-[#FEE2E2] text-[#B91C1C]'}`}
          data-testid="kanban-status-loja"
          data-aberta={lojaAberta ? '1' : '0'}
        >
          <span className="relative flex h-2.5 w-2.5">
            {lojaAberta && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-current opacity-50" />}
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-current" />
          </span>
          <span className="max-[379px]:hidden xl:hidden">{lojaAberta ? 'Aberta' : 'Fechada'}</span>
          <span className="hidden xl:inline">{lojaAberta ? 'Recebendo pedidos' : 'Loja fechada'} · {statusTexto}</span>
          <ChevronDown className="hidden h-4 w-4 opacity-90 sm:block" />
        </button>
      </Dica>
      <Flutuante ancora={botaoStatus} aberto={lojaMenuOpen} onFechar={fecharMenuLoja} alinhar="inicio" largura={264} testid="kanban-status-menu" rotulo="Status da loja" className="py-1.5">
        <button onClick={() => mudarStatusLoja('aberto_manual')} className={ITEM}>
          <span className="h-2 w-2 rounded-full bg-[#15803D]" /> Forçar aberta agora
        </button>
        <button onClick={() => mudarStatusLoja('fechado_manual')} className={ITEM}>
          <span className="h-2 w-2 rounded-full bg-[#B91C1C]" /> Fechar agora
        </button>
        <button onClick={() => mudarStatusLoja('automatico')} className={`${ITEM} border-t border-border`}>
          <span className="h-2 w-2 rounded-full bg-text-subtle" /> Voltar ao automático (grade de horário)
        </button>
        <p className="px-3 pb-1 pt-1.5 text-[11px] leading-tight text-text-subtle">
          Grade de horário semanal se configura em Ajustes. Forçar aberta/fechada aqui vale até você reverter.
        </p>
      </Flutuante>
      {alarme.tocando ? (
        <Dica texto="Alarme de pedido novo tocando (uma vez, 3 s) – clique para silenciar já">
          <button onClick={alarme.silenciar} aria-label="Silenciar o alarme de pedido novo" className={`${QUAD} bg-[#FFEDD5] text-[#C2410C]`} data-testid="kanban-silenciar">
            <BellRing className={`${ICONE} animate-pulse`} />
          </button>
        </Dica>
      ) : (
        <Dica texto={dicaSom}>
          <button onClick={toggleSom} aria-pressed={alarme.somAtivo} aria-label={dicaSom} className={`${QUAD} max-sm:hidden ${alarme.somAtivo ? 'bg-[#E0F2FE] text-[#0369A1]' : DESLIGADO}`} data-testid="kanban-som">
            {alarme.somAtivo ? <Bell className={ICONE} /> : <BellOff className={ICONE} />}
          </button>
        </Dica>
      )}
      <Dica texto={dicaAceite}>
        <button onClick={toggleAutoAceite} aria-pressed={autoAceitar} aria-label={dicaAceite} className={`${QUAD} max-sm:hidden ${autoAceitar ? 'bg-[#F3E8FF] text-[#7E22CE]' : DESLIGADO}`} data-testid="kanban-aceite">
          {autoAceitar ? <Zap className={ICONE} fill="currentColor" /> : <ZapOff className={ICONE} />}
        </button>
      </Dica>
      <Dica texto={focusMode ? 'Sair da tela cheia (Esc)' : 'Tela cheia – só as colunas do Kanban e o botão Despachar'}>
        <button onClick={() => void toggleFocus()} aria-pressed={focusMode} aria-label={focusMode ? 'Sair da tela cheia' : 'Tela cheia'} className={`${QUAD} max-lg:hidden bg-[#E0F2FE] text-[#0369A1]`} data-testid="kanban-tela-cheia">
          {focusMode ? <Minimize2 className={ICONE} /> : <Maximize2 className={ICONE} />}
        </button>
      </Dica>
      <Dica texto="Mais opções – despacho aberto, entregar sem entregador, som, métricas e entregas">
        <button ref={botaoMais} onClick={() => setMaisAberto((v) => !v)} aria-expanded={maisAberto} aria-haspopup="menu" aria-label="Mais opções" className={`${QUAD} bg-[#F1F2F4] text-[#374151]`} data-testid="kanban-mais">
          <MoreHorizontal className={ICONE} />
        </button>
      </Dica>
      <Flutuante ancora={botaoMais} aberto={maisAberto} onFechar={fecharMais} alinhar="inicio" largura={300} testid="kanban-mais-menu" rotulo="Mais opções" className="py-1.5">
        {/* No celular, Som, Aceite automático e Rotas moram aqui. */}
        <div className="border-b border-border sm:hidden">
          {!alarme.tocando && (
            <button onClick={toggleSom} className={ITEM} data-testid="kanban-som-menu">
              {alarme.somAtivo ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />} Som de pedido novo {estadoChip(alarme.somAtivo)}
            </button>
          )}
          <button onClick={toggleAutoAceite} className={ITEM} data-testid="kanban-aceite-menu">
            {autoAceitar ? <Zap className="h-4 w-4" /> : <ZapOff className="h-4 w-4" />} Aceite automático {estadoChip(autoAceitar)}
          </button>
          {comRotas ? (
            <button onClick={() => { setRotaOpen(true); setMaisAberto(false) }} className={ITEM} data-testid="kanban-rotas-menu">
              <Capacete className="h-4 w-4" /> Rotas (despacho)
            </button>
          ) : (
            <p className="flex items-center gap-2 px-3 py-2.5 text-[13px] text-text-subtle"><Capacete className="h-4 w-4" /> Rotas: desligado (sem motoboy)</p>
          )}
        </div>
        {fluxo.usaLogistica && (
          <div className="border-b border-border">
            {!fluxo.entregaSemEntregador && (
              <button onClick={() => void alternarDespachoAuto()} aria-pressed={despachoAuto} className={ITEM} data-testid="kanban-despacho-automatico">
                <Bike className="h-4 w-4" /> Despacho automático {estadoChip(despachoAuto)}
              </button>
            )}
            {fluxo.entregaSemEntregador ? (
              <button onClick={() => void mudarModoEntrega(false)} className={ITEM} data-testid="kanban-voltar-entregadores">
                <Bike className="h-4 w-4" /> Voltar a usar entregadores
              </button>
            ) : confirmaSemEntregador ? (
              <div className="px-3 py-2" data-testid="kanban-sem-entregador-confirmar">
                <p className="text-[12px] leading-snug text-text-main">Pedido sai do Kanban e fecha, sem motoboy nem rota.</p>
                <div className="mt-1.5 flex justify-end gap-1.5">
                  <button onClick={() => setConfirmaSemEntregador(false)} className="h-[30px] rounded-[3px] border border-border px-2 text-[12px] font-semibold">Cancelar</button>
                  <button onClick={() => void mudarModoEntrega(true)} className="h-[30px] rounded-[3px] bg-[var(--adm-azul,#0b78d0)] px-2 text-[12px] font-semibold text-white" data-testid="kanban-sem-entregador-ok">Confirmar</button>
                </div>
              </div>
            ) : (
              <button onClick={() => setConfirmaSemEntregador(true)} className={ITEM} data-testid="kanban-sem-entregador">
                <DoorOpen className="h-4 w-4" /> Entregar sem entregador
              </button>
            )}
          </div>
        )}
        <button onClick={() => { void alarme.testar(); setMaisAberto(false) }} className={ITEM} data-testid="kanban-testar-som">
          <Volume2 className="h-4 w-4" /> Testar som
        </button>
        {alarme.permissaoNotif !== 'sem_suporte' && (
          <button onClick={() => void alarme.pedirNotificacao()} disabled={alarme.permissaoNotif === 'granted'}
            className={`${ITEM} border-t border-border disabled:cursor-default disabled:hover:bg-white`} data-testid="kanban-notificacoes">
            <Bell className="h-4 w-4" />
            {alarme.permissaoNotif === 'granted' ? 'Notificações do navegador: ligadas' : alarme.permissaoNotif === 'denied' ? 'Notificações bloqueadas no navegador (libere no cadeado)' : 'Ligar notificações com a aba escondida'}
          </button>
        )}
        <div className="border-t border-border">
          <button onClick={() => { toggleStats(); setMaisAberto(false) }} aria-pressed={showStats} className={ITEM} data-testid="kanban-metricas">
            {showStats ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />} Métricas no topo {estadoChip(showStats)}
          </button>
          <button onClick={() => { toggleCol4(); setMaisAberto(false) }} aria-pressed={showCol4} className={ITEM} data-testid="kanban-entregas">
            <Columns3 className="h-4 w-4" /> Entregas e concluídos {estadoChip(showCol4)}
          </button>
        </div>
      </Flutuante>
    </>
  )
  // Colunas do quadro: Encomendas (0250, primeira à esquerda) quando há encomenda ativa e o operador não escondeu + as 3 de sempre.
  const colunasQuadro: (Coluna | 'encomendas')[] = mostrarEncomendas && orders.some((o) => o.encomenda)
    ? ['encomendas', 'recebido', 'preparando', 'pronto']
    : ['recebido', 'preparando', 'pronto']
  const avisosTopo = (
    <AvisosPedidos
      avisos={avisos}
      onEntregue={async (id) => { const p = acharPedido(id); if (p) await moverPara(p, 'entregue') }}
      onNaoEntregue={avisoNaoEntregue}
      onCancelar={(id) => { const p = acharPedido(id); if (p) pedirCancelamento(p) }}
      onVer={verNoKanban}
    />
  )
  // Métricas na barra do topo (redesign 18/10): chips compactos entre os controles e os botões do sistema.
  const CHIP = 'hidden xl:inline-flex h-[32px] items-center gap-1.5 whitespace-nowrap rounded-[4px] bg-[#F3F4F6] px-2.5 text-[12px] text-[#4B5563]'
  const chipIcone = (d: string[], cor: string) => <svg viewBox="0 0 24 24" className="h-[15px] w-[15px]" style={{ fill: cor }} aria-hidden="true">{d.map((x) => <path key={x} d={x} />)}</svg>
  const metricasTopo = showStats ? (
    <div className="flex items-center gap-1.5" data-testid="cards-resumo-pedidos">
      <span className={CHIP} title="Pedidos abertos">{chipIcone(ICONES.pedidos, '#C2410C')}<b className="text-[#111827]">{abertos}</b> abertos</span>
      <span className={CHIP} title="Tempo médio dos pedidos abertos">{chipIcone(ICONES.cronometro, '#0369A1')}<b className="text-[#111827]">{tempoMedioMin} min</b></span>
      <span className={CHIP} title="Em entrega">{chipIcone(ICONES.moto, '#7E22CE')}<b className="text-[#111827]">{emEntrega}</b> em entrega</span>
      <span className={CHIP} title="Faturamento do turno">{chipIcone(ICONES.dinheiro, '#15803D')}<b className="text-[#15803D]">{brl(faturamentoTurno)}</b></span>
    </div>
  ) : undefined
  const topBar = <TopBar title="Painel de Pedidos" breadcrumb="Pedidos › Kanban" semTitulo controles={controles} right={metricasTopo} sistema={avisosTopo} />

  if (loading) {
    return (
      <>
        {topBar}
        <CarregandoPagina />
      </>
    )
  }

  const prontosEntrega = orders.filter((o) => o.status === 'pronto' && o.tipo === 'entrega' && !o.entregadorId).length
  return (
    <>
      {!focusMode && topBar}
      {focusMode && (
        <button type="button" onClick={() => void toggleFocus()} className="fixed right-3 top-3 z-30 inline-flex h-[36px] items-center gap-1.5 rounded-[4px] bg-[#E0F2FE] px-3 text-[13px] font-semibold text-[#0369A1] shadow hover:brightness-95" data-testid="sair-tela-cheia-kanban">
          <Minimize2 className="h-4 w-4" aria-hidden /> Sair da tela cheia
        </button>
      )}

      {/* Quadro + painel do pedido lado a lado: o painel não cobre nem bloqueia o quadro. */}
      {/* `relative`: o painel do pedido abre POR CIMA do quadro (absoluto), no lado oposto ao card clicado. */}
      <div className="relative flex min-h-0 flex-1">
      {/* Redesign 18/10: as colunas encostam no topo (sem a faixa vazia) e o quadro fica mais denso. */}
      <div className={`flex min-w-0 flex-1 flex-col gap-2 overflow-hidden px-3 pb-3 pt-2 ${comRotas ? 'max-lg:pb-24' : ''}`}>
        {error && (
          <div className="rounded-menuzia border border-danger bg-danger-bg px-3.5 py-2.5 text-[13px] font-medium text-danger">{error}</div>
        )}
        {avisoSaida && (
          <div
            role="status"
            className={`rounded-menuzia border px-3.5 py-2.5 text-[13px] font-medium ${
              avisoSaida.tom === 'ok' ? 'border-[#86efac] bg-[#f0fdf4] text-[#15803d]' : 'border-[#fcd34d] bg-warn-bg text-[var(--adm-laranja)]'
            }`}
          >
            {avisoSaida.texto}
          </div>
        )}

        {/* Som bloqueado: o aviso grande sai do layout, em toda tela (AvisoSomBloqueado). */}

        {/* Stats — barra de métricas acima dos kanbans (oculta em tela cheia ou pelo botão Métricas) */}
        {/* Métricas (redesign 18/10): saíram daqui para a barra do topo (MetricasTopo). */}

        {agendados.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto rounded-menuzia border border-border bg-white px-3 py-2" data-testid="faixa-agendados">
            <span className="shrink-0 text-[11px] font-semibold uppercase tracking-wide text-text-subtle">Agendados ({agendados.length})</span>
            {agendados.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setDetail(p)}
                className="shrink-0 rounded-menuzia border border-border bg-page px-2.5 py-1 text-[12px] text-text-main hover:border-primary"
                title="Entra no painel, na cozinha e na impressão perto do horário"
              >
                <strong>#{p.numero}</strong> · {textoAgendado(p.agendadoPara!)} · {p.clienteNome}
              </button>
            ))}
          </div>
        )}

        {/* Encomendas (0250): mostrar/esconder a coluna das encomendas. */}
        {/* Novo pedido (09/12): na mesma linha, à direita (verde). */}
        {(orders.some((o) => o.encomenda) || podeNovoPedido) && (
          <div className="flex items-center gap-2">
            {orders.some((o) => o.encomenda) && <button
              type="button"
              onClick={alternarEncomendas}
              aria-pressed={mostrarEncomendas}
              className={`inline-flex h-[30px] items-center gap-1.5 rounded-menuzia border px-2.5 text-[12px] font-semibold ${mostrarEncomendas ? 'border-[#D8B4FE] bg-[#F3E8FF] text-[#6B21A8]' : 'border-[#7E22CE] bg-[#7E22CE] text-white'}`}
              data-testid="kanban-encomendas"
            >
              {mostrarEncomendas ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              {mostrarEncomendas ? 'Esconder encomendas' : 'Mostrar encomendas'} ({orders.filter((o) => o.encomenda).length})
            </button>}
            {podeNovoPedido && (
              <button
                type="button"
                onClick={abrirNovoPedido}
                className="group ml-auto inline-flex h-[30px] items-center gap-1.5 rounded-menuzia bg-[#16A34A] px-3 text-[12px] font-semibold uppercase tracking-wide text-white shadow-[0_1px_2px_rgba(22,163,74,0.35)] transition-all duration-150 hover:-translate-y-px hover:bg-[#15803D] hover:shadow-[0_4px_12px_rgba(22,163,74,0.35)] active:translate-y-0 active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#16A34A] motion-reduce:transition-none motion-reduce:hover:translate-y-0"
                data-testid="kanban-novo-pedido"
              >
                <Plus className="h-4 w-4 transition-transform duration-200 group-hover:rotate-90 motion-reduce:transition-none" aria-hidden />
                Novo pedido
              </button>
            )}
          </div>
        )}
        {novoPedidoAberto && (
          <NovoPedidoModal catalogo={catalogoNovo} erroCatalogo={erroCatalogoNovo} onFechar={() => setNovoPedidoAberto(false)} onLancado={aoLancarNovoPedido} />
        )}

        {/* Board */}
        {/* Encomendas (0250, pedido do dono): coluna própria (roxa) com todas as encomendas ativas, por data; some quando
            não há encomenda ou o operador esconde. Os botões são os mesmos (Aceitar → Pronto → Entregue). */}
        <div className={`grid flex-1 grid-cols-1 gap-2.5 max-lg:flex max-lg:flex-col max-lg:overflow-y-auto ${detail ? `lg:overflow-x-auto lg:overflow-y-hidden ${GRADE_COM_PAINEL[colunasQuadro.length + (showCol4 ? 1 : 0)]}` : `overflow-hidden ${GRADE[colunasQuadro.length + (showCol4 ? 1 : 0)]}`}`} data-testid="kanban-quadro">
          {colunasQuadro.map((coluna) => {
            const colOrders = coluna === 'encomendas'
              ? filtrarEncomendas(orders.filter((o) => o.encomenda), filtroEnc).sort((a, b) => String(a.agendadoPara).localeCompare(String(b.agendadoPara)))
              : orders.filter((o) => colunaDe(o) === coluna && !o.encomenda)
            const cfg = coluna === 'encomendas' ? COLUNA_ENCOMENDAS : COLUNA_CONFIG[coluna]
            return (
              <div key={coluna} className="flex flex-col overflow-hidden rounded-[2px] border border-[#E3E6EA] bg-[#F3F4F6] max-lg:flex-shrink-0 max-lg:overflow-visible">
                {/* Cabeçalho da coluna (redesign 18/10, rodada 2 — referência do dono): sem faixa colorida; bolinha com a
                    contagem na cor da etapa + título discreto. */}
                <div className={`flex items-center gap-2 px-2.5 py-2 ${coluna === 'encomendas' ? 'bg-[#7E22CE]' : ''}`}>
                  <span className={`grid h-[18px] min-w-[18px] place-items-center rounded-full px-1 text-[10.5px] font-semibold ${coluna === 'encomendas' ? 'bg-white text-[#7E22CE]' : `text-white ${cfg.headerBg}`}`} data-testid={`coluna-${coluna}-contador`}>{colOrders.length}</span>
                  <h3 className={`text-[12.5px] font-semibold ${coluna === 'encomendas' ? 'text-white' : 'text-[#374151]'}`}>{cfg.label}</h3>
                  {coluna === 'encomendas' && (
                    <>
                      <SeloFiltroEncomendas filtro={filtroEnc} onLimpar={() => mudarFiltroEnc({ tipo: 'todas' })} />
                      <FiltroEncomendasBotao encomendas={orders.filter((o) => o.encomenda)} filtro={filtroEnc} onFiltro={mudarFiltroEnc} />
                    </>
                  )}
                </div>
                <div className={`flex-1 space-y-1.5 overflow-y-auto px-2 pb-2 max-lg:overflow-visible ${comRotas ? 'pb-20' : ''}`}>
                  {colOrders.map((order) => {
                    const selecionado = detail?.id === order.id
                    const novo = order.status === 'recebido' && !order.preparandoNotificado
                    const corridaAtiva = corridas[order.id] && CORRIDA_ATIVA.includes(corridas[order.id].status) ? corridas[order.id] : null
                    // Ação principal (a mesma de sempre): Aceitar / Pronto / Entregue; entrega pronta = despacho composto.
                    let avancarCard: AcoesCard['avancar']
                    let principal: React.ReactNode = null
                    // Bloco C: azul = seguir (Aceitar, Despachar, Saiu p/ entrega); verde = concluir (Pronto, Entregue).
                    if (order.status === 'recebido') avancarCard = { rotulo: 'Aceitar', onClick: () => avancar(order), tom: 'azul' }
                    else if (order.status === 'preparando') avancarCard = { rotulo: 'Pronto', onClick: () => avancar(order), tom: 'verde' }
                    else if (order.status === 'pronto' && order.tipo === 'retirada') avancarCard = { rotulo: 'Entregue', onClick: () => avancar(order), tom: 'verde' }
                    else if (order.status === 'pronto' && order.tipo === 'entrega' && !corridaAtiva) {
                      if (!usaDespachoDeRotas(fluxo)) avancarCard = { rotulo: 'Saiu p/ entrega', onClick: () => saiuSemEntregador(order) }
                      principal = (
                        <>
                          {order.parceiroPix ? null : (
                            <>
                              {/* Pedido de app a receber (22/10): a cobrança é do app — nada de Pix da loja; parceiro que não recebe some. */}
                              {entregadoresAtivos.filter((prov) => !precisaPixAntes(prov, order) || (pixOnlineLoja && !pedidoDeApp(order.origemCanal))).map((prov) => <ChamarLalamove key={prov} provedor={prov} pedido={order} onChamada={aoChamarLalamove} onErro={setError} className="!h-[26px] !min-h-0 !rounded-[2px] !py-0 !text-[11.5px] !normal-case !tracking-normal" />)}
                            </>
                          )}
                          {usaDespachoDeRotas(fluxo) && restauranteId && (
                            <DespacharNoCard pedido={order} supabase={supabase} restauranteId={restauranteId} onDespachado={aoDespachar} onErro={setError}
                              seta={{ className: CARD_BOTAO_PRINCIPAL, children: <>Despachar <IcoSeguir className="h-[14px] w-[14px]" /></> }} />
                          )}
                        </>
                      )
                    }
                    // Encomenda (pedido do dono 23/11): já nasce aceita; no card ficam Cancelar + Pronto (/Entregue).
                    if (order.encomenda && ['recebido', 'preparando', 'pronto'].includes(order.status)) {
                      principal = (
                        <>
                          <button type="button" className={classeBotao('vermelho')} onClick={() => pedirCancelamento(order)} data-testid="card-encomenda-cancelar">Cancelar</button>
                          {principal}
                        </>
                      )
                    }
                    return (
                      <CardPedido
                        key={order.id}
                        order={order}
                        now={now}
                        selecionado={selecionado}
                        destaqueNovo={novo}
                        atencao={!!solicitacoes[order.id]}
                        somBloqueado={alarme.somAtivo && alarme.bloqueado}
                        onAbrir={(el) => (selecionado ? setDetail(null) : abrirPainel(order, el))}
                        acoes={{
                          avancar: avancarCard,
                          principal,
                          onImprimir: () => void reimprimir(order),
                          onEditar: order.canal !== 'mesa' && order.status !== 'cancelado' && !pedidoDeApp(order.origemCanal) ? () => setEditando(order.id) : undefined,
                          onMais: (ancora) => { maisInfoAncora.current = ancora; setMaisInfo((m) => (m?.pedidoId === order.id ? null : { pedidoId: order.id, ancora })) },
                          maisAberto: maisInfo?.pedidoId === order.id,
                        }}
                        rodape={solicitacoes[order.id] ? (
                          <SolicitacaoNoCard s={solicitacoes[order.id]} onAplicar={() => decidirSolicitacao(solicitacoes[order.id], 'aplicar')} onRecusar={(motivo) => decidirSolicitacao(solicitacoes[order.id], 'recusar', motivo).then(() => {})} onEditarAMao={() => setEditando(order.id)} />
                        ) : corridaAtiva ? <CorridaLalamoveNoCard corrida={corridaAtiva} onMudou={() => { if (restauranteId) refetch(restauranteId) }} onErro={setError} /> : order.parceiroPix && order.status === 'pronto' ? <ParceiroPixNoCard pedidoId={order.id} pp={order.parceiroPix} onErro={setError} />
                          // Parceiro escondido por falta de Pix (ou pedido de app a receber): a dica na linha de baixo, sem apertar os botões.
                          : order.status === 'pronto' && order.tipo === 'entrega' && entregadoresAtivos.some((prov) => precisaPixAntes(prov, order)) && (pedidoDeApp(order.origemCanal) || !pixOnlineLoja)
                            ? <span className="text-[11.5px] text-text-subtle" data-testid="parceiro-pix-dica">{pedidoDeApp(order.origemCanal) ? 'Pagamento na entrega pelo app: entregue com motoboy próprio.' : 'Conecte o Pix online para usar parceiros em pedidos em dinheiro.'}</span> : (order.agendadoPara && !order.encomenda ? <Badge tone="alert">Agendado {textoAgendado(order.agendadoPara)}</Badge> : undefined)}
                      />
                    )
                  })}
                  {colOrders.length === 0 && <ColunaVazia Icon={cfg.EmptyIcon} titulo={coluna === 'encomendas' && filtroEnc.tipo !== 'todas' ? 'Nenhuma encomenda nesta data' : cfg.emptyTitle} />}
                </div>
              </div>
            )
          })}

          {/* 4ª coluna opcional: entregas e concluídos */}
          {showCol4 && (
            <div className="flex flex-col overflow-hidden rounded-[2px] border border-[#E3E6EA] bg-[#F3F4F6] max-lg:flex-shrink-0 max-lg:overflow-visible">
              <div className="flex items-center gap-2 px-2.5 py-2">
                <span className="grid h-[18px] min-w-[18px] place-items-center rounded-full bg-purple px-1 text-[10.5px] font-semibold text-white">{transit.length + concluded.length}</span>
                <h3 className="text-[12.5px] font-semibold text-[#374151]">Entregas & concluídos</h3>
              </div>
              <div className="flex-1 space-y-3 overflow-y-auto px-2 pb-2 max-lg:overflow-visible">
                <SubSecao titulo="Em trânsito" cor="text-status-preparing" vazio="Ninguém em rota">
                  {transit.map((o) => (
                    <FluxoCard
                      key={o.id}
                      order={o}
                      tone="transit"
                      onClick={(el) => abrirPainel(o, el)}
                      acoes={{
                        onEntregue: podeEntregarRota ? () => void entregueDaRota(o) : undefined,
                        onNaoEntregue: podeNaoEntregar ? (motivo) => void naoEntregueDaRota(o, motivo) : undefined,
                      }}
                      corrida={corridas[o.id]}
                      onCorridaMudou={() => { if (restauranteId) refetch(restauranteId) }}
                      onErro={setError}
                    />
                  ))}
                </SubSecao>
                <SubSecao titulo="Concluídos" cor="text-price-text" vazio="Nada concluído hoje">
                  {concluded.filter((o) => o.status === 'entregue').map((o) => (
                    <FluxoCard
                      key={o.id}
                      order={o}
                      tone="done"
                      onClick={(el) => abrirPainel(o, el)}
                      // Loja sem motoboy fecha na saída: ninguém confirmou que chegou.
                      rotulo={!usaDespachoDeRotas(fluxo) && o.tipo === 'entrega' ? 'Saiu p/ entrega' : undefined}
                    />
                  ))}
                </SubSecao>
                {/* Bloco B (19/10): Cancelados (cliente/loja/sistema) separados dos Não entregues (saiu e não chegou). */}
                <SubSecao titulo="Cancelados" cor="text-danger" vazio="Nenhum cancelado hoje">
                  {concluded.filter((o) => o.status === 'cancelado' && !ehNaoEntregue(o)).map((o) => (
                    <FluxoCard key={o.id} order={o} tone="failed" onClick={(el) => abrirPainel(o, el)} />
                  ))}
                </SubSecao>
                <SubSecao titulo="Não entregues" cor="text-danger" vazio="Nenhuma entrega falhou hoje">
                  {concluded.filter((o) => ehNaoEntregue(o)).map((o) => (
                    <FluxoCard key={o.id} order={o} tone="failed" onClick={(el) => abrirPainel(o, el)} />
                  ))}
                </SubSecao>
              </div>
            </div>
          )}
        </div>
      </div>
      {detail && (
        <PainelPedido
          pedido={detail}
          agora={now}
          onFechar={fecharPainel}
          editandoPag={editandoPag}
          setEditandoPag={setEditandoPag}
          onPagamentoAlterado={() => { if (restauranteId) refetch(restauranteId) }}
          reimpEstado={reimpEstado}
          onReimprimir={() => reimprimir(detail)}
          onCancelar={() => pedirCancelamento(detail)}
          corrida={corridas[detail.id] ?? null}
          lado={ladoPainel}
          onEditar={detail.canal !== 'mesa' && detail.status !== 'cancelado' && !pedidoDeApp(detail.origemCanal) ? () => setEditando(detail.id) : undefined}
        />
      )}
      </div>

      {/* Item 58: "Despachar" fixo no canto inferior direito (vários de uma vez, no Despacho de rotas).
          Redesign 18/10: chapado, bordas retas, no azul de sempre. */}
      {comRotas && (
        <button type="button" onClick={() => setRotaOpen(true)}
          className={`fixed bottom-4 right-4 z-30 ${classeBotao('azul', 'grande')} gap-2 !rounded-[3px] shadow-[0_4px_12px_rgba(16,24,40,0.18)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0688D4]`}
          aria-label={`Despachar – ${prontosEntrega} pronto(s) para entrega`} data-testid="kanban-despachar">
          <Route className="h-[18px] w-[18px]" aria-hidden /> Despachar
          <span className={classeBadge('azul')} data-testid="kanban-despachar-contador">{prontosEntrega}</span>
          {despachoAuto && semMotoboy > 0 && prontosEntrega > 0 && (
            <span className="rounded-[6px] bg-[#FEF3C7] px-2 py-0.5 text-[12px] font-semibold text-[#92400E]" data-testid="kanban-sem-motoboy" title="Ninguém está com o app do motoboy aberto agora. Toque em Despachar e escolha um motoboy: ele recebe quando abrir o app.">{avisoSemMotoboy(motoboysCadastrados)}</span>
          )}
        </button>
      )}

      {/* Painel de despacho de rotas */}
      {rotaOpen && restauranteId && usaDespachoDeRotas(fluxo) && (
        <RotaPanel supabase={supabase} restauranteId={restauranteId} apiKey={mapsKey} onClose={fecharRota} />
      )}

      {/* "Mais informações" (redesign 18/10): menu sobre o card + modal central por assunto. */}
      {maisInfo && (() => { const p = acharPedido(maisInfo.pedidoId); return p ? (
        <MenuMaisInfo ancora={maisInfoAncora} aberto onFechar={fecharMaisInfo} numero={p.numero} onEscolher={(aba) => setModalInfo({ pedidoId: p.id, aba })} />
      ) : null })()}
      {editando && restauranteId && (() => { const p = [...orders, ...agendados, ...transit, ...concluded].find((o) => o.id === editando); return p ? (
        <EditarPedidoModal pedido={p} corrida={corridas[p.id] ?? null} supabase={supabase} restauranteId={restauranteId} onFechar={() => setEditando(null)}
          onSalvo={(r) => { const s = solicitacoes[p.id]; setEditando(null); setAvisoSaida({ tom: 'ok', texto: `Pedido #${r.numero} alterado: ${r.mudancas.join(' · ')}. Novo total ${brl(r.total)}.` }); if (s) void decidirSolicitacao(s, 'concluir'); else refetch(restauranteId) }} />
      ) : null })()}
      {modalInfo && (() => { const p = [...orders, ...agendados, ...transit, ...concluded].find((o) => o.id === modalInfo.pedidoId); return p ? (
        <ModalInfoPedido pedido={p} aba={modalInfo.aba} corrida={corridas[p.id] ?? null} onFechar={() => setModalInfo(null)} onPagamentoAlterado={() => { setModalInfo(null); if (restauranteId) refetch(restauranteId) }} />
      ) : null })()}
      {cancelando && (
        <CancelarPedidoModal
          pedido={cancelando}
          onFechar={() => setCancelando(null)}
          onCancelado={aoCancelar}
        />
      )}
    </>
  )
}
