'use client'

import { useEffect, useState, useTransition } from 'react'
import { AUTH_FONTE, authAviso, authButton, authLink } from './auth-shell'
import { CampoFlutuante } from './login-cartao'
import { EscolhaPlano } from './escolha-plano'
import { regularizar } from '@/app/(auth)/assinar/regularizar'
import { PLANOS, type Plano } from '@/lib/assinatura/planos'

export interface ContaParaAssinar { nome: string; email: string; telefone: string }

/**
 * "Assinar agora" da conta que já existe (30/11/2026, pedido do dono): no painel (faixa "faltam X dias") e no login de
 * quem venceu. Passo 1: plano (mesmo cartão do "Adquirir acesso"). Passo 2: nome, e-mail e celular vêm da conta e podem
 * ser editados (valem só para a cobrança) + CPF/CNPJ. Passo 3: fatura do Asaas. Nunca cria usuário nem loja.
 */
export function ModalRegularizar({ conta, onFechar, onGerada, depoisDePagar }: {
  conta: ContaParaAssinar
  onFechar: () => void
  /** A cobrança foi gerada (o painel relê a faixa, que passa a mostrar "Pagar agora"). */
  onGerada?: (faturaUrl: string) => void
  depoisDePagar: string
}) {
  const [passo, setPasso] = useState<1 | 2 | 3>(1)
  const [plano, setPlano] = useState<Plano>('completo')
  const [erro, setErro] = useState<string | null>(null)
  const [fatura, setFatura] = useState<string | null>(null)
  const [enviando, iniciar] = useTransition()

  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onFechar() }
    document.addEventListener('keydown', esc)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', esc); document.body.style.overflow = overflow }
  }, [onFechar])

  function enviar(form: FormData) {
    setErro(null)
    iniciar(async () => {
      try {
        const r = await regularizar(form)
        if (!r.ok) { setErro(r.erro); return }
        setFatura(r.faturaUrl)
        setPasso(3)
        onGerada?.(r.faturaUrl)
      } catch {
        setErro('Não foi possível gerar a cobrança agora. Tente de novo em instantes.')
      }
    })
  }

  const titulo = passo === 1 ? 'Escolha o plano' : passo === 2 ? 'Dados da cobrança' : 'Cobrança gerada'

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[rgba(1,30,91,0.55)] p-[16px]" style={{ fontFamily: AUTH_FONTE }} onClick={(e) => { if (e.target === e.currentTarget) onFechar() }}>
      <div role="dialog" aria-modal="true" aria-labelledby="regularizar-titulo" className="relative max-h-[calc(100dvh-32px)] w-full max-w-[460px] overflow-y-auto rounded-[8px] bg-white p-[24px] text-left shadow-[0_24px_64px_rgba(15,23,42,0.25)] sm:p-[28px]" data-testid="regularizar-modal">
        <button type="button" onClick={onFechar} aria-label="Fechar" className="absolute right-[12px] top-[12px] flex h-[36px] w-[36px] items-center justify-center rounded-full text-[#6B7280] hover:bg-[#F3F4F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0165AD]">
          <svg viewBox="0 0 24 24" className="h-[20px] w-[20px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>

        <p className="text-center text-[24px] font-extrabold leading-none tracking-[-0.03em] text-[#0165AD]">menuzia</p>
        <h2 id="regularizar-titulo" className="mt-[14px] text-center text-[20px] font-bold uppercase leading-[26px] tracking-[0.01em] text-[#1F2937]">{titulo}</h2>

        {passo === 1 && (
          <>
            <p className="mt-[8px] text-center text-[14px] leading-[20px] text-[#6B7280]">Assinatura da sua conta atual: mesmo usuário, mesma senha e a mesma loja.</p>
            <EscolhaPlano plano={plano} setPlano={setPlano} onEscolher={() => setPasso(2)} />
          </>
        )}

        {passo === 2 && (
          <form action={enviar} className="mt-[8px] space-y-[18px]">
            <p className="text-center text-[14px] leading-[20px] text-[#6B7280]">
              Plano <strong className="text-[#1F2937]">{PLANOS[plano].nome}</strong> · R$ {PLANOS[plano].valor}/mês ·{' '}
              <button type="button" onClick={() => setPasso(1)} className={authLink}>trocar</button>
            </p>
            <input type="hidden" name="plano" value={plano} />
            {erro && <p role="alert" className={authAviso.erro}>{erro}</p>}
            <CampoFlutuante id="reg-nome" rotulo="Nome na cobrança *" name="nome" type="text" required maxLength={80} autoComplete="name" defaultValue={conta.nome} />
            <CampoFlutuante id="reg-email" rotulo="E-mail da cobrança *" name="email" type="email" required autoComplete="email" autoCapitalize="none" defaultValue={conta.email} />
            <div className="grid gap-[18px] sm:grid-cols-2">
              <CampoFlutuante id="reg-tel" rotulo="Celular / WhatsApp *" name="telefone" type="tel" required inputMode="numeric" autoComplete="tel" defaultValue={conta.telefone} />
              <CampoFlutuante id="reg-doc" rotulo="CPF ou CNPJ *" name="documento" type="text" required inputMode="numeric" autoFocus />
            </div>
            <button type="submit" disabled={enviando} className={`${authButton} disabled:cursor-wait`} data-testid="regularizar-enviar">
              {enviando ? 'Gerando a cobrança…' : 'Gerar cobrança'}
            </button>
            <p className="text-[12px] leading-[17px] text-[#6B7280]">
              Esses dados valem só para a cobrança. Seu login, sua senha e sua loja continuam os mesmos.
            </p>
          </form>
        )}

        {passo === 3 && fatura && (
          <div className="mt-[16px] space-y-[16px]">
            <p className={authAviso.ok}>Pronto! Pague por Pix, boleto ou cartão. {depoisDePagar}</p>
            <a href={fatura} target="_blank" rel="noopener noreferrer" className={`${authButton} flex items-center justify-center`} data-testid="regularizar-pagar">Pagar agora</a>
          </div>
        )}
      </div>
    </div>
  )
}
