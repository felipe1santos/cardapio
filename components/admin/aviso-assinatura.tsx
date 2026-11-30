'use client'

import { useCallback, useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import { useLeituraPeriodica } from '@/lib/leitura-periodica'
import type { AvisoAssinatura } from '@/lib/assinatura/aviso'
import { ModalRegularizar, type ContaParaAssinar } from '@/components/auth/modal-regularizar'

/**
 * Faixa no topo do painel (03/11/2026): mensalidade vencida dentro da carência de 5 dias. Lê 1× ao abrir e a cada 30 min
 * com a aba visível; funcionário e loja sem assinatura recebem nada. Some sozinha quando o pagamento entra.
 * 30/11: também "faltam X dias" (acesso grátis/data definida, 7 dias antes) com "Assinar agora" — o modal assina a conta
 * atual, sem cadastro novo — ou "Pagar agora" quando a cobrança já foi gerada.
 */
const LEITURA_MS = 30 * 60_000
const dataCurta = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit' })
const quando = (dias: number) => (dias <= 0 ? 'hoje' : dias === 1 ? 'amanhã' : `em ${dias} dias`)
const botao = 'rounded-[3px] bg-[#92400E] px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-white hover:bg-[#78350F]'

export function AvisoAssinatura() {
  const [aviso, setAviso] = useState<AvisoAssinatura | null>(null)
  const [conta, setConta] = useState<ContaParaAssinar | null>(null)
  const [modal, setModal] = useState(false)
  const ler = useCallback(() => {
    fetch('/api/admin/assinatura/aviso', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((j) => { setAviso(j?.aviso ?? null); setConta(j?.conta ?? null) }).catch(() => {})
  }, [])
  useLeituraPeriodica(ler, LEITURA_MS)
  const fechar = useCallback(() => setModal(false), [])
  // Cobrança gerada no modal: a faixa troca para "Pagar agora" sem esperar a próxima leitura.
  const gerada = useCallback((faturaUrl: string) => setAviso((a) => (a ? { ...a, faturaUrl } : a)), [])
  if (!aviso) return null

  const texto = aviso.tipo === 'vencendo'
    ? `Seu acesso termina ${quando(aviso.dias)} (${dataCurta(aviso.ateIso)}). ${aviso.faturaUrl ? 'Sua cobrança já foi gerada: pague para continuar usando o sistema.' : 'Assine para continuar usando o sistema.'}`
    : `Sua assinatura precisa ser regularizada: pagamento pendente. O acesso continua até ${dataCurta(aviso.ateIso)}.`

  return (
    <>
      <div role="status" data-testid="aviso-assinatura" className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-[#F59E0B] bg-[#FEF3C7] px-4 py-2 text-[13px] leading-[18px] text-[#92400E]">
        <AlertTriangle className="h-4 w-4 flex-shrink-0" aria-hidden />
        <span className="min-w-0 flex-1">{texto}</span>
        {aviso.faturaUrl && <a href={aviso.faturaUrl} target="_blank" rel="noreferrer" className={botao} data-testid="aviso-assinatura-pagar">Pagar agora</a>}
        {!aviso.faturaUrl && aviso.tipo === 'vencendo' && conta && (
          <button type="button" onClick={() => setModal(true)} className={botao} data-testid="aviso-assinatura-assinar">Assinar agora</button>
        )}
      </div>
      {modal && conta && (
        <ModalRegularizar conta={conta} onFechar={fechar} onGerada={gerada} depoisDePagar="Com o pagamento confirmado, a faixa some e o acesso é renovado sozinho." />
      )}
    </>
  )
}
