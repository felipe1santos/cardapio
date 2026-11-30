import { describe, expect, it, vi } from 'vitest'
import { regularizarAssinatura, validarRegularizar, vencimentoDaPrimeira, type DepsRegularizar } from './regularizar'

/**
 * 30/11/2026 (pedido do dono): quem já tem conta (acesso grátis ou com data) assina pelo painel — ou pelo login, se já
 * venceu — sem criar usuário nem loja novos. A assinatura nasce amarrada à loja atual; o webhook renova essa conta.
 */
const dados = { plano: 'completo' as const, nome: 'Ferraz', email: 'ferraz@x.com', telefone: '11999998888', documento: '52998224725' }
const agora = new Date('2026-11-30T13:00:00Z')

function cenario(opcoes: { conta?: Awaited<ReturnType<DepsRegularizar['buscarConta']>>; existente?: Awaited<ReturnType<DepsRegularizar['buscarAssinatura']>>; semFatura?: boolean; falhaAoGravar?: boolean } = {}) {
  const deps: DepsRegularizar = {
    buscarConta: vi.fn(async () => (opcoes.conta === undefined ? { restauranteId: 'r1', papel: 'dono', nomeLoja: 'Ferrazburg', acessoExpiraEm: '2026-12-03T02:59:59.000Z' } : opcoes.conta)),
    buscarAssinatura: vi.fn(async () => opcoes.existente ?? null),
    criarCliente: vi.fn(async () => 'cus_1'),
    criarAssinatura: vi.fn(async () => 'sub_novo'),
    primeiraCobranca: vi.fn(async () => (opcoes.semFatura ? null : { id: 'pay_1', vencimento: '2026-12-02', faturaUrl: 'https://www.asaas.com/i/pay_1' })),
    cancelarAssinatura: vi.fn(async () => true),
    gravarAssinatura: vi.fn(async () => { if (opcoes.falhaAoGravar) throw new Error('banco') }),
    agora: () => agora,
  }
  return deps
}

describe('validarRegularizar', () => {
  it('aceita os dados editáveis (nome, e-mail, celular, CPF/CNPJ) e o plano', () => {
    expect(validarRegularizar({ plano: 'basico', nome: ' Ana ', email: 'ANA@X.COM', telefone: '(11) 99999-8888', documento: '529.982.247-25' }))
      .toEqual({ ok: true, dados: { plano: 'basico', nome: 'Ana', email: 'ana@x.com', telefone: '11999998888', documento: '52998224725' } })
  })
  it('recusa campo vazio, e-mail, celular ou documento inválido, plano desconhecido', () => {
    expect(validarRegularizar({ ...dados, nome: '' }).ok).toBe(false)
    expect(validarRegularizar({ ...dados, email: 'x' }).ok).toBe(false)
    expect(validarRegularizar({ ...dados, telefone: '123' }).ok).toBe(false)
    expect(validarRegularizar({ ...dados, documento: '11111111111' }).ok).toBe(false)
    expect(validarRegularizar({ ...dados, plano: 'ouro' }).ok).toBe(false)
  })
})

describe('vencimentoDaPrimeira', () => {
  it('acesso ainda valendo → vence no dia em que o acesso acaba (paga antes e não perde os dias grátis)', () => {
    expect(vencimentoDaPrimeira('2026-12-03T02:59:59.000Z', agora)).toBe('2026-12-02')
  })
  it('acesso já vencido ou sem validade → vence hoje', () => {
    expect(vencimentoDaPrimeira('2026-11-20T02:59:59.000Z', agora)).toBe('2026-11-30')
    expect(vencimentoDaPrimeira(null, agora)).toBe('2026-11-30')
  })
})

