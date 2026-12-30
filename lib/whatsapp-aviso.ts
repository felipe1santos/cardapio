/**
 * O que o painel diz sobre o WhatsApp da loja (30/12/2026). Regras puras sobre o estado que o monitor já grava em
 * `restaurantes` (lib/whatsapp-monitor.ts): nada aqui consulta o banco nem a Evolution.
 */
export interface EstadoWhatsappLoja {
  evolution_instance?: string | null
  whatsapp_estado?: string | null
  whatsapp_caiu_em?: string | null
  whatsapp_alertado_em?: string | null
  whatsapp_desconexao_manual_em?: string | null
}

export const COLUNAS_WHATSAPP_AVISO = 'evolution_instance, whatsapp_estado, whatsapp_caiu_em, whatsapp_alertado_em, whatsapp_desconexao_manual_em'

/** O "close" do logout pode chegar minutos depois do clique em Desconectar (mesma janela do monitor). */
const MANUAL_MS = 30 * 60_000

/** Conectado AGORA. Ter instância não basta: ela continua gravada depois que o WhatsApp cai. */
export function whatsappConectado(l: EstadoWhatsappLoja | null | undefined): boolean {
  return !!l?.evolution_instance && l.whatsapp_estado === 'open'
}

/**
 * A loja usava o WhatsApp e ele caiu sozinho. Fica de fora quem nunca conectou (o monitor só preenche
 * `whatsapp_alertado_em` para loja que estava em uso), quem desconectou pelo painel e a queda ainda em reconexão.
 */
export function whatsappCaiu(l: EstadoWhatsappLoja | null | undefined): boolean {
  if (!l?.evolution_instance || l.whatsapp_estado !== 'close' || !l.whatsapp_caiu_em || !l.whatsapp_alertado_em) return false
  if (!l.whatsapp_desconexao_manual_em) return true
  const depoisDoClique = Date.parse(l.whatsapp_caiu_em) - Date.parse(l.whatsapp_desconexao_manual_em)
  return !(depoisDoClique >= 0 && depoisDoClique < MANUAL_MS)
}
