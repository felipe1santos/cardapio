import type { SupabaseClient } from '@supabase/supabase-js'
import { lerParceiroPix, type ParceiroPix } from '@/lib/entregas/parceiro-pix'
import type { EdicaoRegistro } from '@/lib/pedido-edicao-regras'
import { agendaDaLinha, promocaoVigente } from '@/lib/promocao-agenda'
import { erroDoTroco } from '@/lib/troco'
import { motivoTelefoneDoPedido, soDigitos, telefoneWhatsapp } from '@/lib/telefone-br'
import { resolverFrete } from '@/lib/frete'
import { calcularDesconto, diasSemanaTexto, podeResgatarHoje, validarCupom, MOTIVO_CUPOM_ESGOTADO, MOTIVO_CUPOM_EXIGE_LOGIN_PEDIDO, type CupomRegra } from '@/lib/fidelidade-regras'
import { buscarHistoricoCliente, hojeSaoPaulo, normalizarCodigoCupom } from '@/lib/queries/fidelidade'
import { normalizarTelefone } from '@/lib/queries/clientes'
import { consumirCashback, devolverCashback, saldoCashbackCliente, vincularCashbackAoPedido, type ConsumoCashback } from '@/lib/queries/cashback'
import { valorCashbackAplicavel } from '@/lib/cashback-regras'
import { grupoEstaAtivoAgora, itemDisponivelHoje, lojaEstaAberta } from '@/lib/timezone'
import { configAgendamento, motivoAgendamentoInvalido } from '@/lib/agendamento'
import { conferirEstoqueLinhas, estoqueDoItem, mensagemErroEstoque } from '@/lib/estoque'
import { configAgendamentoEncomenda, ERRO_SACOLA_MISTA, itemEncomendaDaLinha, motivoEncomendaInvalida, regraEncomenda, tipoDaSacola, type RegraEncomenda } from '@/lib/encomenda'
import { itemDisponivelNoCanal } from '@/lib/canais-item'
import { validarOpcoes, type GrupoOpcoesRegra } from '@/lib/opcoes-item'
import { otimizarImagem, CACHE_CONTROL_SEGUNDOS } from '@/lib/imagem'
import { resolverPizza, type SaborCatalogo, type TamanhoCatalogo } from './pedidos-pizza'
import type { RegraPrecoPizza } from '@/lib/pizza-preco'
import { tamanhoOcultoNaPizza } from '@/lib/pizza-tamanhos'
import { lerTodas } from './ler-todas'
import { ehPedidoDeTeste } from '@/lib/dashboard-limpeza'
import { gravarCoordenadasDoPedido } from '@/lib/mapa/coordenadas-pedidos'
import { linkMagicoValido } from '@/lib/motoboy/link-magico'

const centavos = (v: number) => Math.round(v * 100) / 100

/** Horário da categoria do item, com a regra da vitrine. Sem categoria ou sem janela = sempre. */
function categoriaNoHorario(categoria: unknown, em?: Date): boolean {
  const g = (Array.isArray(categoria) ? categoria[0] : categoria) as
    | { horario_ativo_inicio: string | null; horario_ativo_fim: string | null }
    | null
    | undefined
  if (!g) return true
  return grupoEstaAtivoAgora({
    horarioAtivoInicio: g.horario_ativo_inicio?.slice(0, 5) ?? null,
    horarioAtivoFim: g.horario_ativo_fim?.slice(0, 5) ?? null,
  }, em)
}

export type TipoPedido = 'entrega' | 'retirada'
export type FormaPagamento = 'pix' | 'cartao' | 'dinheiro' | 'vale'
export type StatusPedido = 'recebido' | 'preparando' | 'pronto' | 'em_rota' | 'entregue' | 'cancelado'
export type StatusEntregador = 'online' | 'ocupado' | 'offline'

export interface PedidoComplementoSnapshot {
  nome: string
  preco: number
}

export interface PedidoItem {
  id: string
  nome: string
  descricao: string
  precoUnitario: number
  quantidade: number
  observacao: string
  complementos: PedidoComplementoSnapshot[]
  tamanhoNome: string
  saborNome: string
  bordaNome: string
  massaNome: string
  /** Item do cardápio (para a ficha de preparo na cozinha). Null em item apagado. */
  itemId?: string | null
}

export interface Pedido {
  id: string
  numero: number
  tipo: TipoPedido
  status: StatusPedido
  clienteNome: string
  clienteTelefone: string
  enderecoRua: string
  enderecoNumero: string
  enderecoComplemento: string
  enderecoBairro: string
  enderecoCep: string
  enderecoCidade: string
  /** Ponto de referência informado pelo cliente ("ao lado da padaria"). Ajuda o entregador. */
  enderecoReferencia: string
  formaPagamento: FormaPagamento
  /** Cartão escolhido no PDV (0135): 'credito' | 'debito'. Vitrine: nulo. */
  cartaoTipo?: string | null
  /** Vale-refeição/alimentação (0217): bandeira escolhida ("Alelo"). */
  valeBandeira?: string | null
  trocoPara: number | null
  pago: boolean
  subtotal: number
  taxaEntrega: number
  desconto: number
  total: number
  observacao: string
  entregadorId: string | null
  preparandoPor: string | null
  preparadoPor: string | null
  preparandoNotificado: boolean
  telefoneVerificado: boolean
  origem: 'cardapio' | 'pdv'
  /** Canal do pedido — a fronteira que a RLS usa entre salão e delivery. */
  canal: CanalPedido
  mesa: string | null
  comandaId: string | null
  /** Quem lançou, quando veio de tela autenticada. Snapshot do nome. */
  criadoPorNome: string | null
  /** Número da comanda do salão (0072). Null fora do salão ou para quem não lê comandas. */
  comandaNumero: number | null
  /** Senha do balcão (0082). Null fora do balcão. */
  comandaSenha: number | null
  /** De onde saiu o lançamento de mesa (0094): 'pdv' | 'salao'. Null em pedido antigo. */
  lancadoVia: 'pdv' | 'salao' | null
  /** Origem do pedido da vitrine (item 55, 0149): canal e detalhe (campanha…); null = PDV/mesa ou antigo. */
  origemCanal: string | null
  origemCampanha: string | null
  /** CPF/CNPJ que o cliente pôs na nota no app (iFood, 09/11). Só para o painel; não vai à comanda. */
  clienteDocumento?: string | null
  /** Pago pelo Pix online (0148). */
  pagamentoOnline: boolean
  canceladoMotivo: string | null
  canceladoObservacao: string | null
  canceladoPor: string | null
  criadoEm: string
  atualizadoEm: string
  /** Pedido agendado (0121): horário escolhido pelo cliente. Null = para agora. */
  agendadoPara?: string | null
  /** Encomenda (0250): card roxo; liberarEm = quando entrou no fluxo (na hora em que foi feita). */
  encomenda?: boolean
  liberarEm?: string | null
  /** Primeira entrada em cada etapa (0078): linha do tempo do painel do pedido. */
  etapas?: { preparando: string | null; pronto: string | null; emRota: string | null; entregue: string | null }
  /** Item 61: o sistema marcou como entregue depois de 1h30 em rota sem o motoboy confirmar. */
  entregueAutomatico?: boolean
  /** Motoboy atribuído (nome), se houver. */
  entregadorNome?: string | null
  /** Edição de pedido (0200, 18/10): quando/quem editou, histórico (estruturado desde 19/10) e diferença a receber na entrega (pago online). */
  editadoEm?: string | null
  editadoPorNome?: string | null
  edicoes?: EdicaoRegistro[]
  /** Itens tirados por uma edição (cancelado_motivo = 'edicao'): riscados no card e no painel. Fora de `itens`. */
  itensRemovidos?: { id: string; nome: string; quantidade: number; tamanhoNome: string }[]
  diferencaAReceber?: number | null
  /** Fase 3 (19/10): como a diferença será recebida — 'entrega', 'pix' (pendente) ou 'pix_vencido'. */
  diferencaModo?: 'entrega' | 'pix' | 'pix_vencido' | null
  /** Pix antes do parceiro que não recebe na entrega (0216). */
  parceiroPix?: ParceiroPix | null
  saiuParaEntregaEm?: string | null
  itens: PedidoItem[]
}

export interface Entregador {
  id: string
  nome: string
  telefone: string
  status: StatusEntregador
  token: string
  emRota: number
  online: boolean
  localizacao: { lat: number; lng: number; atualizadaEm: string } | null
  fotoUrl: string | null
  veiculo: string
  placa: string
  /** 0136: desativado não entra (link nem login) e não aparece para atribuir. */
  desativado?: boolean
  /** 0136: tem login do app do motoboy. */
  temLogin?: boolean
  /** Último sinal do app (heartbeat) — o "visto há X" da tela Pedidos. */
  ultimoAcessoEm?: string | null
}

interface PedidoRow {
  id: string
  numero: number
  tipo: TipoPedido
  status: StatusPedido
  cliente_nome: string
  cliente_telefone: string
  endereco_rua: string
  endereco_numero: string
  endereco_complemento: string
  endereco_bairro: string
  endereco_cep: string
  endereco_cidade: string | null
  endereco_referencia: string | null
  forma_pagamento: FormaPagamento
  cartao_tipo?: string | null
  vale_bandeira?: string | null
  troco_para: number | null
  pago: boolean
  subtotal: number
  taxa_entrega: number
  desconto: number | null
  total: number
  observacao: string
  entregador_id: string | null
  preparando_por: string | null
  preparado_por: string | null
  preparando_notificado: boolean
  telefone_verificado: boolean
  origem: 'cardapio' | 'pdv'
  canal: string | null
  mesa: string | null
  comanda_id: string | null
  criado_por_nome: string | null
  comanda?: { numero: number | null; senha?: number | null } | null
  lancado_via?: string | null
  origem_canal?: string | null
  origem_detalhe?: { campanha?: string | null; meio?: string | null; documento?: string | null } | null
  pagamento_online?: boolean | null
  cancelado_motivo: string | null
  cancelado_observacao: string | null
  cancelado_por: string | null
  criado_em: string
  atualizado_em: string
  agendado_para?: string | null
  encomenda?: boolean | null
  liberar_em?: string | null
  preparando_em?: string | null
  pronto_em?: string | null
  em_rota_em?: string | null
  entregue_em?: string | null
  entregue_automatico?: boolean | null
  editado_em?: string | null
  editado_por_nome?: string | null
  edicoes?: unknown
  diferenca_a_receber?: number | null
  diferenca_modo?: string | null
  parceiro_pix?: unknown
  saiu_para_entrega_em?: string | null
  entregador?: { nome: string | null } | null
  pedido_itens: {
    id: string
    cancelado_em?: string | null
    cancelado_motivo?: string | null
    item_id?: string | null
    nome: string
    preco_unitario: number
    quantidade: number
    observacao: string
    complementos: PedidoComplementoSnapshot[]
    tamanho_nome: string
    sabor_nome: string
    borda_nome: string
    massa_nome: string
    item: { descricao: string } | null
  }[]
}

export const PEDIDO_SELECT = `
  id, numero, tipo, status, cliente_nome, cliente_telefone,
  endereco_rua, endereco_numero, endereco_complemento, endereco_bairro, endereco_cep, endereco_cidade, endereco_referencia,
  forma_pagamento, cartao_tipo, vale_bandeira, troco_para, pago, subtotal, taxa_entrega, desconto, total, observacao,
  entregador_id, preparando_por, preparado_por, preparando_notificado, telefone_verificado, origem, canal, mesa, comanda_id, criado_por_nome, lancado_via, origem_canal, origem_detalhe, pagamento_online, comanda:comandas ( numero, senha ),
  cancelado_motivo, cancelado_observacao, cancelado_por, criado_em, atualizado_em, agendado_para, encomenda, liberar_em,
  preparando_em, pronto_em, em_rota_em, entregue_em, entregue_automatico, editado_em, editado_por_nome, edicoes, diferenca_a_receber, diferenca_modo, parceiro_pix, saiu_para_entrega_em, entregador:entregadores!pedidos_entregador_id_fkey ( nome ),
  pedido_itens ( id, item_id, nome, preco_unitario, quantidade, observacao, complementos, tamanho_nome, sabor_nome, borda_nome, massa_nome, cancelado_em, cancelado_motivo, item:itens_cardapio ( descricao ) )
`

