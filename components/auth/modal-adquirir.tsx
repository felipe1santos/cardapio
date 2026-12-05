'use client'

import { useCallback, useEffect, useState } from 'react'
import { AUTH_FONTE, authLink } from './auth-shell'
import { CamposAssinatura } from './campos-assinatura'
import { EscolhaPlano } from './escolha-plano'
import { PLANOS, type Plano } from '@/lib/assinatura/planos'

/**
 * "Adquirir acesso" no login (pedido do dono, 02/11/2026): ao clicar, um realce amarelo acende atrás do link e
 * abre um modal no centro da tela. Passo 1: chave no topo alterna Básico/Completo e mostra o cartão do plano,
 * no desenho da seção de preços do site (www.menuzia.com.br) com as cores do login. Passo 2: dados do lojista.
 * O envio vai para a fatura do Asaas (docs/ASSINATURA-ASAAS.md).
 *
 * `passoInicial`/`planoInicial`/`erro` vêm da URL quando o servidor devolve um erro: o modal reabre onde estava.
 */
export function ModalAdquirir({ passoInicial = 0, planoInicial = 'completo', erro = null }: { passoInicial?: 0 | 1 | 2; planoInicial?: Plano; erro?: string | null }) {
  const [passo, setPasso] = useState<0 | 1 | 2>(passoInicial)
  const [plano, setPlano] = useState<Plano>(planoInicial)
  const [realce, setRealce] = useState(false)

  const fechar = useCallback(() => setPasso(0), [])

  useEffect(() => {
    if (passo === 0) return
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') fechar() }
    document.addEventListener('keydown', esc)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', esc); document.body.style.overflow = overflow }
  }, [passo, fechar])

  function abrir() {
    setRealce(true)
    window.setTimeout(() => { setPasso(1); setRealce(false) }, 180)
  }

  return (
    <>
      <button
        type="button"
        onClick={abrir}
        data-testid="login-adquirir-acesso"
        className={`${authLink} relative inline-block rounded-[4px] px-[6px] py-[2px] transition-colors duration-150 ${realce ? 'bg-[#FFD21F] text-[#0E1D3F]' : 'bg-transparent'}`}
      >
        Adquirir acesso
      </button>

      {passo > 0 && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[rgba(1,30,91,0.55)] p-[16px]" style={{ fontFamily: AUTH_FONTE }} onClick={(e) => { if (e.target === e.currentTarget) fechar() }}>
          <div role="dialog" aria-modal="true" aria-labelledby="adquirir-titulo" className={`relative max-h-[calc(100dvh-32px)] w-full ${passo === 2 ? 'max-w-[680px]' : 'max-w-[460px]'} overflow-y-auto rounded-[8px] bg-white p-[24px] shadow-[0_24px_64px_rgba(15,23,42,0.25)] sm:p-[28px]`} data-testid="adquirir-modal">
            <button type="button" onClick={fechar} aria-label="Fechar" className={`absolute right-[12px] top-[12px] z-[1] flex h-[36px] w-[36px] items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 ${passo === 2 ? 'text-white hover:bg-white/15 focus-visible:ring-white' : 'text-[#6B7280] hover:bg-[#F3F4F6] focus-visible:ring-[#0165AD]'}`}>
              <svg viewBox="0 0 24 24" className="h-[20px] w-[20px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
            </button>

            {/* Passo 2 (pedido do dono, 04/12/2026): faixa verde no topo explica o que é este formulário —
                quem chega do site (botão de plano) já deixou nome e WhatsApp lá e precisa entender o próximo passo. */}
            {passo === 2 && (
              <div className="-mx-[24px] -mt-[24px] mb-[20px] flex items-center justify-center gap-[10px] bg-[#16A34A] px-[56px] py-[14px] text-left text-[14px] font-semibold leading-[20px] text-white sm:-mx-[28px] sm:-mt-[28px]" data-testid="adquirir-aviso-topo">
                <svg viewBox="0 0 24 24" className="h-[20px] w-[20px] flex-none" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6l7-3z" /><path d="M9 12l2 2 4-4" /></svg>
                <span>Preencha as informações abaixo para criar seu acesso e prosseguir para o pagamento.</span>
              </div>
            )}

            {passo === 1 && (
              <>
                <p className="text-center text-[24px] font-extrabold leading-none tracking-[-0.03em] text-[#0165AD]">menuzia</p>
                <h2 id="adquirir-titulo" className="mt-[14px] text-center text-[20px] font-bold uppercase leading-[26px] tracking-[0.01em] text-[#1F2937]">
                  Escolha o plano
                </h2>
                <EscolhaPlano plano={plano} setPlano={setPlano} onEscolher={() => setPasso(2)} />
              </>
            )}

            {/* Passo 2 (pedido do dono, 04/12/2026): logomarca à esquerda e, ao lado, o que acontece depois do pagamento;
                "trocar" o plano virou ícone de troca. */}
            {passo === 2 && (
              <>
                <div className="flex items-center gap-[14px]" data-testid="adquirir-cabecalho">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/icon-192.png" alt="Menuzia" width={56} height={56} className="h-[56px] w-[56px] flex-none rounded-full" />
                  <h2 id="adquirir-titulo" className="text-[14px] font-semibold leading-[20px] text-[#1F2937]">
                    Assim que fizer o pagamento, você recebe acesso automático ao sistema e a confirmação das credenciais de acesso no seu e-mail e também no WhatsApp.
                  </h2>
                </div>
                <p className="mt-[14px] flex items-center justify-center gap-[6px] text-center text-[14px] leading-[20px] text-[#6B7280]">
                  <span>Plano <strong className="text-[#1F2937]">{PLANOS[plano].nome}</strong> · R$ {PLANOS[plano].valor}/mês</span>
                  <button type="button" onClick={() => setPasso(1)} aria-label="Trocar plano" title="Trocar plano" data-testid="adquirir-trocar-plano" className="flex h-[32px] w-[32px] items-center justify-center rounded-full text-[#0165AD] hover:bg-[#E0F2FE] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0165AD]">
                    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M17 3l4 4-4 4" /><path d="M3 7h18" /><path d="M7 21l-4-4 4-4" /><path d="M21 17H3" /></svg>
                  </button>
                </p>
                <div className="mt-[20px]">
                  <CamposAssinatura plano={plano} origem="login" erro={erro} />
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  )
}
