import { describe, expect, it } from 'vitest'
import { whatsappCaiu, whatsappConectado } from './whatsapp-aviso'

const caida = { evolution_instance: 'inst', whatsapp_estado: 'close', whatsapp_caiu_em: '2026-11-05T16:23:13Z', whatsapp_alertado_em: '2026-11-05T16:31:05Z', whatsapp_desconexao_manual_em: null }

describe('whatsappConectado (Mensagens automáticas)', () => {
  it('Ponto 400: instância criada mas desconectada NÃO é conectada', () => {
    expect(whatsappConectado(caida)).toBe(false)
  })
  it('só "open" com instância conta', () => {
    expect(whatsappConectado({ ...caida, whatsapp_estado: 'open' })).toBe(true)
    expect(whatsappConectado({ ...caida, whatsapp_estado: 'connecting' })).toBe(false)
    expect(whatsappConectado({ ...caida, evolution_instance: null, whatsapp_estado: 'open' })).toBe(false)
    expect(whatsappConectado(null)).toBe(false)
  })
})

describe('whatsappCaiu (faixa do painel)', () => {
  it('loja em uso que caiu sozinha: mostra', () => {
    expect(whatsappCaiu(caida)).toBe(true)
  })
  it('caiu dias depois de uma desconexão manual antiga: mostra', () => {
    expect(whatsappCaiu({ ...caida, whatsapp_desconexao_manual_em: '2026-10-31T00:33:18Z' })).toBe(true)
  })
  it('conectada ou ainda tentando reconectar: não mostra', () => {
    expect(whatsappCaiu({ ...caida, whatsapp_estado: 'open' })).toBe(false)
    expect(whatsappCaiu({ ...caida, whatsapp_estado: 'connecting' })).toBe(false)
  })
  it('desconectou de propósito: não mostra', () => {
    expect(whatsappCaiu({ ...caida, whatsapp_caiu_em: null })).toBe(false)
    // O "close" do logout chegou logo depois do clique.
    expect(whatsappCaiu({ ...caida, whatsapp_desconexao_manual_em: '2026-11-05T16:20:00Z' })).toBe(false)
  })
  it('nunca conectou (sem instância, ou gerou o QR e não leu): não mostra', () => {
    expect(whatsappCaiu({ ...caida, evolution_instance: null })).toBe(false)
    expect(whatsappCaiu({ ...caida, whatsapp_alertado_em: null })).toBe(false)
    expect(whatsappCaiu(null)).toBe(false)
  })
})