export function mapPedido(row: PedidoRow): Pedido {
  return {
    id: row.id,
    numero: row.numero,
    tipo: row.tipo,
    status: row.status,
    clienteNome: row.cliente_nome,
    clienteTelefone: row.cliente_telefone,
    enderecoRua: row.endereco_rua,
    enderecoNumero: row.endereco_numero,
    enderecoComplemento: row.endereco_complemento,
    enderecoBairro: row.endereco_bairro,
    enderecoCep: row.endereco_cep,
    enderecoCidade: row.endereco_cidade ?? '',
    enderecoReferencia: row.endereco_referencia ?? '',
    formaPagamento: row.forma_pagamento,
    cartaoTipo: row.cartao_tipo ?? null,
    valeBandeira: row.vale_bandeira ?? null,
    trocoPara: row.troco_para === null ? null : Number(row.troco_para),
    pago: row.pago,
    subtotal: Number(row.subtotal),
    taxaEntrega: Number(row.taxa_entrega),
    desconto: row.desconto === null ? 0 : Number(row.desconto),
    total: Number(row.total),
    observacao: row.observacao,
    entregadorId: row.entregador_id,
    preparandoPor: row.preparando_por ?? null,
    preparadoPor: row.preparado_por ?? null,
    preparandoNotificado: row.preparando_notificado ?? false,
    telefoneVerificado: row.telefone_verificado ?? true,
    origem: (row.origem as 'cardapio' | 'pdv') ?? 'cardapio',
    // `?? 'delivery'` cobre a janela entre deploy e migration: sem a coluna, o
    // pedido é tratado como delivery, que é o comportamento antigo.
    canal: (row.canal ?? 'delivery') as CanalPedido,
    mesa: row.mesa ?? null,
    criadoPorNome: row.criado_por_nome ?? null,
    comandaNumero: row.comanda?.numero ?? null,
    comandaSenha: row.comanda?.senha ?? null,
    lancadoVia: row.lancado_via === 'pdv' || row.lancado_via === 'salao' ? row.lancado_via : null,
    origemCanal: row.origem_canal ?? null,
    origemCampanha: row.origem_detalhe?.campanha ?? (row.origem_detalhe?.meio === 'robo' ? 'robô' : null),
    clienteDocumento: typeof row.origem_detalhe?.documento === 'string' ? row.origem_detalhe.documento : null,
    pagamentoOnline: row.pagamento_online === true,
    comandaId: row.comanda_id ?? null,
    canceladoMotivo: row.cancelado_motivo ?? null,
    canceladoObservacao: row.cancelado_observacao ?? null,
    canceladoPor: row.cancelado_por ?? null,
    criadoEm: row.criado_em,
    atualizadoEm: row.atualizado_em,
    agendadoPara: row.agendado_para ?? null,
    encomenda: row.encomenda === true,
    liberarEm: row.liberar_em ?? null,
    etapas: { preparando: row.preparando_em ?? null, pronto: row.pronto_em ?? null, emRota: row.em_rota_em ?? null, entregue: row.entregue_em ?? null },
    entregueAutomatico: row.entregue_automatico === true,
    editadoEm: row.editado_em ?? null,
    editadoPorNome: row.editado_por_nome ?? null,
    edicoes: Array.isArray(row.edicoes) ? (row.edicoes as EdicaoRegistro[]) : [],
    // Itens tirados por uma edição (Bloco A, 19/10): o card e o painel mostram riscados com "removido".
    itensRemovidos: (row.pedido_itens ?? []).filter((i) => i.cancelado_em && i.cancelado_motivo === 'edicao').map((i) => ({ id: i.id, nome: i.nome, quantidade: i.quantidade, tamanhoNome: i.tamanho_nome ?? '' })),
    diferencaAReceber: row.diferenca_a_receber === null || row.diferenca_a_receber === undefined ? null : Number(row.diferenca_a_receber),
    diferencaModo: row.diferenca_modo === 'entrega' || row.diferenca_modo === 'pix' || row.diferenca_modo === 'pix_vencido' ? row.diferenca_modo : null,
    parceiroPix: lerParceiroPix(row.parceiro_pix),
    saiuParaEntregaEm: row.saiu_para_entrega_em ?? null,
    entregadorNome: row.entregador?.nome ?? null,
    // Item removido numa edição (cancelado_em, 0200) não aparece: painel, KDS, comanda e totais já o ignoram.
    itens: (row.pedido_itens ?? []).filter((i) => !i.cancelado_em).map((i) => ({
      id: i.id,
      nome: i.nome,
      descricao: i.item?.descricao ?? '',
      precoUnitario: Number(i.preco_unitario),
      quantidade: i.quantidade,
      observacao: i.observacao,
      complementos: (i.complementos ?? []).map((c) => ({ nome: c.nome, preco: Number(c.preco) })),
      tamanhoNome: i.tamanho_nome ?? '',
      saborNome: i.sabor_nome ?? '',
      bordaNome: i.borda_nome ?? '',
      massaNome: i.massa_nome ?? '',
      itemId: i.item_id ?? null,
    })),
  }
}

/**
 * Próximo status pelo botão principal do card do Kanban. `null` = o card não
 * avança por ali.
 *
 * Com a Logística ligada, a entrega pronta é um beco sem saída de propósito: ela
 * sai do Kanban e quem despacha é o outro módulo. Com a Logística desligada
 * (loja que entrega com o próprio pessoal, ou que só usa o balcão) o ciclo
 * inteiro se fecha no Kanban: pronto → em rota → entregue.
 */
export function proximoStatusKanban(
  status: StatusPedido,
  tipo: TipoPedido,
  usaLogistica: boolean
): StatusPedido | null {
  if (status === 'recebido') return 'preparando'
  if (status === 'preparando') return 'pronto'
  if (status === 'pronto' && tipo === 'retirada') return 'entregue'
  if (status === 'pronto' && tipo === 'entrega' && !usaLogistica) return 'em_rota'
  if (status === 'em_rota' && !usaLogistica) return 'entregue'
  return null
}

/** Endereço completo do pedido, no formato usado pela Directions API do Google Maps. */
export function enderecoCompletoPedido(p: Pedido): string {
  const linha1 = [p.enderecoRua, p.enderecoNumero].filter(Boolean).join(', ')
  const linha2 = [p.enderecoComplemento, p.enderecoBairro].filter(Boolean).join(' - ')
  // A cidade entra quando o pedido a tem: sem ela o Google já resolveu rua
  // homônima em município vizinho ao traçar a rota.
  return [linha1, linha2, p.enderecoCidade, p.enderecoCep].filter(Boolean).join(', ')
}

// --- Painel (Kanban / Logística) — lê com a sessão do usuário (RLS por loja) ---

/**
 * Pedidos ativos do Kanban: recebido, preparando e todos os prontos.
 * Pedidos de entrega prontos continuam visíveis aqui (etapa "Pronto p/ Despacho")
 * mesmo já aparecendo na Logística — só saem do Kanban quando entram em rota.
 */
export async function listarPedidosKanban(supabase: SupabaseClient, restauranteId: string): Promise<Pedido[]> {
  const { data, error } = await supabase
    .from('pedidos')
    .select(PEDIDO_SELECT)
    .eq('restaurante_id', restauranteId)
    .or('status.eq.recebido,status.eq.preparando,status.eq.pronto')
    .order('criado_em', { ascending: true })

  if (error) throw error
  return ((data ?? []) as unknown as PedidoRow[]).map(mapPedido)
}

/** Só os pedidos que mudaram (evento do Kanban, achado #5), no mesmo formato das listas. */
export async function buscarPedidosPorIds(supabase: SupabaseClient, restauranteId: string, ids: string[]): Promise<Pedido[]> {
  if (!ids.length) return []
  const { data, error } = await supabase.from('pedidos').select(PEDIDO_SELECT).eq('restaurante_id', restauranteId).in('id', ids)
  if (error) throw error
  return ((data ?? []) as unknown as PedidoRow[]).map(mapPedido)
}

/**
 * Instante até o qual um agendado já está liberado para o fluxo (agora + minutos de
 * antecedência da loja, 0121). Agendado com horário depois disso ainda não aparece na
 * cozinha nem conta no badge. Coluna ausente = 30 (o padrão da migration).
 */
export async function corteLiberacaoAgendados(supabase: SupabaseClient, restauranteId: string): Promise<string> {
  // Egress (26/10): a antecedência quase nunca muda e era relida a cada leitura do alarme e dos contadores.
  const guardado = antecedenciaAgendados.get(restauranteId)
  let min: number
  if (guardado && Date.now() - guardado.em < ANTECEDENCIA_VALIDADE_MS) min = guardado.min
  else {
    const { data } = await supabase.from('restaurantes').select('agendamento_libera_min').eq('id', restauranteId).maybeSingle()
    min = typeof data?.agendamento_libera_min === 'number' ? data.agendamento_libera_min : 30
    antecedenciaAgendados.set(restauranteId, { min, em: Date.now() })
  }
  return new Date(Date.now() + min * 60_000).toISOString()
}

/**
 * Filtro PostgREST "já liberado para o fluxo": sem agendamento, dentro da antecedência da loja (0121) ou encomenda
 * com liberar_em já passado (0250). Mesma regra de pedidoLiberado() e de public.pedido_liberado().
 */
export function filtroLiberado(corte: string, agora: Date = new Date()): string {
  return `agendado_para.is.null,agendado_para.lte.${corte},liberar_em.lte.${agora.toISOString()}`
}

/** Antecedência dos agendados por loja, guardada por 5 min (corteLiberacaoAgendados). */
const antecedenciaAgendados = new Map<string, { min: number; em: number }>()
const ANTECEDENCIA_VALIDADE_MS = 5 * 60_000

/**
 * Pedidos que o alarme do painel toca (2026-10-04): "recebido", ainda não devolvido pela cozinha, e
 * agendado só depois de liberado — a mesma regra do Kanban. Leitura leve (id e número) para o alarme
 * que vive no layout do painel e toca em qualquer tela.
 */
export async function listarRecebidosParaAlarme(supabase: SupabaseClient, restauranteId: string): Promise<{ id: string; numero: number }[]> {
  const corte = await corteLiberacaoAgendados(supabase, restauranteId)
  const { data, error } = await supabase
    .from('pedidos')
    .select('id, numero, preparando_notificado')
    .eq('restaurante_id', restauranteId)
    .eq('status', 'recebido')
    .or(filtroLiberado(corte))
    .order('criado_em', { ascending: true })
  if (error) throw error
  const recebidos = ((data ?? []) as { id: string; numero: number; preparando_notificado: boolean | null }[])
    .filter((p) => !p.preparando_notificado)
    .map((p) => ({ id: p.id, numero: p.numero }))
  // Solicitação do cliente pendente (18/10) toca o mesmo alarme, uma vez (id próprio "sol:…"). Falha aqui não cala o alarme.
  const { data: sols } = await supabase.from('pedido_solicitacoes').select('id, pedido:pedidos ( numero )').eq('restaurante_id', restauranteId).eq('status', 'pendente').limit(50)
  const solicitacoes = ((sols ?? []) as { id: string; pedido: { numero: number } | { numero: number }[] | null }[]).map((s) => ({ id: `sol:${s.id}`, numero: Number((Array.isArray(s.pedido) ? s.pedido[0] : s.pedido)?.numero) || 0 }))
  return [...recebidos, ...solicitacoes]
}

/** Pedidos de uma loja num conjunto de status — usado pelo portal da cozinha (admin client). */
export async function listarPedidosPorStatus(
  supabase: SupabaseClient,
  restauranteId: string,
  status: StatusPedido[]
): Promise<Pedido[]> {
  // Agendado só chega à cozinha quando é liberado (0121).
  const corte = await corteLiberacaoAgendados(supabase, restauranteId)
  const { data, error } = await supabase
    .from('pedidos')
    .select(PEDIDO_SELECT)
    .eq('restaurante_id', restauranteId)
    .in('status', status)
    .or(filtroLiberado(corte))
    .order('criado_em', { ascending: true })
  if (error) throw error
  return ((data ?? []) as unknown as PedidoRow[]).map(mapPedido)
}

/** Pedidos de entrega para a Logística: prontos aguardando despacho + em rota. */
export async function listarPedidosLogistica(supabase: SupabaseClient, restauranteId: string): Promise<Pedido[]> {
  const { data, error } = await supabase
    .from('pedidos')
    .select(PEDIDO_SELECT)
    .eq('restaurante_id', restauranteId)
    .eq('tipo', 'entrega')
    .in('status', ['pronto', 'em_rota'])
    .order('criado_em', { ascending: true })

  if (error) throw error
  return ((data ?? []) as unknown as PedidoRow[]).map(mapPedido)
}

/**
 * Pedidos de entrega para o Painel de Rotas (visão panorâmica do dia):
 * todos os status relevantes (aguardando, em rota, entregue, cancelado)
 * criados a partir de `desdeISO` (normalmente as últimas 12h). Depois dessa
 * janela os pedidos saem da tela automaticamente — o mapa "se limpa".
 */
export async function listarPedidosRotas(supabase: SupabaseClient, restauranteId: string, desdeISO: string): Promise<Pedido[]> {
  const { data, error } = await supabase
    .from('pedidos')
    .select(PEDIDO_SELECT)
    .eq('restaurante_id', restauranteId)
    .eq('tipo', 'entrega')
    // Pedidos AGUARDANDO DESPACHO (status 'pronto') aparecem SEMPRE, sem limite de
    // tempo — senão um pedido pronto há mais de 12h sumiria da coluna de despacho.
    // A janela de 12h serve só pra limitar o HISTÓRICO no mapa (em rota/entregue/
    // cancelado), não pra esconder pedidos que ainda precisam ser despachados.
    .or(`status.eq.pronto,and(status.in.(em_rota,entregue,cancelado),criado_em.gte.${desdeISO})`)
    .order('criado_em', { ascending: true })

  if (error) throw error
  return ((data ?? []) as unknown as PedidoRow[]).map(mapPedido)
}

/** Outra tela (ou a cozinha) mudou o pedido antes: o status esperado não bate mais. */
export class ConflitoStatusPedido extends Error {
  constructor() {
    super('O pedido mudou em outra tela.')
    this.name = 'ConflitoStatusPedido'
  }
}

/**
 * Avança o status. Com `de`, é compare-and-set: só grava se o pedido ainda estiver
 * naquele status — duas abas do Kanban (ou Kanban e cozinha) não se atropelam, e o
 * aceite automático não aceita duas vezes. Nenhuma linha afetada = ConflitoStatusPedido.
 */
export async function avancarStatusPedido(supabase: SupabaseClient, pedidoId: string, status: StatusPedido, de?: StatusPedido) {
  let q = supabase.from('pedidos').update({ status }).eq('id', pedidoId)
  if (de) q = q.eq('status', de)
  const { data, error } = await q.select('id')
  if (error) throw error
  if (de && (data?.length ?? 0) === 0) throw new ConflitoStatusPedido()
}

/** Claim atômico de um pedido pela cozinha: só pega se ainda estiver 'recebido'. Retorna se conseguiu. */
export async function pegarPedidoCozinha(admin: SupabaseClient, pedidoId: string, cozinheiro: string): Promise<boolean> {
  // Agendado ainda não liberado não pode ser pego pela cozinha (0121).
  const { data: ped } = await admin.from('pedidos').select('restaurante_id').eq('id', pedidoId).maybeSingle()
  const corte = ped ? await corteLiberacaoAgendados(admin, ped.restaurante_id) : new Date().toISOString()
  const { data, error } = await admin
    .from('pedidos')
    .update({ status: 'preparando', preparando_por: cozinheiro })
    .eq('id', pedidoId)
    .eq('status', 'recebido')
    .or(filtroLiberado(corte))
    .select('id')
  if (error) throw error
  return (data?.length ?? 0) > 0
}

