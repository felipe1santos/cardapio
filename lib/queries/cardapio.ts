import type { SupabaseClient } from '@supabase/supabase-js'
import { lerFormas, type ConfigFormas } from '@/lib/formas-pagamento'
import { agendaDaLinha, promocaoVigente, type AgendaPromocao } from '@/lib/promocao-agenda'
import type { ClienteLeitura } from '@/lib/supabase/vitrine'
import { grupoEstaAtivoAgora, horarioFechamentoAtual, itemDisponivelHoje, lojaEstaAberta, proximaAbertura, textoProximaAbertura } from '@/lib/timezone'
import { limparTagPersonalizada } from '@/lib/etiquetas-vitrine'
import { hexValido, type EstiloAviso } from '@/lib/aviso-vitrine'
import { configAgendamento, podeAgendar, somenteAgendado, textoAbrimos, type ConfigAgendamento } from '@/lib/agendamento'
import { otimizarImagem, otimizarParImagem, CACHE_CONTROL_SEGUNDOS, type PerfilImagem } from '@/lib/imagem'
import { nomeTemSeparador, type RegraPrecoPizza } from '@/lib/pizza-preco'
import { focoValido, type Foco } from '@/lib/foco-imagem'
import { normalizarForaDaLista, type FreteForaDaLista } from '@/lib/frete'
import { itemDisponivelNoCanal } from '@/lib/canais-item'
import { cardapioOrdenado, ordenar } from '@/lib/ordem-cardapio'
import { videoDoBanner, videoDoItem, type VideoBanner, type VideoItem } from '@/lib/video-vitrine'
import { colunasEncomenda, encomendaDoItem, type EncomendaItem } from '@/lib/encomenda'
import { colunasEstoque, estoqueDoItem, situacaoEstoque, type EstoqueCadastro, type EstoqueItem } from '@/lib/estoque'
import { cabecalhoVitrine, type CabecalhoVitrine } from '@/lib/vitrine-cabecalho'
import { ErroCadastroCardapio, chaveNomeCatalogo, ehViolacaoDeUnicidade, nomeRepetidoNoCatalogo } from '@/lib/nomes-catalogo'

export type StatusItem = 'disponivel' | 'pausado' | 'esgotado'
export type TipoItem = 'simples' | 'pizza' | 'marmita'

/** Etiquetas de destaque que a loja pode marcar num item (exibidas na vitrine). */
export type TagItem = 'mais_pedido' | 'edicao_limitada' | 'novo' | 'promocao' | 'favorito'

/** Etiquetas do produto (0117), como o formulário do Gestor grava. */
export interface EtiquetasProdutoInput {
  novidade: boolean
  /** Quantos dias a "Novidade" fica (padrão 30). Só vale ao marcar. */
  novidadeDias?: number
  /** Data que já estava gravada: remarcar não renova o prazo. */
  novidadeAteAtual?: string | null
  edicaoLimitada: boolean
  itemPromocional: boolean
  entregaGratis: boolean
  servePessoas: number | null
  /** 0122: tag de topo "Combo especial". */
  comboEspecial?: boolean
  /** 0122: tag utilitária de texto livre (até 24) e a cor. */
  tagPersonalizada?: string | null
  tagPersonalizadaCor?: 'preta' | 'azul'
}

export function colunasEtiquetas(e: EtiquetasProdutoInput | undefined): Record<string, unknown> {
  if (!e) return {}
  const dias = Math.max(1, Math.min(365, Math.round(e.novidadeDias ?? 30)))
  const ateAtual = e.novidadeAteAtual && Date.parse(e.novidadeAteAtual) > Date.now() ? e.novidadeAteAtual : null
  const serve = e.servePessoas !== null && Number.isFinite(e.servePessoas) ? Math.max(1, Math.min(50, Math.round(e.servePessoas))) : null
  return {
    novidade_ate: e.novidade ? (ateAtual ?? new Date(Date.now() + dias * 86_400_000).toISOString()) : null,
    edicao_limitada: e.edicaoLimitada,
    item_promocional: e.itemPromocional,
    entrega_gratis: e.entregaGratis,
    serve_pessoas: serve,
    ...(e.comboEspecial !== undefined ? { combo_especial: e.comboEspecial } : {}),
    ...(e.tagPersonalizada !== undefined
      ? { tag_personalizada: limparTagPersonalizada(e.tagPersonalizada), tag_personalizada_cor: e.tagPersonalizadaCor === 'azul' ? 'azul' : 'preta' }
      : {}),
    // As etiquetas novas substituem a antiga: quem salva pelo formulário novo zera a `tag`.
    tag: null,
  }
}

export const TAGS_ITEM: { id: TagItem; label: string }[] = [
  { id: 'mais_pedido', label: 'Mais Pedidos' },
  { id: 'edicao_limitada', label: 'Edição limitada' },
  { id: 'novo', label: 'Novo' },
  { id: 'favorito', label: 'Mais Pedidos' },
  { id: 'promocao', label: 'Promoção' },
]

export interface GrupoCardapio {
  id: string
  nome: string
  posicao: number
  /** Desempate da ordem (lib/ordem-cardapio). */
  criadoEm?: string
  /** Ativação automática por horário (ex.: marmitaria de dia, pizza à noite). Ambos null = sempre ativa. */
  horarioAtivoInicio: string | null
  horarioAtivoFim: string | null
  /** Foto do cartão no modo de exibição "gaveta". NULL = categoria sem foto. */
  imagemUrl: string | null
  /** Ponto de foco da foto acima. Centro por padrão. */
  imagemFoco: Foco
  /**
   * Foto do topo da ficha quando a categoria abre direto (modo gaveta,
   * categoria de um item só). NULL = usa a `imagemUrl` do cartão. São duas
   * porque os recortes são opostos: o cartão é 5:2, a ficha é quase um
   * retrato.
   */
  imagemFichaUrl: string | null
  /** Ponto de foco da foto da ficha. Centro por padrão. */
  imagemFichaFoco: Foco
}

export interface ComplementoItem {
  id: string
  nome: string
  preco: number
  presetOrigemId: string | null
  imagemUrl: string | null
  /** Pausado = continua cadastrado no admin, mas não aparece na vitrine. */
  pausado: boolean
}

export interface GrupoItemComplementos {
  id: string
  nome: string
  obrigatorio: boolean
  minEscolhas: number
  maxEscolhas: number
  posicao: number
  permiteQuantidade: boolean
  complementos: ComplementoItem[]
}

export interface TamanhoItem {
  id: string
  nome: string
  preco: number
  posicao: number
}

export interface PrecoSaborTamanho {
  tamanhoPadraoId: string
  preco: number
}

export interface PizzaSabor {
  id: string
  nome: string
  descricao: string
  imagemUrl: string | null
  status: StatusItem
  posicao: number
  precos: PrecoSaborTamanho[]
}

export interface ItemCardapio {
  id: string
  grupoId: string | null
  nome: string
  /**
   * Nome como gravado, com a marcação de negrito/cor, quando a vitrine limpou
   * `nome` para exibição (lib/nome-item.ts). Só existe no navegador da vitrine.
   */
  nomeFormatado?: string
  descricao: string
  preco: number
  imagemUrl: string | null
  /** Miniatura ~400px pras listagens. Null = usar imagemUrl. */
  imagemThumbUrl: string | null
  status: StatusItem
  diasDisponiveis: number[]
  /**
   * Preço promocional que vale AGORA (agenda da 0130 aplicada em `promocaoVigente`). Todos
   * os canais leem este. O cadastro (admin) lê `promocaoPrecoCadastrado`.
   */
  promocaoPreco: number | null
  /** Preço promocional gravado, valendo ou não neste momento (0130). */
  promocaoPrecoCadastrado?: number | null
  /** Agenda da promoção (0130). Tudo vazio = vale sempre. */
  promocaoInicio?: string | null
  promocaoFim?: string | null
  promocaoDias?: number[] | null
  promocaoHoraInicio?: string | null
  promocaoHoraFim?: string | null
  /** Fotos extras do produto (0130), até 4. */
  imagensExtras?: { url: string; thumb: string | null }[]
  /** Vídeo em loop (0213): card da home e/ou carrossel da ficha. */
  video?: VideoItem | null
  /** Por encomenda (0250): pedido separado, data a partir de agora + prazo. Null = item de pronta entrega.
   *  Inclui o item zerado com "aceitar por encomenda" (0252) — o cadastro lê `encomendaFixa`. */
  encomenda?: EncomendaItem | null
  /** Chave "Item por encomenda" do cadastro (0250), sem o efeito do estoque. */
  encomendaFixa?: boolean
  /** Estoque (0252). Null = sem controle (como sempre foi). */
  estoque?: EstoqueItem | null
  maisVendido: boolean
  /** Etiqueta de destaque exibida na vitrine (ex.: 'mais_pedido'). Null = sem tag. */
  tag: TagItem | null
  /** Etiquetas do produto (0117) — ver lib/etiquetas-vitrine.ts. */
  novidadeAte?: string | null
  edicaoLimitada?: boolean
  itemPromocional?: boolean
  entregaGratis?: boolean
  servePessoas?: number | null
  /** Tags 0122 — ver lib/etiquetas-vitrine.ts. */
  comboEspecial?: boolean
  tagPersonalizada?: string | null
  tagPersonalizadaCor?: 'preta' | 'azul'
  tipoItem: TipoItem
  /**
   * Canais em que o item aparece. O catálogo é um só: estas duas colunas moram no próprio
   * item (0069) e nascem `true`, então nada muda para quem já estava cadastrado.
   */
  disponivelDelivery: boolean
  disponivelSalao: boolean
  grupos: GrupoItemComplementos[]
  complementos: ComplementoItem[]
  tamanhos: TamanhoItem[]
  sabores: PizzaSabor[]
  /**
   * Pizza: tamanhos da loja que ESTE item não vende (0097). Vazio/ausente = regra
   * antiga. Quem decide o que aparece é `tamanhosVendidosDaPizza` (lib/pizza-tamanhos).
   */
  pizzaTamanhosOcultos?: string[]
  /**
   * Ordem dentro da categoria, definida no Gestor (0101). Todos os canais ordenam por
   * `lib/ordem-cardapio` (vitrine, QR, PDV e garçom).
   */
  posicao?: number
  criadoEm?: string
}

