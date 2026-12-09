'use client'

import { CalendarClock, EyeOff, Minus, PackageX, Plus } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { situacaoEstoque, type AoZerar, type EstoqueItem } from '@/lib/estoque'

/**
 * Seção "Estoque" do cadastro do item (0252, 09/12/2026). Caixinha desmarcada = o item funciona como sempre.
 * Marcada: quantidade (com − e +) e o que acontece quando acabar, em três cartões com uma linha de explicação.
 */

export interface EstadoEstoqueForm {
  estoqueLigado: boolean
  /** Texto para o campo aceitar apagar enquanto digita. */
  estoqueQtd: string
  estoqueAoZerar: AoZerar
}

const OPCOES: { id: AoZerar; titulo: string; texto: string; Icone: typeof PackageX }[] = [
  { id: 'esgotado', titulo: 'Mostrar como esgotado', texto: 'Continua no cardápio, apagado e com o selo "Esgotado". Ninguém consegue pedir.', Icone: PackageX },
  { id: 'esconder', titulo: 'Esconder do cardápio', texto: 'Some da vitrine e do PDV até você repor o estoque.', Icone: EyeOff },
  { id: 'encomenda', titulo: 'Aceitar por encomenda', texto: 'Vira item por encomenda: o cliente escolhe a data e pede separado.', Icone: CalendarClock },
]