/**
 * Devolve o pedido pego para o pool (volta a 'recebido', limpa quem preparava).
 * A trava de dono (só quem pegou devolve) é feita na rota; aqui o guard de status
 * resolve a corrida. Retorna false se o pedido já mudou de etapa.
 */
export async function devolverPedidoCozinha(admin: SupabaseClient, pedidoId: string): Promise<boolean> {
  const { data, error } = await admin
    .from('pedidos')
    .update({ status: 'recebido', preparando_por: null })
    .eq('id', pedidoId)
    .eq('status', 'preparando')
    .select('id')
  if (error) throw error
  return (data?.length ?? 0) > 0
}

/** Conclui o preparo: 'preparando' → 'pronto', registra quem preparou. Retorna false se já mudou de etapa. */
export async function concluirPedidoCozinha(admin: SupabaseClient, pedidoId: string, cozinheiro: string): Promise<boolean> {
  const { data, error } = await admin
    .from('pedidos')
    .update({ status: 'pronto', preparado_por: cozinheiro })
    .eq('id', pedidoId)
    .eq('status', 'preparando')
    .select('id')
  if (error) throw error
  return (data?.length ?? 0) > 0
}

/**
 * Marca que a notificação "pedido em preparo" já saiu no WhatsApp.
 * Update atômico (só flipa false→true). Retorna true apenas na primeira vez —
 * use o retorno para decidir se envia a mensagem (idempotente em pegar/devolver/pegar).
 */
export async function marcarPreparandoNotificado(admin: SupabaseClient, pedidoId: string): Promise<boolean> {
  const { data, error } = await admin
    .from('pedidos')
    .update({ preparando_notificado: true })
    .eq('id', pedidoId)
    .eq('preparando_notificado', false)
    .select('id')
  if (error) throw error
  return (data?.length ?? 0) > 0
}

/** App do motoboy considerado "online" se enviou um heartbeat nos últimos 2 minutos. */
const ENTREGADOR_ONLINE_MS = 2 * 60 * 1000

export async function listarEntregadores(supabase: SupabaseClient, restauranteId: string): Promise<Entregador[]> {
  const { data, error } = await supabase
    .from('entregadores')
    .select(
      'id, nome, telefone, status, token, ultimo_acesso_em, localizacao_lat, localizacao_lng, localizacao_atualizada_em, foto_url, veiculo, placa, desativado_em, usuario_id'
    )
    .eq('restaurante_id', restauranteId)
    .order('nome', { ascending: true })
  if (error) throw error

  // Quantas entregas em rota cada um tem
  const { data: rotas } = await supabase
    .from('pedidos')
    .select('entregador_id')
    .eq('restaurante_id', restauranteId)
    .eq('status', 'em_rota')

  const counts = new Map<string, number>()
  for (const r of rotas ?? []) {
    if (r.entregador_id) counts.set(r.entregador_id, (counts.get(r.entregador_id) ?? 0) + 1)
  }

  const agora = Date.now()
  return (data ?? []).map((d) => mapEntregador(d, counts.get(d.id) ?? 0, agora))
}

/** Linha de `entregadores` → Entregador. Também usada para aplicar o evento do Realtime (achado #7). */
export function mapEntregador(d: Record<string, unknown>, emRota: number, agora: number): Entregador {
  const ultimo = (d.ultimo_acesso_em as string | null | undefined) ?? null
  return {
    id: d.id as string,
    nome: d.nome as string,
    telefone: d.telefone as string,
    status: d.status as StatusEntregador,
    token: d.token as string,
    emRota,
    online: !!ultimo && agora - new Date(ultimo).getTime() < ENTREGADOR_ONLINE_MS,
    localizacao:
      d.localizacao_lat === null || d.localizacao_lat === undefined || d.localizacao_lng === null || d.localizacao_lng === undefined
        ? null
        : { lat: Number(d.localizacao_lat), lng: Number(d.localizacao_lng), atualizadaEm: d.localizacao_atualizada_em as string },
    fotoUrl: (d.foto_url as string | null | undefined) ?? null,
    veiculo: (d.veiculo as string | null | undefined) ?? '',
    placa: (d.placa as string | null | undefined) ?? '',
    desativado: !!d.desativado_em,
    temLogin: !!d.usuario_id,
    ultimoAcessoEm: ultimo,
  }
}

export interface PerfilEntregadorInput {
  nome: string
  telefone: string
  veiculo: string
  placa: string
  fotoUrl: string | null
}

/** Atualiza os dados de perfil do entregador (nome, telefone, veículo, placa, foto). */
export async function atualizarPerfilEntregador(supabase: SupabaseClient, entregadorId: string, input: PerfilEntregadorInput) {
  const { error } = await supabase
    .from('entregadores')
    .update({
      nome: input.nome,
      telefone: input.telefone,
      veiculo: input.veiculo,
      placa: input.placa,
      foto_url: input.fotoUrl,
    })
    .eq('id', entregadorId)
  if (error) throw error
}

/** Envia a foto de perfil do entregador para o bucket público `cardapio` e retorna a URL pública. */
export async function enviarFotoEntregador(supabase: SupabaseClient, restauranteId: string, entregadorId: string, file: File): Promise<string> {
  // Perfil `thumb`: a foto do entregador nunca passa de 64 px na tela.
  const otimizado = await otimizarImagem(file, 'thumb')
  const extensao = otimizado.name.split('.').pop() ?? 'jpg'
  const caminho = `${restauranteId}/entregadores/${entregadorId}-${crypto.randomUUID()}.${extensao}`

  const { error } = await supabase.storage.from('cardapio').upload(caminho, otimizado, {
    cacheControl: CACHE_CONTROL_SEGUNDOS,
    upsert: false,
  })
  if (error) throw error

  const { data } = supabase.storage.from('cardapio').getPublicUrl(caminho)
  return data.publicUrl
}

/**
 * Cadastra o entregador já com veículo e placa (colunas existentes desde o
 * perfil do entregador) e devolve o registro — a tela usa o token para abrir o
 * link/QR de acesso logo em seguida, que é o próximo passo de todo cadastro.
 */
export async function criarEntregador(
  supabase: SupabaseClient,
  restauranteId: string,
  nome: string,
  telefone: string,
  extra: { veiculo?: string; placa?: string } = {},
): Promise<{ id: string; token: string }> {
  const { data, error } = await supabase
    .from('entregadores')
    .insert({
      restaurante_id: restauranteId,
      nome,
      telefone,
      status: 'online',
      veiculo: extra.veiculo ?? '',
      placa: extra.placa ?? '',
    })
    .select('id, token')
    .single()
  if (error) throw error
  return data as { id: string; token: string }
}

export async function definirStatusEntregador(supabase: SupabaseClient, entregadorId: string, status: StatusEntregador) {
  const { error } = await supabase.from('entregadores').update({ status }).eq('id', entregadorId)
  if (error) throw error
}

/** Atribui um entregador e coloca o pedido em rota. */
export async function atribuirEntregador(supabase: SupabaseClient, pedidoId: string, entregadorId: string) {
  const feitos = await atribuirEntregadorEmLote(supabase, [pedidoId], entregadorId)
  if (feitos.length === 0) throw new Error(MSG_PEDIDO_MUDOU)
}

/** Situações em que um pedido de entrega ainda pode receber (ou trocar de) motoboy. */
const STATUS_ATRIBUIVEIS: StatusPedido[] = ['pronto', 'em_rota']

export const MSG_PEDIDO_MUDOU = 'Um dos pedidos mudou de situação (cancelado, entregue ou em outra tela). A lista foi atualizada — confira e tente de novo.'

/**
 * Atribui o mesmo entregador a vários pedidos de uma vez (despacho em lote).
 *
 * Só mexe em pedido ainda pronto/em rota: sem essa guarda, um pedido cancelado em outra
 * tela voltava para "em rota" (ou a gravação batia na trava de transição do banco). E
 * devolve os ids que de fato mudaram: pedido de outra loja, sumido ou já fechado antes
 * passava como sucesso silencioso. Quem chama avisa o cliente só desses e diz ao operador
 * quando faltou algum (MSG_PEDIDO_MUDOU).
 */
export async function atribuirEntregadorEmLote(supabase: SupabaseClient, pedidoIds: string[], entregadorId: string): Promise<string[]> {
  const { data, error } = await supabase
    .from('pedidos')
    .update({ entregador_id: entregadorId, status: 'em_rota' })
    .in('id', pedidoIds)
    .in('status', STATUS_ATRIBUIVEIS)
    .select('id')
  if (error) throw error
  return ((data ?? []) as { id: string }[]).map((r) => r.id)
}

/**
 * Versão tenant-safe pra ser chamada por rotas autenticadas por TOKEN (service_role,
 * sem RLS): garante que o entregador e os pedidos são da loja da estação, e só
 * despacha pedidos que ainda estão 'pronto'. Usada pelo despacho da cozinha completa.
 */
/** Devolve os pedidos que de fato saíram (os que ainda estavam prontos e são de entrega). */
export async function atribuirEntregadorEmLoteSeguro(admin: SupabaseClient, restauranteId: string, pedidoIds: string[], entregadorId: string): Promise<string[]> {
  const { data: drv } = await admin.from('entregadores').select('id').eq('id', entregadorId).eq('restaurante_id', restauranteId).maybeSingle()
  if (!drv) throw new Error('Entregador inválido para esta loja')
  const { data, error } = await admin
    .from('pedidos')
    .update({ entregador_id: entregadorId, status: 'em_rota' })
    .in('id', pedidoIds)
    .eq('restaurante_id', restauranteId)
    .eq('status', 'pronto')
    .eq('tipo', 'entrega')
    .select('id')
  if (error) throw error
  return ((data ?? []) as { id: string }[]).map((p) => p.id)
}

export async function marcarPedidoEntregue(supabase: SupabaseClient, pedidoId: string, de?: StatusPedido) {
  await avancarStatusPedido(supabase, pedidoId, 'entregue', de)
}

/**
 * "Entregue" pela Logística: só avança quem ainda está em rota. Devolve false se o
 * entregador já marcou (sem isso, entregue→entregue passava e o cliente recebia o
 * WhatsApp de entregue duas vezes).
 */
export async function entregarPedidoEmRota(supabase: SupabaseClient, pedidoId: string): Promise<boolean> {
  try {
    await avancarStatusPedido(supabase, pedidoId, 'entregue', 'em_rota')
    return true
  } catch (e) {
    if (e instanceof ConflitoStatusPedido) return false
    throw e
  }
}

// Cancelamento não passa pelo cliente do navegador: vai por
// POST /api/admin/pedidos/[id]/cancelar, que valida o motivo, guarda o status
// server-side e reverte os benefícios de fidelidade. Ver lib/cancelamento.ts.

/** Pedidos concluídos (entregues + recusados) desde uma data — para o histórico. */
/** `ateISO` (item 58): fim do período (exclusivo) — a tela Pedidos filtra por hoje, ontem, 7 dias ou datas. */
export async function listarPedidosConcluidos(supabase: SupabaseClient, restauranteId: string, desdeISO: string, ateISO?: string): Promise<Pedido[]> {
  let q = supabase
    .from('pedidos')
    .select(PEDIDO_SELECT)
    .eq('restaurante_id', restauranteId)
    .in('status', ['entregue', 'cancelado'])
    .gte('atualizado_em', desdeISO)
  if (ateISO) q = q.lt('atualizado_em', ateISO)
  const { data, error } = await q.order('atualizado_em', { ascending: false }).limit(1000)

  if (error) throw error
  return ((data ?? []) as unknown as PedidoRow[]).map(mapPedido)
}

// --- Portal do entregador (acesso público por token, sem login) -----------

export interface EntregadorPortal {
  id: string
  nome: string
  restauranteId: string
  restauranteNome: string
  /** Login do app (0136); nulo = só o link. */
  usuarioId?: string | null
}

/** Localiza o entregador pelo token público (link/QR do portal do motoboy). */
export async function buscarEntregadorPorToken(admin: SupabaseClient, token: string): Promise<EntregadorPortal | null> {
  // Links mágicos têm prazo (10/10): depois de LINK_MAGICO_ATE nenhum link entra — só login e senha.
  if (!linkMagicoValido()) return null
  const { data, error } = await admin
    .from('entregadores')
    .select('id, nome, restaurante_id, usuario_id, restaurantes ( nome )')
    .eq('token', token)
    // Desativado (0136): o link para de funcionar na hora.
    .is('desativado_em', null)
    .maybeSingle()
  if (error) throw error
  if (!data) return null

  const restaurantes = data.restaurantes as unknown as { nome: string } | { nome: string }[] | null
  const restauranteNome = Array.isArray(restaurantes) ? restaurantes[0]?.nome : restaurantes?.nome

  return {
    id: data.id,
    nome: data.nome,
    restauranteId: data.restaurante_id,
    restauranteNome: restauranteNome ?? '',
    usuarioId: (data as { usuario_id?: string | null }).usuario_id ?? null,
  }
}

/** App do motoboy com login (0136): o entregador ligado ao usuário da sessão, se ativo. */
export async function buscarEntregadorPorUsuario(admin: SupabaseClient, usuarioId: string, restauranteId: string): Promise<EntregadorPortal | null> {
  const { data, error } = await admin
    .from('entregadores')
    .select('id, nome, restaurante_id, usuario_id, restaurantes ( nome )')
    .eq('usuario_id', usuarioId)
    .eq('restaurante_id', restauranteId)
    .is('desativado_em', null)
    .maybeSingle()
  if (error) throw error
  if (!data) return null
  const r = data.restaurantes as unknown as { nome: string } | { nome: string }[] | null
  return { id: data.id, nome: data.nome, restauranteId: data.restaurante_id, restauranteNome: (Array.isArray(r) ? r[0]?.nome : r?.nome) ?? '', usuarioId }
}