export interface PresetComplementos {
  id: string
  nome: string
  obrigatorio: boolean
  minEscolhas: number
  maxEscolhas: number
  permiteQuantidade: boolean
  itens: { id: string; nome: string; preco: number; imagemUrl: string | null; pausado: boolean }[]
}

interface ItemRow {
  id: string
  grupo_id: string | null
  nome: string
  descricao: string
  preco: number
  imagem_url: string | null
  imagem_thumb_url: string | null
  status: StatusItem
  dias_disponiveis: number[]
  promocao_preco: number | null
  promocao_inicio?: string | null
  promocao_fim?: string | null
  promocao_dias?: number[] | null
  promocao_hora_inicio?: string | null
  promocao_hora_fim?: string | null
  imagens_extras?: { url: string; thumb: string | null }[] | null
  video?: unknown
  encomenda?: boolean | null
  encomenda_prazo_horas?: number | null
  encomenda_pagamento_antecipado?: boolean | null
  estoque_controlado?: boolean | null
  estoque_qtd?: number | null
  estoque_ao_zerar?: string | null
  mais_vendido: boolean
  tag: TagItem | null
  novidade_ate?: string | null
  edicao_limitada?: boolean | null
  item_promocional?: boolean | null
  entrega_gratis?: boolean | null
  serve_pessoas?: number | null
  combo_especial?: boolean | null
  tag_personalizada?: string | null
  tag_personalizada_cor?: string | null
  tipo_item: TipoItem
  disponivel_delivery: boolean | null
  disponivel_salao: boolean | null
  pizza_tamanhos_ocultos?: string[] | null
  posicao?: number | null
  criado_em?: string | null
  item_complementos: { id: string; nome: string; preco: number; grupo_id: string | null; preset_origem_id: string | null; imagem_url: string | null; pausado: boolean; posicao?: number | null }[]
  grupos_item_complementos: { id: string; nome: string; obrigatorio: boolean; min_escolhas: number; max_escolhas: number; posicao: number; permite_quantidade: boolean }[]
  tamanhos_item: { id: string; nome: string; preco: number; posicao: number }[]
  pizza_sabores: {
    id: string
    nome: string
    descricao: string
    imagem_url: string | null
    status: StatusItem
    posicao: number
    pizza_sabor_precos: { tamanho_padrao_id: string; preco: number }[]
  }[]
}

function mapItem(row: ItemRow): ItemCardapio {
  // O PostgREST devolve o recurso embutido sem ordem garantida: sem isto os
  // adicionais apareciam embaralhados na vitrine e no PDV ("Sem tomate" antes
  // de "Sem alface", a carne extra no fim). A posição é a que o admin grava.
  const complementosOrdenados = [...(row.item_complementos ?? [])].sort((a, b) => (a.posicao ?? 0) - (b.posicao ?? 0))
  const grupos: GrupoItemComplementos[] = (row.grupos_item_complementos ?? [])
    .sort((a, b) => a.posicao - b.posicao)
    .map((g) => ({
      id: g.id,
      nome: g.nome,
      obrigatorio: g.obrigatorio,
      minEscolhas: g.min_escolhas,
      maxEscolhas: g.max_escolhas,
      posicao: g.posicao,
      permiteQuantidade: g.permite_quantidade ?? false,
      complementos: complementosOrdenados
        .filter((c) => c.grupo_id === g.id)
        .map((c) => ({ id: c.id, nome: c.nome, preco: Number(c.preco), presetOrigemId: c.preset_origem_id, imagemUrl: c.imagem_url ?? null, pausado: c.pausado ?? false })),
    }))

  return {
    id: row.id,
    grupoId: row.grupo_id,
    nome: row.nome,
    descricao: row.descricao,
    preco: Number(row.preco),
    imagemUrl: row.imagem_url,
    imagemThumbUrl: row.imagem_thumb_url ?? null,
    status: row.status,
    diasDisponiveis: row.dias_disponiveis ?? [],
    promocaoPreco: row.promocao_preco === null || !promocaoVigente(agendaDaLinha(row)) ? null : Number(row.promocao_preco),
    promocaoPrecoCadastrado: row.promocao_preco === null ? null : Number(row.promocao_preco),
    ...agendaDaLinha(row),
    imagensExtras: Array.isArray(row.imagens_extras) ? row.imagens_extras.filter((f) => f && typeof f.url === 'string') : [],
    video: videoDoItem(row.video),
    encomenda: encomendaDoItem(row as unknown as Record<string, unknown>),
    encomendaFixa: row.encomenda === true,
    estoque: estoqueDoItem(row as unknown as Record<string, unknown>),
    maisVendido: row.mais_vendido,
    tag: row.tag ?? null,
    novidadeAte: row.novidade_ate ?? null,
    edicaoLimitada: row.edicao_limitada === true,
    itemPromocional: row.item_promocional === true,
    entregaGratis: row.entrega_gratis === true,
    servePessoas: row.serve_pessoas ?? null,
    comboEspecial: row.combo_especial === true,
    tagPersonalizada: row.tag_personalizada ?? null,
    tagPersonalizadaCor: row.tag_personalizada_cor === 'azul' ? 'azul' : 'preta',
    tipoItem: row.tipo_item ?? 'simples',
    // `?? true`: linha lida antes da 0069 (ou por um select que não trouxe a coluna)
    // continua valendo nos dois canais, como sempre valeu.
    disponivelDelivery: row.disponivel_delivery ?? true,
    disponivelSalao: row.disponivel_salao ?? true,
    pizzaTamanhosOcultos: row.pizza_tamanhos_ocultos ?? [],
    posicao: row.posicao ?? undefined,
    criadoEm: row.criado_em ?? undefined,
    grupos,
    complementos: complementosOrdenados
      .filter((c) => !c.grupo_id)
      .map((c) => ({ id: c.id, nome: c.nome, preco: Number(c.preco), presetOrigemId: c.preset_origem_id, imagemUrl: c.imagem_url ?? null, pausado: c.pausado ?? false })),
    tamanhos: (row.tamanhos_item ?? [])
      .sort((a, b) => a.posicao - b.posicao)
      .map((t) => ({ id: t.id, nome: t.nome, preco: Number(t.preco), posicao: t.posicao })),
    sabores: (row.pizza_sabores ?? [])
      .sort((a, b) => a.posicao - b.posicao)
      .map((s) => ({
        id: s.id,
        nome: s.nome,
        descricao: s.descricao,
        imagemUrl: s.imagem_url,
        status: s.status,
        posicao: s.posicao,
        precos: (s.pizza_sabor_precos ?? []).map((p) => ({ tamanhoPadraoId: p.tamanho_padrao_id, preco: Number(p.preco) })),
      })),
  }
}

/**
 * Desempenho (10/10): na abertura do painel, layout, página e topo pedem o id da loja ao mesmo tempo — eram 3 a 6
 * idas ao Auth + usuarios. No NAVEGADOR, chamadas dentro de 5 s compartilham a mesma consulta
 * (sem login não fica guardado). No servidor nada é guardado (estado de módulo seria compartilhado entre usuários).
 */
const RID_JANELA_MS = 5000
let ridEmVoo: { em: number; p: Promise<string | null> } | null = null
export function _zerarCacheRestauranteId() { ridEmVoo = null }

/** Resolves the tenant id for the currently authenticated admin user. */
export async function buscarRestauranteIdDoUsuario(supabase: SupabaseClient): Promise<string | null> {
  if (typeof window === 'undefined') return consultarRestauranteId(supabase)
  if (ridEmVoo && Date.now() - ridEmVoo.em < RID_JANELA_MS) return ridEmVoo.p
  const atual = { em: Date.now(), p: consultarRestauranteId(supabase) }
  ridEmVoo = atual
  void atual.p.then((id) => { if (!id && ridEmVoo === atual) ridEmVoo = null }, () => { if (ridEmVoo === atual) ridEmVoo = null })
  return atual.p
}

