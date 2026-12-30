'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { Sidebar } from '@/components/layout/sidebar'
import { MenuLateralContext } from '@/components/layout/menu-lateral-contexto'
import { getBrowserSupabase } from '@/lib/supabase/client'
import { buscarRestauranteIdDoUsuario } from '@/lib/queries/cardapio'
import { contarBadgesNav, type BadgesNav } from '@/lib/queries/pedidos'
import { buscarConfigLoja } from '@/lib/queries/ajustes'
import { carregarDadosSetup } from '@/lib/queries/setup'
import { assinaturaPendencias, avaliarSetup, type PendenciaSetup } from '@/lib/setup-checklist'
import { SetupAlerta } from '@/components/admin/setup-alerta'
import { pode } from '@/lib/auth/permissoes'
import { itensDoMenu } from '@/lib/menu-lateral'
import { caminhoPermitidoCompleto, normalizarAcessos, type Acessos } from '@/lib/acessos'
import { useAvisarPedido, useNotificacoesPedidos } from '@/components/admin/notificacoes-pedidos'
import { FichaDaLoja } from '@/components/admin/ficha-loja'
import { IndicadorSalvar } from '@/components/admin/indicador-salvar'
import { BarraCarregamento } from '@/components/admin/barra-carregamento'
import { AprovacaoGlobal } from '@/components/admin/aprovacao-global'
import { AvisoNovaImpressao } from '@/components/admin/aviso-nova-impressao'
import { AlertasImpressao } from '@/components/admin/alertas-impressao'
import { NovaVersao } from '@/components/admin/nova-versao'
import { AvisoSenhaPadrao } from '@/components/admin/aviso-senha-padrao'
import { AvisoAssinatura } from '@/components/admin/aviso-assinatura'
import { AvisoWhatsapp } from '@/components/admin/aviso-whatsapp'
import { TravaSessao } from '@/components/admin/trava-sessao'
import { JanelaSairComCaixa } from '@/components/financeiro/aviso-caixa'
import { buscarEstadoSessao, estadoMudou, sairDoPainel, useEstadoSessao } from '@/lib/sessao-cliente'
import { JanelaModuloBloqueado } from '@/components/admin/janela-modulo-bloqueado'
import { INFO_MODULO, type Modulo } from '@/lib/modulos'
import { acoesFin, podeFin } from '@/lib/financeiro/permissoes'
import { FaixaAprovacoes } from '@/components/financeiro/faixa-aprovacoes'
import { AberturaRapidaCaixa } from '@/components/financeiro/abertura-rapida'
import { mostrarAvisoNovaImpressao } from '@/lib/avisos-painel'
import { LancadorAtendimento } from '@/components/atendimento/lancador'
import { AlarmeProvider, AvisoSomBloqueado } from '@/components/admin/alarme-global'
import { abrirCanalPedidos, CanalPedidosContexto, type CanalPedidos } from '@/lib/realtime-pedidos'
import { assinarPushPainel } from '@/lib/push/painel-cliente'
import { useStatusLoja } from '@/lib/status-loja-cliente'
import { deveRecarregarChecklist } from '@/lib/ritmo-telas'

/** Onde fica registrado o "OK, entendi" do dono, por loja. */
function chaveDispensa(restauranteId: string) {
  return `menuzia:setup-ok:${restauranteId}`
}

/**
 * Telas de operação: quem está no Kanban ou no PDV está atendendo cliente, e
 * um modal no meio disso atrapalha mais do que ajuda. O marcador no menu
 * continua aparecendo — o alerta abre quando o dono for para outra tela.
 */
// `/admin/mesas`: garçom anotando pedido na mesa não pode ter a tela coberta por aviso
// de taxa de entrega ou telefone da loja — que ele nem tem permissão de resolver.
const ROTAS_SEM_INTERRUPCAO = ['/admin/pedidos', '/admin/pdv', '/admin/mesas']

/**
 * O modal só interrompe o trabalho quando há pendência CRÍTICA (o que trava o
 * pedido do cliente) e essa combinação ainda não foi dispensada. Pendência de
 * atenção vive só no marcador do menu — brigar por foto de item seria ruído.
 */