/** Pedidos em rota atribuídos a um entregador — a "rota" do portal do motoboy. */
export async function listarPedidosEmRotaDoEntregador(admin: SupabaseClient, entregadorId: string): Promise<Pedido[]> {
  const { data, error } = await admin
    .from('pedidos')
    .select(PEDIDO_SELECT)
    .eq('entregador_id', entregadorId)
    .eq('status', 'em_rota')
    .order('criado_em', { ascending: true })

  if (error) throw error
  const pedidos = ((data ?? []) as unknown as PedidoRow[]).map(mapPedido)
  // Entrega aberta pelo PDV (balcão): o dinheiro mora na conta (pagamentos_comanda), não em
  // `pedidos.pago`. Cliente que já pagou no caixa não pode receber "Receber R$ X" do motoboy.
  await Promise.all(
    pedidos
      .filter((p) => p.comandaId && !p.pago)
      .map(async (p) => {
        // Sem a leitura da conta, fica como estava ("Receber"): o portal não pode cair por isso.
        try {
          const { data: t } = await admin.rpc('comanda_totais', { p_comanda: p.comandaId })
          const tot = ((t as unknown[] | null) ?? [])[0] as { total?: number | string; pago?: number | string } | undefined
          if (tot && Number(tot.total) > 0 && Number(tot.pago) >= Number(tot.total) - 0.005) p.pago = true
        } catch {
          /* mantém pago=false */
        }
      }),
  )
  return pedidos
}

/** Quantas entregas esse entregador já concluiu hoje — estatística do portal. */
export async function contarEntregasConcluidasHoje(admin: SupabaseClient, entregadorId: string, desdeISO: string): Promise<number> {
  const { count, error } = await admin
    .from('pedidos')
    .select('id', { count: 'exact', head: true })
    .eq('entregador_id', entregadorId)
    .eq('status', 'entregue')
    .gte('atualizado_em', desdeISO)

  if (error) throw error
  return count ?? 0
}

/** Marca como entregue, mas só se o pedido pertencer mesmo a esse entregador e ainda estiver em rota. */
export async function marcarEntregaConcluida(admin: SupabaseClient, pedidoId: string, entregadorId: string) {
  const { data, error } = await admin
    .from('pedidos')
    .update({ status: 'entregue' })
    .eq('id', pedidoId)
    .eq('entregador_id', entregadorId)
    .eq('status', 'em_rota')
    .select('id')
    .maybeSingle()

  if (error) throw error
  if (!data) throw new Error('Pedido não encontrado para esse entregador.')
}

/**
 * Marca um pedido da rota como não entregue/cancelado, só se pertencer a esse entregador.
 * Grava motivo, autor e hora como o "Não entregue" da Logística — sem isso o pedido (e o
 * dinheiro dele) sumia do caixa do entregador sem rastro de quem cancelou.
 */
export async function marcarEntregaComProblema(admin: SupabaseClient, pedidoId: string, entregadorId: string, entregadorNome?: string, motivo?: string) {
  const { data, error } = await admin
    .from('pedidos')
    .update({
      status: 'cancelado',
      cancelado_motivo: 'nao_entregue',
      ...(motivo ? { cancelado_observacao: motivo.slice(0, 300) } : {}),
      cancelado_por: entregadorNome ? `Entregador: ${entregadorNome}`.slice(0, 120) : 'Entregador',
      cancelado_em: new Date().toISOString(),
      reimprimir: false,
    })
    .eq('id', pedidoId)
    .eq('entregador_id', entregadorId)
    .eq('status', 'em_rota')
    .select('id')
    .maybeSingle()

  if (error) throw error
  if (!data) throw new Error('Pedido não encontrado para esse entregador.')
}

/** Heartbeat do portal do motoboy: marca presença (online) e, se disponível, atualiza a localização. */
export async function registrarPresencaEntregador(admin: SupabaseClient, entregadorId: string, lat: number | null, lng: number | null) {
  const agora = new Date().toISOString()
  const update: Record<string, unknown> = { ultimo_acesso_em: agora }
  if (lat !== null && lng !== null) {
    update.localizacao_lat = lat
    update.localizacao_lng = lng
    update.localizacao_atualizada_em = agora
  }
  const { error } = await admin.from('entregadores').update(update).eq('id', entregadorId)
  if (error) throw error
}

export interface CaixaEntregador {
  recebido: number // total em dinheiro que passou pela mão do motoboy (inclui o valor usado p/ troco)
  trocoDado: number // quanto ele devolveu de troco aos clientes
  aDevolver: number // quanto ele deve devolver ao estabelecimento (recebido - trocoDado)
}

/** Caixa em dinheiro do entregador hoje — para o portal do motoboy saber quanto deve devolver à loja. */
export async function calcularCaixaEntregadorHoje(admin: SupabaseClient, entregadorId: string, desdeISO: string): Promise<CaixaEntregador> {
  const { data, error } = await admin
    .from('pedidos')
    .select('total, troco_para')
    .eq('entregador_id', entregadorId)
    .eq('forma_pagamento', 'dinheiro')
    .eq('status', 'entregue')
    .gte('atualizado_em', desdeISO)
  if (error) throw error

  let recebido = 0
  let aDevolver = 0
  for (const row of (data ?? []) as { total: number; troco_para: number | null }[]) {
    const total = Number(row.total)
    const troco = row.troco_para === null ? null : Number(row.troco_para)
    recebido += troco ?? total
    aDevolver += total
  }
  return { recebido, trocoDado: recebido - aDevolver, aDevolver }
}

// --- Despacho aberto (self-service do entregador) -------------------------

/** Lê a flag de despacho aberto da loja (operador libera os pedidos prontos pro app do motoboy). */
export async function buscarDespachoAberto(supabase: SupabaseClient, restauranteId: string): Promise<boolean> {
  const { data, error } = await supabase.from('restaurantes').select('despacho_aberto').eq('id', restauranteId).maybeSingle()
  if (error) throw error
  return !!data?.despacho_aberto
}

/** Liga/desliga o despacho aberto da loja. */
export async function definirDespachoAberto(supabase: SupabaseClient, restauranteId: string, aberto: boolean) {
  const { error } = await supabase.from('restaurantes').update({ despacho_aberto: aberto }).eq('id', restauranteId)
  if (error) throw error
}

/** Pedidos prontos pra entrega e ainda sem entregador — o "balcão" que o motoboy pode pegar. */
export async function listarPedidosDisponiveisDespacho(admin: SupabaseClient, restauranteId: string): Promise<Pedido[]> {
  const { data, error } = await admin
    .from('pedidos')
    .select(PEDIDO_SELECT)
    .eq('restaurante_id', restauranteId)
    .eq('tipo', 'entrega')
    .eq('status', 'pronto')
    .is('entregador_id', null)
    .order('criado_em', { ascending: true })
  if (error) throw error
  return ((data ?? []) as unknown as PedidoRow[]).map(mapPedido)
}

/**
 * Motoboy pega um pedido do balcão (self-service). Guarda atômica: só funciona se
 * o pedido ainda estiver pronto e sem dono — evita dois entregadores pegando o mesmo.
 */
export async function pegarPedidoDisponivel(admin: SupabaseClient, pedidoId: string, entregadorId: string, restauranteId: string) {
  const { data, error } = await admin
    .from('pedidos')
    .update({ entregador_id: entregadorId, status: 'em_rota' })
    .eq('id', pedidoId)
    .eq('restaurante_id', restauranteId)
    .eq('tipo', 'entrega')
    .eq('status', 'pronto')
    .is('entregador_id', null)
    .select('id')
    .maybeSingle()
  if (error) throw error
  if (!data) throw new Error('Esse pedido já foi pego por outro entregador.')
}

export interface BadgesNav {
  novosPedidos: number // pedidos recebidos aguardando aceite
  logisticaPendente: number // prontos para entrega ainda não despachados
}

/** Contadores ao vivo para os badges do menu lateral. */
export async function contarBadgesNav(supabase: SupabaseClient, restauranteId: string): Promise<BadgesNav> {
  const corte = await corteLiberacaoAgendados(supabase, restauranteId)
  const [novos, logistica] = await Promise.all([
    supabase.from('pedidos').select('id', { count: 'exact', head: true }).eq('restaurante_id', restauranteId).eq('status', 'recebido')
      .or(filtroLiberado(corte)),
    supabase.from('pedidos').select('id', { count: 'exact', head: true }).eq('restaurante_id', restauranteId).eq('status', 'pronto').eq('tipo', 'entrega'),
  ])
  // Falhou (o supabase-js não rejeita num 5xx) → lança: o layout mantém o número que já
  // mostrava em vez de zerar o badge por causa de um soluço do servidor.
  if (novos.error || logistica.error || typeof novos.count !== 'number' || typeof logistica.count !== 'number') {
    throw new Error('Não foi possível contar os pedidos para os badges.')
  }
  return { novosPedidos: novos.count, logisticaPendente: logistica.count }
}

// --- Dashboard (agregados reais a partir dos pedidos) ---

export interface PedidoDashboard {
  /** Id do pedido: liga o custo gravado na venda (gráfico de lucro, 0165). */
  id: string
  total: number
  /**
   * Quem pediu. O pedido não guarda id de cliente — quem identifica a pessoa é o
   * telefone, e é ele que vira a chave. Null em balcão/mesa sem telefone.
   */
  clienteChave: string | null
  tipo: TipoPedido
  status: StatusPedido
  formaPagamento: FormaPagamento
  criadoEm: string
  enderecoRua: string
  enderecoNumero: string
  enderecoBairro: string
  enderecoCep: string
  itens: { itemId: string | null; nome: string; quantidade: number; receita: number }[]
  /** De onde veio a venda (2026-10-03): vitrine (cardápio online), PDV/balcão ou mesa. */
  origemVenda: OrigemVenda
  /** Pedido de TESTE (lib/dashboard-limpeza): fica fora das análises das lojas reais (item 54). */
  teste: boolean
  /** Origem atribuída do pedido da vitrine (item 55, 0149); null = PDV/mesa ou pedido de antes da 0149. */
  origemCanal: string | null
  /** Primeira origem do aparelho (10/10, origem_detalhe.primeira.canal); null = pedido de antes. */
  origemPrimeira?: string | null
}

export type OrigemVenda = 'vitrine' | 'pdv' | 'mesa'
/** Mesa pelo canal; PDV/balcão pelo canal ou pela origem 'pdv'; o resto é a vitrine (delivery do cardápio). */
export function origemDaVenda(canal: string | null | undefined, origem: string | null | undefined): OrigemVenda {
  if (canal === 'mesa') return 'mesa'
  if (canal === 'balcao' || origem === 'pdv') return 'pdv'
  return 'vitrine'
}

/** Histórico leve de um pedido: só o que "novos x recorrentes" precisa (achado #8). */
export interface ClienteHistorico {
  clienteChave: string | null
  criadoEm: string
  teste: boolean
}

export interface DadosDashboard {
  pedidos: PedidoDashboard[]
  grupoPorItem: Record<string, string>
  /** Todos os pedidos da loja, leves (cliente + data), para saber o primeiro pedido de cada cliente. */
  clientes: ClienteHistorico[]
}

/**
 * Pedidos do Dashboard. `desdeISO` (achado #8, 26/10): só os pedidos completos dessa data em diante (o período e o
 * anterior); o histórico inteiro vem leve, sem itens nem endereço. `null` = tudo completo ("Tudo").
 */
export async function carregarDashboard(supabase: SupabaseClient, restauranteId: string, desdeISO: string | null = null): Promise<DadosDashboard> {
  // Paginado: sem isso o PostgREST devolve só 1000 pedidos e o painel da loja maior
  // perde os de hoje sem aviso.
  const lerPedidos = lerTodas<Record<string, unknown>>((de, ate) => {
    let q = supabase
      .from('pedidos')
      .select('id, total, tipo, status, forma_pagamento, criado_em, cliente_nome, cliente_telefone, observacao, endereco_rua, endereco_numero, endereco_bairro, endereco_cep, canal, origem, origem_canal, origem_primeira:origem_detalhe->primeira->>canal, pedido_itens ( item_id, nome, quantidade, preco_unitario )')
      .eq('restaurante_id', restauranteId)
      // Pix online ainda não pago (0148) não é venda: entra quando a API confirmar.
      .not('status', 'in', '(cancelado,aguardando_pagamento)')
    if (desdeISO) q = q.gte('criado_em', desdeISO)
    return q.order('criado_em', { ascending: true }).order('id', { ascending: true }).range(de, ate)
  })
  const lerClientes = desdeISO
    ? lerTodas<Record<string, unknown>>((de, ate) => supabase
      .from('pedidos')
      .select('criado_em, cliente_telefone, cliente_nome, observacao, endereco_bairro')
      .eq('restaurante_id', restauranteId)
      .not('status', 'in', '(cancelado,aguardando_pagamento)')
      .order('criado_em', { ascending: true })
      .order('id', { ascending: true })
      .range(de, ate))
    : null
  const [pedidos, leves] = await Promise.all([lerPedidos, lerClientes])

  const { data: itens } = await supabase
    .from('itens_cardapio')
    .select('id, grupos_cardapio ( nome )')
    .eq('restaurante_id', restauranteId)

  const grupoPorItem: Record<string, string> = {}
  for (const i of (itens ?? []) as unknown as { id: string; grupos_cardapio: { nome: string } | null }[]) {
    grupoPorItem[i.id] = i.grupos_cardapio?.nome ?? 'Sem grupo'
  }

  const mapped: PedidoDashboard[] = ((pedidos ?? []) as unknown as {
    id: string
    total: number
    tipo: TipoPedido
    status: StatusPedido
    forma_pagamento: FormaPagamento
    criado_em: string
    cliente_nome: string | null
    cliente_telefone: string | null
    observacao: string | null
    endereco_rua: string | null
    endereco_numero: string | null
    endereco_bairro: string | null
    endereco_cep: string | null
    origem_canal?: string | null
    origem_primeira?: string | null
    canal: string | null
    origem: string | null
    pedido_itens: { item_id: string | null; nome: string; quantidade: number; preco_unitario: number }[]
  }[]).map((p) => ({
    id: p.id,
    total: Number(p.total),
    tipo: p.tipo,
    status: p.status,
    formaPagamento: p.forma_pagamento,
    criadoEm: p.criado_em,
    clienteChave: (p.cliente_telefone ?? '').replace(/\D/g, '') || null,
    enderecoRua: p.endereco_rua ?? '',
    enderecoNumero: p.endereco_numero ?? '',
    enderecoBairro: p.endereco_bairro ?? '',
    enderecoCep: p.endereco_cep ?? '',
    origemVenda: origemDaVenda(p.canal, p.origem),
    teste: ehPedidoDeTeste({ clienteNome: p.cliente_nome, observacao: p.observacao, bairro: p.endereco_bairro, telefone: p.cliente_telefone }),
    origemCanal: typeof p.origem_canal === 'string' ? p.origem_canal : null,
    origemPrimeira: typeof p.origem_primeira === 'string' ? p.origem_primeira : null,
    itens: (p.pedido_itens ?? []).map((i) => ({
      itemId: i.item_id,
      nome: i.nome,
      quantidade: i.quantidade,
      receita: Number(i.preco_unitario) * i.quantidade,
    })),
  }))

  const clientes: ClienteHistorico[] = leves
    ? (leves as { criado_em: string; cliente_telefone: string | null; cliente_nome: string | null; observacao: string | null; endereco_bairro: string | null }[]).map((p) => ({
      clienteChave: (p.cliente_telefone ?? '').replace(/\D/g, '') || null,
      criadoEm: p.criado_em,
      teste: ehPedidoDeTeste({ clienteNome: p.cliente_nome, observacao: p.observacao, bairro: p.endereco_bairro, telefone: p.cliente_telefone }),
    }))
    : mapped.map((p) => ({ clienteChave: p.clienteChave, criadoEm: p.criadoEm, teste: p.teste }))

  return { pedidos: mapped, grupoPorItem, clientes }
}