async function consultarRestauranteId(supabase: SupabaseClient): Promise<string | null> {
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) return null

  const { data, error } = await supabase
    .from('usuarios')
    .select('restaurante_id')
    .eq('id', auth.user.id)
    .single()

  if (error || !data) return null
  return data.restaurante_id as string
}

const GRUPO_SELECT = 'id, nome, posicao, criado_em, horario_ativo_inicio, horario_ativo_fim, imagem_url, imagem_foco_x, imagem_foco_y, imagem_ficha_url, imagem_ficha_foco_x, imagem_ficha_foco_y'

interface GrupoRow {
  id: string
  nome: string
  posicao: number
  criado_em?: string | null
  horario_ativo_inicio: string | null
  horario_ativo_fim: string | null
  imagem_url: string | null
  imagem_foco_x: number | string | null
  imagem_foco_y: number | string | null
  imagem_ficha_url: string | null
  imagem_ficha_foco_x: number | string | null
  imagem_ficha_foco_y: number | string | null
}

/** Postgres `time` volta como "HH:MM:SS" — trunca pra "HH:MM" (formato usado em todo o front). */
function mapGrupo(row: GrupoRow): GrupoCardapio {
  return {
    id: row.id,
    nome: row.nome,
    posicao: row.posicao,
    criadoEm: row.criado_em ?? undefined,
    horarioAtivoInicio: row.horario_ativo_inicio?.slice(0, 5) ?? null,
    horarioAtivoFim: row.horario_ativo_fim?.slice(0, 5) ?? null,
    imagemUrl: row.imagem_url ?? null,
    imagemFoco: focoValido(row.imagem_foco_x, row.imagem_foco_y),
    imagemFichaUrl: row.imagem_ficha_url ?? null,
    imagemFichaFoco: focoValido(row.imagem_ficha_foco_x, row.imagem_ficha_foco_y),
  }
}

export async function listarGrupos(supabase: ClienteLeitura, restauranteId: string): Promise<GrupoCardapio[]> {
  const { data, error } = await supabase
    .from('grupos_cardapio')
    .select(GRUPO_SELECT)
    .eq('restaurante_id', restauranteId)
    .order('posicao', { ascending: true })

  if (error) throw error
  // Ordem do Gestor com o desempate de sempre (posição, criação, id).
  return ordenar((data ?? []).map(mapGrupo))
}

/**
 * `imagem` é opcional na assinatura, não no produto: o painel exige a foto de
 * capa ao criar a categoria (é o que o modo gaveta mostra). Fica opcional aqui
 * porque a coluna é nullable — as categorias criadas antes dessa regra existem
 * sem foto e continuam válidas — e porque scripts de importação criam categoria
 * sem passar por esse formulário.
 */
export async function criarGrupo(
  supabase: SupabaseClient,
  restauranteId: string,
  nome: string,
  posicao: number,
  imagem?: { url: string | null; foco: Foco },
  imagemFicha?: { url: string | null; foco: Foco },
) {
  const { data, error } = await supabase
    .from('grupos_cardapio')
    .insert({
      restaurante_id: restauranteId,
      nome,
      posicao,
      ...(imagem
        ? { imagem_url: imagem.url, imagem_foco_x: imagem.foco.x, imagem_foco_y: imagem.foco.y }
        : {}),
      ...(imagemFicha
        ? { imagem_ficha_url: imagemFicha.url, imagem_ficha_foco_x: imagemFicha.foco.x, imagem_ficha_foco_y: imagemFicha.foco.y }
        : {}),
    })
    .select(GRUPO_SELECT)
    .single()

  if (error) throw error
  return mapGrupo(data)
}

/**
 * `imagem` e `imagemFicha` são opcionais de propósito: quando não vêm, as
 * colunas correspondentes NÃO entram no payload, então editar o nome ou o
 * horário de uma categoria não apaga as fotos que ela já tem. Passar
 * `{ url: null, foco }` é o jeito de limpar uma delas.
 */
export async function atualizarGrupo(
  supabase: SupabaseClient,
  grupoId: string,
  nome: string,
  horario?: { horarioAtivoInicio: string | null; horarioAtivoFim: string | null },
  imagem?: { url: string | null; foco: Foco },
  imagemFicha?: { url: string | null; foco: Foco },
) {
  const { data, error } = await supabase
    .from('grupos_cardapio')
    .update({
      nome,
      ...(horario
        ? { horario_ativo_inicio: horario.horarioAtivoInicio, horario_ativo_fim: horario.horarioAtivoFim }
        : {}),
      ...(imagem
        ? { imagem_url: imagem.url, imagem_foco_x: imagem.foco.x, imagem_foco_y: imagem.foco.y }
        : {}),
      ...(imagemFicha
        ? { imagem_ficha_url: imagemFicha.url, imagem_ficha_foco_x: imagemFicha.foco.x, imagem_ficha_foco_y: imagemFicha.foco.y }
        : {}),
    })
    .eq('id', grupoId)
    .select(GRUPO_SELECT)
    .single()

  if (error) throw error
  return mapGrupo(data)
}

/**
 * Ordem de categorias ou dos itens de UMA categoria (0101). Vai pela rota do servidor,
 * que grava tudo numa transação: antes eram N updates soltos disparados do navegador, e
 * uma falha no meio deixava a ordem pela metade.
 *
 * Devolve o código do erro (`ordem_desatualizada` quando outra aba mudou a lista).
 */
export async function salvarOrdemCardapio(
  corpo: { tipo: 'categorias'; ids: string[] } | { tipo: 'itens'; grupoId: string; ids: string[] },
): Promise<{ ok: true } | { ok: false; codigo: string | null; erro: string }> {
  try {
    const r = await fetch('/api/admin/cardapio/ordem', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(corpo),
    })
    if (r.ok) return { ok: true }
    const j = (await r.json().catch(() => ({}))) as { error?: string; codigo?: string }
    return { ok: false, codigo: j.codigo ?? null, erro: j.error ?? 'Não foi possível salvar a ordem.' }
  } catch {
    return { ok: false, codigo: null, erro: 'Sem conexão: a ordem não foi salva.' }
  }
}

/** Deleting a category does not delete its items — `grupo_id` is set to null (FK ON DELETE SET NULL). */
export async function removerGrupo(supabase: SupabaseClient, grupoId: string) {
  const { error } = await supabase.from('grupos_cardapio').delete().eq('id', grupoId)
  if (error) throw error
}

const ITEM_SELECT = `
  id, grupo_id, nome, descricao, preco, imagem_url, imagem_thumb_url, status, dias_disponiveis, promocao_preco, mais_vendido, tag, tipo_item,
  promocao_inicio, promocao_fim, promocao_dias, promocao_hora_inicio, promocao_hora_fim, imagens_extras, video,
  encomenda, encomenda_prazo_horas, encomenda_pagamento_antecipado, estoque_controlado, estoque_qtd, estoque_ao_zerar,
  novidade_ate, edicao_limitada, item_promocional, entrega_gratis, serve_pessoas, combo_especial, tag_personalizada, tag_personalizada_cor,
  disponivel_delivery, disponivel_salao, pizza_tamanhos_ocultos, posicao, criado_em,
  item_complementos ( id, nome, preco, grupo_id, preset_origem_id, imagem_url, pausado, posicao ),
  grupos_item_complementos ( id, nome, obrigatorio, min_escolhas, max_escolhas, posicao, permite_quantidade ),
  tamanhos_item ( id, nome, preco, posicao ),
  pizza_sabores ( id, nome, descricao, imagem_url, status, posicao, pizza_sabor_precos ( tamanho_padrao_id, preco ) )
`

export async function listarItens(supabase: ClienteLeitura, restauranteId: string): Promise<ItemCardapio[]> {
  const { data, error } = await supabase
    .from('itens_cardapio')
    .select(ITEM_SELECT)
    .eq('restaurante_id', restauranteId)
    .order('criado_em', { ascending: true })

  if (error) throw error
  // Ordem do Gestor dentro de cada categoria (0101). Quem mostra itens de várias
  // categorias numa lista só usa `itensNaOrdemDoCardapio` (lib/ordem-cardapio).
  return ordenar(((data ?? []) as unknown as ItemRow[]).map(mapItem))
}

/** Agenda da promoção e fotos extras (0130). Ausente = não mexe. */
export interface ExtrasItemInput {
  agenda?: AgendaPromocao
  imagensExtras?: { url: string; thumb: string | null }[]
  /** Vídeo (0213). null apaga; ausente = não mexe. */
  video?: VideoItem | null
  /** Encomenda (0250). null = item de pronta entrega; ausente = não mexe. */
  encomenda?: EncomendaItem | null
  /** Estoque (0252). null = sem controle; ausente = não mexe; qtd ausente = não mexe na quantidade. */
  estoque?: EstoqueCadastro | null
}

