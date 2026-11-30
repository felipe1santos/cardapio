import { NextResponse } from 'next/server'
import { getServerSupabase } from '@/lib/supabase/server'
import { getAdminSupabase } from '@/lib/supabase/admin'
import { getCurrentSession } from '@/lib/auth/session'
import { avisoDaAssinatura, avisoDeFimDoAcesso, type EstadoAssinatura } from '@/lib/assinatura/aviso'
import { urlDeFaturaAsaas } from '@/lib/assinatura/repo'

/**
 * Aviso de assinatura para a faixa do painel (03/11/2026): lido 1× ao abrir o painel e a cada 30 min com a aba visível
 * (components/admin/aviso-assinatura.tsx). Só o dono tem assinatura; funcionário recebe `null` sem consultar nada.
 * 30/11: também "faltam X dias" para quem não paga (acesso grátis/data definida), com os dados da conta para o modal
 * "Assinar agora" vir preenchido.
 */
const SEM_CACHE = { headers: { 'Cache-Control': 'no-store' } }

export async function GET() {
  const sessao = await getCurrentSession(await getServerSupabase()).catch(() => null)
  if (!sessao || sessao.papel !== 'dono') return NextResponse.json({ aviso: null }, SEM_CACHE)
  const admin = getAdminSupabase()
  const [{ data: a }, { data: u }] = await Promise.all([
    admin.from('assinaturas').select('status, proximo_vencimento, ultima_fatura_url').eq('usuario_id', sessao.userId).maybeSingle(),
    admin.from('usuarios').select('acesso_expira_em, nome, email, telefone').eq('id', sessao.userId).maybeSingle(),
  ])
  const acessoExpiraEm = (u?.acesso_expira_em as string | null) ?? null
  const estado: EstadoAssinatura | null = a ? {
    status: a.status as EstadoAssinatura['status'], proximoVencimento: a.proximo_vencimento ? String(a.proximo_vencimento).slice(0, 10) : null,
    acessoExpiraEm, faturaUrl: urlDeFaturaAsaas(a.ultima_fatura_url),
  } : null
  const agora = Date.now()
  const aviso = avisoDaAssinatura(estado, agora) ?? avisoDeFimDoAcesso(acessoExpiraEm, estado, agora)
  const conta = aviso?.tipo === 'vencendo' && !aviso.faturaUrl
    ? { nome: String(u?.nome ?? ''), email: String(u?.email ?? sessao.email ?? ''), telefone: String(u?.telefone ?? '') }
    : null
  return NextResponse.json({ aviso, conta }, SEM_CACHE)
}
