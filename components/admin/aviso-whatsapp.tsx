import Link from 'next/link'
import { AlertTriangle } from 'lucide-react'

/**
 * Faixa do painel: o WhatsApp da loja caiu sozinho (30/12/2026; muda a regra de 28/10 de não avisar a loja). Só desenha:
 * o dado vem de carona no estado da sessão que o layout já lê (/api/sessao/estado). Sem fetch, sem relógio próprio.
 */
export function AvisoWhatsapp({ caiu, podeReconectar, pathname }: { caiu: boolean; podeReconectar: boolean; pathname: string }) {
  // Em Integrações a pessoa já está no lugar de reconectar, e a tela mostra o estado ao vivo.
  if (!caiu || !podeReconectar || pathname.startsWith('/admin/integracoes')) return null
  return (
    <div role="status" data-testid="aviso-whatsapp" className="flex flex-shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-[#F59E0B] bg-[#FEF3C7] px-4 py-2 text-[13px] leading-[18px] text-[#92400E]">
      <AlertTriangle className="h-4 w-4 flex-shrink-0" aria-hidden />
      <span className="min-w-0 flex-1"><strong className="font-semibold">WhatsApp desconectado:</strong> clientes não recebem o código de login nem os avisos do pedido.</span>
      <Link href="/admin/integracoes?abrir=whatsapp" prefetch={false} className="rounded-[3px] bg-[#92400E] px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-white hover:bg-[#78350F]" data-testid="aviso-whatsapp-reconectar">Reconectar</Link>
    </div>
  )
}