function colunasExtras(input: ExtrasItemInput): Record<string, unknown> {
  const c: Record<string, unknown> = {}
  if (input.agenda) {
    const a = input.agenda
    c.promocao_inicio = a.promocaoInicio || null
    c.promocao_fim = a.promocaoFim || null
    c.promocao_dias = a.promocaoDias && a.promocaoDias.length && a.promocaoDias.length < 7 ? a.promocaoDias : null
    const comHora = !!(a.promocaoHoraInicio && a.promocaoHoraFim && a.promocaoHoraInicio !== a.promocaoHoraFim)
    c.promocao_hora_inicio = comHora ? a.promocaoHoraInicio : null
    c.promocao_hora_fim = comHora ? a.promocaoHoraFim : null
  }
  if (input.imagensExtras) c.imagens_extras = input.imagensExtras.slice(0, 4)
  if (input.video !== undefined) c.video = input.video
  if (input.encomenda !== undefined) Object.assign(c, colunasEncomenda(input.encomenda))
  if (input.estoque !== undefined) Object.assign(c, colunasEstoque(input.estoque))
  return c
}

export interface NovoItemInput extends ExtrasItemInput {
  grupoId: string | null
  nome: string
  descricao: string
  preco: number
  status: StatusItem
  diasDisponiveis: number[]
  promocaoPreco: number | null
  maisVendido: boolean
  tag: TagItem | null
  etiquetas?: EtiquetasProdutoInput
  tipoItem: TipoItem
  imagemUrl?: string | null
  imagemThumbUrl?: string | null
  /** Ausente = nos dois canais, que é o default da coluna (0069). */
  disponivelDelivery?: boolean
  disponivelSalao?: boolean
}

export async function criarItem(supabase: SupabaseClient, restauranteId: string, input: NovoItemInput): Promise<ItemCardapio> {
  const { data, error } = await supabase
    .from('itens_cardapio')
    .insert({
      restaurante_id: restauranteId,
      grupo_id: input.grupoId,
      nome: input.nome,
      descricao: input.descricao,
      preco: input.preco,
      status: input.status,
      dias_disponiveis: input.diasDisponiveis,
      promocao_preco: input.promocaoPreco,
      mais_vendido: input.maisVendido,
      tag: input.tag,
      ...colunasEtiquetas(input.etiquetas),
      tipo_item: input.tipoItem,
      imagem_url: input.imagemUrl ?? null,
      imagem_thumb_url: input.imagemThumbUrl ?? null,
      disponivel_delivery: input.disponivelDelivery ?? true,
      disponivel_salao: input.disponivelSalao ?? true,
      ...colunasExtras(input),
    })
    .select(ITEM_SELECT)
    .single()

  if (error) throw error
  return mapItem(data as unknown as ItemRow)
}

export interface AtualizarItemInput extends ExtrasItemInput {
  grupoId: string | null
  nome: string
  descricao: string
  preco: number
  status: StatusItem
  diasDisponiveis: number[]
  imagemUrl: string | null
  imagemThumbUrl?: string | null
  promocaoPreco: number | null
  maisVendido: boolean
  tag: TagItem | null
  etiquetas?: EtiquetasProdutoInput
  tipoItem: TipoItem
  /** Ausente = não mexe no canal que o item já tem. */
  disponivelDelivery?: boolean
  disponivelSalao?: boolean
}

export async function atualizarItem(supabase: SupabaseClient, itemId: string, input: AtualizarItemInput): Promise<ItemCardapio> {
  const { data, error } = await supabase
    .from('itens_cardapio')
    .update({
      grupo_id: input.grupoId,
      nome: input.nome,
      descricao: input.descricao,
      preco: input.preco,
      status: input.status,
      dias_disponiveis: input.diasDisponiveis,
      imagem_url: input.imagemUrl,
      // Só toca na miniatura quando o chamador realmente mandou uma: uma edição
      // que não mexe na foto não pode zerar a thumb já existente.
      ...('imagemThumbUrl' in input ? { imagem_thumb_url: input.imagemThumbUrl ?? null } : {}),
      promocao_preco: input.promocaoPreco,
      mais_vendido: input.maisVendido,
      tag: input.tag,
      ...colunasEtiquetas(input.etiquetas),
      tipo_item: input.tipoItem,
      // Mesmo cuidado da thumb: edição que não fala de canal não muda o canal.
      ...('disponivelDelivery' in input ? { disponivel_delivery: input.disponivelDelivery } : {}),
      ...('disponivelSalao' in input ? { disponivel_salao: input.disponivelSalao } : {}),
      ...colunasExtras(input),
    })
    .eq('id', itemId)
    .select(ITEM_SELECT)
    .single()

  if (error) throw error
  return mapItem(data as unknown as ItemRow)
}

export async function definirStatusEmLote(supabase: SupabaseClient, itemIds: string[], status: StatusItem) {
  const { error } = await supabase.from('itens_cardapio').update({ status }).in('id', itemIds)
  if (error) throw error
}

/**
 * Favorito (coluna `mais_vendido`, "★ Favorito" na vitrine e no QR). Grava SÓ essa
 * coluna: não reescreve o item inteiro, então não disputa com outra edição aberta e não
 * mexe na posição. A leitura das vitrines não tem cache, então aparece no próximo
 * carregamento — sem republicar nada.
 */
export async function definirFavorito(supabase: SupabaseClient, itemId: string, favorito: boolean) {
  const { error } = await supabase.from('itens_cardapio').update({ mais_vendido: favorito }).eq('id', itemId)
  // Tirar a estrela também tira a etiqueta antiga equivalente ('favorito', de antes da 0117). A 'mais_pedido' é o
  // selo "Mais Pedidos", separado da estrela desde 26/10/2026: fica.
  if (!error && !favorito) await supabase.from('itens_cardapio').update({ tag: null }).eq('id', itemId).eq('tag', 'favorito')
  if (error) throw error
}

export async function excluirItens(supabase: SupabaseClient, itemIds: string[]) {
  const { error } = await supabase.from('itens_cardapio').delete().in('id', itemIds)
  if (error) throw error
}

/**
 * Uploads a menu photo to the tenant-scoped folder of the public `cardapio` bucket and returns its public URL.
 *
 * O perfil define o tamanho em que a imagem é guardada: `produto` para a foto do
 * item (aparece em 600 px no sheet da vitrine) e `thumb` para complementos, que
 * nunca passam de 40 px na tela.
 */
export async function enviarImagemItem(
  supabase: SupabaseClient,
  restauranteId: string,
  file: File,
  perfil: PerfilImagem = 'produto'
): Promise<string> {
  const otimizado = await otimizarImagem(file, perfil)
  return subirArquivo(supabase, restauranteId, otimizado)
}

/** Sobe um arquivo já otimizado na pasta do tenant e devolve a URL pública. */
async function subirArquivo(supabase: SupabaseClient, restauranteId: string, arquivo: File): Promise<string> {
  const extensao = arquivo.name.split('.').pop() ?? 'jpg'
  const caminho = `${restauranteId}/${crypto.randomUUID()}.${extensao}`

  const { error } = await supabase.storage.from('cardapio').upload(caminho, arquivo, {
    cacheControl: CACHE_CONTROL_SEGUNDOS,
    upsert: false,
  })
  if (error) throw error

  const { data } = supabase.storage.from('cardapio').getPublicUrl(caminho)
  return data.publicUrl
}

/**
 * Envia a foto de um item nas duas versões que a UI usa: a full que abre no
 * sheet do produto e a miniatura das listagens.
 *
 * A miniatura é oportunista — se a geração ou o upload dela falhar, o cadastro
 * segue normalmente com `thumbUrl: null` e o frontend cai no fallback. Nunca
 * impedir o lojista de salvar o produto por causa da thumb.
 */
export async function enviarImagemItemComThumb(
  supabase: SupabaseClient,
  restauranteId: string,
  file: File
): Promise<{ url: string; thumbUrl: string | null }> {
  const { full, thumb } = await otimizarParImagem(file, 'produto')
  const url = await subirArquivo(supabase, restauranteId, full)
  if (!thumb) return { url, thumbUrl: null }
  try {
    return { url, thumbUrl: await subirArquivo(supabase, restauranteId, thumb) }
  } catch {
    return { url, thumbUrl: null }
  }
}

// ─── Complement groups per item ───────────────────────────────────────────────

export async function criarGrupoItem(
  supabase: SupabaseClient,
  itemId: string,
  nome: string,
  obrigatorio: boolean,
  minEscolhas: number,
  maxEscolhas: number,
  posicao: number,
  permiteQuantidade: boolean = false,
): Promise<GrupoItemComplementos> {
  const { data, error } = await supabase
    .from('grupos_item_complementos')
    .insert({ item_id: itemId, nome, obrigatorio, min_escolhas: minEscolhas, max_escolhas: maxEscolhas, posicao, permite_quantidade: permiteQuantidade })
    .select('id, nome, obrigatorio, min_escolhas, max_escolhas, posicao, permite_quantidade')
    .single()
  if (error) throw error
  return {
    id: data.id,
    nome: data.nome,
    obrigatorio: data.obrigatorio,
    minEscolhas: data.min_escolhas,
    maxEscolhas: data.max_escolhas,
    posicao: data.posicao,
    permiteQuantidade: data.permite_quantidade ?? false,
    complementos: [],
  }
}