export function EstoqueItemForm({
  estado,
  onMudar,
  encomendaFixa,
  prazoEncomenda,
  onPrazoEncomenda,
}: {
  estado: EstadoEstoqueForm
  onMudar: (patch: Partial<EstadoEstoqueForm>) => void
  /** O item já é "por encomenda" sempre: a 3ª opção não faz sentido e some. */
  encomendaFixa: boolean
  prazoEncomenda: string
  onPrazoEncomenda: (v: string) => void
}) {
  const qtd = Number(estado.estoqueQtd)
  const somar = (d: number) => onMudar({ estoqueQtd: String(Math.max(0, (Number.isFinite(qtd) ? qtd : 0) + d)) })
  const opcoes = encomendaFixa ? OPCOES.filter((o) => o.id !== 'encomenda') : OPCOES

  return (
    <div className="space-y-3" data-testid="produto-estoque">
      <div className="text-[11px] font-semibold uppercase tracking-wide text-text-subtle">Estoque</div>
      <label className={`flex cursor-pointer items-start gap-3 rounded-[5px] border px-3 py-2.5 transition-colors ${estado.estoqueLigado ? 'border-primary bg-[#F0F9FF]' : 'border-[#e5e7eb] hover:border-[#cbd5e1]'}`}>
        <input
          type="checkbox"
          checked={estado.estoqueLigado}
          onChange={(e) => onMudar({ estoqueLigado: e.target.checked, ...(e.target.checked && estado.estoqueQtd === '' ? { estoqueQtd: '0' } : {}) })}
          className="mt-0.5 h-[18px] w-[18px] flex-shrink-0 cursor-pointer accent-[#0688D4]"
          data-testid="produto-estoque-ligar"
        />
        <span>
          <span className="block text-[13.5px] font-semibold text-[#1f2937]">Definir estoque</span>
          <span className="block text-[12px] text-[#6b7280]">
            {estado.estoqueLigado ? 'A quantidade baixa sozinha a cada pedido e volta se o pedido for cancelado.' : 'Desmarcado: o item vende sem limite, como hoje.'}
          </span>
        </span>
      </label>

      {estado.estoqueLigado && (
        <div className="space-y-4 border-l-2 border-primary/30 pl-3">
          <div>
            <div className="mb-1.5 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-[#5b6472]">Quantidade disponível</div>
            <div className="flex items-center gap-2">
              <div className="flex items-center rounded-[5px] border border-[#d1d5db]">
                <button type="button" onClick={() => somar(-1)} disabled={!(qtd > 0)} aria-label="Diminuir estoque" className="grid h-[40px] w-[40px] place-items-center text-text-main hover:bg-page disabled:text-[#cbd5e1]">
                  <Minus className="h-4 w-4" />
                </button>
                <input
                  inputMode="numeric"
                  value={estado.estoqueQtd}
                  onChange={(e) => onMudar({ estoqueQtd: e.target.value.replace(/\D/g, '').slice(0, 5) })}
                  aria-label="Quantidade em estoque"
                  className="h-[40px] w-[72px] border-x border-[#d1d5db] text-center text-[15px] font-semibold text-text-main focus:outline-none focus:ring-1 focus:ring-primary"
                  data-testid="produto-estoque-qtd"
                />
                <button type="button" onClick={() => somar(1)} aria-label="Aumentar estoque" className="grid h-[40px] w-[40px] place-items-center text-text-main hover:bg-page">
                  <Plus className="h-4 w-4" />
                </button>
              </div>
              {[10, 50].map((n) => (
                <button key={n} type="button" onClick={() => somar(n)} className="h-[32px] rounded-[5px] border border-[#d1d5db] px-2.5 text-[12px] font-semibold text-text-main hover:border-primary hover:text-primary">
                  +{n}
                </button>
              ))}
            </div>
            {estado.estoqueQtd !== '' && qtd === 0 && (
              <p className="mt-1.5 text-[11.5px] font-medium text-[#92400E]">Com 0, o item já fica “{OPCOES.find((o) => o.id === estado.estoqueAoZerar)?.titulo.toLowerCase()}”.</p>
            )}
          </div>

          <div>
            <div className="mb-1.5 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-[#5b6472]">Quando o estoque acabar</div>
            <div role="radiogroup" aria-label="Quando o estoque acabar" className="grid gap-2">
              {opcoes.map(({ id, titulo, texto, Icone }) => {
                const sel = estado.estoqueAoZerar === id
                return (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={sel}
                    onClick={() => onMudar({ estoqueAoZerar: id })}
                    className={`flex items-start gap-3 rounded-[5px] border px-3 py-2.5 text-left transition-colors ${sel ? 'border-primary bg-[#F0F9FF] ring-1 ring-primary' : 'border-[#e5e7eb] hover:border-[#cbd5e1]'}`}
                    data-testid={`produto-estoque-${id}`}
                  >
                    <Icone className={`mt-0.5 h-5 w-5 flex-shrink-0 ${sel ? 'text-primary' : 'text-[#6b7280]'}`} aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13.5px] font-semibold text-[#1f2937]">{titulo}</span>
                      <span className="block text-[12px] leading-snug text-[#6b7280]">{texto}</span>
                    </span>
                    <span className={`mt-0.5 grid h-[18px] w-[18px] flex-shrink-0 place-items-center rounded-full border-2 ${sel ? 'border-primary' : 'border-[#cbd5e1]'}`} aria-hidden>
                      {sel && <span className="h-2 w-2 rounded-full bg-primary" />}
                    </span>
                  </button>
                )
              })}
            </div>
            {estado.estoqueAoZerar === 'encomenda' && !encomendaFixa && (
              <div className="mt-3">
                <label className="cf"><input className="cf-campo" inputMode="numeric" placeholder=" " value={prazoEncomenda} onChange={(e) => onPrazoEncomenda(e.target.value.replace(/\D/g, ''))} data-testid="produto-estoque-prazo" /><span className="cf-rotulo">Prazo mínimo da encomenda (horas)</span></label>
                <p className="mt-1.5 text-[11.5px] leading-snug text-text-subtle">Ex.: 24 = depois que acabar, o cliente só escolhe data a partir de amanhã.</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

/** Selo de estoque na lista do Gestor (ao lado do status). */
export function SeloEstoque({ estoque }: { estoque: EstoqueItem | null | undefined }) {
  const s = situacaoEstoque(estoque)
  if (s === 'livre' || !estoque) return null
  if (s === 'tem') {
    return estoque.qtd <= 5
      ? <Badge tone="pending" data-testid="selo-estoque">Últimas {estoque.qtd}</Badge>
      : <Badge tone="alert" data-testid="selo-estoque">Estoque {estoque.qtd}</Badge>
  }
  const texto = s === 'encomenda' ? 'Sem estoque · encomenda' : s === 'esconder' ? 'Sem estoque · oculto' : 'Sem estoque'
  return <Badge tone="danger" data-testid="selo-estoque">{texto}</Badge>
}
