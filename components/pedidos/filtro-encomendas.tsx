'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { CalendarDays, Filter, X } from 'lucide-react'
import { dataSaoPaulo } from '@/lib/agendamento'
import { contarPorDia, filtrarEncomendas, rotuloFiltro, type FiltroEncomendas } from '@/lib/encomenda-filtro'

const DIA_CURTO = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']

function textoDia(data: string, hoje: string): string {
  const dm = `${data.slice(8, 10)}/${data.slice(5, 7)}`
  if (data < hoje) return `${dm} · atrasada`
  const dia = DIA_CURTO[new Date(`${data}T12:00:00-03:00`).getUTCDay()]
  return `${dia}, ${dm}`
}

/**
 * Funil da coluna Encomendas (09/12/2026): balão pequeno ancorado no botão, com atalhos
 * (Hoje, Amanhã, 7 dias), os dias que têm encomenda e um campo de data. Só filtra a lista
 * que o Kanban já tem; não busca nada.
 */
export function FiltroEncomendasBotao({
  encomendas,
  filtro,
  onFiltro,
}: {
  encomendas: { agendadoPara?: string | null }[]
  filtro: FiltroEncomendas
  onFiltro: (f: FiltroEncomendas) => void
}) {
  const [aberto, setAberto] = useState(false)
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null)
  const botao = useRef<HTMLButtonElement>(null)
  const balao = useRef<HTMLDivElement>(null)
  const ativo = filtro.tipo !== 'todas'

  useEffect(() => {
    if (!aberto) return
    const fora = (e: MouseEvent) => {
      const alvo = e.target as Node
      if (!balao.current?.contains(alvo) && !botao.current?.contains(alvo)) setAberto(false)
    }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setAberto(false); botao.current?.focus() } }
    const fechar = () => setAberto(false)
    document.addEventListener('mousedown', fora)
    document.addEventListener('keydown', esc)
    window.addEventListener('resize', fechar)
    return () => {
      document.removeEventListener('mousedown', fora)
      document.removeEventListener('keydown', esc)
      window.removeEventListener('resize', fechar)
    }
  }, [aberto])

  function abrir() {
    if (aberto) return setAberto(false)
    const r = botao.current?.getBoundingClientRect()
    if (r) setPos({ top: r.bottom + 6, left: Math.max(8, Math.min(r.left, window.innerWidth - 288)) })
    setAberto(true)
  }

  function escolher(f: FiltroEncomendas) {
    onFiltro(f)
    setAberto(false)
  }

  const agora = new Date()
  const hoje = dataSaoPaulo(agora)
  const qtd = (f: FiltroEncomendas) => filtrarEncomendas(encomendas, f, agora).length
  const dias = contarPorDia(encomendas)
  const igual = (f: FiltroEncomendas) => f.tipo === filtro.tipo && (f.tipo !== 'dia' || (filtro.tipo === 'dia' && f.data === filtro.data))
  const atalho = (f: FiltroEncomendas, rotulo: string) => (
    <button
      type="button"
      onClick={() => escolher(f)}
      aria-pressed={igual(f)}
      className={`flex items-center justify-between rounded-menuzia border px-2.5 py-1.5 text-[12.5px] font-semibold ${igual(f) ? 'border-[#7E22CE] bg-[#7E22CE] text-white' : 'border-[#E9D5FF] bg-[#FAF5FF] text-[#6B21A8] hover:border-[#C084FC]'}`}
      data-testid={`filtro-enc-${f.tipo}`}
    >
      {rotulo}
      <span className={`ml-2 rounded-full px-1.5 text-[11px] ${igual(f) ? 'bg-white/20' : 'bg-white text-[#7E22CE]'}`}>{qtd(f)}</span>
    </button>
  )

  return (
    <>
      <button
        ref={botao}
        type="button"
        onClick={abrir}
        aria-expanded={aberto}
        aria-haspopup="dialog"
        aria-label={ativo ? `Filtro de encomendas: ${rotuloFiltro(filtro)}. Alterar` : 'Filtrar encomendas por data'}
        title="Filtrar por data"
        className={`ml-auto grid h-[24px] w-[24px] place-items-center rounded-menuzia transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-white ${ativo ? 'bg-white text-[#7E22CE]' : 'bg-white/15 text-white hover:bg-white/30'}`}
        data-testid="filtro-encomendas"
      >
        <Filter className="h-[14px] w-[14px]" fill={ativo ? 'currentColor' : 'none'} />
      </button>
      {aberto && pos && createPortal(
        <div
          ref={balao}
          role="dialog"
          aria-label="Filtrar encomendas por data"
          style={{ top: pos.top, left: pos.left }}
          className="fixed z-[80] w-[280px] rounded-menuzia border border-[#E9D5FF] bg-white p-3 shadow-[0_10px_30px_rgba(17,24,39,0.15)]"
          data-testid="filtro-encomendas-balao"
        >
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[12px] font-semibold uppercase tracking-wide text-[#6B21A8]">Filtrar por data</span>
            <button type="button" onClick={() => setAberto(false)} aria-label="Fechar" className="grid h-6 w-6 place-items-center rounded-menuzia text-text-subtle hover:bg-page"><X className="h-4 w-4" /></button>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {atalho({ tipo: 'hoje' }, 'Hoje')}
            {atalho({ tipo: 'amanha' }, 'Amanhã')}
            {atalho({ tipo: 'semana' }, '7 dias')}
            {atalho({ tipo: 'todas' }, 'Todas')}
          </div>
          {dias.length > 0 && (
            <>
              <div className="mb-1 mt-3 text-[11px] font-semibold uppercase tracking-wide text-text-subtle">Dias com encomenda</div>
              <ul className="max-h-[180px] space-y-0.5 overflow-y-auto">
                {dias.map((d) => {
                  const f: FiltroEncomendas = { tipo: 'dia', data: d.data }
                  return (
                    <li key={d.data}>
                      <button
                        type="button"
                        onClick={() => escolher(f)}
                        aria-pressed={igual(f)}
                        className={`flex w-full items-center justify-between rounded-menuzia px-2 py-1.5 text-left text-[13px] ${igual(f) ? 'bg-[#F3E8FF] font-semibold text-[#6B21A8]' : d.data < hoje ? 'text-[#B91C1C] hover:bg-[#FEF2F2]' : 'text-text-main hover:bg-[#FAF5FF]'}`}
                        data-testid="filtro-enc-dia"
                      >
                        <span>{d.data === hoje ? `hoje, ${d.data.slice(8, 10)}/${d.data.slice(5, 7)}` : textoDia(d.data, hoje)}</span>
                        <span className="text-[12px] font-semibold">{d.qtd}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </>
          )}
          <label className="mt-3 flex items-center gap-2 border-t border-border pt-3 text-[12.5px] text-text-subtle">
            <CalendarDays className="h-4 w-4 shrink-0 text-[#7E22CE]" />
            <span className="shrink-0">Outra data</span>
            <input
              type="date"
              value={filtro.tipo === 'dia' ? filtro.data : ''}
              onChange={(e) => { if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) escolher({ tipo: 'dia', data: e.target.value }) }}
              className="h-[30px] min-w-0 flex-1 rounded-menuzia border border-border px-1.5 text-[13px] text-text-main focus:border-[#7E22CE] focus:outline-none"
              data-testid="filtro-enc-data"
            />
          </label>
        </div>,
        document.body,
      )}
    </>
  )
}

/** Selo do filtro ativo no cabeçalho roxo, com o X que limpa. */
export function SeloFiltroEncomendas({ filtro, onLimpar }: { filtro: FiltroEncomendas; onLimpar: () => void }) {
  if (filtro.tipo === 'todas') return null
  return (
    <span className="inline-flex h-[20px] items-center gap-1 rounded-full bg-white/20 pl-2 pr-0.5 text-[11px] font-semibold text-white" data-testid="filtro-encomendas-selo">
      {rotuloFiltro(filtro)}
      <button type="button" onClick={onLimpar} aria-label="Limpar filtro de data" className="grid h-4 w-4 place-items-center rounded-full hover:bg-white/30"><X className="h-3 w-3" /></button>
    </span>
  )
}
