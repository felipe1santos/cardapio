import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ERRO_ESTOQUE_PREFIXO } from '@/lib/estoque'

/**
 * 0252 estoque por item. O comportamento dos gatilhos é provado no banco por scripts/estoque/testar-0252.mjs (numa
 * transação desfeita no fim); aqui ficam as travas de texto que não podem sumir numa edição futura.
 */
const sql = readFileSync('supabase/migrations/0252_estoque_itens.sql', 'utf8').replace(/\r\n/g, '\n')
const corpo = (fn: string) => sql.slice(sql.indexOf(`function public.${fn}(`), sql.indexOf('end $$;', sql.indexOf(`function public.${fn}(`)))

describe('0252 estoque por item', () => {
  it('é aditiva: item atual fica sem controle', () => {
    expect(sql).toMatch(/add column if not exists estoque_controlado boolean not null default false/)
    expect(sql).not.toMatch(/\bupdate public\.itens_cardapio set estoque_controlado/)
  })
  it('baixa trava a linha do item e só recusa pedido que não é de app', () => {
    const b = corpo('estoque_baixar')
    expect(b).toMatch(/for update;/)
    expect(b).toMatch(/origem_detalhe \? 'externoId'/)
    expect(b).toContain(`'${ERRO_ESTOQUE_PREFIXO}'`)
    expect(b).toMatch(/estoque_qtd <= 0 and it\.estoque_ao_zerar = 'encomenda' then return 0/)
  })
  it('gravação direta não escolhe o quanto foi baixado', () => {
    expect(corpo('estoque_pedido_item_alterado')).toMatch(/if pg_trigger_depth\(\) = 1 then new\.estoque_baixado := old\.estoque_baixado; end if;/)
    expect(corpo('estoque_pedido_item_novo')).toMatch(/new\.estoque_baixado := 0;/)
  })
  it('devolve no cancelamento da linha, do pedido e quando a linha é apagada', () => {
    expect(sql).toMatch(/create trigger pedido_itens_estoque_novo\s+before insert on public\.pedido_itens/)
    expect(sql).toMatch(/create trigger pedido_itens_estoque_alterado\s+before update of quantidade, cancelado_em, estoque_baixado on public\.pedido_itens/)
    expect(sql).toMatch(/create trigger pedido_itens_estoque_apagado\s+after delete on public\.pedido_itens/)
    expect(sql).toMatch(/create trigger pedidos_estoque_cancelado\s+after update of status on public\.pedidos/)
  })
  it('funções internas fora do alcance do navegador', () => {
    for (const fn of ['estoque_baixar(uuid, uuid, integer)', 'estoque_devolver(uuid, integer)', 'estoque_pedido_item_novo()', 'estoque_pedido_item_alterado()', 'estoque_pedido_item_apagado()', 'estoque_pedido_cancelado()']) {
      expect(sql).toContain(`revoke all on function public.${fn} from public, anon, authenticated;`)
    }
  })
})
