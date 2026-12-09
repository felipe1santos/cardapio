import type { SupabaseClient } from '@supabase/supabase-js'
import { controleCaixaAtivo } from '@/lib/financeiro/nivel'
import { chavePagamentoDoLancamento, type PagamentoPdv } from '@/lib/pdv-pagamento'
import { pagar, type Ator } from '@/lib/servicos/conta-presencial'

/**
 * "Cobrar agora" do balcão (0135, 09/10), usado pelo lançamento do PDV e pelo Novo pedido do Kanban (09/12).
 * Mesmo código que vivia na rota /api/admin/pdv/lancamento, só mudou de lugar para as duas rotas usarem.
 */

export type Cobranca = { ok: true; troco: number } | { ok: false; erro: string } | null

/** Cobrar agora com o controle de caixa ativo (nível 2) exige caixa aberto: confere ANTES de lançar. */
export async function caixaFechadoParaCobrar(admin: SupabaseClient, restauranteId: string, pagamento: PagamentoPdv | null): Promise<boolean> {
  if (!pagamento?.cobrarAgora || !(await controleCaixaAtivo(admin, restauranteId))) return false
  const { data: turno } = await admin.from('caixa_turnos').select('id').eq('restaurante_id', restauranteId).is('fechado_em', null).maybeSingle()
  return !turno
}

export const ERRO_CAIXA_FECHADO = 'O caixa está fechado. Abra o caixa para cobrar agora, ou escolha receber na entrega/retirada.'

/**
 * Registra o pagamento junto com o lançamento, pelo mesmo caminho do Receber da conta (livro-caixa no Financeiro).
 * Valor = o que falta na conta; chave derivada da do lançamento (reenvio não cobra duas vezes).
 */
export async function cobrarNoLancamento(
  admin: SupabaseClient,
  ator: Ator,
  comandaId: string,
  pagamento: PagamentoPdv | null,
  chaveLancamento: string,
  formasAceitas: string[],
): Promise<Cobranca> {
  if (!pagamento?.cobrarAgora) return null
  const { data: tot } = await admin.rpc('comanda_totais', { p_comanda: comandaId })
  const restante = Number((((tot as unknown[] | null) ?? [])[0] as { restante?: number } | undefined)?.restante ?? 0)
  if (restante <= 0.004) return { ok: true, troco: 0 }
  const p = await pagar(admin, ator,
    { id: comandaId, tipo: 'balcao', mesaNome: null, numero: null, senha: null, clienteNome: null },
    { forma: pagamento.escolha, valor: restante, recebido: pagamento.escolha === 'dinheiro' && pagamento.trocoPara ? pagamento.trocoPara : null, chave: chavePagamentoDoLancamento(chaveLancamento), observacao: null },
    formasAceitas, 'pdv')
  return p.ok ? { ok: true, troco: p.valor.troco ?? 0 } : { ok: false, erro: p.erro }
}
