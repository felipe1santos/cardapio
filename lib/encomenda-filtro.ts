/**
 * Filtro por data da coluna Encomendas do Kanban (09/12/2026, pedido do dono).
 *
 * Só filtra o que o Kanban já carregou — nenhuma consulta nova. A data é a de entrega/retirada
 * (`agendadoPara`), no dia de São Paulo. "Hoje" e "7 dias" incluem as atrasadas (data que já
 * passou e a encomenda segue ativa), para nenhuma ficar esquecida fora do filtro.
 */
import { dataSaoPaulo, somaDias } from './agendamento'

export type FiltroEncomendas =
  | { tipo: 'todas' }
  | { tipo: 'hoje' }
  | { tipo: 'amanha' }
  | { tipo: 'semana' }
  | { tipo: 'dia'; data: string }

const diaDe = (iso: string | null | undefined): string | null => (iso ? dataSaoPaulo(new Date(iso)) : null)

export function filtrarEncomendas<T extends { agendadoPara?: string | null }>(lista: T[], f: FiltroEncomendas, agora: Date = new Date()): T[] {
  if (f.tipo === 'todas') return lista
  const hoje = dataSaoPaulo(agora)
  return lista.filter((e) => {
    const dia = diaDe(e.agendadoPara)
    if (!dia) return false
    if (f.tipo === 'hoje') return dia <= hoje
    if (f.tipo === 'amanha') return dia === somaDias(hoje, 1)
    if (f.tipo === 'semana') return dia <= somaDias(hoje, 6)
    return dia === f.data
  })
}

/** Dias com encomenda e quantas em cada um, em ordem (atalhos do balão). */
export function contarPorDia(lista: { agendadoPara?: string | null }[]): { data: string; qtd: number }[] {
  const m = new Map<string, number>()
  for (const e of lista) {
    const dia = diaDe(e.agendadoPara)
    if (dia) m.set(dia, (m.get(dia) ?? 0) + 1)
  }
  return [...m.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([data, qtd]) => ({ data, qtd }))
}

export function rotuloFiltro(f: FiltroEncomendas): string {
  if (f.tipo === 'hoje') return 'Hoje'
  if (f.tipo === 'amanha') return 'Amanhã'
  if (f.tipo === 'semana') return '7 dias'
  if (f.tipo === 'dia') return `${f.data.slice(8, 10)}/${f.data.slice(5, 7)}`
  return 'Todas'
}

/** Lê o filtro guardado na aba; qualquer coisa estranha vira "todas". */
export function lerFiltro(bruto: string | null): FiltroEncomendas {
  try {
    const f = JSON.parse(bruto ?? '') as FiltroEncomendas
    if (f && (f.tipo === 'todas' || f.tipo === 'hoje' || f.tipo === 'amanha' || f.tipo === 'semana')) return { tipo: f.tipo }
    if (f && f.tipo === 'dia' && typeof f.data === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(f.data)) return { tipo: 'dia', data: f.data }
  } catch { /* sem filtro guardado */ }
  return { tipo: 'todas' }
}
