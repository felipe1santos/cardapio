import { createHash, createHmac, timingSafeEqual } from 'node:crypto'

/**
 * Ticket de regularização (30/11/2026). O dono com acesso vencido acerta usuário e senha no login, mas a sessão é
 * encerrada (lib/auth/entrada.ts). O ticket vai num cookie httpOnly de 15 min e prova só isto: "acabou de entrar como
 * este usuário". Serve apenas para gerar a cobrança da própria conta (app/(auth)/assinar/regularizar.ts).
 * Formato: `<usuarioId>.<expiraMs>.<hmac>` — chave derivada do segredo do servidor (service role do Supabase).
 */
export const COOKIE_REGULARIZAR = 'menuzia_regularizar'
export const TICKET_VALIDADE_MS = 15 * 60_000

function segredoPadrao(): string {
  return process.env.SUPABASE_SERVICE_ROLE_KEY ?? ''
}

function mac(conteudo: string, segredo: string): string {
  const chave = createHash('sha256').update(`menuzia:regularizar:${segredo}`).digest()
  return createHmac('sha256', chave).update(conteudo).digest('base64url')
}

export function criarTicketRegularizar(usuarioId: string, agoraMs: number = Date.now(), segredo: string = segredoPadrao()): string {
  if (!segredo) throw new Error('sem segredo para o ticket de regularização')
  const conteudo = `${usuarioId}.${agoraMs + TICKET_VALIDADE_MS}`
  return `${conteudo}.${mac(conteudo, segredo)}`
}

/** Ticket → id do usuário, ou null (formato errado, assinatura falsa, vencido ou sem segredo). */
export function lerTicketRegularizar(ticket: string | null | undefined, agoraMs: number = Date.now(), segredo: string = segredoPadrao()): string | null {
  if (!segredo || typeof ticket !== 'string' || ticket.length > 200) return null
  const partes = ticket.split('.')
  if (partes.length !== 3) return null
  const [usuarioId, expira, recebido] = partes
  if (!/^[0-9a-f-]{36}$/i.test(usuarioId) || !/^\d{10,16}$/.test(expira)) return null
  const esperado = Buffer.from(mac(`${usuarioId}.${expira}`, segredo))
  const veio = Buffer.from(recebido)
  if (esperado.length !== veio.length || !timingSafeEqual(esperado, veio)) return null
  if (Number(expira) <= agoraMs) return null
  return usuarioId
}
