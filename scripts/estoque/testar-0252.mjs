/**
 * Prova os gatilhos da 0252 (estoque por item) no banco de verdade, SEM deixar nada gravado:
 * tudo roda numa transação que termina em ROLLBACK (a migration inclusive, se ainda não foi aplicada).
 * Usa a loja Menuzia (slug 'menuzia') — testes só nela. lock_timeout curto: rodar fora do pico do jantar.
 *
 *   node scripts/estoque/testar-0252.mjs
 */
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
for (const l of readFileSync(join(raiz, '.env.local'), 'utf8').split(/\r?\n/)) {
  const t = l.trim(); const eq = t.indexOf('=')
  if (!t || t.startsWith('#') || eq < 0) continue
  const k = t.slice(0, eq).trim(); let v = t.slice(eq + 1).trim()
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1)
  if (!(k in process.env)) process.env[k] = v
}
const DB_URL = process.env.DATABASE_URL
const host = new URL(DB_URL.replace(/^postgres(ql)?:/, 'http:')).hostname
const loop = ['127.0.0.1', 'localhost', '::1'].includes(host)
const c = new pg.Client({ connectionString: DB_URL, ssl: loop ? undefined : { rejectUnauthorized: false } })
await c.connect()
const um = async (s, p = []) => (await c.query(s, p)).rows[0]

let falhas = 0
const ok = (cond, nome, extra = '') => { console.log(`${cond ? '✅' : '❌'} ${nome}${extra ? ` — ${extra}` : ''}`); if (!cond) falhas++ }
const espera = async (fn, trecho, nome) => {
  await c.query('savepoint s')
  try { await fn(); ok(false, nome, 'não deu erro') } catch (e) { ok(String(e.message).includes(trecho), nome, e.message) }
  await c.query('rollback to savepoint s')
}

try {
  await c.query('begin')
  await c.query("set local lock_timeout = '3s'")
  await c.query("set local statement_timeout = '30s'")
  const aplicada = await um("select 1 ok from schema_migrations where name = '0252_estoque_itens.sql'")
  if (!aplicada) await c.query(readFileSync(join(raiz, 'supabase', 'migrations', '0252_estoque_itens.sql'), 'utf8'))
  console.log(aplicada ? '0252 já aplicada' : '0252 aplicada dentro da transação (será desfeita)')

  const loja = (await um("select id from restaurantes where slug = 'menuzia'")).id
  const item = async (qtd, aoZerar, controlado = true) => (await um(
    `insert into itens_cardapio (restaurante_id, nome, preco, estoque_controlado, estoque_qtd, estoque_ao_zerar)
     values ($1, $2, 10, $3, $4, $5) returning id`, [loja, `TESTE ESTOQUE ${aoZerar} ${Math.random().toString(36).slice(2, 6)}`, controlado, qtd, aoZerar])).id
  const pedido = async (externo = false) => (await um(
    `insert into pedidos (restaurante_id, cliente_nome, tipo, forma_pagamento, subtotal, total, origem_detalhe)
     values ($1, 'Teste estoque', 'retirada', 'dinheiro', 10, 10, $2) returning id`, [loja, externo ? { externoId: 'x' } : null])).id
  const linha = async (ped, it, q) => (await um(
    `insert into pedido_itens (pedido_id, item_id, nome, quantidade, preco_unitario) values ($1, $2, 'x', $3, 10) returning id, estoque_baixado`, [ped, it, q]))
  const qtd = async (it) => (await um('select estoque_qtd q from itens_cardapio where id = $1', [it])).q

  // 1. baixa e recusa
  const a = await item(3, 'esgotado')
  const p1 = await pedido()
  const l1 = await linha(p1, a, 2)
  ok(l1.estoque_baixado === 2 && await qtd(a) === 1, 'baixa 2 de 3', `restam ${await qtd(a)}`)
  await espera(() => linha(p1, a, 2), 'estoque_insuficiente:Só restam 1', 'recusa pedir 2 com 1 em estoque')
  ok(await qtd(a) === 1, 'recusa não mexe no estoque')
  const l2 = await linha(p1, a, 1)
  ok(await qtd(a) === 0, 'última unidade vendida')
  await espera(() => linha(p1, a, 1), 'esgotou', 'zerado: "esgotou"')

  // 2. cancelar linha devolve; cancelar pedido devolve o resto, uma vez só
  await c.query('update pedido_itens set cancelado_em = now() where id = $1', [l2.id])
  ok(await qtd(a) === 1, 'linha cancelada devolve 1')
  await c.query("update pedidos set status = 'cancelado' where id = $1", [p1])
  ok(await qtd(a) === 3, 'pedido cancelado devolve o resto (2)', `estoque ${await qtd(a)}`)
  await c.query("update pedido_itens set cancelado_em = now() where id = $1", [l1.id])
  ok(await qtd(a) === 3, 'não devolve duas vezes')

  // 3. edição de quantidade: desconta/devolve a diferença
  const p2 = await pedido()
  const l3 = await linha(p2, a, 1)
  await c.query('update pedido_itens set quantidade = 3 where id = $1', [l3.id])
  ok(await qtd(a) === 0, 'aumentar de 1 para 3 desconta 2')
  await espera(() => c.query('update pedido_itens set quantidade = 4 where id = $1', [l3.id]), 'esgotou', 'aumentar além do estoque é recusado')
  await c.query('update pedido_itens set quantidade = 1 where id = $1', [l3.id])
  ok(await qtd(a) === 2, 'diminuir de 3 para 1 devolve 2')

  // 4. gravação direta não manipula o baixado
  await c.query('update pedido_itens set estoque_baixado = 50 where id = $1', [l3.id])
  ok((await um('select estoque_baixado b from pedido_itens where id = $1', [l3.id])).b === 1, 'estoque_baixado ignora gravação direta')

  // 5. iFood/99Food: nunca recusa, para no zero, devolve só o que baixou
  const b = await item(1, 'esgotado')
  const p3 = await pedido(true)
  const l4 = await linha(p3, b, 3)
  ok(l4.estoque_baixado === 1 && await qtd(b) === 0, 'pedido de app passa e o estoque para no zero')
  await c.query("update pedidos set status = 'cancelado' where id = $1", [p3])
  ok(await qtd(b) === 1, 'cancelado devolve só o que baixou (1)')

  // 6. modo encomenda zerado: não desconta nem recusa
  const e = await item(0, 'encomenda')
  const l5 = await linha(await pedido(), e, 5)
  ok(l5.estoque_baixado === 0 && await qtd(e) === 0, 'zerado em modo encomenda vende sem baixa')

  // 7. sem controle: nada muda
  const s = await item(2, 'esgotado', false)
  const l6 = await linha(await pedido(), s, 9)
  ok(l6.estoque_baixado === 0 && await qtd(s) === 2, 'item sem controle não baixa')

  // 8. pedido apagado em cascata devolve
  const p4 = await pedido()
  await linha(p4, a, 2)
  const antes = await qtd(a)
  await c.query('delete from pedidos where id = $1', [p4])
  ok(await qtd(a) === antes + 2, 'pedido apagado devolve')
} catch (e) {
  falhas++
  console.error('❌ erro inesperado:', e.message)
} finally {
  await c.query('rollback').catch(() => {})
  await c.end()
}
console.log(falhas ? `\n${falhas} falha(s). Nada foi gravado (ROLLBACK).` : '\nTudo certo. Nada foi gravado (ROLLBACK).')
process.exit(falhas ? 1 : 0)