export async function atualizarGrupoItem(
  supabase: SupabaseClient,
  grupoId: string,
  nome: string,
  obrigatorio: boolean,
  minEscolhas: number,
  maxEscolhas: number,
  permiteQuantidade: boolean = false,
) {
  const { error } = await supabase
    .from('grupos_item_complementos')
    .update({ nome, obrigatorio, min_escolhas: minEscolhas, max_escolhas: maxEscolhas, permite_quantidade: permiteQuantidade })
    .eq('id', grupoId)
  if (error) throw error
}

export async function removerGrupoItem(supabase: SupabaseClient, grupoId: string) {
  const { error } = await supabase.from('grupos_item_complementos').delete().eq('id', grupoId)
  if (error) throw error
}

// ─── Tamanhos do item (ex.: marmitex P/M/G) ───────────────────────────────────

/** Nome vazio ou repetido no mesmo item (0097). O pedido casa o tamanho do item pelo nome. */
async function prepararNomeDoItem(
  supabase: SupabaseClient,
  tabela: 'tamanhos_item' | 'pizza_sabores',
  nomeBruto: string,
  alvo: { itemId: string } | { id: string },
): Promise<string> {
  const nome = nomeBruto.trim()
  const rotulo = tabela === 'tamanhos_item' ? 'um tamanho' : 'um sabor'
  if (!nome) throw new ErroCadastroCardapio('Informe o nome.')
  let itemId: string
  if ('itemId' in alvo) {
    itemId = alvo.itemId
  } else {
    const { data, error } = await supabase.from(tabela).select('item_id, nome').eq('id', alvo.id).maybeSingle()
    if (error) throw error
    if (!data) throw new ErroCadastroCardapio('Cadastro não encontrado. Recarregue a página.')
    // Mesmo nome de antes (pausar, trocar foto, mudar preço): nada a conferir.
    if (chaveNomeCatalogo(data.nome) === chaveNomeCatalogo(nome)) return nome
    itemId = data.item_id
  }
  const { data: existentes, error } = await supabase.from(tabela).select('id, nome').eq('item_id', itemId)
  if (error) throw error
  if (nomeRepetidoNoCatalogo(existentes ?? [], nome, 'id' in alvo ? alvo.id : undefined)) {
    throw new ErroCadastroCardapio(`Este item já tem ${rotulo} chamado "${nome}".`)
  }
  return nome
}

function traduzirNomeDoItem(erro: unknown, tabela: 'tamanhos_item' | 'pizza_sabores', nome: string): never {
  if (ehViolacaoDeUnicidade(erro)) {
    throw new ErroCadastroCardapio(`Este item já tem ${tabela === 'tamanhos_item' ? 'um tamanho' : 'um sabor'} chamado "${nome}".`)
  }
  throw erro
}

export async function criarTamanho(
  supabase: SupabaseClient,
  itemId: string,
  nome: string,
  preco: number,
  posicao: number
): Promise<TamanhoItem> {
  nome = await prepararNomeDoItem(supabase, 'tamanhos_item', nome, { itemId })
  const { data, error } = await supabase
    .from('tamanhos_item')
    .insert({ item_id: itemId, nome, preco, posicao })
    .select('id, nome, preco, posicao')
    .single()
  if (error) traduzirNomeDoItem(error, 'tamanhos_item', nome)
  return { id: data.id, nome: data.nome, preco: Number(data.preco), posicao: data.posicao }
}

export async function atualizarTamanho(supabase: SupabaseClient, tamanhoId: string, nome: string, preco: number) {
  nome = await prepararNomeDoItem(supabase, 'tamanhos_item', nome, { id: tamanhoId })
  const { error } = await supabase.from('tamanhos_item').update({ nome, preco }).eq('id', tamanhoId)
  if (error) traduzirNomeDoItem(error, 'tamanhos_item', nome)
}

export async function removerTamanho(supabase: SupabaseClient, tamanhoId: string) {
  const { error } = await supabase.from('tamanhos_item').delete().eq('id', tamanhoId)
  if (error) throw error
}

// ─── Sabores de pizza (item de tipo 'pizza') ──────────────────────────────────

export async function criarSabor(supabase: SupabaseClient, itemId: string, nome: string, posicao: number): Promise<PizzaSabor> {
  if (nomeTemSeparador(nome)) {
    throw new Error('O nome do sabor não pode ter " / " (barra com espaços) — é o separador usado em pizza meio a meio.')
  }
  nome = await prepararNomeDoItem(supabase, 'pizza_sabores', nome, { itemId })
  const { data, error } = await supabase
    .from('pizza_sabores')
    .insert({ item_id: itemId, nome, posicao })
    .select('id, nome, descricao, imagem_url, status, posicao')
    .single()
  if (error) traduzirNomeDoItem(error, 'pizza_sabores', nome)
  return { id: data.id, nome: data.nome, descricao: data.descricao, imagemUrl: data.imagem_url, status: data.status, posicao: data.posicao, precos: [] }
}

export interface AtualizarSaborInput {
  nome: string
  descricao: string
  status: StatusItem
  imagemUrl: string | null
}

export async function atualizarSabor(supabase: SupabaseClient, saborId: string, input: AtualizarSaborInput) {
  if (nomeTemSeparador(input.nome)) {
    // Só RENOMEAR pra um nome com o separador é proibido. Sabor cadastrado
    // antes do meio a meio pode já ter " / " no nome, e pausar/esgotar ou
    // trocar a foto reenvia o nome atual — travar isso deixaria o lojista sem
    // conseguir mexer no próprio sabor.
    const { data, error: erroAtual } = await supabase.from('pizza_sabores').select('nome').eq('id', saborId).single()
    if (erroAtual) throw erroAtual
    if (data?.nome !== input.nome) {
      throw new Error('O nome do sabor não pode ter " / " (barra com espaços) — é o separador usado em pizza meio a meio.')
    }
  }
  const nome = await prepararNomeDoItem(supabase, 'pizza_sabores', input.nome, { id: saborId })
  const { error } = await supabase
    .from('pizza_sabores')
    .update({ nome, descricao: input.descricao, status: input.status, imagem_url: input.imagemUrl })
    .eq('id', saborId)
  if (error) traduzirNomeDoItem(error, 'pizza_sabores', nome)
}

export async function removerSabor(supabase: SupabaseClient, saborId: string) {
  const { error } = await supabase.from('pizza_sabores').delete().eq('id', saborId)
  if (error) throw error
}

/** Define (cria ou atualiza) o preço do sabor pra um tamanho padrão de pizza da loja. */
export async function definirPrecoSabor(supabase: SupabaseClient, saborId: string, tamanhoPadraoId: string, preco: number) {
  const { error } = await supabase
    .from('pizza_sabor_precos')
    .upsert({ sabor_id: saborId, tamanho_padrao_id: tamanhoPadraoId, preco }, { onConflict: 'sabor_id,tamanho_padrao_id' })
  if (error) throw error
}

/**
 * Liga/desliga tamanhos numa pizza (0097). Só grava a lista de desligados: nenhum
 * preço é apagado ou zerado, então religar devolve exatamente o que havia.
 */
export async function definirTamanhosOcultosPizza(supabase: SupabaseClient, itemId: string, ocultos: string[]) {
  const { data, error } = await supabase
    .from('itens_cardapio')
    .update({ pizza_tamanhos_ocultos: [...new Set(ocultos)] })
    .eq('id', itemId)
    .select('id')
  if (error) throw error
  if (!data || data.length === 0) throw new ErroCadastroCardapio('Não foi possível salvar: sem permissão ou item removido.')
}

// ─── Preset complement groups ─────────────────────────────────────────────────

export async function listarPresets(supabase: SupabaseClient, restauranteId: string): Promise<PresetComplementos[]> {
  const { data, error } = await supabase
    .from('presets_complementos')
    .select('id, nome, obrigatorio, min_escolhas, max_escolhas, permite_quantidade, preset_complemento_itens ( id, nome, preco, imagem_url, pausado )')
    .eq('restaurante_id', restauranteId)
    .order('criado_em', { ascending: true })

  if (error) throw error
  return (data ?? []).map((preset) => ({
    id: preset.id,
    nome: preset.nome,
    obrigatorio: preset.obrigatorio,
    minEscolhas: preset.min_escolhas,
    maxEscolhas: preset.max_escolhas,
    permiteQuantidade: preset.permite_quantidade ?? false,
    itens: (preset.preset_complemento_itens ?? []).map((item: { id: string; nome: string; preco: number; imagem_url: string | null; pausado: boolean }) => ({
      id: item.id,
      nome: item.nome,
      preco: Number(item.preco),
      imagemUrl: item.imagem_url ?? null,
      pausado: item.pausado ?? false,
    })),
  }))
}

export async function criarPreset(supabase: SupabaseClient, restauranteId: string, nome: string): Promise<PresetComplementos> {
  const { data, error } = await supabase
    .from('presets_complementos')
    .insert({ restaurante_id: restauranteId, nome })
    .select('id, nome, obrigatorio, min_escolhas, max_escolhas, permite_quantidade')
    .single()
  if (error) throw error
  return { id: data.id, nome: data.nome, obrigatorio: data.obrigatorio, minEscolhas: data.min_escolhas, maxEscolhas: data.max_escolhas, permiteQuantidade: data.permite_quantidade ?? false, itens: [] }
}

