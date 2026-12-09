import { describe, expect, it } from 'vitest'
import { contarPorDia, filtrarEncomendas, rotuloFiltro, type FiltroEncomendas } from './encomenda-filtro'

// Quarta, 09/12/2026, 22:30 em São Paulo (01:30 UTC do dia 10): a virada do dia em UTC não pode mudar o "hoje".
const AGORA = new Date('2026-12-10T01:30:00Z')
const enc = (id: string, agendadoPara: string | null) => ({ id, agendadoPara })

const lista = [
  enc('ontem', '2026-12-08T15:00:00Z'), // terça 08/12 12:00 SP — atrasada
  enc('hoje', '2026-12-09T20:00:00Z'), // quarta 09/12 17:00 SP
  enc('hoje-noite', '2026-12-10T02:00:00Z'), // quarta 09/12 23:00 SP (já é dia 10 em UTC)
  enc('amanha', '2026-12-10T13:00:00Z'), // quinta 10/12 10:00 SP
  enc('sabado', '2026-12-12T18:00:00Z'), // sábado 12/12
  enc('semana-que-vem', '2026-12-17T18:00:00Z'), // quinta 17/12
  enc('sem-data', null),
]
const ids = (f: FiltroEncomendas) => filtrarEncomendas(lista, f, AGORA).map((e) => e.id)

describe('filtrarEncomendas', () => {
  it('todas: devolve tudo', () => {
    expect(ids({ tipo: 'todas' })).toHaveLength(lista.length)
  })
  it('hoje: inclui as atrasadas e usa o dia de São Paulo, não o de UTC', () => {
    expect(ids({ tipo: 'hoje' })).toEqual(['ontem', 'hoje', 'hoje-noite'])
  })
  it('amanhã: só o dia seguinte em São Paulo', () => {
    expect(ids({ tipo: 'amanha' })).toEqual(['amanha'])
  })
  it('semana: atrasadas + hoje até hoje+6', () => {
    expect(ids({ tipo: 'semana' })).toEqual(['ontem', 'hoje', 'hoje-noite', 'amanha', 'sabado'])
  })
  it('dia: só a data escolhida', () => {
    expect(ids({ tipo: 'dia', data: '2026-12-12' })).toEqual(['sabado'])
    expect(ids({ tipo: 'dia', data: '2026-12-11' })).toEqual([])
  })
  it('encomenda sem data só aparece em "todas"', () => {
    for (const f of [{ tipo: 'hoje' }, { tipo: 'amanha' }, { tipo: 'semana' }] as FiltroEncomendas[]) expect(ids(f)).not.toContain('sem-data')
  })
})

describe('contarPorDia', () => {
  it('agrupa por dia de São Paulo, em ordem', () => {
    expect(contarPorDia(lista)).toEqual([
      { data: '2026-12-08', qtd: 1 },
      { data: '2026-12-09', qtd: 2 },
      { data: '2026-12-10', qtd: 1 },
      { data: '2026-12-12', qtd: 1 },
      { data: '2026-12-17', qtd: 1 },
    ])
  })
})

describe('rotuloFiltro', () => {
  it('textos curtos para o selo do cabeçalho', () => {
    expect(rotuloFiltro({ tipo: 'hoje' })).toBe('Hoje')
    expect(rotuloFiltro({ tipo: 'amanha' })).toBe('Amanhã')
    expect(rotuloFiltro({ tipo: 'semana' })).toBe('7 dias')
    expect(rotuloFiltro({ tipo: 'dia', data: '2026-12-12' })).toBe('12/12')
    expect(rotuloFiltro({ tipo: 'todas' })).toBe('Todas')
  })
})