// --- Fechamento de caixa: por turno (0114) em lib/caixa-turno.ts e lib/queries/caixa.ts ---

// --- Criação do pedido pela vitrine (executa no servidor com service_role) ---

export interface NovoPedidoItemInput {
  itemId: string
  quantidade: number
  observacao: string
  complementos: string[] // nomes dos complementos escolhidos
  tamanhoNome?: string // nome do tamanho escolhido (substitui o preço base, não soma) — pra pizza, é o tamanho padrão da loja
  saborNome?: string // pizza: nome do sabor escolhido
  bordaNome?: string // pizza: nome da borda escolhida (opcional)
  massaNome?: string // pizza: nome da massa escolhida (opcional)
}

export type CanalPedido = 'delivery' | 'mesa' | 'balcao'

/**
 * Canal do pedido — o discriminador que a RLS usa para separar salão de delivery.
 *
 * Mesma regra do backfill da 0058, num lugar só: pedido de PDV com comanda é de mesa,
 * sem comanda é de balcão, o resto é delivery. Quem chama pode forçar (`input.canal`),
 * mas isso só existe para o painel do garçom — a rota pública nem deixa o campo passar.
 */
export function canalDoPedido(input: Pick<NovoPedidoInput, 'origem' | 'comandaId' | 'canal'>): CanalPedido {
  if (input.canal) return input.canal
  if (input.origem === 'pdv') return input.comandaId ? 'mesa' : 'balcao'
  return 'delivery'
}

export interface NovoPedidoInput {
  tipo: TipoPedido
  cliente: { nome: string; telefone: string }
  endereco: { rua: string; numero: string; complemento: string; bairro: string; cep: string; cidade?: string; referencia?: string }
  pagamento: FormaPagamento
  /**
   * Pix online (0148): o cliente paga pelo QR do Mercado Pago e o pedido nasce AGUARDANDO PAGAMENTO
   * (não vai à cozinha/impressão/Kanban até a API confirmar). Só a rota da vitrine liga, depois de
   * conferir no servidor que a loja oferece (lib/pagamentos/pix-online.ts › pixOnlineDaLoja).
   */
  pixOnline?: boolean
  /** Cartão online (12/10, Mercado Pago): mesmo fluxo do Pix online — nasce aguardando pagamento. Só a rota da vitrine liga. */
  cartaoOnline?: boolean
  /** Vitrine (0217): cartão na entrega quando a loja aceita só crédito ou só débito. */
  cartaoTipo?: 'credito' | 'debito' | null
  /** Vale (0217): bandeira escolhida, conferida contra o Perfil na rota. */
  valeBandeira?: string | null
  trocoPara: number | null
  /** Apenas informativo — a taxa real é recalculada no servidor (resolverFrete). */
  taxaEntrega?: number
  /** Origem do pedido. Default 'cardapio' (vitrine/manual). PDV manda 'pdv'. */
  origem?: 'cardapio' | 'pdv'
  /** Nome da mesa — só usado quando origem === 'pdv'. */
  mesa?: string
  /** Comanda da mesa (PDV Fase 2). Null/ausente = pedido avulso (balcão/vitrine). */
  comandaId?: string
  /**
   * Canal explícito. Só caminhos de SERVIDOR preenchem (o painel do garçom). Sem ele,
   * `canalDoPedido` deriva de origem + comanda.
   */
  canal?: CanalPedido
  /** Quem lançou, quando veio de uma tela autenticada. Vem da sessão, nunca do corpo. */
  criadoPor?: string
  /** Snapshot do nome de quem lançou — sobrevive à saída do funcionário. */
  criadoPorNome?: string
  /**
   * Chave do lançamento (0065). Repetir o envio com a mesma chave bate no índice único e
   * o insert falha com 23505 — quem chama devolve o pedido que já existe. Só servidor.
   */
  chaveIdempotencia?: string
  /** De onde saiu o lançamento de mesa (0094): 'pdv' | 'salao'. Só servidor; etiqueta do Kanban. */
  lancadoVia?: 'pdv' | 'salao'
  /** Origem do pedido da vitrine (item 55, 0149): canal + detalhe cru. Só a rota pública preenche. */
  origemCanal?: string | null
  origemDetalhe?: Record<string, unknown> | null
  /**
   * Código de cupom digitado pelo cliente. Só o código viaja no payload — validação,
   * cálculo de desconto e travas de uso são todos server-side. Exclusivo com `recompensaId`.
   */
  cupomCodigo?: string
  /**
   * Recompensa de fidelidade (fidelidade_recompensas.id) a resgatar neste pedido.
   * Exclusivo com `cupomCodigo`.
   */
  recompensaId?: string
  /**
   * Cashback (Etapa 7, 20/10): usar o saldo do cliente neste pedido. Só caminhos de servidor com telefone
   * verificado (vitrine logada, IA). O valor nunca vem do payload — o servidor lê o saldo e abate do subtotal.
   */
  usarCashback?: boolean
  /** Token do cadastro do cliente (vitrine com código confirmado). Sem ele o pedido da vitrine é "não verificado". */
  clienteToken?: string
  /**
   * Pedido agendado (0121): instante ISO escolhido na vitrine. Conferido no servidor
   * (loja aceita, canal, grade, antecedência, intervalo, lotação) — nunca confiado.
   */
  agendadoPara?: string | null
  itens: NovoPedidoItemInput[]
}

/**
 * Cria um pedido a partir do checkout da vitrine. Recalcula todos os preços a
 * partir do banco (nunca confia no total enviado pelo cliente). Roda no
 * servidor com um client service_role. Retorna o número sequencial do pedido.
 */
/**
 * Normaliza o telefone para o mesmo formato gravado em `clientes.telefone`
 * (DDI 55 + dígitos), pela regra de lib/telefone-br.ts — que decide pelo
 * comprimento, e não pelo prefixo (o DDD 55 é do Rio Grande do Sul).
 */
function normalizarTelefoneCliente(telefone: string): string | null {
  return telefoneWhatsapp(telefone)
}

/** True se o telefone do cliente foi confirmado por OTP (clientes.verificado_em preenchido). */
async function telefoneClienteVerificado(admin: SupabaseClient, restauranteId: string, telefone: string, token?: string | null): Promise<boolean> {
  const tel = normalizarTelefoneCliente(telefone)
  if (!tel) return false
  let q = admin
    .from('clientes')
    .select('verificado_em')
    .eq('restaurante_id', restauranteId)
    .eq('telefone', tel)
  // Vitrine: vale o token do cadastro, não só o telefone — senão qualquer um que digitasse
  // o telefone de um cliente verificado gerava pedido "verificado" no nome dele.
  if (token !== undefined) {
    if (!token) return false
    q = q.eq('token', token)
  }
  const { data } = await q.maybeSingle()
  return !!data?.verificado_em
}

/** Linha de item já reprecificada pelo servidor — o que vai para `pedido_itens`. */
export interface LinhaPedidoGravada {
  item_id: string
  nome: string
  preco_unitario: number
  quantidade: number
  observacao: string
  complementos: PedidoComplementoSnapshot[]
  tamanho_nome: string
  sabor_nome: string
  borda_nome: string
  massa_nome: string
}

export interface OpcoesCriarPedido {
  /**
   * Quem grava o pedido já calculado. Sem isto, o pedido e os itens são inseridos aqui,
   * como sempre (vitrine, delivery, PDV antigo). A conta presencial do PDV v2 passa a
   * função que chama `comanda_lancar`: o preço continua sendo calculado aqui — uma
   * regra só —, mas pedido e itens nascem juntos numa transação, só em comanda aberta.
   */
  gravar?: (totais: { subtotal: number; total: number; clienteNome: string }, linhas: LinhaPedidoGravada[]) => Promise<{ id: string; numero: number }>
  /**
   * O telefone já foi confirmado pelo servidor (Agente de IA: o número é o do próprio WhatsApp da conversa). Só caminho de
   * servidor passa isto; a rota pública não tem como.
   */
  telefoneConfirmado?: boolean
}

/**
 * Confere e precifica as linhas do pedido (item existe e está disponível no dia/horário/canal,
 * tamanho, sabores, opções e preço). Usada pelo criarPedido e pela conferência da sacola da
 * vitrine (sacola guardada com item pausado/esgotado/fora do horário ou com preço mudado):
 * a mesma regra nos dois lugares. Lança Error com a mensagem para o cliente.
 */
