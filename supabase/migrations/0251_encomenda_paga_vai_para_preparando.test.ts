import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * 04/12/2026 (CM Doces, pedidos #5 e #6): encomenda paga no Pix online ficava presa em "aguardando_pagamento" e não
 * aparecia no Kanban. A confirmação (lib/pagamentos/pix-online.ts, cf6d316a) grava 'preparando' para encomenda, mas o
 * gatilho pedidos_transicao_valida (0148/0185) só deixava aguardando_pagamento → recebido; o banco recusava e o cron
 * tentava de novo todo minuto (4.724 vezes).
 */
const sql = readFileSync('supabase/migrations/0251_encomenda_paga_vai_para_preparando.sql', 'utf8')
const ramoAguardando = sql.slice(sql.indexOf("if old.status = 'aguardando_pagamento' then"), sql.indexOf('end if;', sql.indexOf("raise exception 'transicao_invalida:%>%', old.status, new.status", sql.indexOf("if old.status = 'aguardando_pagamento' then"))))

describe('0251 encomenda paga vai direto para preparando', () => {
  it('aguardando_pagamento → preparando só pelo servidor, já pago e só encomenda', () => {
    expect(ramoAguardando).toMatch(/elsif new\.status = 'preparando' and v_servidor and new\.pago and new\.encomenda then/)
  })
  it('mantém as passagens antigas (cancelado; recebido pago; troca para cartão/dinheiro)', () => {
    expect(ramoAguardando).toMatch(/if new\.status = 'cancelado' then/)
    expect(ramoAguardando).toMatch(/elsif new\.status = 'recebido' and v_servidor and new\.pago then/)
    expect(ramoAguardando).toMatch(/elsif new\.status = 'recebido' and v_servidor and not new\.pagamento_online and not new\.pago and new\.forma_pagamento <> 'pix' then/)
  })
  it('o resto da função continua igual à 0185', () => {
    const base = readFileSync('supabase/migrations/0185_pix_troca_pagamento_whatsapp.sql', 'utf8')
    const corpo = (s0: string) => { const s = s0.replace(/\r\n/g, '\n'); return s.slice(s.indexOf('create or replace function public.pedidos_transicao_valida()'), s.indexOf('end $$;')) }
    const semRamoNovo = (s: string) => corpo(s).replace(/\s*-- 0251:.*\n.*\n.*null;/, '')
    expect(semRamoNovo(sql)).toBe(corpo(base))
  })
})