export async function renomearPreset(supabase: SupabaseClient, presetId: string, nome: string) {
  const { error } = await supabase.from('presets_complementos').update({ nome }).eq('id', presetId)
  if (error) throw error
}

export async function atualizarRegrasPreset(
  supabase: SupabaseClient,
  presetId: string,
  obrigatorio: boolean,
  minEscolhas: number,
  maxEscolhas: number,
  permiteQuantidade: boolean = false,
) {
  const { error } = await supabase
    .from('presets_complementos')
    .update({ obrigatorio, min_escolhas: minEscolhas, max_escolhas: maxEscolhas, permite_quantidade: permiteQuantidade })
    .eq('id', presetId)
  if (error) throw error
}

export async function removerPreset(supabase: SupabaseClient, presetId: string) {
  const { error } = await supabase.from('presets_complementos').delete().eq('id', presetId)
  if (error) throw error
}

export async function adicionarItemPreset(
  supabase: SupabaseClient,
  presetId: string,
  nome: string,
  preco: number,
  posicao: number,
  imagemUrl?: string | null,
): Promise<{ id: string; nome: string; preco: number; imagemUrl: string | null; pausado: boolean }> {
  const { data, error } = await supabase
    .from('preset_complemento_itens')
    .insert({ preset_id: presetId, nome, preco, posicao, imagem_url: imagemUrl ?? null })
    .select('id, nome, preco, imagem_url, pausado')
    .single()
  if (error) throw error
  return { id: data.id, nome: data.nome, preco: Number(data.preco), imagemUrl: data.imagem_url ?? null, pausado: data.pausado ?? false }
}

export async function atualizarItemPreset(
  supabase: SupabaseClient,
  itemId: string,
  nome: string,
  preco: number,
  imagemUrl?: string | null,
  pausado?: boolean,
) {
  const patch: Record<string, unknown> = { nome, preco, imagem_url: imagemUrl ?? null }
  if (pausado !== undefined) patch.pausado = pausado
  const { error } = await supabase.from('preset_complemento_itens').update(patch).eq('id', itemId)
  if (error) throw error
}

export async function removerItemPreset(supabase: SupabaseClient, itemId: string) {
  const { error } = await supabase.from('preset_complemento_itens').delete().eq('id', itemId)
  if (error) throw error
}

/**
 * Copies a preset as a new complement group on the item (one-click import). Adds to existing groups, does not replace.
 * Busca o preset fresco no banco — o state da página pode estar desatualizado quando o
 * usuário acabou de editar o preset na aba "Grupos de complementos" sem recarregar.
 */
export async function importarPresetNoItem(supabase: SupabaseClient, itemId: string, presetId: string, posicao: number) {
  const { data: presetData, error: presetError } = await supabase
    .from('presets_complementos')
    .select('id, nome, obrigatorio, min_escolhas, max_escolhas, permite_quantidade, preset_complemento_itens ( id, nome, preco, imagem_url, posicao, pausado )')
    .eq('id', presetId)
    .single()
  if (presetError) throw presetError

  const preset: PresetComplementos = {
    id: presetData.id,
    nome: presetData.nome,
    obrigatorio: presetData.obrigatorio,
    minEscolhas: presetData.min_escolhas,
    maxEscolhas: presetData.max_escolhas,
    permiteQuantidade: presetData.permite_quantidade ?? false,
    itens: (presetData.preset_complemento_itens ?? [])
      .sort((a: { posicao: number }, b: { posicao: number }) => a.posicao - b.posicao)
      .map((item: { id: string; nome: string; preco: number; imagem_url: string | null; pausado: boolean }) => ({
        id: item.id,
        nome: item.nome,
        preco: Number(item.preco),
        imagemUrl: item.imagem_url ?? null,
        pausado: item.pausado ?? false,
      })),
  }

  const { data: grupoData, error: grupoError } = await supabase
    .from('grupos_item_complementos')
    .insert({
      item_id: itemId,
      preset_origem_id: preset.id,
      nome: preset.nome,
      obrigatorio: preset.obrigatorio,
      min_escolhas: preset.minEscolhas,
      max_escolhas: preset.maxEscolhas,
      posicao,
      permite_quantidade: preset.permiteQuantidade,
    })
    .select('id')
    .single()
  if (grupoError) throw grupoError

  if (preset.itens.length === 0) return

  const { error } = await supabase.from('item_complementos').insert(
    preset.itens.map((item, index) => ({
      item_id: itemId,
      grupo_id: grupoData.id,
      nome: item.nome,
      preco: item.preco,
      posicao: index,
      preset_origem_id: preset.id,
      imagem_url: item.imagemUrl,
      pausado: item.pausado,
    }))
  )
  if (error) throw error
}

export async function adicionarComplemento(
  supabase: SupabaseClient,
  itemId: string,
  nome: string,
  preco: number,
  posicao: number,
  grupoId?: string | null,
  imagemUrl?: string | null,
): Promise<ComplementoItem> {
  const { data, error } = await supabase
    .from('item_complementos')
    .insert({ item_id: itemId, nome, preco, posicao, grupo_id: grupoId ?? null, imagem_url: imagemUrl ?? null })
    .select('id, nome, preco, preset_origem_id, imagem_url, pausado')
    .single()

  if (error) throw error
  return { id: data.id, nome: data.nome, preco: Number(data.preco), presetOrigemId: data.preset_origem_id, imagemUrl: data.imagem_url ?? null, pausado: data.pausado ?? false }
}

export async function atualizarComplemento(
  supabase: SupabaseClient,
  complementoId: string,
  dados: { nome: string; preco: number; imagemUrl: string | null; pausado?: boolean },
): Promise<void> {
  const patch: Record<string, unknown> = { nome: dados.nome, preco: dados.preco, imagem_url: dados.imagemUrl }
  if (dados.pausado !== undefined) patch.pausado = dados.pausado
  const { error } = await supabase
    .from('item_complementos')
    .update(patch)
    .eq('id', complementoId)
  if (error) throw error
}

export async function removerComplemento(supabase: SupabaseClient, complementoId: string) {
  const { error } = await supabase.from('item_complementos').delete().eq('id', complementoId)
  if (error) throw error
}

// --- Public storefront -------------------------------------------------

/**
 * `gaveta` saiu da tela em 2026-10-06 (pendência 9): o valor continua aceito no banco e a
 * vitrine o mostra como `lista`. Nenhuma loja usava.
 */
export type LayoutCardapio = 'categoria' | 'lista' | 'gaveta'

/** Lado da foto do item na lista (0152). null = como antes da 0152 (120 px, 140 com imagem grande). */
export type ImagemTamanho = 90 | 100 | 110 | 120
export const IMAGEM_TAMANHOS: readonly ImagemTamanho[] = [90, 100, 110, 120]
export function imagemTamanhoValido(v: unknown): ImagemTamanho | null {
  const n = Number(v)
  return v !== null && v !== undefined && (IMAGEM_TAMANHOS as readonly number[]).includes(n) ? (n as ImagemTamanho) : null
}
/** Fonte da vitrine (0152): 'atual' = Montserrat; 'ifood' = Figtree, peso até 600; 'takeat' = Poppins (0223). */
/** 26/10/2026 (0227): + 'dmsans' (DM Sans), 'nunito' (Nunito) e 'inter' (Inter), todas servidas de public/fontes. */
export type FonteVitrine = 'atual' | 'ifood' | 'takeat' | 'dmsans' | 'nunito' | 'inter'
/** Opções de Ajustes › Fonte da vitrine: valor, nome no painel e a família usada na prévia (a vitrine usa globals.css). */
export const FONTES_VITRINE: ReadonlyArray<{ valor: FonteVitrine; titulo: string; familia: string }> = [
  { valor: 'atual', titulo: 'Montserrat (padrão)', familia: 'var(--font-vitrine), Montserrat, sans-serif' },
  { valor: 'dmsans', titulo: 'DM Sans (moderna)', familia: '"DM Sans", sans-serif' },
  { valor: 'takeat', titulo: 'Poppins (estilo Takeat)', familia: 'Poppins, sans-serif' },
  { valor: 'ifood', titulo: 'Figtree (estilo iFood)', familia: 'var(--font-meta), Figtree, sans-serif' },
  { valor: 'nunito', titulo: 'Nunito (arredondada)', familia: 'Nunito, sans-serif' },
  { valor: 'inter', titulo: 'Inter (neutra)', familia: 'var(--font-inter), Inter, sans-serif' },
]
/** Formato do banner promocional (0228): proporção largura:altura do quadro na vitrine. */
export type FormatoBanner = '3:2' | '1:1' | '4:5' | '9:16'
export const FORMATOS_BANNER: ReadonlyArray<{ valor: FormatoBanner; titulo: string; legenda: string; ratio: number; ideal: string }> = [
  { valor: '3:2', titulo: 'Horizontal', legenda: '3:2', ratio: 3 / 2, ideal: '1200 × 800 px' },
  { valor: '1:1', titulo: 'Quadrado', legenda: '1:1', ratio: 1, ideal: '1080 × 1080 px' },
  { valor: '4:5', titulo: 'Post', legenda: '4:5', ratio: 4 / 5, ideal: '1080 × 1350 px' },
  { valor: '9:16', titulo: 'Stories', legenda: '9:16', ratio: 9 / 16, ideal: '1080 × 1920 px' },
]
export function formatoBannerValido(v: unknown): FormatoBanner {
  return FORMATOS_BANNER.some((f) => f.valor === v) ? (v as FormatoBanner) : '3:2'
}
/** Formato mais próximo de uma mídia (largura × altura) — sugestão ao subir a arte ou o vídeo. */
export function formatoMaisProximo(largura: number, altura: number): FormatoBanner {
  if (!largura || !altura) return '3:2'
  const r = Math.log(largura / altura)
  return FORMATOS_BANNER.reduce((a, b) => (Math.abs(Math.log(b.ratio) - r) < Math.abs(Math.log(a.ratio) - r) ? b : a)).valor
}
export function fonteVitrineValida(v: unknown): FonteVitrine {
  return FONTES_VITRINE.some((f) => f.valor === v) ? (v as FonteVitrine) : 'atual'
}
/** Design da vitrine (0219): 'padrao' = o de sempre; 'simples' = cantos retos, sem sombra/degradê/animação. */
export type DesignVitrine = 'padrao' | 'simples'
export function designVitrineValido(v: unknown): DesignVitrine {
  return v === 'simples' ? 'simples' : 'padrao'
}
/** Menu inferior da vitrine (0221): 'botoes' = barra branca com 4 botões, o padrão desde a 0222; 'bolha' = a barra na cor da loja. */
export type MenuVitrine = 'bolha' | 'botoes'
export function menuVitrineValido(v: unknown): MenuVitrine {
  return v === 'bolha' ? 'bolha' : 'botoes'
}
/** Cor do menu inferior (0223): 'loja' = a cor da loja, como sempre; 'takeat' = o vermelho de pedido.takeat.app
 *  no ícone ativo e no botão "Ver sacola". */