describe('regularizarAssinatura', () => {
  it('cria cliente e assinatura no Asaas e grava amarrada à loja atual (sem usuário nem loja novos)', async () => {
    const deps = cenario()
    expect(await regularizarAssinatura('u1', dados, deps)).toEqual({ ok: true, faturaUrl: 'https://www.asaas.com/i/pay_1' })
    expect(deps.criarCliente).toHaveBeenCalledWith({ nome: 'Ferraz', email: 'ferraz@x.com', celular: '11999998888', documento: '52998224725', referencia: 'u1' })
    expect(deps.criarAssinatura).toHaveBeenCalledWith({ clienteId: 'cus_1', valor: 149, vencimento: '2026-12-02', descricao: 'Menuzia Completo — Ferrazburg', referencia: 'u1' })
    expect(deps.gravarAssinatura).toHaveBeenCalledWith(expect.objectContaining({
      usuario_id: 'u1', restaurante_id: 'r1', plano: 'completo', valor: 149, documento: '52998224725', asaas_cliente_id: 'cus_1', asaas_assinatura_id: 'sub_novo',
      status: 'aguardando', ultima_cobranca_id: 'pay_1', ultima_fatura_url: 'https://www.asaas.com/i/pay_1', proximo_vencimento: '2026-12-02',
    }))
  })
  it('só o dono de uma loja pode assinar', async () => {
    expect((await regularizarAssinatura('u1', dados, cenario({ conta: null }))).ok).toBe(false)
    expect((await regularizarAssinatura('u1', dados, cenario({ conta: { restauranteId: 'r1', papel: 'atendente', nomeLoja: 'x', acessoExpiraEm: null } }))).ok).toBe(false)
    const semLoja = cenario({ conta: { restauranteId: null, papel: 'dono', nomeLoja: 'x', acessoExpiraEm: null } })
    expect((await regularizarAssinatura('u1', dados, semLoja)).ok).toBe(false)
    expect(semLoja.criarCliente).not.toHaveBeenCalled()
  })
  it('clicou duas vezes (mesmo plano, aguardando) → devolve a mesma fatura, sem cobrança nova', async () => {
    const deps = cenario({ existente: { plano: 'completo', status: 'aguardando', asaasAssinaturaId: 'sub_velho', faturaUrl: 'https://www.asaas.com/i/velha' } })
    expect(await regularizarAssinatura('u1', dados, deps)).toEqual({ ok: true, faturaUrl: 'https://www.asaas.com/i/velha' })
    expect(deps.criarAssinatura).not.toHaveBeenCalled()
  })
  it('trocou de plano antes de pagar → cria a nova, grava e só então cancela a antiga no Asaas', async () => {
    const deps = cenario({ existente: { plano: 'basico', status: 'aguardando', asaasAssinaturaId: 'sub_velho', faturaUrl: 'https://www.asaas.com/i/velha' } })
    expect(await regularizarAssinatura('u1', dados, deps)).toEqual({ ok: true, faturaUrl: 'https://www.asaas.com/i/pay_1' })
    expect(deps.gravarAssinatura).toHaveBeenCalled()
    expect(deps.cancelarAssinatura).toHaveBeenCalledWith('sub_velho')
  })
  it('já em dia → recusa; atrasada → devolve a fatura em aberto', async () => {
    expect((await regularizarAssinatura('u1', dados, cenario({ existente: { plano: 'basico', status: 'em_dia', asaasAssinaturaId: 's', faturaUrl: null } }))).ok).toBe(false)
    expect(await regularizarAssinatura('u1', dados, cenario({ existente: { plano: 'basico', status: 'atrasada', asaasAssinaturaId: 's', faturaUrl: 'https://www.asaas.com/i/atrasada' } })))
      .toEqual({ ok: true, faturaUrl: 'https://www.asaas.com/i/atrasada' })
  })
  it('cancelada → assina de novo (cria outra)', async () => {
    const deps = cenario({ existente: { plano: 'basico', status: 'cancelada', asaasAssinaturaId: 'sub_velho', faturaUrl: null } })
    expect((await regularizarAssinatura('u1', dados, deps)).ok).toBe(true)
    expect(deps.criarAssinatura).toHaveBeenCalled()
    expect(deps.cancelarAssinatura).not.toHaveBeenCalled()
  })
  it('falhou depois de criar no Asaas → cancela a assinatura criada (não fica cobrando sem registro)', async () => {
    const deps = cenario({ falhaAoGravar: true })
    expect((await regularizarAssinatura('u1', dados, deps)).ok).toBe(false)
    expect(deps.cancelarAssinatura).toHaveBeenCalledWith('sub_novo')
    const semFatura = cenario({ semFatura: true })
    expect((await regularizarAssinatura('u1', dados, semFatura)).ok).toBe(false)
    expect(semFatura.cancelarAssinatura).toHaveBeenCalledWith('sub_novo')
    expect(semFatura.gravarAssinatura).not.toHaveBeenCalled()
  })
})