function deveAbrirAlerta(restauranteId: string, lista: PendenciaSetup[], pathname: string): boolean {
  if (ROTAS_SEM_INTERRUPCAO.some((rota) => pathname === rota || pathname.startsWith(`${rota}/`))) return false
  if (!lista.some((p) => p.severidade === 'critico')) return false
  try {
    return localStorage.getItem(chaveDispensa(restauranteId)) !== assinaturaPendencias(lista)
  } catch {
    return true
  }
}

/**
 * Identidade da loja para o topo do menu. Loja sem nome cadastrado (linha antiga,
 * cadastro pela metade) devolve `null`: sem nome o bloco não diz nada, e a inicial
 * do nome — desenhada quando não há logo — derrubava o painel inteiro.
 */
function identidadeDaLoja(config: {
  nome?: string | null
  logoUrl?: string | null
  enderecoBairro?: string | null
  enderecoCidade?: string | null
}) {
  const nome = (config.nome ?? '').trim()
  if (!nome) return null
  return { nome, logoUrl: config.logoUrl ?? null, bairro: config.enderecoBairro ?? '', cidade: config.enderecoCidade ?? '' }
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const supabase = useMemo(() => getBrowserSupabase(), [])
  const [badges, setBadges] = useState<BadgesNav>({ novosPedidos: 0, logisticaPendente: 0 })
  const [storeSlug, setStoreSlug] = useState<string | null>(null)
  /** Identificação da loja no topo do menu: nome, logo e onde ela fica. */
  const [loja, setLoja] = useState<{ nome: string; logoUrl: string | null; bairro: string; cidade: string } | null>(null)
  // Loja que não trabalha com entregador fecha a entrega no próprio Kanban — o
  // módulo de Logística sai do menu. `true` até a config chegar: esconder e
  // reaparecer o item piscaria o menu a cada carregamento.
  const [usaLogistica, setUsaLogistica] = useState(true)
  const estadoSessao = useEstadoSessao()
  // Entrega sem entregador: pronto não passa pela Logística, então não é pendência dela.
  const [semEntregador, setSemEntregador] = useState(false)
  // Módulo Mesas e Comandas. Começa FALSE ao contrário da logística: a seção é nova, e
  // aparecer por um instante em loja que não a usa seria estranho.
  const [moduloMesas, setModuloMesas] = useState(false)
  // Papel de quem está logado. null = ainda carregando: aí o menu NÃO é filtrado, para
  // não sumir tudo por um instante na tela do dono (que é quem existe hoje em produção).
  const [papel, setPapel] = useState<string | null>(null)
  // Acessos do funcionário (0120): o menu mostra só as áreas liberadas.
  const [acessos, setAcessos] = useState<Acessos | null>(null)
  const [restauranteId, setRestauranteId] = useState<string | null>(null)
  // Tag Aberto/Fechado no card da loja (redesign 18/10): acompanha o "Recebendo pedidos" do Kanban.
  const statusLoja = useStatusLoja(supabase, restauranteId)
  // null = nenhum sinal explícito ainda; cai no default por rota.
  const [focusEvent, setFocusEvent] = useState<boolean | null>(null)
  // Checklist de configuração (lib/setup-checklist.ts).
  const [pendencias, setPendencias] = useState<PendenciaSetup[]>([])
  const [alertaAberto, setAlertaAberto] = useState(false)
  // Gaveta do menu: só existe abaixo de `lg`, onde a sidebar sai do fluxo.
  const [menuAberto, setMenuAberto] = useState(false)
  // Menu recolhido (18/10): preferência do navegador; a setinha do card da loja alterna.
  const [menuRecolhido, setMenuRecolhido] = useState(false)
  useEffect(() => { try { setMenuRecolhido(localStorage.getItem('menuzia:menu-recolhido') === '1') } catch { /* sem storage */ } }, [])
  const alternarRecolhido = () => setMenuRecolhido((v) => { const n = !v; try { localStorage.setItem('menuzia:menu-recolhido', n ? '1' : '0') } catch { /* sem storage */ } return n })
  const valorDoMenu = useMemo(() => ({ abrir: () => setMenuAberto(true) }), [])
  // Notificação de pedido novo: estado do navegador + disparo. A permissão só é
  // pedida no clique do item do menu (components/admin/notificacoes-pedidos.tsx).
  const { estado: estadoNotificacoes, pedirPermissao } = useNotificacoesPedidos()
  const avisarPedido = useAvisarPedido(() => router.push('/admin/pedidos'))
  const [fichaAberta, setFichaAberta] = useState(false)
  // Módulo pago com cadeado (0176): a janela "Quero liberar".
  const [moduloAberto, setModuloAberto] = useState<Modulo | null>(null)
  // "Conversar" do painel do pedido (Kanban v3): abre a central do WhatsApp no telefone do cliente.
  const [conversa, setConversa] = useState<{ telefone: string; n: number } | null>(null)
  useEffect(() => {
    const ouvir = (e: Event) => {
      // A busca da central é "contém": sem o 55, acha a conversa com ou sem o código do país.
      const telefone = String((e as CustomEvent<{ telefone?: string }>).detail?.telefone ?? '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '')
      if (telefone) setConversa({ telefone, n: Date.now() })
    }
    window.addEventListener('menuzia:abrir-conversa', ouvir)
    return () => window.removeEventListener('menuzia:abrir-conversa', ouvir)
  }, [])

  // Navegou: a gaveta fecha. Sem isto, no celular o menu ficaria cobrindo a tela que o
  // toque acabou de abrir.
  useEffect(() => {
    setMenuAberto(false)
  }, [pathname])

  // Modo tela cheia: páginas como Pedidos/PDV escondem a sidebar.
  // O evento pode chegar tarde no load direto (o efeito do filho dispara antes do
  // listener do pai montar), então o PDV é tela cheia por ROTA — não depende do evento.
  useEffect(() => {
    const handler = (e: Event) => setFocusEvent((e as CustomEvent<boolean>).detail)
    window.addEventListener('menuzia:focus-mode', handler as EventListener)
    return () => window.removeEventListener('menuzia:focus-mode', handler as EventListener)
  }, [])

  // Ao trocar de rota, descarta o sinal da página anterior.
  useEffect(() => { setFocusEvent(null) }, [pathname])

  const focusMode = focusEvent !== null ? focusEvent : pathname === '/admin/pdv'

  useEffect(() => {
    let active = true
    ;(async () => {
      const id = await buscarRestauranteIdDoUsuario(supabase)
      if (!active || !id) return

      // Isolado num bloco próprio: se a busca do papel falhar, o menu só fica sem
      // filtro (comportamento de antes). Não pode derrubar config, badges e checklist.
      // Três tentativas: logo depois do login a sessão ainda pode estar sendo gravada, e
      // um soluço aqui deixava o garçom com o menu inteiro do dono até recarregar.
      void (async () => {
        for (let tentativa = 0; tentativa < 3 && active; tentativa++) {
          try {
            const { data } = await supabase.auth.getUser()
            if (!active) return
            if (data.user) {
              // Só colunas liberadas por grant (0062): select('*') em usuarios é recusado.
              const { data: u } = await supabase.from('usuarios').select('papel, acessos').eq('id', data.user.id).maybeSingle()
              if (active && u) {
                setPapel(u.papel as string)
                setAcessos(normalizarAcessos((u as { acessos?: unknown }).acessos))
                return
              }
            }
          } catch {
            /* tenta de novo; se não der, o menu fica sem filtro e a RLS continua barrando */
          }
          await new Promise((r) => setTimeout(r, 700 * (tentativa + 1)))
        }
      })()

      buscarConfigLoja(supabase, id)
        .then((c) => {
          if (!active || !c) return
          setStoreSlug(c.slug)
          setUsaLogistica(c.usaLogistica)
          setSemEntregador(c.entregaSemEntregador)
          setLoja(identidadeDaLoja(c))
        })
        .catch(() => {
          /* slug e logística ficam com o padrão; a flag de mesas tem leitura própria */
        })

      try {
        const b = await contarBadgesNav(supabase, id)
        if (active) setBadges(b)
      } catch {
        /* silencioso: badge é informativo */
      }
      if (active) setRestauranteId(id)
    })()
    return () => {
      active = false
    }
  }, [supabase])

  // Flag do módulo de mesas: a MESMA pergunta que o middleware faz ao servidor
  // (`auth_modulo_mesas()`, 0071), e não um campo do select grande de configuração da loja.
  // Antes, qualquer falha naquele select (coluna nova, soluço de rede) escondia o item
  // "Mesas e Comandas" do menu mesmo com o módulo ligado. Relida a cada troca de rota,
  // para o menu aparecer assim que o dono liga o módulo em Ajustes, sem recarregar.
  useEffect(() => {
    let active = true
    ;(async () => {
      for (let tentativa = 0; tentativa < 3 && active; tentativa++) {
        const { data, error } = await supabase.rpc('auth_modulo_mesas')
        if (!active) return
        if (!error) {
          setModuloMesas(data === true)
          return
        }
        await new Promise((r) => setTimeout(r, 700 * (tentativa + 1)))
      }
    })()
    return () => {
      active = false
    }
  }, [supabase, pathname])

  // Checklist de configuração: recarregado quando o dono SAI de uma tela de configuração (Ajustes, Cardápio, Equipe…),
  // que é quando ele acabou de mexer. Corrigiu, o marcador some sozinho. Alternar entre Pedidos, KDS e PDV não relê
  // (01/11, Fase 3: eram ~14 consultas por clique no menu, 10 delas deste checklist e da configuração da loja).
  const rotaAnterior = useRef<string | null>(null)
  useEffect(() => {
    if (!restauranteId) return
    const recarregar = deveRecarregarChecklist(rotaAnterior.current, pathname)
    rotaAnterior.current = pathname
    if (!recarregar) return
    let active = true
    ;(async () => {
      try {
        const config = await buscarConfigLoja(supabase, restauranteId)
        if (!active || !config) return
        setStoreSlug(config.slug)
        setUsaLogistica(config.usaLogistica)
        setSemEntregador(config.entregaSemEntregador)
        setLoja(identidadeDaLoja(config))

        const lista = avaliarSetup(await carregarDadosSetup(supabase, restauranteId, config))
        if (!active) return
        setPendencias(lista)
        setAlertaAberto(deveAbrirAlerta(restauranteId, lista, pathname))
      } catch {
        /* silencioso: o checklist é auxiliar e não pode derrubar o painel */
      }
    })()
    return () => {
      active = false
    }
  }, [supabase, restauranteId, pathname])

  // Canal Realtime num effect próprio: o cleanup retornado por uma função
  // async nunca é chamado pelo React, então o canal ficava aberto pra sempre
  // a cada remontagem do layout, vazando conexões Realtime ao longo do turno.
  // Um canal de `pedidos` por aba (achado #6, 25/10): aberto aqui e repassado por contexto para alarme e telas.
  const [canalPedidos, setCanalPedidos] = useState<CanalPedidos | null>(null)
  useEffect(() => {
    if (!restauranteId) return
    const canal = abrirCanalPedidos(supabase, restauranteId)
    setCanalPedidos(canal)
    return () => {
      setCanalPedidos(null)
      canal.fechar()
    }
  }, [supabase, restauranteId])

  useEffect(() => {
    if (!restauranteId || !canalPedidos) return
    const carregar = async () => {
      try {
        const b = await contarBadgesNav(supabase, restauranteId)
        setBadges(b)
      } catch {
        /* silencioso: badge é informativo */
      }
    }
    const sair = canalPedidos.ouvir((payload) => {
      carregar()
      // Aviso do navegador: só para pedido NOVO que ainda espera aceite. Mudança
      // de status do que já está na cozinha não vira notificação.
      const linha = payload.new as Record<string, unknown> | null
      // Pix online (0148): o pedido nasce "aguardando pagamento" e chega como pedido novo quando a
      // API confirma (UPDATE para recebido). A memória de "já avisado" evita repetir.
      const novo = payload.eventType === 'INSERT' ? linha : payload.eventType === 'UPDATE' && linha?.pagamento_online === true ? linha : null
      // Agendado (0121) não é pedido novo agora: entra no Kanban perto do horário.
      if (!novo || novo.status !== 'recebido' || novo.agendado_para) return
      avisarPedido({
        id: String(novo.id),
        numero: typeof novo.numero === 'number' ? novo.numero : null,
        canal: typeof novo.canal === 'string' ? novo.canal : null,
      })
    })

    return () => {
      sair()
    }
  }, [supabase, restauranteId, avisarPedido, canalPedidos])

  // Regra do menu (papel × flag de mesas × logística) em lib/menu-lateral.ts, testada.
  // Pendências de configuração ficam só no alerta do card da loja (2026-09-30): os
  // marcadores numéricos nos itens do menu saíram.
  const items = itensDoMenu({ papel, moduloMesas, usaLogistica, financeiro: !!estadoSessao?.financeiroAtivo && acoesFin(papel, acessos).length > 0, modulos: estadoSessao?.modulos ?? null }).filter((item) => caminhoPermitidoCompleto(item.href, papel, acessos)).map((item) => {
    const base = item
    if (item.href === '/admin/pedidos') return { ...base, badge: badges.novosPedidos }
    // Item 58: "Pedidos" (antes Logística) não tem contador — os prontos aparecem no botão Despachar do Kanban.
    if (item.href === '/admin/lista-pedidos') return base
    return base
  })

  // Clique no cadeado: confere de novo no servidor — liberado agora no Super Admin abre na hora, sem novo login.
  const abrirModuloBloqueado = async (m: Modulo) => {
    setMenuAberto(false)
    estadoMudou()
    const atual = await buscarEstadoSessao().catch(() => null)
    if (atual?.modulos?.[m]) { router.push(INFO_MODULO[m].href); return }
    setModuloAberto(m)
  }

  const handleSignOut = async () => {
    if (await sairDoPainel(supabase)) router.push('/login')
  }

  const dispensarAlerta = () => {
    setAlertaAberto(false)
    if (!restauranteId) return
    try {
      localStorage.setItem(chaveDispensa(restauranteId), assinaturaPendencias(pendencias))
    } catch {
      /* navegador sem storage: o modal volta no próximo carregamento, e tudo bem */
    }
  }

  // Alarme de pedido novo em toda tela do painel, para quem tem acesso ao Painel de Pedidos.
  const alarmeAtivo = papel !== null && pode(papel, 'pedidos.delivery.ver') && caminhoPermitidoCompleto('/admin/pedidos', papel, acessos)

  // Notificações já permitidas: assina também o push do painel neste aparelho (tela apagada no
  // celular/tablet). Sem pergunta nova ao usuário; sem chaves VAPID no servidor, não faz nada.
  useEffect(() => {
    if (!alarmeAtivo || estadoNotificacoes !== 'ativas') return
    void assinarPushPainel()
  }, [alarmeAtivo, estadoNotificacoes])

  return (
    <MenuLateralContext.Provider value={valorDoMenu}>
    <CanalPedidosContexto.Provider value={canalPedidos}>
    <AlarmeProvider restauranteId={restauranteId} ativo={alarmeAtivo}>
    {/* `data-painel`: gancho da camada de celular em globals.css (alvo de toque de
        40px abaixo de lg). Nada muda no desktop — a regra vive dentro de media query. */}
    <div
      data-painel
      data-admin-shell
      data-rota-kanban={pathname === '/admin/pedidos' || pathname.startsWith('/admin/pedidos/') ? 'sim' : 'nao'}
      // h-dvh: no celular 100vh passa da área visível e a barra de baixo (lançamento, PDV)
      // ficava atrás da barra do navegador. No desktop as duas medidas são iguais.
      className="flex h-screen flex-col overflow-hidden supports-[height:100dvh]:h-dvh"
    >
      {/* Aviso fixo do novo sistema de impressão: no fluxo, empurra menu e conteúdo. */}
      {mostrarAvisoNovaImpressao(pathname) && <AvisoNovaImpressao />}
      {/* Alfa 1: Imprimir sozinho desligado com pedido chegando / nenhum computador buscando pedidos. */}
      <AlertasImpressao />
      {/* WhatsApp caiu sozinho → reconecte em Integrações (desconexão manual não mostra). */}
      <AvisoWhatsapp caiu={!!estadoSessao?.whatsappCaiu} podeReconectar={papel !== null && caminhoPermitidoCompleto('/admin/integracoes', papel, acessos)} pathname={pathname} />
      <NovaVersao />
      {/* Senha resetada pelo Super Admin (123456): faixa amarela até trocar em Minha conta. */}
      <AvisoSenhaPadrao />
      <AvisoAssinatura />
      {/* Som de pedido bloqueado pelo navegador: aviso grande em qualquer tela (some no 1º toque). */}
      <AvisoSomBloqueado />
      <TravaSessao />
      {moduloAberto && <JanelaModuloBloqueado modulo={moduloAberto} loja={estadoSessao?.lojaNome || loja?.nome || ''} whatsapp={estadoSessao?.whatsappComercial} onFechar={() => setModuloAberto(null)} />}
      <JanelaSairComCaixa />
      <div className="flex min-h-0 flex-1 overflow-hidden">
      {!focusMode && (
        <Sidebar
          items={items}
          onModuloBloqueado={(m) => void abrirModuloBloqueado(m)}
          activeHref={pathname}
          storeSlug={storeSlug}
          loja={loja}
          statusLoja={statusLoja}
          recolhido={menuRecolhido}
          onRecolher={alternarRecolhido}
          onSignOut={handleSignOut}
          aberta={menuAberto}
          onFechar={() => setMenuAberto(false)}
          // Pendência de configuração é assunto de quem configura a loja. Mostrar "6
          // pendências" ao garçom seria só ruído — ele não tem acesso a Ajustes.
          pendencias={papel === null || pode(papel, 'ajustes.editar') ? pendencias.length : 0}
          mostrarPendencias={papel === null || pode(papel, 'ajustes.editar')}
          onAbrirPendencias={() => setAlertaAberto(true)}
          onAbrirLoja={() => setFichaAberta(true)}
          notificacoes={{ estado: estadoNotificacoes, onAtivar: () => void pedirPermissao() }}
        />
      )}
      {/* `min-w-0`: sem isso o conteúdo largo (tabela, grade de mesas) empurra o flex
          e reaparece a rolagem horizontal que a gaveta veio resolver. */}
      {/* Contêiner do conteúdo: referência do botão do WhatsApp (canto inferior esquerdo, à direita do menu). */}
      <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
        <main className="flex min-w-0 flex-1 flex-col overflow-hidden">{children}</main>
        {/* Central de atendimento do WhatsApp: só o botão (leve); o painel vem sob demanda. Fora do PDV, Mesas, Comandas
            e Balcão — lá ele cobria a barra de ações. */}
        {/* Kanban v3: o "Conversar" do painel do pedido monta a central também em tela cheia (sem o botão flutuante). */}
        {restauranteId && papel && pode(papel, 'whatsapp.atender') && (conversa || (!focusMode && !/^\/admin\/(pdv|mesas)(\/|$)/.test(pathname))) && (
          <LancadorAtendimento restauranteId={restauranteId} conversa={conversa} onConversaFechada={() => setConversa(null)}
            esconderBotao={focusMode || /^\/admin\/(pdv|mesas)(\/|$)/.test(pathname)} />
        )}
      </div>
      </div>
      {/* Barra azul no topo enquanto a tela carrega (no lugar do "Carregando…" no meio). */}
      <BarraCarregamento />
      {/* "Salvando… / Salvo" no centro da tela para toda gravação feita pelo usuário. */}
      <IndicadorSalvar />
      {/* PIN de outra pessoa quando o servidor pede (estorno, cancelamento depois da cozinha). Depois do indicador: embrulha o fetch dele. */}
      <AprovacaoGlobal />
      {fichaAberta && loja && (
        <FichaDaLoja
          loja={{ ...loja, slug: storeSlug }}
          urlCardapio={storeSlug && typeof window !== 'undefined' ? `${window.location.origin}/loja/${storeSlug}` : null}
          onFechar={() => setFichaAberta(false)}
          onEditar={() => {
            setFichaAberta(false)
            router.push('/admin/ajustes')
          }}
        />
      )}
      {/* Financeiro (Fase 6): aprovação pelo celular para quem aprova; abertura rápida do caixa logo após o login. */}
      {estadoSessao?.financeiroAtivo && papel && podeFin(papel, acessos, 'aprovar') && <FaixaAprovacoes />}
      {estadoSessao?.controleCaixa && papel && podeFin(papel, acessos, 'caixa_abrir') && <AberturaRapidaCaixa />}
      {alertaAberto && (
        <SetupAlerta
          pendencias={pendencias}
          onDispensar={dispensarAlerta}
          onResolver={(href) => {
            dispensarAlerta()
            router.push(href)
            // Já na mesma tela (ex.: em Ajustes indo para outra seção), a página não remonta: ela ouve este aviso.
            window.dispatchEvent(new CustomEvent('menuzia:ir-para', { detail: href }))
          }}
        />
      )}
    </div>
    </AlarmeProvider>
    </CanalPedidosContexto.Provider>
    </MenuLateralContext.Provider>
  )
}
