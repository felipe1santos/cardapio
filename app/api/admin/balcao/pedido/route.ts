import { NextResponse } from 'next/server'
import { contextoPresencial } from '@/lib/auth/presencial'
import { sanearItensLancamento } from '@/lib/lancamento-mesa'
import { ehUuid, sanearAberturaBalcao } from '@/lib/pdv-v2'
import { ESCOLHAS_PDV, lerPagamentoPdv } from '@/lib/pdv-pagamento'
import { abrirBalcao, buscarConta, fechar, lancar } from '@/lib/servicos/conta-presencial'
import { caixaFechadoParaCobrar, cobrarNoLancamento, ERRO_CAIXA_FECHADO } from '@/lib/servicos/balcao-cobranca'

/**
 * "Novo pedido" do Painel de pedidos (09/12/2026): atalho do balcão do PDV numa chamada só.
 *
 * Não é um caminho novo de pedido: abre o atendimento de balcão (abrirBalcao) e lança os itens
 * (lancar → comanda_lancar) com as MESMAS funções e regras do PDV — preço, frete, troco, canal e
 * impressão decididos no servidor. Cada etapa tem a sua chave (clique duplo e reenvio devolvem o
 * mesmo atendimento e o mesmo pedido). Se o lançamento falhar, o atendimento que ficou vazio é
 * fechado na hora, para não sobrar conta aberta sem pedido na Central de Balcão.
 *
 * GET  → formas de pagamento aceitas pela loja (o bloco de pagamento do modal).
 * POST → { cliente: { modalidade, nome, telefone?, entrega? }, itens[], pagamento, chaveConta, chaveLancamento }
 */
export async function GET() {
  const ctx = await contextoPresencial('balcao.lancar')
  if ('erro' in ctx) return ctx.erro
  const aceitas = ctx.loja.formasPagamento as string[]
  return NextResponse.json({ formas: ESCOLHAS_PDV.filter((f) => aceitas.includes(f)) }, { headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(request: Request) {
  const ctx = await contextoPresencial('balcao.lancar')
  if ('erro' in ctx) return ctx.erro
  if (!ctx.pode('balcao.abrir')) return NextResponse.json({ error: 'Sem permissão para abrir atendimento de balcão.' }, { status: 403 })
  const corpo = (await request.json().catch(() => null)) as Record<string, unknown> | null
  if (!corpo) return NextResponse.json({ error: 'Corpo inválido' }, { status: 400 })
  if (!ehUuid(corpo.chaveLancamento)) return NextResponse.json({ error: 'Operação sem identificador. Recarregue a tela.' }, { status: 400 })

  const cliente = corpo.cliente && typeof corpo.cliente === 'object' ? (corpo.cliente as Record<string, unknown>) : {}
  const abertura = sanearAberturaBalcao({ ...cliente, chave: corpo.chaveConta })
  if (!abertura.ok) return NextResponse.json({ error: abertura.erro }, { status: 400 })
  const saneado = sanearItensLancamento(corpo.itens)
  if (!saneado.ok) return NextResponse.json({ error: saneado.erro }, { status: 400 })
  const pagamento = lerPagamentoPdv(corpo.pagamento)
  if (!pagamento) return NextResponse.json({ error: 'Escolha a forma de pagamento.' }, { status: 400 })
  if (await caixaFechadoParaCobrar(ctx.admin, ctx.sessao.restauranteId, pagamento)) {
    return NextResponse.json({ error: ERRO_CAIXA_FECHADO, codigo: 'caixa_fechado' }, { status: 409 })
  }

  const ator = { restauranteId: ctx.sessao.restauranteId, userId: ctx.sessao.userId, nome: ctx.sessao.nome, papel: ctx.sessao.papel }
  const aberto = await abrirBalcao(ctx.admin, ator, abertura, 'pdv')
  if (!aberto.ok) return NextResponse.json({ error: aberto.erro, codigo: aberto.codigo }, { status: aberto.status })
  const comandaId = aberto.valor.id

  const r = await lancar(ctx.admin, ator, { comandaId }, saneado.itens, corpo.chaveLancamento as string, 'pdv', pagamento)
  if (!r.ok) {
    // Atendimento sem nenhum pedido: fecha (total zero) para não ficar pendurado na Central de Balcão.
    let contaDescartada = false
    const conta = await buscarConta(ctx.admin, ctx.sessao.restauranteId, comandaId).catch(() => null)
    if (conta && conta.status === 'aberta' && conta.pedidos.length === 0) {
      const f = await fechar(ctx.admin, ator, conta, 'pdv')
      contaDescartada = f.ok
      if (!f.ok) console.error(`[balcao/pedido] lançamento falhou e o atendimento ${comandaId} ficou aberto: ${f.erro}`)
    }
    return NextResponse.json({ error: r.erro, codigo: r.codigo, contaDescartada }, { status: r.status })
  }

  const cobranca = await cobrarNoLancamento(ctx.admin, ator, r.valor.comandaId, pagamento, corpo.chaveLancamento as string, ctx.loja.formasPagamento)
  return NextResponse.json({ ok: true, ...r.valor, senha: aberto.valor.senha, cobranca }, { status: r.valor.idempotente ? 200 : 201 })
}
