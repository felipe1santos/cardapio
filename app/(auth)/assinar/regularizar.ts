'use server'

import { cookies } from 'next/headers'
import { getServerSupabase } from '@/lib/supabase/server'
import { getAdminSupabase } from '@/lib/supabase/admin'
import { cancelarAssinaturaAsaas, criarAssinaturaAsaas, criarClienteAsaas, primeiraCobrancaDaAssinatura } from '@/lib/custo/asaas'
import { regularizarAssinatura, validarRegularizar } from '@/lib/assinatura/regularizar'
import { buscarAssinaturaDoUsuario } from '@/lib/assinatura/repo'
import { COOKIE_REGULARIZAR, lerTicketRegularizar } from '@/lib/assinatura/ticket'
import type { ResultadoAssinar } from '@/lib/assinatura/fluxo'
import { criarLimitador } from '@/lib/limite-taxa'

// Cada envio pode criar cliente e assinatura no Asaas: 5 por usuário a cada 10 min segura dedo nervoso e script.
const enviosPorUsuario = criarLimitador({ max: 5, janelaMs: 10 * 60_000 })

/**
 * "Assinar agora" da conta que já existe (30/11/2026): pelo painel (sessão do dono) ou pelo login de quem venceu
 * (ticket de 15 min, lib/assinatura/ticket.ts). Nunca cria usuário nem loja. lib/assinatura/regularizar.ts.
 */
export async function regularizar(formData: FormData): Promise<ResultadoAssinar> {
  let usuarioId: string | null = null
  try {
    const { data } = await (await getServerSupabase()).auth.getUser()
    usuarioId = data.user?.id ?? null
  } catch { usuarioId = null }
  if (!usuarioId) usuarioId = lerTicketRegularizar((await cookies()).get(COOKIE_REGULARIZAR)?.value)
  if (!usuarioId) return { ok: false, erro: 'Sua sessão expirou. Entre de novo com usuário e senha.' }

  if (enviosPorUsuario.excedeu(usuarioId)) return { ok: false, erro: 'Muitas tentativas. Aguarde alguns minutos e tente de novo.' }
  const v = validarRegularizar(Object.fromEntries(formData.entries()))
  if (!v.ok) return v
  enviosPorUsuario.registrar(usuarioId)

  const admin = getAdminSupabase()
  return regularizarAssinatura(usuarioId, v.dados, {
    async buscarConta(id) {
      const { data, error } = await admin.from('usuarios').select('restaurante_id, papel, nome_loja, acesso_expira_em').eq('id', id).maybeSingle()
      if (error) throw error
      if (!data) return null
      const { data: r } = data.restaurante_id ? await admin.from('restaurantes').select('nome').eq('id', data.restaurante_id).maybeSingle() : { data: null }
      return { restauranteId: data.restaurante_id, papel: data.papel, nomeLoja: r?.nome || data.nome_loja || '', acessoExpiraEm: data.acesso_expira_em }
    },
    async buscarAssinatura(id) {
      const a = await buscarAssinaturaDoUsuario(admin, id)
      return a ? { plano: a.plano, status: a.status, asaasAssinaturaId: a.asaasAssinaturaId, faturaUrl: a.faturaUrl } : null
    },
    criarCliente: (c) => criarClienteAsaas(admin, c),
    criarAssinatura: (a) => criarAssinaturaAsaas(admin, a),
    primeiraCobranca: (id) => primeiraCobrancaDaAssinatura(admin, id),
    cancelarAssinatura: (id) => cancelarAssinaturaAsaas(admin, id),
    async gravarAssinatura(linha) {
      const { error } = await admin.from('assinaturas').upsert(linha, { onConflict: 'usuario_id' })
      if (error) throw error
    },
  })
}
