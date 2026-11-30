import { describe, expect, it } from 'vitest'
import { avisoDaAssinatura, avisoDeFimDoAcesso } from './aviso'

/** 03/11/2026: faixa no topo do painel quando a mensalidade venceu e a loja está na carência (ou o Asaas avisou atraso). */
const agora = Date.parse('2026-12-04T15:00:00Z')
describe('avisoDaAssinatura', () => {
  it('venceu e ainda dentro da validade (carência) → aviso com a data limite e a fatura', () => {
    const a = avisoDaAssinatura({ status: 'em_dia', proximoVencimento: '2026-12-02', acessoExpiraEm: '2026-12-08T02:59:59.000Z', faturaUrl: 'https://f' }, agora)
    expect(a).toEqual({ tipo: 'carencia', ateIso: '2026-12-08T02:59:59.000Z', faturaUrl: 'https://f' })
  })
  it('Asaas marcou atrasada → aviso mesmo antes do vencimento calculado', () => {
    expect(avisoDaAssinatura({ status: 'atrasada', proximoVencimento: '2026-12-10', acessoExpiraEm: '2026-12-15T02:59:59.000Z', faturaUrl: null }, agora)?.tipo).toBe('carencia')
  })
  it('em dia e antes do vencimento, vitalícia, ou sem assinatura → sem aviso', () => {
    expect(avisoDaAssinatura({ status: 'em_dia', proximoVencimento: '2026-12-10', acessoExpiraEm: '2027-01-15T02:59:59.000Z', faturaUrl: null }, agora)).toBeNull()
    expect(avisoDaAssinatura({ status: 'em_dia', proximoVencimento: '2026-12-02', acessoExpiraEm: null, faturaUrl: null }, agora)).toBeNull()
    expect(avisoDaAssinatura(null, agora)).toBeNull()
  })
  it('cancelada → sem aviso de carência (quem cancelou não é cobrado pelo painel)', () => {
    expect(avisoDaAssinatura({ status: 'cancelada', proximoVencimento: '2026-12-02', acessoExpiraEm: '2026-12-08T02:59:59.000Z', faturaUrl: null }, agora)).toBeNull()
  })
})

/**
 * 30/11/2026 (pedido do dono): loja com acesso grátis ou com data definida (sem assinatura paga) vê no topo do painel,
 * a partir de 7 dias antes do fim, quantos dias faltam e o botão para assinar a conta que já tem (sem cadastro novo).
 */
describe('avisoDeFimDoAcesso', () => {
  const hoje = Date.parse('2026-11-30T13:00:00Z') // 30/11 10h em São Paulo
  const fim2dez = '2026-12-03T02:59:59.000Z' // 02/12 23:59:59 em São Paulo
  it('sem assinatura e faltando 2 dias → aviso "vencendo" com os dias e sem fatura (botão Assinar)', () => {
    expect(avisoDeFimDoAcesso(fim2dez, null, hoje)).toEqual({ tipo: 'vencendo', ateIso: fim2dez, dias: 2, faturaUrl: null })
  })
  it('acaba hoje → 0 dias; faltando exatamente 7 dias → aviso; 8 dias → nada', () => {
    expect(avisoDeFimDoAcesso('2026-12-01T02:59:59.000Z', null, hoje)).toMatchObject({ dias: 0 })
    expect(avisoDeFimDoAcesso('2026-12-08T02:59:59.000Z', null, hoje)).toMatchObject({ dias: 7 })
    expect(avisoDeFimDoAcesso('2026-12-09T02:59:59.000Z', null, hoje)).toBeNull()
  })
  it('sem validade (vitalícia) ou já vencida → nada', () => {
    expect(avisoDeFimDoAcesso(null, null, hoje)).toBeNull()
    expect(avisoDeFimDoAcesso('2026-11-30T12:00:00.000Z', null, hoje)).toBeNull()
  })
  it('assinatura criada e ainda não paga → aviso com a fatura (botão Pagar agora)', () => {
    const a = { status: 'aguardando' as const, proximoVencimento: '2026-12-02', acessoExpiraEm: fim2dez, faturaUrl: 'https://www.asaas.com/i/x' }
    expect(avisoDeFimDoAcesso(fim2dez, a, hoje)).toEqual({ tipo: 'vencendo', ateIso: fim2dez, dias: 2, faturaUrl: 'https://www.asaas.com/i/x' })
  })
  it('cancelada → volta a oferecer a assinatura (sem fatura antiga)', () => {
    const a = { status: 'cancelada' as const, proximoVencimento: null, acessoExpiraEm: fim2dez, faturaUrl: 'https://www.asaas.com/i/velha' }
    expect(avisoDeFimDoAcesso(fim2dez, a, hoje)?.faturaUrl).toBeNull()
  })
  it('cliente pagante (em dia ou atrasada) → nada: o aviso de carência e o Asaas cuidam', () => {
    expect(avisoDeFimDoAcesso(fim2dez, { status: 'em_dia', proximoVencimento: '2026-12-02', acessoExpiraEm: fim2dez, faturaUrl: null }, hoje)).toBeNull()
    expect(avisoDeFimDoAcesso(fim2dez, { status: 'atrasada', proximoVencimento: '2026-11-28', acessoExpiraEm: fim2dez, faturaUrl: null }, hoje)).toBeNull()
  })
})