export type CorRodape = 'loja' | 'takeat'
export const VERMELHO_TAKEAT = '#C8131B'
export function corRodapeValida(v: unknown): CorRodape {
  return v === 'takeat' ? 'takeat' : 'loja'
}

export interface RestauranteVitrine {
  /** Formas de pagamento aceitas por canal (0217); nulo = como sempre. */
  formasPagamento: ConfigFormas | null
  id: string
  nome: string
  slug: string
  logoUrl: string | null
  bannerUrl: string | null
  /** Capa ~800px pra telas estreitas (srcset). Null = servir só bannerUrl. */
  bannerMobileUrl: string | null
  bannerPromocionalUrl: string | null
  /** Imagens do banner promocional (0077). Mais de uma = carrossel. */
  bannerPromoUrls: string[]
  /** Vídeo do banner promocional (0213), como um slide. */
  bannerPromoVideo: VideoBanner | null
  /** O que o cabeçalho da loja mostra (0214). */
  cabecalho: CabecalhoVitrine
  /** Aviso em texto no lugar do banner promocional (0077). */
  bannerPromoTexto: string | null
  /** Ponto de foco da capa — ancoragem do object-cover. */
  bannerFoco: Foco
  /** Ponto de foco do banner promocional. */
  bannerPromoFoco: Foco
  /** Formato do quadro do banner promocional (0228). */
  bannerPromoFormato: FormatoBanner
  telefone: string
  /** Instagram da loja (0106; leitura pública na 0154), https://instagram.com/<usuario>. */
  instagramUrl: string | null
  endereco: string
  bairro: string | null
  cidade: string | null
  taxaEntregaPadrao: number
  /** Pedidos com subtotal >= este valor têm entrega grátis. Null = desativado. */
  freteGratisAcima: number | null
  /**
   * O que fazer com bairro que não está na tabela de taxas (migration 0054).
   * 'bloquear' = lista fechada; 'taxa_padrao' = aceita cobrando a taxa padrão.
   * Só muda alguma coisa em loja SEM raio — o raio continua sendo a fronteira.
   */
  freteForaDaLista: FreteForaDaLista
  facebookPixelId: string | null
  googleTagId: string | null
  orderBumpMax: number
  layoutCardapio: LayoutCardapio
  corTema: string
  imagemGrande: boolean
  /** Lado da foto na lista (0152); null = tamanho de antes (120/140). */
  imagemTamanho: ImagemTamanho | null
  fonteVitrine: FonteVitrine
  designVitrine: DesignVitrine
  menuVitrine: MenuVitrine
  corRodape: CorRodape
  /** Chave por loja (0152): vitrine e checkout no padrão iFood. Desligada = a vitrine de sempre. */
  vitrineNova: boolean
  /** true se a loja está aceitando pedidos agora (manual ou pela grade de horário — ver lib/timezone.ts). */
  lojaAberta: boolean
  /** Texto de próxima abertura para quando a loja está fechada ("abre às 18:00"). Null = sem previsão. */
  proximaAberturaTexto: string | null
  /** Hora em que o turno de agora fecha ("23:00"), pra vitrine dizer até quando atende. Null = sem grade correndo. */
  fechamentoHoraTexto: string | null
  avaliacaoNota: number | null
  avaliacaoQtd: number | null
  /** Canais de venda ligados em Ajustes › Entrega. Ver migration 0049. */
  aceitaEntrega: boolean
  aceitaRetirada: boolean
  /** Como a loja calcula o preço de pizza com mais de um sabor. */
  pizzaCalculoPreco: RegraPrecoPizza
  /** Agendamento de pedidos (0121). Desligado por padrão. */
  agendamento: ConfigAgendamento
  /** A vitrine oferece "Agendar" agora? */
  podeAgendar: boolean
  /** Loja fechada, mas vendendo para depois ("Somente pedidos agendados"). */
  somenteAgendado: boolean
  /** "Abrimos hoje (domingo) às 13:00". Null = sem previsão. */
  abrimosTexto: string | null
  /** Aviso em texto: cores e efeito (0123). Nulos = visual de sempre. */
  avisoEstilo: EstiloAviso
}

export async function buscarRestaurantePorSlug(supabase: ClienteLeitura, slug: string): Promise<RestauranteVitrine | null> {
  const { data, error } = await supabase
    .from('restaurantes')
    .select(
      'id, nome, slug, logo_url, banner_url, banner_mobile_url, banner_promocional_url, banner_promo_urls, banner_promo_texto, banner_promo_video, vitrine_cabecalho, banner_foco_x, banner_foco_y, banner_promo_foco_x, banner_promo_foco_y, banner_promo_formato, telefone, instagram_url, endereco, endereco_bairro, endereco_cidade, taxa_entrega_padrao, frete_gratis_acima, frete_fora_da_lista, facebook_pixel_id, google_tag_id, order_bump_max, layout_cardapio, cor_tema, imagem_grande, vitrine_imagem_tamanho, vitrine_fonte, vitrine_design, vitrine_menu, vitrine_cor_rodape, vitrine_nova, status_loja, horario_funcionamento, avaliacao_nota, avaliacao_qtd, aceita_entrega, aceita_retirada, pizza_calculo_preco, agendamento_ativo, agendamento_quando, agendamento_dias, agendamento_antecedencia_min, agendamento_intervalo_min, agendamento_limite, agendamento_entrega, agendamento_retirada, agendamento_libera_min, aviso_cor_texto, aviso_cor_fundo, aviso_pulsar, formas_pagamento'
    )
    .eq('slug', slug)
    .maybeSingle()
  if (error) throw error
  if (!data) return null
  const estadoLoja = {
    statusLoja: data.status_loja ?? 'automatico',
    horarioFuncionamento: data.horario_funcionamento ?? null,
  }
  const agendamento = configAgendamento(data as unknown as Record<string, unknown>)
  const aberta = lojaEstaAberta(estadoLoja)
  return {
    id: data.id,
    nome: data.nome,
    slug: data.slug,
    logoUrl: data.logo_url,
    bannerUrl: data.banner_url,
    bannerMobileUrl: data.banner_mobile_url ?? null,
    bannerPromocionalUrl: data.banner_promocional_url,
    bannerPromoUrls: (data.banner_promo_urls as string[] | null) ?? [],
    bannerPromoVideo: videoDoBanner(data.banner_promo_video),
    cabecalho: cabecalhoVitrine(data.vitrine_cabecalho),
    bannerPromoTexto: (data.banner_promo_texto as string | null) ?? null,
    bannerFoco: focoValido(data.banner_foco_x, data.banner_foco_y),
    bannerPromoFoco: focoValido(data.banner_promo_foco_x, data.banner_promo_foco_y),
    bannerPromoFormato: formatoBannerValido(data.banner_promo_formato),
    telefone: data.telefone,
    instagramUrl: (data.instagram_url as string | null) ?? null,
    endereco: data.endereco,
    bairro: data.endereco_bairro,
    cidade: data.endereco_cidade,
    taxaEntregaPadrao: Number(data.taxa_entrega_padrao),
    freteGratisAcima: data.frete_gratis_acima === null || data.frete_gratis_acima === undefined ? null : Number(data.frete_gratis_acima),
    freteForaDaLista: normalizarForaDaLista(data.frete_fora_da_lista),
    facebookPixelId: data.facebook_pixel_id,
    googleTagId: data.google_tag_id,
    orderBumpMax: Number(data.order_bump_max ?? 4),
    layoutCardapio: (data.layout_cardapio as LayoutCardapio) ?? 'categoria',
    corTema: (data.cor_tema as string) ?? 'azul',
    imagemGrande: Boolean(data.imagem_grande),
    imagemTamanho: imagemTamanhoValido(data.vitrine_imagem_tamanho),
    fonteVitrine: fonteVitrineValida(data.vitrine_fonte),
    designVitrine: designVitrineValido(data.vitrine_design),
    menuVitrine: menuVitrineValido(data.vitrine_menu),
    corRodape: corRodapeValida(data.vitrine_cor_rodape),
    vitrineNova: data.vitrine_nova === true,
    lojaAberta: lojaEstaAberta(estadoLoja),
    proximaAberturaTexto: textoProximaAbertura(estadoLoja),
    fechamentoHoraTexto: horarioFechamentoAtual(estadoLoja),
    avaliacaoNota: data.avaliacao_nota === null || data.avaliacao_nota === undefined ? null : Number(data.avaliacao_nota),
    avaliacaoQtd: data.avaliacao_qtd ?? null,
    // Defaults iguais aos da migration: antes dela a vitrine só vendia entrega.
    aceitaEntrega: data.aceita_entrega ?? true,
    aceitaRetirada: data.aceita_retirada ?? false,
    pizzaCalculoPreco: (data.pizza_calculo_preco === 'maior' ? 'maior' : 'media') as RegraPrecoPizza,
    agendamento,
    podeAgendar: podeAgendar(agendamento, aberta),
    somenteAgendado: somenteAgendado(agendamento, aberta),
    abrimosTexto: estadoLoja.statusLoja === 'fechado_manual' ? null : textoAbrimos(proximaAbertura(estadoLoja.horarioFuncionamento)),
    avisoEstilo: {
      corTexto: hexValido(data.aviso_cor_texto) ? data.aviso_cor_texto : null,
      corFundo: hexValido(data.aviso_cor_fundo) ? data.aviso_cor_fundo : null,
      pulsar: data.aviso_pulsar === true,
    },
    formasPagamento: lerFormas(data.formas_pagamento),
  }
}

