'use client'

import { authButton } from './auth-shell'
import { BENEFICIOS, PLANOS, type Plano } from '@/lib/assinatura/planos'

/**
 * Passo "Escolha o plano" (02/11/2026): chave Básico | Completo e o cartão do plano no desenho da seção de preços do
 * site. Usado no "Adquirir acesso" (conta nova) e no "Assinar agora" da conta que já existe (30/11).
 */
export function EscolhaPlano({ plano, setPlano, onEscolher }: { plano: Plano; setPlano: (p: Plano) => void; onEscolher: () => void }) {
  const b = BENEFICIOS[plano]
  const completo = plano === 'completo'
  return (
    <>
      {/* Chave Básico | Completo */}
      <div role="tablist" aria-label="Plano" className="mx-auto mt-[18px] flex w-fit rounded-full bg-[#E6F1FA] p-[4px]">
        {(Object.keys(PLANOS) as Plano[]).map((p) => {
          const ativo = plano === p
          return (
            <button
              key={p}
              type="button"
              role="tab"
              aria-selected={ativo}
              onClick={() => setPlano(p)}
              data-testid={`adquirir-chave-${p}`}
              className={`h-[36px] rounded-full px-[18px] text-[14px] font-bold transition-colors ${ativo ? 'bg-[#0165AD] text-white shadow-[0_2px_4px_rgba(1,101,173,0.25)]' : 'text-[#0165AD] hover:bg-white'}`}
            >
              {p === 'basico' ? 'Básico' : 'Completo'}
            </button>
          )
        })}
      </div>

      {/* Cartão do plano, no desenho do site: valor grande, descrição, lista com check, condição, botão cheio. */}
      <article className={`relative mt-[18px] rounded-[8px] border p-[20px] ${completo ? 'border-[#0165AD] bg-[#0165AD] text-white' : 'border-[#C4C9D0] bg-white text-[#1F2937]'}`} data-testid={`adquirir-cartao-${plano}`}>
        {completo && <p className="mb-[10px] w-fit rounded-[3px] bg-[#FFD21F] px-[10px] py-[3px] text-[12px] font-extrabold text-[#0E1D3F]">Mais completo</p>}
        <h3 className="text-[18px] font-bold leading-[24px]">{PLANOS[plano].nome}</h3>
        <p className="mt-[6px] flex items-start leading-none">
          <span className={`mr-[4px] mt-[8px] text-[16px] font-bold ${completo ? 'text-[#FFD21F]' : 'text-[#0165AD]'}`}>R$</span>
          <span className="text-[52px] font-extrabold tracking-[-0.03em]">{PLANOS[plano].valor}</span>
          <span className={`ml-[4px] self-end pb-[8px] text-[14px] font-bold ${completo ? 'text-[#DCE5F7]' : 'text-[#6B7280]'}`}>/mês</span>
        </p>
        {completo ? (
          <p className="mt-[10px] text-[14px] leading-[20px] text-[#DCE5F7]">
            <span className="mb-[6px] block w-fit rounded-[3px] bg-[#FFD21F] px-[9px] py-[1px] font-extrabold text-[#0E1D3F]">Tudo do Básico</span>
            + automação no WhatsApp e gestão financeira.
          </p>
        ) : (
          <p className="mt-[10px] text-[14px] leading-[20px] text-[#4B5563]">{b.descricao}</p>
        )}
        {completo && <p className="mt-[14px] text-[14px] font-bold">Tudo o que está no plano Básico, mais:</p>}
        <ul className="mt-[10px] space-y-[6px]">
          {b.itens.map((item) => (
            <li key={item} className="flex items-start gap-[8px] text-[14px] leading-[20px]">
              <svg viewBox="0 0 24 24" className={`mt-[2px] h-[16px] w-[16px] flex-none ${completo ? 'text-[#FFD21F]' : 'text-[#0165AD]'}`} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12l5 5L19 7" /></svg>
              {item}
            </li>
          ))}
        </ul>
        <p className={`mt-[14px] text-[13px] font-semibold ${completo ? 'text-[#DCE5F7]' : 'text-[#6B7280]'}`}>{b.condicao}</p>
        <button
          type="button"
          onClick={onEscolher}
          data-testid="adquirir-escolher"
          className={completo ? `${authButton} mt-[16px] bg-[#FFD21F] text-[#0E1D3F] shadow-none hover:bg-[#FFC800]` : `${authButton} mt-[16px]`}
        >
          {completo ? 'Quero o Completo' : 'Quero o Básico'}
        </button>
      </article>
    </>
  )
}