export async function precificarLinhas(
  admin: SupabaseClient,
  restauranteId: string,
  input: Pick<NovoPedidoInput, 'itens' | 'origem'>,
  ctx: { referenciaItens?: Date; canal: ReturnType<typeof canalDoPedido>; pizzaCalculoPreco: string | null | undefined },
) {
  const { referenciaItens, canal } = ctx
  const itemIds = [...new Set(input.itens.map((i) => i.itemId))]
  const { data: itensDb, error: itensError } = await admin
    .from('itens_cardapio')
    .select(`
      id, nome, preco, promocao_preco, status, tipo_item, dias_disponiveis, estoque_controlado, estoque_qtd, estoque_ao_zerar,
      promocao_inicio, promocao_fim, promocao_dias, promocao_hora_inicio, promocao_hora_fim,
      disponivel_delivery, disponivel_salao, pizza_tamanhos_ocultos,
      item_complementos ( nome, preco, pausado, grupo_id ),
      grupos_item_complementos ( id, nome, obrigatorio, min_escolhas, max_escolhas, permite_quantidade ),
      tamanhos_item ( nome, preco ),
      pizza_sabores ( nome, status, pizza_sabor_precos ( tamanho_padrao_id, preco ) ),
      grupos_cardapio ( horario_ativo_inicio, horario_ativo_fim )
    `)
    .eq('restaurante_id', restauranteId)
    .in('id', itemIds)
  if (itensError) throw itensError

  const byId = new Map((itensDb ?? []).map((i) => [i.id, i]))
  // Estoque (0252): a sacola inteira contra o que sobrou (o gatilho do banco confere de novo, travando o item).
  const erroEstoque = conferirEstoqueLinhas(
    new Map((itensDb ?? []).map((i) => [i.id as string, { nome: i.nome as string, estoque: estoqueDoItem(i as Record<string, unknown>) }])),
    input.itens,
  )
  if (erroEstoque) throw new Error(erroEstoque)

  const precisaCatalogoPizza = (itensDb ?? []).some((i) => i.tipo_item === 'pizza')
  const regraPizza: RegraPrecoPizza = ctx.pizzaCalculoPreco === 'maior' ? 'maior' : 'media'
  let tamanhosPizza: TamanhoCatalogo[] = []
  let bordasPizza: { nome: string; preco: number }[] = []
  let massasPizza: { nome: string; preco: number }[] = []
  if (precisaCatalogoPizza) {
    const [tamanhosRes, bordasRes, massasRes] = await Promise.all([
      admin.from('tamanhos_padrao_pizza').select('id, nome, max_sabores').eq('restaurante_id', restauranteId),
      admin.from('bordas_pizza').select('nome, preco').eq('restaurante_id', restauranteId),
      admin.from('massas_pizza').select('nome, preco').eq('restaurante_id', restauranteId),
    ])
    tamanhosPizza = (tamanhosRes.data ?? []).map((t) => ({
      id: t.id,
      nome: t.nome,
      maxSabores: Math.max(1, Number(t.max_sabores ?? 1)),
    }))
    bordasPizza = (bordasRes.data ?? []).map((b) => ({ nome: b.nome, preco: Number(b.preco) }))
    massasPizza = (massasRes.data ?? []).map((m) => ({ nome: m.nome, preco: Number(m.preco) }))
  }

  return input.itens.map((linha) => {
    const item = byId.get(linha.itemId)
    if (!item) throw new Error(`Item ${linha.itemId} não encontrado nesta loja`)
    if (item.status !== 'disponivel') throw new Error(`Item "${item.nome}" não está disponível`)
    if (!itemDisponivelHoje(item.dias_disponiveis ?? [], referenciaItens)) {
      throw new Error(referenciaItens ? `Item "${item.nome}" não está disponível no dia agendado` : `Item "${item.nome}" não está disponível hoje`)
    }
    // Categoria com horário (ex.: Almoço 11h–15h): a vitrine esconde fora da janela, mas a
    // sacola montada às 14h58 e enviada às 15h05 (ou um POST direto) passava. Mesma regra
    // da vitrine e do lançamento da mesa. PDV fica de fora.
    if (input.origem !== 'pdv' && !categoriaNoHorario(item.grupos_cardapio, referenciaItens)) {
      throw new Error(`"${item.nome}" só é vendido em outro horário.`)
    }
    // Canal conferido no servidor: a tela já filtra, mas aba aberta antes da mudança e
    // POST direto não podem furar a regra (0069). Item sem a coluna vale nos dois.
    if (
      !itemDisponivelNoCanal(
        { disponivelDelivery: item.disponivel_delivery ?? true, disponivelSalao: item.disponivel_salao ?? true },
        canal,
      )
    ) {
      throw new Error(`Item "${item.nome}" não é vendido neste canal`)
    }

    // Promoção só vale dentro da agenda (0130); fora dela, o preço cheio.
    let base = item.promocao_preco === null || item.promocao_preco === undefined || !promocaoVigente(agendaDaLinha(item)) ? Number(item.preco) : Number(item.promocao_preco)
    let tamanhoNome = ''
    let saborNome = ''
    let bordaNome = ''
    let massaNome = ''

    if (item.tipo_item === 'pizza') {
      if (!linha.tamanhoNome) throw new Error(`Selecione o tamanho da pizza "${item.nome}"`)
      const tamanho = tamanhosPizza.find((t) => t.nome === linha.tamanhoNome)
      if (!tamanho) throw new Error(`Tamanho "${linha.tamanhoNome}" não encontrado`)
      // Tamanho desligado nesta pizza (0097): a tela já não mostra; aba antiga ou POST
      // direto não furam.
      if (tamanhoOcultoNaPizza(item.pizza_tamanhos_ocultos, tamanho.id)) {
        throw new Error(`O tamanho "${tamanho.nome}" não é vendido na pizza "${item.nome}".`)
      }

      const catalogo: SaborCatalogo[] = (item.pizza_sabores ?? []).map(
        (s: { nome: string; status: string; pizza_sabor_precos: { tamanho_padrao_id: string; preco: number }[] }) => ({
          nome: s.nome,
          status: s.status,
          precoPorTamanho: new Map(s.pizza_sabor_precos.map((p) => [p.tamanho_padrao_id, Number(p.preco)])),
        }),
      )

      const resolvido = resolverPizza({
        itemNome: item.nome,
        tamanho,
        saborTexto: linha.saborNome ?? '',
        catalogo,
        regra: regraPizza,
        itemPreco: Number(item.preco ?? 0),
      })
      base = resolvido.base
      tamanhoNome = tamanho.nome
      saborNome = resolvido.saborNome
      // Pizza vendida sem sabor (cadastro sem sabores): fica no log para a loja corrigir.
      if (!saborNome) console.warn(`[cardápio] pizza sem sabores cadastrados vendida pelo preço do item: "${item.nome}" (${tamanho.nome})`)

      if (linha.bordaNome) {
        const borda = bordasPizza.find((b) => b.nome === linha.bordaNome)
        if (borda) { base += borda.preco; bordaNome = borda.nome }
      }
      if (linha.massaNome) {
        const massa = massasPizza.find((m) => m.nome === linha.massaNome)
        if (massa) { base += massa.preco; massaNome = massa.nome }
      }
    } else if (!linha.tamanhoNome && (item.tamanhos_item ?? []).length > 0 && input.origem !== 'pdv') {
      // Item com tamanhos tem o preço no tamanho (o do item pode ser 0): sem o tamanho,
      // a linha saía pelo preço-base — açaí de graça. A ficha da vitrine já exige; o
      // "Peça também", aba antiga e POST direto não passavam por ela. PDV/garçom fora.
      throw new Error(`Selecione o tamanho de "${item.nome}"`)
    } else if (linha.tamanhoNome) {
      const tamanho = (item.tamanhos_item ?? []).find((t: { nome: string; preco: number }) => t.nome === linha.tamanhoNome)
      if (!tamanho) throw new Error(`Tamanho "${linha.tamanhoNome}" não encontrado para o item "${item.nome}"`)
      base = Number(tamanho.preco)
      tamanhoNome = tamanho.nome
    }

    // Opções conferidas no servidor em TODO canal (antes só o salão e o PDV v2
    // conferiam): grupo obrigatório respondido, mínimo e máximo, e nada pausado.
    // Mesma regra da ficha da vitrine e do garçom (lib/opcoes-item).
    type CompDb = { nome: string; preco: number; pausado: boolean | null; grupo_id: string | null }
    type GrupoDb = { id: string; nome: string; obrigatorio: boolean; min_escolhas: number; max_escolhas: number; permite_quantidade?: boolean | null }
    const compsDb = (item.item_complementos ?? []) as CompDb[]
    const gruposDb = (item.grupos_item_complementos ?? []) as GrupoDb[]
    const escolhidos = linha.complementos ?? []
    // Pausado primeiro: a mensagem aponta a causa ("não está disponível"), não o grupo.
    const pausado = escolhidos.find((n) => compsDb.some((c) => c.nome === n && c.pausado) && !compsDb.some((c) => c.nome === n && !c.pausado))
    if (pausado) throw new Error(`${item.nome}: a opção "${pausado}" não está disponível.`)
    if (gruposDb.length > 0) {
      const regras: GrupoOpcoesRegra[] = gruposDb.map((g) => ({
        nome: g.nome,
        obrigatorio: g.obrigatorio,
        minEscolhas: g.min_escolhas,
        maxEscolhas: g.max_escolhas,
        opcoes: compsDb.filter((c) => c.grupo_id === g.id && !c.pausado).map((c) => c.nome),
        permiteQuantidade: g.permite_quantidade === true,
      }))
      const avulsos = new Set(compsDb.filter((c) => !c.grupo_id && !c.pausado).map((c) => c.nome))
      const erros = validarOpcoes(regras, escolhidos.filter((n) => !avulsos.has(n)))
      if (erros.length > 0) throw new Error(`${item.nome}: ${erros[0]}`)
    }

    const complementos: PedidoComplementoSnapshot[] = []
    for (const nome of escolhidos) {
      const comp = compsDb.find((c) => c.nome === nome && !c.pausado)
      if (comp) complementos.push({ nome: comp.nome, preco: Number(comp.preco) })
    }
    // Em centavos, como o banco grava (numeric(10,2)): a soma dos itens tem que bater com o total.
    const precoUnitario = centavos(base + complementos.reduce((s, c) => s + c.preco, 0))
    const quantidade = Math.max(1, Math.floor(linha.quantidade))
    return {
      item_id: linha.itemId,
      nome: item.nome,
      preco_unitario: precoUnitario,
      quantidade,
      observacao: linha.observacao ?? '',
      complementos,
      tamanho_nome: tamanhoNome,
      sabor_nome: saborNome,
      borda_nome: bordaNome,
      massa_nome: massaNome,
    }
  })
}