export async function listarBairrosVitrine(supabase: ClienteLeitura, restauranteId: string): Promise<{ bairro: string; taxa: number }[]> {
  const { data, error } = await supabase
    .from('taxas_entrega_bairro')
    .select('bairro, taxa')
    .eq('restaurante_id', restauranteId)
    .order('bairro', { ascending: true })
  if (error) throw error
  return (data ?? []).map((d) => ({ bairro: d.bairro, taxa: Number(d.taxa) }))
}

/** True se a loja tem faixas de entrega por raio — muda o modo do campo bairro no checkout. */
export async function lojaTemRaioVitrine(supabase: ClienteLeitura, restauranteId: string): Promise<boolean> {
  const { count, error } = await supabase
    .from('taxas_entrega_raio')
    .select('id', { count: 'exact', head: true })
    .eq('restaurante_id', restauranteId)
  if (error) throw error
  return (count ?? 0) > 0
}

export interface GrupoComItens extends GrupoCardapio {
  itens: ItemCardapio[]
}

/** Loads the public menu (groups + available items + complementos) for the storefront. */
export async function listarCardapioPublico(supabase: ClienteLeitura, restauranteId: string): Promise<GrupoComItens[]> {
  const [grupos, itens] = await Promise.all([
    listarGrupos(supabase, restauranteId),
    listarItens(supabase, restauranteId),
  ])

  // Ordem de categorias e itens: a do Gestor, pela regra única (lib/ordem-cardapio) que
  // o QR da mesa também usa.
  return cardapioOrdenado(grupos, itens, {
    grupoVisivel: (grupo) => grupoEstaAtivoAgora(grupo),
    // `disponivelDelivery`: mesmo catálogo do salão, filtrado pelo canal (0069).
    itemVisivel: (item) =>
      item.status === 'disponivel' &&
      // Estoque zerado com "esconder do cardápio" (0252) some até repor; "esgotado" fica, apagado.
      situacaoEstoque(item.estoque) !== 'esconder' &&
      itemDisponivelNoCanal(item, 'delivery') &&
      itemDisponivelHoje(item.diasDisponiveis),
  })
    .map(({ grupo, itens: doGrupo }) => ({
      ...grupo,
      itens: doGrupo
        // Complemento pausado some da vitrine (mas continua cadastrado no admin).
        // Grupo de complementos sem opções não pode aparecer na vitrine: um grupo
        // obrigatório vazio deixaria o item impossível de pedir.
        .map((item) => ({
          ...item,
          complementos: item.complementos.filter((c) => !c.pausado),
          grupos: item.grupos
            .map((g) => ({ ...g, complementos: g.complementos.filter((c) => !c.pausado) }))
            .filter((g) => g.complementos.length > 0),
        })),
    }))
    .filter((grupo) => grupo.itens.length > 0)
}

// --- Order bumps -------------------------------------------------------

export interface OrderBumpEntry {
  id: string
  itemId: string
  posicao: number
  ativo: boolean
}

export async function listarOrderBumps(supabase: SupabaseClient, restauranteId: string): Promise<OrderBumpEntry[]> {
  const { data, error } = await supabase
    .from('order_bumps')
    .select('id, item_id, posicao, ativo')
    .eq('restaurante_id', restauranteId)
    .order('posicao', { ascending: true })
  if (error) throw error
  return (data ?? []).map((d) => ({ id: d.id, itemId: d.item_id, posicao: d.posicao, ativo: d.ativo }))
}

export async function buscarOrderBumpConfig(supabase: SupabaseClient, restauranteId: string): Promise<{ max: number }> {
  const { data, error } = await supabase
    .from('restaurantes')
    .select('order_bump_max')
    .eq('id', restauranteId)
    .single()
  if (error) throw error
  return { max: Number(data?.order_bump_max ?? 4) }
}

export async function adicionarOrderBump(
  supabase: SupabaseClient,
  restauranteId: string,
  itemId: string,
  posicao: number
): Promise<OrderBumpEntry> {
  const { data, error } = await supabase
    .from('order_bumps')
    .insert({ restaurante_id: restauranteId, item_id: itemId, posicao, ativo: true })
    .select('id, item_id, posicao, ativo')
    .single()
  if (error) throw error
  return { id: data.id, itemId: data.item_id, posicao: data.posicao, ativo: data.ativo }
}

export async function removerOrderBump(supabase: SupabaseClient, id: string): Promise<void> {
  const { error } = await supabase.from('order_bumps').delete().eq('id', id)
  if (error) throw error
}

export async function toggleOrderBumpAtivo(supabase: SupabaseClient, id: string, ativo: boolean): Promise<void> {
  const { error } = await supabase.from('order_bumps').update({ ativo }).eq('id', id)
  if (error) throw error
}

export async function reordenarOrderBumps(
  supabase: SupabaseClient,
  entries: { id: string; posicao: number }[]
): Promise<void> {
  await Promise.all(entries.map((e) => supabase.from('order_bumps').update({ posicao: e.posicao }).eq('id', e.id)))
}

export async function atualizarOrderBumpMax(supabase: SupabaseClient, restauranteId: string, max: number): Promise<void> {
  const { error } = await supabase.from('restaurantes').update({ order_bump_max: max }).eq('id', restauranteId)
  if (error) throw error
}

export async function listarOrderBumpsPublico(
  supabase: ClienteLeitura,
  restauranteId: string,
  max: number
): Promise<ItemCardapio[]> {
  const { data: bumps, error: bumpsError } = await supabase
    .from('order_bumps')
    .select('item_id, posicao')
    .eq('restaurante_id', restauranteId)
    .eq('ativo', true)
    .order('posicao', { ascending: true })
    .limit(max)
  if (bumpsError) throw bumpsError
  if (!bumps || bumps.length === 0) return []

  const itemIds = bumps.map((b) => b.item_id)
  const [{ data, error }, grupos] = await Promise.all([
    supabase.from('itens_cardapio').select(ITEM_SELECT).in('id', itemIds),
    listarGrupos(supabase, restauranteId),
  ])
  if (error) throw error

  const grupoMap = new Map(grupos.map((g) => [g.id, g]))
  const itemMap = new Map(((data ?? []) as unknown as ItemRow[]).map((d) => [d.id, mapItem(d)]))
  return bumps
    .map((b) => itemMap.get(b.item_id))
    .filter((item): item is ItemCardapio => {
      if (!item || item.status !== 'disponivel') return false
      // Estoque (0252): sugestão de "leve também" só com item que dá para pedir agora.
      if (situacaoEstoque(item.estoque) === 'esgotado' || situacaoEstoque(item.estoque) === 'esconder') return false
      if (!itemDisponivelHoje(item.diasDisponiveis)) return false
      const grupo = item.grupoId ? grupoMap.get(item.grupoId) : undefined
      if (grupo && !grupoEstaAtivoAgora(grupo)) return false
      return true
    })
}
