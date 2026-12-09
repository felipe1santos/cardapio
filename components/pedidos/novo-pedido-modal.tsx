'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { Minus, Plus, Search, ShoppingBag, Trash2 } from 'lucide-react'
import { buscarRestauranteIdDoUsuario, listarGrupos, listarItens, type GrupoCardapio, type ItemCardapio } from '@/lib/queries/cardapio'
import { buscarRegraPrecoPizza, listarBordasPizza, listarMassasPizza, listarTamanhosPadraoPizza } from '@/lib/queries/pizza'
import { massasParaEscolha } from '@/lib/massa-padrao'
import { itensNaOrdemDoCardapio } from '@/lib/ordem-cardapio'
import { podeVenderPeloEstoque } from '@/lib/estoque'
import type { EscolhaPdv } from '@/lib/pdv-pagamento'
import { BlocoPagamento, type EstadoPagamentoPdv } from '@/components/pdv/bloco-pagamento'
import { ConfigurarItem, precoUnitarioPdv, type CatalogoPizza, type EstadoConfig, type LinhaConfigurada } from '@/components/pdv/configurar-item'
import { FotoItem } from '@/components/pdv/foto-item'
import { NomeClienteComSugestoes } from '@/components/pdv/nome-cliente-sugestoes'
import { TelaPdv } from '@/components/pdv/tela-pdv'
import { Capacete } from '@/components/icones/capacete'
import { chamar, formatBRL, lerValor, mascararTelefone, novaChave } from '@/components/pdv/util'

/**
 * Novo pedido pelo Painel de pedidos (09/12/2026): atalho do balcão do PDV, numa janela central.
 * Passo 1 escolhe os itens (fotos, busca, categorias); passo 2 cliente, entrega e pagamento.
 * Tudo vai numa chamada (/api/admin/balcao/pedido) que usa as mesmas funções do PDV. O cardápio é lido
 * uma vez, quando a janela abre pela primeira vez (o pai guarda em memória); nada fica consultando.
 */

export interface CatalogoNovoPedido {
  itens: ItemCardapio[]
  grupos: GrupoCardapio[]
  pizza: CatalogoPizza
}

/** Lê o cardápio do balcão (mesmas consultas e mesmo filtro do PDV: só itens disponíveis). */
export async function carregarCatalogoNovoPedido(supabase: SupabaseClient): Promise<CatalogoNovoPedido> {
  const rid = await buscarRestauranteIdDoUsuario(supabase)
  if (!rid) throw new Error('Loja não encontrada.')
  const [itens, grupos, tamanhosPizza, bordasPizza, massas, regraPizza] = await Promise.all([
    listarItens(supabase, rid), listarGrupos(supabase, rid), listarTamanhosPadraoPizza(supabase, rid),
    listarBordasPizza(supabase, rid), listarMassasPizza(supabase, rid), buscarRegraPrecoPizza(supabase, rid),
  ])
  return {
    itens: itensNaOrdemDoCardapio(grupos, itens).filter((i) => i.status === 'disponivel' && podeVenderPeloEstoque(i.estoque)),
    grupos,
    pizza: { tamanhosPizza, bordasPizza, massasPizza: massasParaEscolha(massas), regraPizza },
  }
}

interface Linha extends LinhaConfigurada {
  uid: string
  item: ItemCardapio
  quantidade: number
}

const precisaConfigurar = (i: ItemCardapio) => i.tipoItem === 'pizza' || i.tamanhos.length > 0 || i.grupos.length > 0
const LINHA_VAZIA = { tamanhoNome: '', saborNome: '', bordaNome: '', massaNome: '', complementos: [] as string[], observacao: '' }
const ENTREGA_VAZIA = { cep: '', rua: '', numero: '', complemento: '', bairro: '', cidade: '', estado: '', referencia: '', taxa: '' }
const CAMPO = 'h-[44px] w-full rounded-menuzia border border-border px-3 text-[14px] text-text-main placeholder:text-text-subtle/60 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary'
const ROTULO = 'mb-1 block text-[11px] font-semibold uppercase tracking-wide text-text-subtle'