export async function criarPedido(
  admin: SupabaseClient,
  restauranteId: string,
  input: NovoPedidoInput,
  opcoes: OpcoesCriarPedido = {},
): Promise<{ id: string; numero: number }> {
  if (input.itens.length === 0) throw new Error('Pedido sem itens')
  // Quantidade fora da faixa virava NaN ou estourava o int de pedido_itens depois de o
  // pedido já existir (pedido sem itens na cozinha). Mesmo teto da rota pública.
  if (input.itens.some((l) => !Number.isFinite(l.quantidade) || l.quantidade < 1 || l.quantidade > 999)) {
    throw new Error('Quantidade por item deve ser de 1 a 999.')
  }
  if (input.cupomCodigo && input.recompensaId) throw new Error('Use apenas um cupom ou prêmio por pedido.')
  // Cupom e prêmio reservam uso antes do insert e devolvem se ele falhar — lógica que
  // vive no caminho de gravação padrão. Conta presencial não usa nenhum dos dois.
  if (opcoes.gravar && (input.cupomCodigo || input.recompensaId)) throw new Error('Cupom e prêmio não valem em conta presencial.')
  // Telefone é como a loja fala com o cliente e como ele volta à própria conta.
  // Número com dígito sobrando entrava e ficava gravado assim para sempre: a
  // confirmação ia para um número que não existe e ele nunca mais se reconhecia.
  {
    const motivo = motivoTelefoneDoPedido(input.cliente.telefone, input.origem)
    if (motivo) throw new Error(motivo)
  }

  const { data: lojaRow, error: lojaError } = await admin
    .from('restaurantes')
    .select('status_loja, horario_funcionamento, aceita_entrega, aceita_retirada, pizza_calculo_preco, agendamento_ativo, agendamento_quando, agendamento_dias, agendamento_antecedencia_min, agendamento_intervalo_min, agendamento_limite, agendamento_entrega, agendamento_retirada, agendamento_libera_min')
    .eq('id', restauranteId)
    .single()
  if (lojaError) throw lojaError

  const canal = canalDoPedido(input)
  const lojaAberta = lojaEstaAberta({ statusLoja: lojaRow.status_loja ?? 'automatico', horarioFuncionamento: lojaRow.horario_funcionamento ?? null })

  // Agendamento (0121): só a vitrine agenda. Tudo conferido aqui de novo — a tela só
  // mostra os horários válidos, mas um POST direto não pode escolher outro.
  let agendadoPara: string | null = null
  // Encomenda (0250): só a vitrine. Sacola mista é recusada; a data segue o prazo dos itens (e não o agendamento
  // da loja, que pode estar desligado); pagamento antecipado só online. PDV e mesa vendem o item como sempre.
  let encomenda: RegraEncomenda | null = null
  if (input.origem !== 'pdv' && canal !== 'mesa') {
    const ids = [...new Set(input.itens.map((i) => i.itemId))]
    const { data: encRows, error: encError } = ids.length
      ? await admin.from('itens_cardapio').select('id, encomenda, encomenda_prazo_horas, encomenda_pagamento_antecipado, estoque_controlado, estoque_qtd, estoque_ao_zerar').eq('restaurante_id', restauranteId).in('id', ids)
      : { data: [], error: null }
    if (encError) throw encError
    const porId = new Map(((encRows ?? []) as Record<string, unknown>[]).map((r) => [r.id as string, r]))
    const itensEnc = input.itens.map((i) => itemEncomendaDaLinha(porId.get(i.itemId)))
    const tipoSacola = tipoDaSacola(itensEnc)
    if (tipoSacola === 'mista') throw new Error(ERRO_SACOLA_MISTA)
    if (tipoSacola === 'encomenda') {
      encomenda = regraEncomenda(itensEnc)!
      const pagamentoOnline = (input.pixOnline === true && input.pagamento === 'pix') || (input.cartaoOnline === true && input.pagamento === 'cartao')
      const motivoEnc = motivoEncomendaInvalida(encomenda, input.agendadoPara, pagamentoOnline)
      if (motivoEnc) throw new Error(motivoEnc)
    }
  }
  if (input.agendadoPara) {
    if (input.origem === 'pdv' || canal === 'mesa') throw new Error('Agendamento só vale para pedidos da vitrine.')
    const configLoja = configAgendamento(lojaRow as unknown as Record<string, unknown>)
    const config = encomenda ? configAgendamentoEncomenda(configLoja, encomenda.prazoHoras) : configLoja
    const t = new Date(input.agendadoPara)
    let ocupacao = new Map<string, number>()
    if (config.limite !== null && !Number.isNaN(t.getTime())) {
      const { count } = await admin
        .from('pedidos')
        .select('id', { count: 'exact', head: true })
        .eq('restaurante_id', restauranteId)
        .eq('agendado_para', t.toISOString())
        .eq('encomenda', false)
        .neq('status', 'cancelado')
      ocupacao = new Map([[t.toISOString(), count ?? 0]])
    }
    const motivo = motivoAgendamentoInvalido(config, lojaRow.horario_funcionamento ?? null, input.agendadoPara, input.tipo, lojaAberta, new Date(), ocupacao)
    if (motivo) throw new Error(motivo)
    agendadoPara = t.toISOString()
  }
  // Referência de horário dos itens: a hora agendada (o cliente come às 19h, não agora).
  const referenciaItens = agendadoPara ? new Date(agendadoPara) : undefined

  // Horário de funcionamento é regra de VITRINE: é o que impede o cliente de pedir de
  // casa às 4h. Mesa é atendimento presencial lançado por funcionário autenticado que
  // está dentro da loja — se a loja pausou o delivery, o salão continua servindo.
  // O balcão (PDV) fica como sempre esteve, para não mudar o comportamento de quem já usa.
  if (canal !== 'mesa' && !lojaAberta && !agendadoPara) {
    throw new Error('A loja está fechada no momento. Tente novamente durante o horário de funcionamento.')
  }
  // Canal server-authoritative: a vitrine já esconde o que a loja desligou, mas
  // uma aba aberta antes da mudança (ou um POST direto) não pode furar a regra.
  // O PDV é balcão e fica de fora — ele registra o que aconteceu na loja física.
  if (input.origem !== 'pdv') {
    if (input.tipo === 'entrega' && (lojaRow.aceita_entrega ?? true) === false) {
      throw new Error('A loja não está aceitando pedidos para entrega no momento.')
    }
    if (input.tipo === 'retirada' && (lojaRow.aceita_retirada ?? false) === false) {
      throw new Error('A loja não está aceitando pedidos para retirada no momento.')
    }
  }

  const linhas = await precificarLinhas(admin, restauranteId, input, { referenciaItens, canal, pizzaCalculoPreco: lojaRow.pizza_calculo_preco })

  // 3 × 19,90 em ponto flutuante dá 59,699999…: "frete grátis acima de R$ 59,70" e o
  // mínimo do cupom falhavam por um centavo que não existe.
  const subtotal = centavos(linhas.reduce((s, l) => s + l.preco_unitario * l.quantidade, 0))
  // Taxa server-authoritative: mesma regra do endpoint /frete. Endereço fora da
  // área (bairro fora da lista fechada ou fora do raio) rejeita o pedido.
  let taxaEntrega = 0
  if (input.tipo === 'entrega') {
    const frete = await resolverFrete(admin, restauranteId, input.endereco)
    if (!frete.entregavel) throw new Error(frete.motivo || 'A loja não entrega nesse endereço. Entre em contato com a loja.')
    taxaEntrega = frete.taxa
  }
  // Entrega grátis quando o subtotal atinge o mínimo configurado pela loja.
  if (taxaEntrega > 0) {
    const { data: cfgFrete } = await admin.from('restaurantes').select('frete_gratis_acima').eq('id', restauranteId).maybeSingle()
    const minimo = cfgFrete?.frete_gratis_acima === null || cfgFrete?.frete_gratis_acima === undefined ? null : Number(cfgFrete.frete_gratis_acima)
    if (minimo !== null && minimo > 0 && subtotal >= minimo) taxaEntrega = 0
  }

  // ── Fidelidade: cupom de código OU prêmio de campanha (nunca os dois) ──────
  // Server-authoritative: o cliente só manda `cupomCodigo`/`recompensaId` — validação,
  // cálculo do desconto e travas de uso acontecem todos aqui, em cima do subtotal
  // recalculado do banco. O campo `desconto` NUNCA vem do payload.
  let desconto = 0
  let cupomAplicado: { id: string; codigo: string; usos: number } | null = null
  let cupomReservaCliente: { cupomId: string; telefone: string } | null = null
  let recompensaResgatada: string | null = null
  let cashbackUsado: ConsumoCashback = { valor: 0, usos: [] }

  /**
   * Aplica o prêmio (de cupom ou de recompensa) sobre subtotal/taxa já calculados.
   * `entrega_gratis` zera a taxa final por cima da regra de frete grátis por subtotal
   * (independentes — quem chegar primeiro em zero, fica zero). `item_gratis` vira uma
   * linha R$ 0 no pedido, sem mexer no subtotal.
   */
  const aplicarPremio = async (
    tipo: CupomRegra['tipo'],
    valor: number | null,
    itemGratisId: string | null,
    sufixoLinha: string,
    erroItemIndisponivel: string
  ) => {
    const { descontoSubtotal, zeraFrete } = calcularDesconto(tipo, valor, subtotal, taxaEntrega)
    desconto = descontoSubtotal
    if (zeraFrete) taxaEntrega = 0
    if (tipo === 'item_gratis') {
      if (!itemGratisId) throw new Error(erroItemIndisponivel) // item excluído do cardápio (FK on delete set null)
      const { data: itemGratis, error: itemGratisError } = await admin
        .from('itens_cardapio')
        .select('nome')
        .eq('id', itemGratisId)
        .eq('restaurante_id', restauranteId)
        .eq('status', 'disponivel')
        .maybeSingle()
      if (itemGratisError) throw itemGratisError
      if (!itemGratis) throw new Error(erroItemIndisponivel)
      linhas.push({
        item_id: itemGratisId,
        nome: `${itemGratis.nome} — ${sufixoLinha}`,
        preco_unitario: 0,
        quantidade: 1,
        observacao: '',
        complementos: [],
        tamanho_nome: '',
        sabor_nome: '',
        borda_nome: '',
        massa_nome: '',
      })
    }
  }

  if (input.cupomCodigo) {
    const codigo = normalizarCodigoCupom(input.cupomCodigo)
    const { data: cupom, error: cupomError } = await admin
      .from('cupons')
      .select('id, codigo, ativo, tipo, valor, item_id, publico, dias_inatividade, dias_semana, validade_inicio, validade_fim, valor_minimo_pedido, uso_unico_por_cliente, max_usos, usos')
      .eq('restaurante_id', restauranteId)
      .eq('codigo', codigo)
      .eq('ativo', true)
      .maybeSingle()
    if (cupomError) throw cupomError
    if (!cupom) throw new Error('Cupom não encontrado.')

    // Cupom segmentado depende do histórico do telefone informado — sem um cadastro de
    // cliente no tenant (criado no login por código da vitrine, ou pelo fallback de OTP),
    // o telefone pode ter sido forjado numa chamada direta à API. A vitrine já exige a
    // sessão antes de aplicar o cupom, então o fluxo legítimo sempre passa por aqui com
    // o registro existente em `clientes`.
    if (cupom.publico !== 'todos') {
      const telefoneCadastrado = normalizarTelefoneCliente(input.cliente.telefone)
      const { data: clienteCadastrado, error: clienteCadastradoError } = telefoneCadastrado
        ? await admin
            .from('clientes')
            .select('id')
            .eq('restaurante_id', restauranteId)
            .eq('telefone', telefoneCadastrado)
            .maybeSingle()
        : { data: null, error: null }
      if (clienteCadastradoError) throw clienteCadastradoError
      if (!clienteCadastrado) throw new Error(MOTIVO_CUPOM_EXIGE_LOGIN_PEDIDO)
    }

    const historico = await buscarHistoricoCliente(admin, restauranteId, input.cliente.telefone, cupom.id)
    const { hojeISO, diaSemana } = hojeSaoPaulo()
    const regra: CupomRegra = {
      ativo: cupom.ativo,
      tipo: cupom.tipo,
      valor: cupom.valor === null || cupom.valor === undefined ? null : Number(cupom.valor),
      publico: cupom.publico,
      diasInatividade: cupom.dias_inatividade,
      diasSemana: cupom.dias_semana ?? [],
      validadeInicio: cupom.validade_inicio,
      validadeFim: cupom.validade_fim,
      valorMinimoPedido: cupom.valor_minimo_pedido === null || cupom.valor_minimo_pedido === undefined ? null : Number(cupom.valor_minimo_pedido),
      usoUnicoPorCliente: cupom.uso_unico_por_cliente,
      maxUsos: cupom.max_usos,
      usos: cupom.usos,
    }
    const resultado = validarCupom(regra, historico, { subtotal, diaSemana, hojeISO })
    if (!resultado.ok) throw new Error(resultado.motivo)

    await aplicarPremio(regra.tipo, regra.valor, cupom.item_id, `Cupom ${cupom.codigo}`, 'O item deste cupom não está mais disponível.')

    // CLAIM-FIRST, igual ao prêmio de fidelidade logo abaixo: o uso é RESERVADO antes de
    // o pedido existir, num UPDATE condicional atômico (0076). Antes, o contador subia
    // depois do insert, e dois pedidos simultâneos num cupom de `max_usos = 1` davam o
    // desconto duas vezes — o segundo só descobria quando já era tarde.
    const { data: reservou, error: reservaError } = await admin.rpc('cupom_reservar_uso', {
      p_cupom_id: cupom.id,
      p_restaurante_id: restauranteId,
    })
    if (reservaError) throw reservaError
    if (reservou !== true) throw new Error(MOTIVO_CUPOM_ESGOTADO)

    // Uso único por cliente (0125): reserva (cupom, telefone) ANTES do pedido — duas abas ou
    // dois aparelhos com o mesmo telefone ao mesmo tempo não levam o desconto duas vezes.
    if (cupom.uso_unico_por_cliente) {
      const tel = normalizarTelefone(input.cliente.telefone)
      const { data: reservouCliente, error: reservaClienteError } = await admin.rpc('cupom_reservar_cliente', {
        p_cupom_id: cupom.id, p_restaurante_id: restauranteId, p_telefone: tel,
      })
      // Antes da 0125 a função não existe: segue a regra antiga (histórico + índice único).
      const semFuncao = reservaClienteError && /cupom_reservar_cliente|function|PGRST202/i.test(reservaClienteError.message + (reservaClienteError.code ?? ''))
      if (reservaClienteError && !semFuncao) {
        await admin.rpc('cupom_devolver_uso', { p_cupom_id: cupom.id, p_restaurante_id: restauranteId })
        throw reservaClienteError
      }
      if (!semFuncao && reservouCliente !== true) {
        await admin.rpc('cupom_devolver_uso', { p_cupom_id: cupom.id, p_restaurante_id: restauranteId })
        throw new Error('Este cupom já foi usado (ou está sendo usado agora) neste telefone.')
      }
      if (!semFuncao) cupomReservaCliente = { cupomId: cupom.id, telefone: tel }
    }

    cupomAplicado = { id: cupom.id, codigo: cupom.codigo, usos: cupom.usos }
  }

  if (input.recompensaId) {
    // Prêmio é do cadastro: na vitrine só com o código confirmado (token do telefone).
    if (input.origem !== 'pdv' && !(await telefoneClienteVerificado(admin, restauranteId, input.cliente.telefone, input.clienteToken ?? null))) {
      throw new Error('Confirme seu telefone pelo código do WhatsApp para usar o prêmio.')
    }
    const { data: recompensaRow, error: recompensaError } = await admin
      .from('fidelidade_recompensas')
      .select('id, cliente_telefone, campanha:campanhas_fidelidade ( premio_tipo, premio_valor, premio_item_id, dias_semana_resgate )')
      .eq('id', input.recompensaId)
      .eq('restaurante_id', restauranteId)
      .eq('status', 'disponivel')
      .maybeSingle()
    if (recompensaError) throw recompensaError
    const recompensa = recompensaRow as unknown as {
      id: string
      cliente_telefone: string
      campanha: {
        premio_tipo: CupomRegra['tipo']
        premio_valor: number | null
        premio_item_id: string | null
        dias_semana_resgate: number[]
      } | null
    } | null
    if (!recompensa || !recompensa.campanha) throw new Error('Prêmio não encontrado ou já usado.')

    // Recompensa pertence a um telefone específico (gravado já normalizado nas tabelas novas).
    if (recompensa.cliente_telefone !== normalizarTelefone(input.cliente.telefone)) {
      throw new Error('Este prêmio pertence a outro cliente.')
    }

    const diasResgate = recompensa.campanha.dias_semana_resgate ?? []
    if (!podeResgatarHoje(diasResgate, hojeSaoPaulo().diaSemana)) {
      throw new Error(`Este prêmio só pode ser resgatado ${diasSemanaTexto(diasResgate)}.`)
    }

    const premioValor =
      recompensa.campanha.premio_valor === null || recompensa.campanha.premio_valor === undefined
        ? null
        : Number(recompensa.campanha.premio_valor)
    await aplicarPremio(recompensa.campanha.premio_tipo, premioValor, recompensa.campanha.premio_item_id, 'Prêmio Fidelidade', 'O item deste prêmio não está mais disponível.')

    // CLAIM-FIRST: marca como resgatado ANTES de inserir o pedido. O UPDATE condicional
    // (`status='disponivel'`) é atômico no Postgres — dois pedidos simultâneos com o mesmo
    // prêmio disputam a linha e só um vê 1 row; o outro recebe 0 rows e falha aqui, antes
    // de nascer qualquer pedido. Se o insert do pedido falhar depois, o claim é revertido.
    const { data: claim, error: claimError } = await admin
      .from('fidelidade_recompensas')
      .update({ status: 'resgatado', resgatado_em: new Date().toISOString() })
      .eq('id', recompensa.id)
      .eq('status', 'disponivel')
      .select('id')
    if (claimError) throw claimError
    if (!claim || claim.length === 0) throw new Error('Este prêmio já foi usado.')
    recompensaResgatada = recompensa.id
  }

  // Prêmio e uso do cupom foram reservados antes do pedido existir (claim-first). Toda
  // recusa daqui até o insert precisa devolvê-los, senão o cliente perde o prêmio e o
  // cupom queima um uso do teto num pedido que não nasceu.
  const devolverReservas = async () => {
    if (cashbackUsado.usos.length) await devolverCashback(admin, restauranteId, cashbackUsado.usos)
    if (recompensaResgatada) {
      try {
        await admin
          .from('fidelidade_recompensas')
          .update({ status: 'disponivel', resgatado_em: null })
          .eq('id', recompensaResgatada)
      } catch (reverterError) {
        console.error(`[criarPedido] falha ao reverter claim da recompensa ${recompensaResgatada}:`, reverterError)
      }
    }
    if (cupomReservaCliente) {
      try {
        await admin.rpc('cupom_liberar_cliente', { p_cupom_id: cupomReservaCliente.cupomId, p_telefone: cupomReservaCliente.telefone })
      } catch (reverterError) {
        console.error('[criarPedido] falha ao liberar a reserva do cupom por cliente:', reverterError)
      }
    }
    if (cupomAplicado) {
      try {
        await admin.rpc('cupom_devolver_uso', { p_cupom_id: cupomAplicado.id, p_restaurante_id: restauranteId })
      } catch (reverterError) {
        console.error(`[criarPedido] falha ao devolver o uso do cupom ${cupomAplicado.codigo}:`, reverterError)
      }
    }
  }

  // ── Cashback (Etapa 7, 20/10): usado sozinho, só com telefone VERIFICADO (vitrine logada / IA). Abate do
  // subtotal depois de cupom/prêmio, nunca do frete. Reserva antes do insert (claim-first) e devolve se o pedido
  // não nascer. Best-effort: falha aqui só deixa o pedido sem cashback — nunca derruba o pedido.
  if (input.usarCashback === true && !opcoes.gravar && input.origem !== 'pdv') {
    try {
      const verificado = opcoes.telefoneConfirmado || await telefoneClienteVerificado(admin, restauranteId, input.cliente.telefone, input.clienteToken ?? null)
      if (verificado) {
        const { saldo } = await saldoCashbackCliente(admin, restauranteId, input.cliente.telefone)
        const querUsar = valorCashbackAplicavel(saldo, subtotal, desconto)
        if (querUsar > 0) {
          cashbackUsado = await consumirCashback(admin, restauranteId, input.cliente.telefone, querUsar)
          desconto = centavos(desconto + cashbackUsado.valor)
        }
      }
    } catch (e) {
      console.error('[criarPedido] cashback indisponível, pedido segue sem:', (e as Error).message)
    }
  }

  // Desconto trava no subtotal (nunca negativa o pedido); a taxa entra por cima já com
  // frete grátis por subtotal e/ou entrega_gratis de cupom/prêmio aplicados.
  const total = centavos(Math.max(0, subtotal - desconto) + taxaEntrega)

  // "Troco para" menor que a conta: o entregador chega sem o troco combinado e o
  // fechamento de caixa fica negativo. O checkout também avisa, mas quem decide é
  // aqui — o total só existe depois de frete, cupom e prêmio (lib/troco.ts).
  if (input.pagamento === 'dinheiro') {
    const erroTroco = erroDoTroco(total, input.trocoPara)
    if (erroTroco) {
      await devolverReservas()
      throw new Error(erroTroco)
    }
  }

  // Pix online: a rota da vitrine já conferiu que a loja oferece AGORA (flag + conta do Mercado Pago)
  // antes de chamar — este arquivo também roda no navegador e não fala com o MP.
  const pixOnline = input.pixOnline === true && input.pagamento === 'pix' && input.origem !== 'pdv'
  const cartaoOnline = input.cartaoOnline === true && input.pagamento === 'cartao' && input.origem !== 'pdv'
  const pagoOnline = pixOnline || cartaoOnline

  if (opcoes.gravar) {
    return opcoes.gravar({ subtotal, total, clienteNome: input.cliente.nome }, linhas)
  }

  // Telefone verificado? (server-authoritative). Pedidos feitos com o WhatsApp da
  // loja offline entram pelo fallback do checkout com o cliente não verificado.
  // Balcão e mesa não pedem telefone: não há o que confirmar, e marcar "não verificado"
  // acendia o alerta vermelho do Kanban em toda venda do PDV.
  const telefoneVerificado =
    opcoes.telefoneConfirmado || (input.origem === 'pdv' && !soDigitos(input.cliente.telefone))
      ? true
      : await telefoneClienteVerificado(admin, restauranteId, input.cliente.telefone, input.origem === 'pdv' ? undefined : input.clienteToken ?? null)

  const { data: pedido, error: pedidoError } = await admin
    .from('pedidos')
    .insert({
      restaurante_id: restauranteId,
      tipo: input.tipo,
      // Pix online nasce esperando o pagamento (0147/0148): só vira "recebido" quando a API confirmar.
      // Encomenda (pedido do dono 23/11): aceita automaticamente — nasce "em preparo" (o carimbo da 0078 só roda no update).
      status: pagoOnline ? 'aguardando_pagamento' : encomenda ? 'preparando' : 'recebido',
      ...(encomenda && !pagoOnline ? { preparando_em: new Date().toISOString() } : {}),
      pagamento_online: pagoOnline,
      origem_canal: input.origem === 'pdv' ? null : (input.origemCanal ?? null),
      origem_detalhe: input.origem === 'pdv' ? null : (input.origemDetalhe ?? null),
      cliente_nome: input.cliente.nome,
      cliente_telefone: input.cliente.telefone,
      telefone_verificado: telefoneVerificado,
      endereco_rua: input.endereco.rua,
      endereco_numero: input.endereco.numero,
      endereco_complemento: input.endereco.complemento,
      endereco_bairro: input.endereco.bairro,
      endereco_cep: input.endereco.cep,
      endereco_cidade: input.endereco.cidade ?? '',
      endereco_referencia: input.endereco.referencia ?? '',
      forma_pagamento: input.pagamento,
      troco_para: input.pagamento === 'dinheiro' ? input.trocoPara : null,
      ...(input.pagamento === 'cartao' && !cartaoOnline && (input.cartaoTipo === 'credito' || input.cartaoTipo === 'debito') ? { cartao_tipo: input.cartaoTipo } : {}),
      ...(input.pagamento === 'vale' ? { vale_bandeira: input.valeBandeira ? input.valeBandeira.slice(0, 40) : null } : {}),
      // Pix manual (lojas sem Pix online) segue como sempre; Pix online só é pago pela API.
      pago: input.pagamento === 'pix' && !pixOnline,
      subtotal,
      desconto,
      taxa_entrega: taxaEntrega,
      total,
      observacao: '',
      origem: input.origem ?? 'cardapio',
      // Canal é a fronteira que a RLS usa (0058/0061): ele decide quem enxerga o
      // pedido. Derivado aqui, no servidor, nunca aceito do navegador — a rota pública
      // recusa o campo antes de chegar aqui (lib/queries/pedido-publico.ts).
      canal,
      mesa: input.origem === 'pdv' ? (input.mesa ?? null) : null,
      comanda_id: input.comandaId ?? null,
      criado_por: input.criadoPor ?? null,
      criado_por_nome: input.criadoPorNome ?? null,
      chave_idempotencia: input.chaveIdempotencia ?? null,
      lancado_via: input.lancadoVia ?? null,
      cupom_codigo: cupomAplicado?.codigo ?? null,
      recompensa_id: recompensaResgatada,
      // Só entra no insert quando houve uso (a coluna é da 0211; pedidos sem cashback não dependem dela).
      ...(cashbackUsado.valor > 0 ? { cashback_usado: cashbackUsado.valor } : {}),
      ...(agendadoPara ? { agendado_para: agendadoPara } : {}),
      // Encomenda entra no Kanban/cozinha/impressão na hora (pedido do dono 23/11); agendado_para é a retirada/entrega.
      ...(encomenda && agendadoPara ? { encomenda: true, liberar_em: new Date().toISOString() } : {}),
    })
    .select('id, numero')
    .single()
  if (pedidoError) {
    await devolverReservas()
    throw pedidoError
  }

  if (recompensaResgatada) {
    // Vínculo informativo do resgate com o pedido. O pedido já existe e o claim já
    // garantiu o uso único — falha aqui não pode derrubar o pedido do cliente, só loga.
    const { error: vinculoError } = await admin
      .from('fidelidade_recompensas')
      .update({ pedido_resgate_id: pedido.id })
      .eq('id', recompensaResgatada)
    if (vinculoError) console.error(`[criarPedido] falha ao vincular recompensa ${recompensaResgatada} ao pedido ${pedido.id}:`, vinculoError)
  }
  if (cashbackUsado.usos.length) await vincularCashbackAoPedido(admin, restauranteId, cashbackUsado.usos, pedido.id)

  const { error: itensInsertError } = await admin.from('pedido_itens').insert(
    linhas.map((l) => ({ ...l, pedido_id: pedido.id }))
  )
  if (itensInsertError) {
    // Achado #1/#2 (26/10): pedido e itens são dois INSERTs. Sem os itens, o pedido não pode ficar: apaga (itens e
    // uso de cupom saem junto, ON DELETE CASCADE) e devolve prêmio/cupom/cashback. Assim o reenvio com a mesma chave
    // cria o pedido de novo, em vez de receber um pedido vazio como sucesso. A impressão já ignora pedido sem item.
    const { error: apagarError } = await admin.from('pedidos').delete().eq('id', pedido.id)
    if (apagarError) console.error(`[criarPedido] itens falharam e não consegui apagar o pedido ${pedido.id}:`, apagarError)
    await devolverReservas()
    // Estoque (0252): o gatilho recusou (outro pedido levou a última unidade) — a frase já é a do cliente.
    const msgEstoque = mensagemErroEstoque(itensInsertError.message)
    if (msgEstoque) throw new Error(msgEstoque)
    throw itensInsertError
  }

  if (cupomAplicado) {
    // O contador já subiu na reserva, antes do pedido. Aqui fica só o registro de QUEM
    // usou, que alimenta o "uso único por cliente" e o histórico. O índice único de
    // (cupom_id, cliente_telefone) da 0076 é quem garante a trava; um choque nele
    // significa que o mesmo cliente já tinha usado, e o pedido segue de pé — o desconto
    // já foi concedido e derrubá-lo agora puniria o cliente por um problema nosso.
    const { error: usoError } = await admin.from('cupom_usos').insert({
      cupom_id: cupomAplicado.id,
      restaurante_id: restauranteId,
      cliente_telefone: normalizarTelefone(input.cliente.telefone),
      pedido_id: pedido.id,
    })
    if (usoError) console.error(`[criarPedido] falha ao registrar uso do cupom ${cupomAplicado.codigo} no pedido ${pedido.id}:`, usoError)
  }

  // Entrega: geocodifica UMA vez no servidor e grava no pedido (mapa, rota e QR nunca geocodificam de novo — 10/10).
  // Sem esperar: o checkout não fica mais lento; falha/limite só deixa o pedido sem pino.
  if (input.tipo === 'entrega') void gravarCoordenadasDoPedido(admin, restauranteId, pedido.id)

  return { id: pedido.id, numero: pedido.numero }
}

