/**
 * Assinar a conta que já existe (30/11/2026, pedido do dono). Lojas com acesso grátis ou com data definida pelo Super
 * Admin assinam pelo painel ("faltam X dias") ou, se já venceu, pelo login — sem usuário, senha nem loja novos.
 * A assinatura nasce amarrada à loja atual; o webhook (lib/assinatura/webhook.ts) vê a loja e só renova esta conta,
 * ligando as chaves do plano no 1º pagamento. Dependências injetadas: o teste usa falsos; a action usa Supabase e Asaas.
 */
import { documentoValido } from './cadastro'
import { hojeSaoPaulo, PLANOS, planoValido, valorDoPlano, type Plano } from './planos'
import { urlDeFaturaAsaas } from './repo'
import type { ResultadoAssinar } from './fluxo'

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const ERRO_GENERICO = 'Não foi possível gerar a cobrança agora. Tente de novo em instantes.'

export interface DadosRegularizar { plano: Plano; nome: string; email: string; telefone: string; documento: string }

/** Nome, e-mail e celular vêm preenchidos da conta, mas são editáveis: valem só para a cobrança no Asaas. */
export function validarRegularizar(form: Record<string, unknown>): { ok: true; dados: DadosRegularizar } | { ok: false; erro: string } {
  const t = (k: string) => String(form[k] ?? '').trim()
  const plano = t('plano')
  if (!planoValido(plano)) return { ok: false, erro: 'Escolha um plano.' }
  const nome = t('nome').slice(0, 80)
  const email = t('email').toLowerCase()
  const telefone = t('telefone').replace(/\D/g, '')
  const documento = t('documento').replace(/\D/g, '')
  if (!nome || !email || !telefone || !documento) return { ok: false, erro: 'Preencha todos os campos.' }
  if (!EMAIL_REGEX.test(email) || email.length > 254) return { ok: false, erro: 'E-mail inválido.' }
  if (telefone.length < 10 || telefone.length > 13) return { ok: false, erro: 'Celular inválido. Use DDD + número.' }
  if (!documentoValido(documento)) return { ok: false, erro: 'CPF ou CNPJ inválido.' }
  return { ok: true, dados: { plano, nome, email, telefone, documento } }
}

/** 1ª cobrança vence no dia em que o acesso acaba (pagando antes, não perde os dias que faltam); vencido/sem data = hoje. */
export function vencimentoDaPrimeira(acessoExpiraEm: string | null, agora: Date): string {
  const hoje = hojeSaoPaulo(agora)
  if (!acessoExpiraEm) return hoje
  const fim = hojeSaoPaulo(new Date(acessoExpiraEm))
  return fim > hoje ? fim : hoje
}

export interface LinhaAssinatura {
  usuario_id: string; restaurante_id: string; plano: Plano; valor: number; documento: string; asaas_cliente_id: string; asaas_assinatura_id: string
  status: 'aguardando'; ultima_cobranca_id: string; ultima_fatura_url: string; proximo_vencimento: string; pago_em: null; atualizado_em: string
}

export interface DepsRegularizar {
  buscarConta(usuarioId: string): Promise<{ restauranteId: string | null; papel: string; nomeLoja: string; acessoExpiraEm: string | null } | null>
  buscarAssinatura(usuarioId: string): Promise<{ plano: Plano; status: 'aguardando' | 'em_dia' | 'atrasada' | 'cancelada'; asaasAssinaturaId: string; faturaUrl: string | null } | null>
  criarCliente(c: { nome: string; email: string; celular: string; documento: string; referencia: string }): Promise<string>
  criarAssinatura(a: { clienteId: string; valor: number; vencimento: string; descricao: string; referencia: string }): Promise<string>
  primeiraCobranca(asaasAssinaturaId: string): Promise<{ id: string; vencimento: string; faturaUrl: string | null } | null>
  cancelarAssinatura(asaasAssinaturaId: string): Promise<unknown>
  /** Grava (ou substitui) a assinatura do usuário — uma por usuário (`usuario_id` único). */
  gravarAssinatura(linha: LinhaAssinatura): Promise<void>
  agora?: () => Date
}

export async function regularizarAssinatura(usuarioId: string, d: DadosRegularizar, deps: DepsRegularizar): Promise<ResultadoAssinar> {
  const conta = await deps.buscarConta(usuarioId)
  if (!conta || conta.papel !== 'dono' || !conta.restauranteId) return { ok: false, erro: 'Só o dono da loja pode assinar. Entre com o usuário do dono.' }
  const restauranteId = conta.restauranteId

  const existente = await deps.buscarAssinatura(usuarioId)
  if (existente?.status === 'em_dia') return { ok: false, erro: 'Sua assinatura já está em dia.' }
  if (existente?.status === 'atrasada') {
    const fatura = urlDeFaturaAsaas(existente.faturaUrl)
    return fatura ? { ok: true, faturaUrl: fatura } : { ok: false, erro: 'Sua assinatura tem uma cobrança em aberto. Fale com o suporte.' }
  }
  if (existente?.status === 'aguardando' && existente.plano === d.plano) {
    // Clique repetido: a mesma fatura, sem cobrança nova.
    const fatura = urlDeFaturaAsaas(existente.faturaUrl)
    if (fatura) return { ok: true, faturaUrl: fatura }
  }

  const agora = deps.agora?.() ?? new Date()
  const valor = valorDoPlano(d.plano)
  const vencimento = vencimentoDaPrimeira(conta.acessoExpiraEm, agora)
  let criada: string | null = null
  try {
    const clienteId = await deps.criarCliente({ nome: d.nome, email: d.email, celular: d.telefone, documento: d.documento, referencia: usuarioId })
    criada = await deps.criarAssinatura({ clienteId, valor, vencimento, descricao: `${PLANOS[d.plano].nome} — ${conta.nomeLoja.trim() || 'Minha loja'}`, referencia: usuarioId })
    const cobranca = await deps.primeiraCobranca(criada)
    const faturaUrl = urlDeFaturaAsaas(cobranca?.faturaUrl)
    if (!cobranca || !faturaUrl) throw new Error('assinatura sem fatura')
    await deps.gravarAssinatura({
      usuario_id: usuarioId, restaurante_id: restauranteId, plano: d.plano, valor, documento: d.documento, asaas_cliente_id: clienteId, asaas_assinatura_id: criada,
      status: 'aguardando', ultima_cobranca_id: cobranca.id, ultima_fatura_url: faturaUrl, proximo_vencimento: cobranca.vencimento || vencimento, pago_em: null, atualizado_em: agora.toISOString(),
    })
    // Trocou de plano antes de pagar: a antiga (ainda aguardando) só é cancelada depois que a nova ficou gravada.
    if (existente?.status === 'aguardando' && existente.asaasAssinaturaId !== criada) {
      await Promise.resolve(deps.cancelarAssinatura(existente.asaasAssinaturaId)).catch((e) => console.error('[assinatura] falha ao cancelar a antiga', (e as Error).message))
    }
    return { ok: true, faturaUrl }
  } catch (e) {
    console.error('[assinatura] regularizar falhou', (e as Error).message)
    if (criada) await Promise.resolve(deps.cancelarAssinatura(criada)).catch(() => undefined)
    const msg = (e as { name?: string }).name === 'AsaasError' ? (e as Error).message : ERRO_GENERICO
    return { ok: false, erro: msg }
  }
}