function descricaoLinha(l: Linha): string {
  return [l.tamanhoNome, l.saborNome, l.bordaNome && `Borda: ${l.bordaNome}`, l.massaNome && `Massa: ${l.massaNome}`, ...l.complementos, l.observacao && `Obs.: ${l.observacao}`]
    .filter(Boolean).join(' · ')
}

export function NovoPedidoModal({
  catalogo,
  erroCatalogo,
  onFechar,
  onLancado,
}: {
  catalogo: CatalogoNovoPedido | null
  erroCatalogo: string | null
  onFechar: () => void
  onLancado: (numero: number, aviso: string | null) => void
}) {
  const [passo, setPasso] = useState<1 | 2>(1)
  const [busca, setBusca] = useState('')
  const [grupo, setGrupo] = useState<string | null>(null)
  const [linhas, setLinhas] = useState<Linha[]>([])
  const [seletor, setSeletor] = useState<EstadoConfig | null>(null)
  const [modalidade, setModalidade] = useState<'retirada' | 'entrega'>('retirada')
  const [nome, setNome] = useState('')
  const [telefone, setTelefone] = useState('')
  const [entrega, setEntrega] = useState(ENTREGA_VAZIA)
  const [avisoCep, setAvisoCep] = useState<string | null>(null)
  const [formas, setFormas] = useState<EscolhaPdv[] | null>(null)
  const [pag, setPag] = useState<EstadoPagamentoPdv>({ exige: false, pagamento: null, erro: null })
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  // Uma chave por intenção: reenvio (rede caiu, clique duplo) devolve o mesmo atendimento e o mesmo pedido.
  const chaveConta = useRef(novaChave())
  const chaveLancamento = useRef(novaChave())
  const numeroRef = useRef<HTMLInputElement>(null)

  // Formas aceitas pela loja: uma leitura, ao chegar no passo 2.
  useEffect(() => {
    if (passo !== 2 || formas) return
    let vivo = true
    void chamar<{ formas: EscolhaPdv[] }>('/api/admin/balcao/pedido').then((r) => {
      if (vivo) setFormas(r.ok && r.dados ? r.dados.formas : [])
    })
    return () => { vivo = false }
  }, [passo, formas])

  const itensVisiveis = useMemo(() => {
    if (!catalogo) return []
    const q = busca.trim().toLowerCase()
    return catalogo.itens.filter((i) => (q ? i.nome.toLowerCase().includes(q) : !grupo || i.grupoId === grupo))
  }, [catalogo, busca, grupo])
  const gruposComItem = useMemo(
    () => (catalogo ? catalogo.grupos.filter((g) => catalogo.itens.some((i) => i.grupoId === g.id)) : []),
    [catalogo],
  )

  const precoLinha = (l: Linha) => (catalogo ? precoUnitarioPdv(l.item, l, catalogo.pizza) : 0) * l.quantidade
  const subtotal = Math.round(linhas.reduce((s, l) => s + precoLinha(l), 0) * 100) / 100
  const qtdNaSacola = (id: string) => linhas.filter((l) => l.item.id === id).reduce((s, l) => s + l.quantidade, 0)
  const taxaLida = modalidade === 'entrega' && entrega.taxa.trim() ? lerValor(entrega.taxa) : 0
  const taxaInformada = Number.isFinite(taxaLida) ? taxaLida : 0

  function adicionar(item: ItemCardapio) {
    if (precisaConfigurar(item)) {
      setSeletor({ item, tamanhoNome: '', saborNome: '', bordaId: '', massaId: '', complementosSelecionados: {}, observacao: '' })
      return
    }
    setLinhas((prev) => {
      const igual = prev.find((l) => l.item.id === item.id && !l.tamanhoNome && !l.saborNome && l.complementos.length === 0 && !l.observacao)
      if (igual) return prev.map((l) => (l.uid === igual.uid ? { ...l, quantidade: l.quantidade + 1 } : l))
      return [...prev, { uid: novaChave(), item, quantidade: 1, ...LINHA_VAZIA }]
    })
  }

  function confirmarSeletor(linha: LinhaConfigurada, quantidade: number) {
    if (!seletor) return
    const item = seletor.item
    setLinhas((prev) => [...prev, { uid: novaChave(), item, quantidade, ...linha }])
    setSeletor(null)
  }

  const mudarQtd = (uid: string, d: number) =>
    setLinhas((prev) => prev.map((l) => (l.uid === uid ? { ...l, quantidade: l.quantidade + d } : l)).filter((l) => l.quantidade > 0))

  async function buscarCep(cep: string) {
    setAvisoCep(null)
    try {
      const res = await fetch(`https://viacep.com.br/ws/${cep}/json/`)
      const d = (await res.json()) as { erro?: boolean; logradouro?: string; bairro?: string; localidade?: string; uf?: string }
      if (d.erro) return setAvisoCep('CEP não encontrado. Preencha à mão.')
      setEntrega((x) => ({ ...x, rua: d.logradouro || x.rua, bairro: d.bairro || x.bairro, cidade: d.localidade || x.cidade, estado: (d.uf || x.estado).toUpperCase() }))
      numeroRef.current?.focus()
    } catch {
      setAvisoCep('Não deu para buscar o CEP agora. Preencha à mão.')
    }
  }

  async function lancar() {
    if (enviando) return
    if (!nome.trim()) return setErro('Informe o nome do cliente.')
    if (modalidade === 'entrega') {
      const falta = [entrega.cep.replace(/\D/g, '').length !== 8 && 'CEP', !entrega.rua.trim() && 'rua', !entrega.numero.trim() && 'número',
        !entrega.bairro.trim() && 'bairro', !entrega.cidade.trim() && 'cidade', !entrega.estado.trim() && 'estado'].filter(Boolean)
      if (falta.length) return setErro(`Para entrega, informe ${falta.join(', ')}.`)
    }
    if (!pag.pagamento) return setErro('Escolha a forma de pagamento.')
    if (pag.erro) return setErro(pag.erro)
    setEnviando(true)
    setErro(null)
    const r = await chamar<{ numero: number; cobranca?: { ok: true; troco: number } | { ok: false; erro: string } | null }>('/api/admin/balcao/pedido', {
      method: 'POST',
      body: JSON.stringify({
        chaveConta: chaveConta.current,
        chaveLancamento: chaveLancamento.current,
        cliente: {
          modalidade, nome, telefone: telefone || undefined,
          entrega: modalidade === 'entrega' ? { ...entrega, taxa: entrega.taxa.trim() === '' ? null : entrega.taxa } : undefined,
        },
        pagamento: pag.pagamento,
        itens: linhas.map((l) => ({
          itemId: l.item.id, quantidade: l.quantidade, observacao: l.observacao, complementos: l.complementos,
          tamanhoNome: l.tamanhoNome || undefined, saborNome: l.saborNome || undefined, bordaNome: l.bordaNome || undefined, massaNome: l.massaNome || undefined,
        })),
      }),
    })
    setEnviando(false)
    if (!r.ok || !r.dados) {
      // Resposta do servidor (não queda de rede): o envio acabou; a próxima tentativa é uma intenção nova.
      if (r.status) { chaveConta.current = novaChave(); chaveLancamento.current = novaChave() }
      return setErro(r.erro ?? 'Não foi possível lançar o pedido.')
    }
    const cob = r.dados.cobranca
    onLancado(r.dados.numero, cob && !cob.ok ? `Pedido lançado, mas o pagamento NÃO foi registrado: ${cob.erro} Receba pela conta no PDV.` : null)
  }

  const sujo = linhas.length > 0 || nome.trim() !== ''

  return (
    <>
      {seletor && catalogo && (
        <ConfigurarItem
          state={seletor}
          catalogo={catalogo.pizza}
          onChange={(patch) => setSeletor((prev) => (prev ? { ...prev, ...patch } : prev))}
          onCancel={() => setSeletor(null)}
          onConfirm={confirmarSeletor}
        />
      )}
      <TelaPdv titulo={passo === 1 ? 'Novo pedido · Itens' : 'Novo pedido · Cliente e pagamento'} onVoltar={passo === 2 ? () => setPasso(1) : onFechar} semVoltar={passo === 1} livre larguraMax={1100} sujo={sujo} testid="novo-pedido">
        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          {/* Esquerda: catálogo (passo 1) ou cliente/pagamento (passo 2) */}
          <div className="flex min-h-0 flex-1 flex-col">
            {passo === 1 ? (
              <>
                <div className="space-y-2 border-b border-border px-4 py-3">
                  <label className="relative block">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-subtle" aria-hidden />
                    <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar item…" aria-label="Buscar item" className={`${CAMPO} pl-9`} data-testid="novo-pedido-busca" />
                  </label>
                  {!busca && gruposComItem.length > 1 && (
                    <div className="flex gap-1.5 overflow-x-auto pb-0.5" role="tablist" aria-label="Categorias">
                      {[{ id: null as string | null, nome: 'Todos' }, ...gruposComItem].map((g) => (
                        <button key={g.id ?? 'todos'} type="button" role="tab" aria-selected={grupo === g.id} onClick={() => setGrupo(g.id)}
                          className={`h-[32px] shrink-0 rounded-full border px-3 text-[12.5px] font-semibold transition-colors ${grupo === g.id ? 'border-primary bg-primary text-white' : 'border-border bg-white text-text-main hover:border-primary/60'}`}>
                          {g.nome}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto p-3">
                  {erroCatalogo ? (
                    <p className="rounded-menuzia bg-danger-bg px-3 py-2 text-[13px] font-semibold text-danger">{erroCatalogo}</p>
                  ) : !catalogo ? (
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4" aria-busy="true" aria-label="Carregando cardápio">
                      {Array.from({ length: 8 }, (_, i) => <div key={i} className="h-[168px] animate-pulse rounded-menuzia bg-page" />)}
                    </div>
                  ) : itensVisiveis.length === 0 ? (
                    <p className="py-10 text-center text-[13px] text-text-subtle">Nenhum item {busca ? `com “${busca}”` : 'nesta categoria'}.</p>
                  ) : (
                    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                      {itensVisiveis.map((i) => {
                        const n = qtdNaSacola(i.id)
                        return (
                          <li key={i.id}>
                            <button type="button" onClick={() => adicionar(i)} data-testid="novo-pedido-item"
                              className={`group relative flex h-full w-full flex-col overflow-hidden rounded-menuzia border bg-white text-left transition-all hover:-translate-y-px hover:shadow-md active:scale-[0.98] ${n ? 'border-status-ready ring-1 ring-status-ready' : 'border-border hover:border-primary/60'}`}>
                              <FotoItem url={i.imagemThumbUrl ?? i.imagemUrl} nome={i.nome} tamanho={240} className="!h-[100px] !w-full !rounded-none" />
                              <span className="flex flex-1 flex-col gap-0.5 p-2">
                                <span className="line-clamp-2 text-[13px] font-semibold leading-tight text-text-main">{i.nome}</span>
                                <span className="mt-auto text-[13px] font-semibold text-price-text">
                                  {precisaConfigurar(i) && (i.tipoItem === 'pizza' || i.tamanhos.length > 0) ? 'a partir de ' : ''}{formatBRL(i.promocaoPreco ?? i.preco)}
                                </span>
                              </span>
                              {n > 0 && <span className="absolute right-1.5 top-1.5 grid h-6 min-w-6 place-items-center rounded-full bg-status-ready px-1.5 text-[12px] font-semibold text-white">{n}</span>}
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </div>
              </>
            ) : (
              <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4" data-testid="novo-pedido-cliente">
                <div role="radiogroup" aria-label="Retirada ou entrega" className="grid grid-cols-2 gap-2">
                  {([['retirada', 'Retirada', 'Cliente busca no balcão', <ShoppingBag key="r" className="h-5 w-5" />], ['entrega', 'Entrega', 'Vai até o cliente', <Capacete key="e" className="h-5 w-5" />]] as const).map(([m, rotulo, dica, icone]) => (
                    <button key={m} type="button" role="radio" aria-checked={modalidade === m} onClick={() => { setModalidade(m); setErro(null) }} data-testid={`novo-pedido-${m}`}
                      className={`flex items-center gap-2.5 rounded-menuzia border-2 px-3 py-2.5 text-left transition-colors ${modalidade === m ? 'border-primary bg-alert-bg text-primary-dark' : 'border-border bg-white text-text-main hover:border-primary/60'}`}>
                      {icone}
                      <span><span className="block text-[13.5px] font-semibold uppercase tracking-wide">{rotulo}</span><span className="block text-[11.5px] text-text-subtle">{dica}</span></span>
                    </button>
                  ))}
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <label className="block">
                    <span className={ROTULO}>Nome do cliente <span className="text-danger">*</span></span>
                    <NomeClienteComSugestoes nome={nome} setNome={setNome} setTelefone={setTelefone} testid="novo-pedido-nome" className={CAMPO} />
                  </label>
                  <label className="block">
                    <span className={ROTULO}>Telefone (opcional)</span>
                    <input value={telefone} inputMode="tel" onChange={(e) => setTelefone(mascararTelefone(e.target.value))} placeholder="(27) 99999-8888" className={CAMPO} data-testid="novo-pedido-telefone" />
                  </label>
                </div>
                {modalidade === 'entrega' && (
                  <div className="space-y-2 rounded-menuzia border border-border bg-page/40 p-3" data-testid="novo-pedido-entrega">
                    <div className="grid grid-cols-3 gap-2">
                      <label className="block">
                        <span className={ROTULO}>CEP <span className="text-danger">*</span></span>
                        <input inputMode="numeric" placeholder="29000-000" value={entrega.cep} className={CAMPO}
                          onChange={(e) => {
                            const d = e.target.value.replace(/\D/g, '').slice(0, 8)
                            setEntrega((x) => ({ ...x, cep: d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d }))
                            if (d.length === 8) void buscarCep(d)
                          }} />
                      </label>
                      <label className="col-span-2 block">
                        <span className={ROTULO}>Rua <span className="text-danger">*</span></span>
                        <input value={entrega.rua} onChange={(e) => setEntrega((x) => ({ ...x, rua: e.target.value }))} className={CAMPO} />
                      </label>
                    </div>
                    {avisoCep && <p className="text-[12px] font-semibold text-warn">{avisoCep}</p>}
                    <div className="grid grid-cols-3 gap-2">
                      <label className="block">
                        <span className={ROTULO}>Número <span className="text-danger">*</span></span>
                        <input ref={numeroRef} value={entrega.numero} onChange={(e) => setEntrega((x) => ({ ...x, numero: e.target.value }))} className={CAMPO} />
                      </label>
                      <label className="col-span-2 block">
                        <span className={ROTULO}>Bairro <span className="text-danger">*</span></span>
                        <input value={entrega.bairro} onChange={(e) => setEntrega((x) => ({ ...x, bairro: e.target.value }))} className={CAMPO} />
                      </label>
                    </div>
                    <div className="grid grid-cols-4 gap-2">
                      <label className="col-span-3 block">
                        <span className={ROTULO}>Cidade <span className="text-danger">*</span></span>
                        <input value={entrega.cidade} onChange={(e) => setEntrega((x) => ({ ...x, cidade: e.target.value }))} className={CAMPO} />
                      </label>
                      <label className="block">
                        <span className={ROTULO}>UF <span className="text-danger">*</span></span>
                        <input maxLength={2} value={entrega.estado} onChange={(e) => setEntrega((x) => ({ ...x, estado: e.target.value.replace(/[^a-z]/gi, '').toUpperCase() }))} className={CAMPO} />
                      </label>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="block">
                        <span className={ROTULO}>Complemento</span>
                        <input value={entrega.complemento} onChange={(e) => setEntrega((x) => ({ ...x, complemento: e.target.value }))} className={CAMPO} />
                      </label>
                      <label className="block">
                        <span className={ROTULO}>Taxa de entrega</span>
                        <input inputMode="decimal" placeholder="Tabela da loja" value={entrega.taxa} onChange={(e) => setEntrega((x) => ({ ...x, taxa: e.target.value.replace(/[^\d.,]/g, '').slice(0, 8) }))} className={CAMPO} />
                      </label>
                    </div>
                    <p className="text-[12px] text-text-subtle">Taxa vazia usa a tabela de frete da loja (calculada ao lançar).</p>
                  </div>
                )}
                <BlocoPagamento
                  comandaId={null}
                  subtotalCarrinho={subtotal}
                  versao={0}
                  onMudar={setPag}
                  infoFixa={formas ? { tipo: 'balcao', entrega: modalidade === 'entrega', totalAtual: 0, taxaPendente: taxaInformada, formas, atual: null } : null}
                />
                {!formas && <div className="h-[180px] animate-pulse rounded-menuzia bg-page" aria-label="Carregando formas de pagamento" />}
              </div>
            )}
          </div>

          {/* Direita: o pedido */}
          <aside className="flex max-h-[38vh] flex-col border-t border-border bg-page/40 md:max-h-none md:w-[330px] md:border-l md:border-t-0" aria-label="Pedido">
            <div className="flex items-center justify-between px-4 pb-1 pt-3">
              <span className="text-[12px] font-semibold uppercase tracking-wide text-text-subtle">Pedido</span>
              <span className="text-[12px] text-text-subtle">{linhas.reduce((s, l) => s + l.quantidade, 0)} {linhas.length === 1 && linhas[0].quantidade === 1 ? 'item' : 'itens'}</span>
            </div>
            <ul className="min-h-0 flex-1 space-y-1.5 overflow-y-auto px-3 pb-2" data-testid="novo-pedido-linhas">
              {linhas.length === 0 && <li className="px-1 py-6 text-center text-[13px] text-text-subtle">Toque nos itens para adicionar.</li>}
              {linhas.map((l) => (
                <li key={l.uid} className="rounded-menuzia border border-border bg-white p-2">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-semibold text-text-main">{l.item.nome}</p>
                      {descricaoLinha(l) && <p className="line-clamp-2 text-[11.5px] text-text-subtle">{descricaoLinha(l)}</p>}
                    </div>
                    <span className="shrink-0 text-[13px] font-semibold text-text-main">{formatBRL(precoLinha(l))}</span>
                  </div>
                  <div className="mt-1.5 flex items-center gap-1">
                    <button type="button" onClick={() => mudarQtd(l.uid, -1)} aria-label={l.quantidade === 1 ? `Remover ${l.item.nome}` : `Diminuir ${l.item.nome}`}
                      className="grid h-8 w-8 place-items-center rounded-menuzia border border-border text-text-main hover:border-primary">
                      {l.quantidade === 1 ? <Trash2 className="h-3.5 w-3.5 text-danger" /> : <Minus className="h-3.5 w-3.5" />}
                    </button>
                    <span className="w-7 text-center text-[13px] font-semibold" aria-live="polite">{l.quantidade}</span>
                    <button type="button" onClick={() => mudarQtd(l.uid, 1)} aria-label={`Aumentar ${l.item.nome}`}
                      className="grid h-8 w-8 place-items-center rounded-menuzia border border-border text-text-main hover:border-primary">
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
            <div className="space-y-2 border-t border-border bg-white px-4 py-3">
              {erro && <p className="rounded-menuzia bg-danger-bg px-3 py-2 text-[12.5px] font-semibold text-danger" role="alert" data-testid="novo-pedido-erro">{erro}</p>}
              <div className="flex items-baseline justify-between">
                <span className="text-[13px] font-semibold text-text-subtle">Itens</span>
                <span className="text-[18px] font-semibold text-text-main" data-testid="novo-pedido-subtotal">{formatBRL(subtotal)}</span>
              </div>
              {passo === 1 ? (
                <button type="button" disabled={linhas.length === 0} onClick={() => { setErro(null); setPasso(2) }} data-testid="novo-pedido-continuar"
                  className="h-[48px] w-full rounded-menuzia bg-primary text-[14px] font-semibold text-white transition-colors hover:bg-primary-dark disabled:opacity-50">
                  Continuar
                </button>
              ) : (
                <button type="button" disabled={enviando || !formas} onClick={() => void lancar()} data-testid="novo-pedido-lancar"
                  className="h-[48px] w-full rounded-menuzia bg-status-ready text-[14px] font-semibold text-white transition-all hover:brightness-95 disabled:opacity-50">
                  {enviando ? 'Lançando…' : 'Lançar pedido'}
                </button>
              )}
            </div>
          </aside>
        </div>
      </TelaPdv>
    </>
  )
}