export interface PedidoClienteItem {
  nome: string
  quantidade: number
  tamanhoNome: string
  saborNome: string
  precoUnitario: number
  descricao: string
  complementos: string[]
  observacao: string
  /** Foto do item (miniatura, se houver) para o resumo do pedido da vitrine (item 57). */
  imagemUrl?: string | null
}

export interface PedidoCliente {
  id: string
  numero: number
  status: StatusPedido
  tipo: TipoPedido
  subtotal: number
  desconto: number
  total: number
  taxaEntrega: number
  formaPagamento: FormaPagamento
  observacao: string
  criadoEm: string
  /** Pedido agendado (0121). */
  agendadoPara?: string | null
  itens: PedidoClienteItem[]
  /**
   * Entrega de loja sem entregador (0079): o pedido fecha na saída, sem ninguém
   * confirmar. A vitrine mostra "Saiu para entrega" como etapa final em vez de
   * um "Entregue!" que não aconteceu de verdade.
   */
  saidaSemConfirmacao?: boolean
}

/** Histórico + acompanhamento dos pedidos de um cliente da vitrine (identificado pelo telefone da sessão). */
export async function listarPedidosDoCliente(admin: SupabaseClient, restauranteId: string, telefone: string): Promise<PedidoCliente[]> {
  const { data: loja } = await admin.from('restaurantes').select('usa_logistica, entrega_sem_entregador').eq('id', restauranteId).maybeSingle()
  // Loja sem motoboy (sem Logística, ou "entrega sem entregador") fecha o pedido na saída.
  const semEntregador = Boolean(loja) && (loja?.usa_logistica === false || Boolean(loja?.entrega_sem_entregador))
  const { data, error } = await admin
    .from('pedidos')
    .select('id, numero, status, tipo, subtotal, desconto, total, taxa_entrega, forma_pagamento, observacao, criado_em, agendado_para, pedido_itens ( nome, quantidade, tamanho_nome, sabor_nome, preco_unitario, observacao, complementos, item:itens_cardapio ( descricao, imagem_url, imagem_thumb_url ) )')
    .eq('restaurante_id', restauranteId)
    .eq('cliente_telefone', telefone)
    // Pix online ainda não pago (0148): aparece na lista do cliente depois que a API confirmar.
    .neq('status', 'aguardando_pagamento')
    .order('criado_em', { ascending: false })
    .limit(50)
  if (error) throw error
  return ((data ?? []) as unknown as {
    id: string
    numero: number
    status: StatusPedido
    tipo: TipoPedido
    subtotal: number
    desconto: number | null
    total: number
    taxa_entrega: number
    forma_pagamento: FormaPagamento
    observacao: string | null
    criado_em: string
    agendado_para?: string | null
    pedido_itens: {
      nome: string
      quantidade: number
      tamanho_nome: string | null
      sabor_nome: string | null
      preco_unitario: number
      observacao: string | null
      complementos: PedidoComplementoSnapshot[] | null
      item: { descricao: string; imagem_url: string | null; imagem_thumb_url: string | null } | null
    }[]
  }[]).map((p) => ({
    id: p.id,
    numero: p.numero,
    status: p.status,
    tipo: p.tipo,
    subtotal: Number(p.subtotal),
    desconto: p.desconto === null ? 0 : Number(p.desconto),
    total: Number(p.total),
    taxaEntrega: Number(p.taxa_entrega),
    formaPagamento: p.forma_pagamento,
    observacao: p.observacao ?? '',
    criadoEm: p.criado_em,
    agendadoPara: p.agendado_para ?? null,
    saidaSemConfirmacao: semEntregador && p.tipo === 'entrega',
    itens: (p.pedido_itens ?? []).map((i) => ({
      nome: i.nome,
      quantidade: i.quantidade,
      tamanhoNome: i.tamanho_nome ?? '',
      saborNome: i.sabor_nome ?? '',
      precoUnitario: Number(i.preco_unitario),
      descricao: i.item?.descricao ?? '',
      complementos: (i.complementos ?? []).map((c) => c.nome),
      observacao: i.observacao ?? '',
      imagemUrl: i.item?.imagem_thumb_url ?? i.item?.imagem_url ?? null,
    })),
  }))
}

/** Status do pedido para a tela de acompanhamento da vitrine (sem expor dados de outros). */
/**
 * Status para o acompanhamento da vitrine. Só acha o pedido pela loja do endereço: antes
 * o slug era ignorado e /loja/qualquer/pedido/<id> respondia pedido de outra loja (B16).
 */
export async function buscarStatusPedido(admin: SupabaseClient, pedidoId: string, slug: string): Promise<{ numero: number; status: StatusPedido } | null> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(pedidoId)) return null
  const { data, error } = await admin.from('pedidos').select('numero, status, restaurantes!inner ( slug )').eq('id', pedidoId).eq('restaurantes.slug', slug).maybeSingle()
  if (error) throw error
  return data ? { numero: data.numero, status: data.status as StatusPedido } : null
}

/** Pedido completo + dados da loja, para montar e enviar a mensagem de WhatsApp. */
export async function buscarPedidoParaNotificacao(
  admin: SupabaseClient,
  pedidoId: string
): Promise<{ pedido: Pedido; restauranteId: string; restauranteNome: string; evolutionInstance: string | null } | null> {
  const { data, error } = await admin
    .from('pedidos')
    .select(`${PEDIDO_SELECT}, restaurante_id, restaurantes ( nome, evolution_instance )`)
    .eq('id', pedidoId)
    .maybeSingle()
  if (error) throw error
  if (!data) return null

  const { restaurantes, ...row } = data as unknown as PedidoRow & {
    restaurante_id: string
    restaurantes: { nome: string; evolution_instance: string | null } | null
  }
  return {
    pedido: mapPedido(row as PedidoRow),
    restauranteId: row.restaurante_id,
    restauranteNome: restaurantes?.nome ?? '',
    evolutionInstance: restaurantes?.evolution_instance ?? null,
  }
}
