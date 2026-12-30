import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { AvisoWhatsapp } from './aviso-whatsapp'

afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

describe('AvisoWhatsapp', () => {
  it('caiu: mostra a faixa com o caminho para reconectar', () => {
    render(<AvisoWhatsapp caiu podeReconectar pathname="/admin/pedidos" />)
    expect(screen.getByTestId('aviso-whatsapp').textContent).toContain('WhatsApp desconectado')
    expect(screen.getByTestId('aviso-whatsapp-reconectar').getAttribute('href')).toBe('/admin/integracoes?abrir=whatsapp')
  })
  it('conectado, sem permissão ou já em Integrações: nada', () => {
    const { container, rerender } = render(<AvisoWhatsapp caiu={false} podeReconectar pathname="/admin/pedidos" />)
    expect(container.innerHTML).toBe('')
    rerender(<AvisoWhatsapp caiu podeReconectar={false} pathname="/admin/pedidos" />)
    expect(container.innerHTML).toBe('')
    rerender(<AvisoWhatsapp caiu podeReconectar pathname="/admin/integracoes" />)
    expect(container.innerHTML).toBe('')
  })
  it('regra de custo: não faz requisição nem cria relógio, mesmo redesenhando 50 vezes', () => {
    const f = vi.fn()
    vi.stubGlobal('fetch', f)
    const relogio = vi.spyOn(globalThis, 'setInterval')
    const { rerender } = render(<AvisoWhatsapp caiu podeReconectar pathname="/admin/pedidos" />)
    for (let i = 0; i < 50; i++) rerender(<AvisoWhatsapp caiu podeReconectar pathname={`/admin/t${i}`} />)
    expect(f).not.toHaveBeenCalled()
    expect(relogio).not.toHaveBeenCalled()
  })
})
