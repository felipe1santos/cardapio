import { hojeSaoPaulo } from './planos'

/**
 * Aviso de assinatura no topo do painel (03/11/2026, regra do dono): a mensalidade venceu e a loja está na carência
 * (ou o Asaas já marcou "atrasada") → "Sua assinatura precisa ser regularizada", com a data limite e a fatura.
 * Vitalícia (sem validade), em dia antes do vencimento, cancelada ou sem assinatura → nada. Pura.
 */
export interface EstadoAssinatura { status: 'aguardando' | 'em_dia' | 'atrasada' | 'cancelada'; proximoVencimento: string | null; acessoExpiraEm: string | null; faturaUrl: string | null }
export type AvisoAssinatura =
  | { tipo: 'carencia'; ateIso: string; faturaUrl: string | null }
  | { tipo: 'vencendo'; ateIso: string; dias: number; faturaUrl: string | null }

/** Dias antes do fim do acesso em que a faixa "faltam X dias" aparece (pedido do dono, 30/11). */
export const AVISO_DIAS_ANTES = 7

export function avisoDaAssinatura(a: EstadoAssinatura | null, agora: number): AvisoAssinatura | null {
  if (!a || !a.acessoExpiraEm) return null
  if (a.status === 'cancelada' || a.status === 'aguardando') return null
  const fim = Date.parse(a.acessoExpiraEm)
  if (!(fim > agora)) return null
  const venceu = a.proximoVencimento ? Date.parse(`${a.proximoVencimento.slice(0, 10)}T23:59:59-03:00`) <= agora : false
  if (a.status !== 'atrasada' && !venceu) return null
  return { tipo: 'carencia', ateIso: a.acessoExpiraEm, faturaUrl: a.faturaUrl }
}

/** Dias de calendário (São Paulo) entre hoje e o dia do fim do acesso: 0 = acaba hoje. */
function diasAte(fimMs: number, agora: number): number {
  const dia = (ms: number) => Date.parse(`${hojeSaoPaulo(new Date(ms))}T00:00:00Z`)
  return Math.round((dia(fimMs) - dia(agora)) / 86_400_000)
}

/**
 * 30/11/2026 (pedido do dono): acesso grátis ou com data definida (sem assinatura paga) → a partir de 7 dias antes do
 * fim, faixa "faltam X dias" com o botão para assinar a própria conta. Assinatura criada e não paga → a mesma faixa com
 * a fatura. Quem já paga (em dia/atrasada), vitalícia ou já vencida → nada (vencida nem entra no painel). Pura.
 */
export function avisoDeFimDoAcesso(acessoExpiraEm: string | null, a: EstadoAssinatura | null, agora: number): AvisoAssinatura | null {
  if (!acessoExpiraEm) return null
  if (a && (a.status === 'em_dia' || a.status === 'atrasada')) return null
  const fim = Date.parse(acessoExpiraEm)
  if (!(fim > agora)) return null
  const dias = diasAte(fim, agora)
  if (dias > AVISO_DIAS_ANTES) return null
  return { tipo: 'vencendo', ateIso: acessoExpiraEm, dias, faturaUrl: a?.status === 'aguardando' ? a.faturaUrl : null }
}
