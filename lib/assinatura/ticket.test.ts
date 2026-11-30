import { describe, expect, it } from 'vitest'
import { criarTicketRegularizar, lerTicketRegularizar } from './ticket'

/**
 * 30/11/2026: o dono com acesso vencido acertou usuário e senha, mas a sessão é encerrada. O ticket (cookie httpOnly,
 * 15 min) prova só isso: "esta pessoa acabou de entrar como este usuário" — e serve só para gerar a cobrança dele.
 */
const SEGREDO = 'segredo-de-teste-com-tamanho-suficiente'
const U = '0f8fad5b-d9cb-469f-a165-70867728950e'
const t0 = Date.parse('2026-11-30T13:00:00Z')

describe('ticket de regularização', () => {
  it('ida e volta dentro de 15 min', () => {
    const t = criarTicketRegularizar(U, t0, SEGREDO)
    expect(lerTicketRegularizar(t, t0 + 14 * 60_000, SEGREDO)).toBe(U)
  })
  it('vencido, adulterado, de outro segredo ou lixo → null', () => {
    const t = criarTicketRegularizar(U, t0, SEGREDO)
    expect(lerTicketRegularizar(t, t0 + 16 * 60_000, SEGREDO)).toBeNull()
    expect(lerTicketRegularizar(t.replace(U, '1f8fad5b-d9cb-469f-a165-70867728950e'), t0, SEGREDO)).toBeNull()
    const [id, , mac] = t.split('.')
    expect(lerTicketRegularizar(`${id}.${t0 + 999 * 60_000}.${mac}`, t0, SEGREDO)).toBeNull()
    expect(lerTicketRegularizar(t, t0, 'outro-segredo-qualquer-bem-comprido')).toBeNull()
    expect(lerTicketRegularizar('x', t0, SEGREDO)).toBeNull()
    expect(lerTicketRegularizar(undefined, t0, SEGREDO)).toBeNull()
  })
  it('sem segredo não emite nem aceita', () => {
    expect(() => criarTicketRegularizar(U, t0, '')).toThrow()
    expect(lerTicketRegularizar(criarTicketRegularizar(U, t0, SEGREDO), t0, '')).toBeNull()
  })
})
