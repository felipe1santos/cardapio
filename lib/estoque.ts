/**
 * Estoque por item (0252, 09/12/2026).
 *
 * Item sem "Controlar estoque" funciona exatamente como antes. Com controle, a quantidade baixa a cada linha de
 * pedido gravada (gatilho no banco — vale para vitrine, PDV, mesa, robô e iFood/99Food) e volta quando a linha ou o
 * pedido é cancelado. Ao zerar, o item:
 *   - 'esgotado'  → continua na vitrine, apagado, com o selo "Esgotado", e não pode ser pedido;
 *   - 'esconder'  → some da vitrine até ser reposto;
 *   - 'encomenda' → vira item por encomenda (cliente escolhe a data); nada mais é descontado até repor.
 * O status manual "Esgotado" do Gestor continua como sempre (some da vitrine).
 */

export type AoZerar = 'esgotado' | 'esconder' | 'encomenda'
export const AO_ZERAR: readonly AoZerar[] = ['esgotado', 'esconder', 'encomenda']

export interface EstoqueItem {
  qtd: number
  aoZerar: AoZerar
}

/** O gatilho do banco levanta `estoque_insuficiente:<frase>`; a frase já é a que o cliente lê. */
export const ERRO_ESTOQUE_PREFIXO = 'estoque_insuficiente:'

export function estoqueDoItem(row: Record<string, unknown> | null | undefined): EstoqueItem | null {
  if (row?.estoque_controlado !== true) return null
  const qtd = typeof row.estoque_qtd === 'number' && Number.isFinite(row.estoque_qtd) ? Math.max(0, Math.trunc(row.estoque_qtd)) : 0
  const aoZerar = (AO_ZERAR as readonly string[]).includes(row.estoque_ao_zerar as string) ? (row.estoque_ao_zerar as AoZerar) : 'esgotado'
  return { qtd, aoZerar }
}

export type SituacaoEstoque = 'livre' | 'tem' | AoZerar

export function situacaoEstoque(e: EstoqueItem | null | undefined): SituacaoEstoque {
  if (!e) return 'livre'
  return e.qtd > 0 ? 'tem' : e.aoZerar
}

/** Item zerado em modo encomenda: é vendido como encomenda e não desconta (mesma regra do gatilho). */
export const estoqueViraEncomenda = (e: EstoqueItem | null | undefined) => situacaoEstoque(e) === 'encomenda'

/** PDV/balcão: item zerado (esgotado ou escondido) sai da lista; em modo encomenda continua vendável. */
export const podeVenderPeloEstoque = (e: EstoqueItem | null | undefined) => {
  const s = situacaoEstoque(e)
  return s !== 'esgotado' && s !== 'esconder'
}

/** Quanto ainda pode ir numa sacola (null = sem limite). */
export function maximoPedivel(e: EstoqueItem | null | undefined): number | null {
  const s = situacaoEstoque(e)
  return s === 'livre' || s === 'encomenda' ? null : e!.qtd
}

/** Quantas unidades ainda cabem na sacola, descontando as que já estão nela (null = sem limite). */
export function quantoCabe(e: EstoqueItem | null | undefined, jaNaSacola: number): number | null {
  const max = maximoPedivel(e)
  return max === null ? null : Math.max(0, max - jaNaSacola)
}

/**
 * Confere a sacola contra o estoque ANTES de gravar (o gatilho confere de novo, travando a linha do item, para
 * dois pedidos ao mesmo tempo não venderem a mesma última unidade). Soma as linhas do mesmo item.
 */
export function conferirEstoqueLinhas(
  itens: Map<string, { nome: string; estoque: EstoqueItem | null }>,
  linhas: { itemId: string; quantidade: number }[],
): string | null {
  const total = new Map<string, number>()
  for (const l of linhas) total.set(l.itemId, (total.get(l.itemId) ?? 0) + l.quantidade)
  for (const [id, qtd] of total) {
    const it = itens.get(id)
    const max = maximoPedivel(it?.estoque)
    if (!it || max === null || qtd <= max) continue
    return max <= 0 ? `"${it.nome}" esgotou.` : `Só restam ${max} de "${it.nome}". Ajuste a quantidade.`
  }
  return null
}

/**
 * Edição de pedido: confere a edição INTEIRA antes de gravar qualquer coisa (aumentos, itens novos e o que os
 * cancelamentos liberam, somados por item). Sem isto, o gatilho recusava no meio e o que veio antes já estava salvo.
 */
export function conferirEstoqueEdicao(
  itens: Map<string, { nome: string; estoque: EstoqueItem | null }>,
  deltas: { itemId: string; delta: number }[],
): string | null {
  const liquido = new Map<string, number>()
  for (const d of deltas) liquido.set(d.itemId, (liquido.get(d.itemId) ?? 0) + d.delta)
  const linhas = [...liquido].filter(([, q]) => q > 0).map(([itemId, quantidade]) => ({ itemId, quantidade }))
  return conferirEstoqueLinhas(itens, linhas)
}

export function mensagemErroEstoque(bruto: string | null | undefined): string | null {
  const t = (bruto ?? '').trim()
  const i = t.indexOf(ERRO_ESTOQUE_PREFIXO)
  return i === -1 ? null : t.slice(i + ERRO_ESTOQUE_PREFIXO.length).trim() || 'Estoque insuficiente.'
}

/**
 * Cadastro → colunas. Desligar só tira o controle (a quantidade fica guardada para quando religar).
 * `qtd` ausente = não mexe na quantidade: salvar o item sem mudar o número não pode apagar as vendas que entraram
 * enquanto o formulário estava aberto.
 */
export interface EstoqueCadastro {
  qtd?: number
  aoZerar: AoZerar
  /** "Aceitar por encomenda" em item que não é encomenda fixa: prazo mínimo (mesma coluna da 0250). */
  prazoEncomendaHoras?: number
}

export function colunasEstoque(e: EstoqueCadastro | null): Record<string, unknown> {
  if (!e) return { estoque_controlado: false }
  return {
    estoque_controlado: true,
    ...(e.qtd === undefined ? {} : { estoque_qtd: Math.max(0, Math.trunc(e.qtd)) }),
    estoque_ao_zerar: e.aoZerar,
    ...(e.prazoEncomendaHoras === undefined ? {} : { encomenda_prazo_horas: Math.min(720, Math.max(1, Math.round(e.prazoEncomendaHoras))) }),
  }
}
