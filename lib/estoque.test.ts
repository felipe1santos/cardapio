import { describe, expect, it } from 'vitest'
import { colunasEstoque, conferirEstoqueEdicao, conferirEstoqueLinhas, estoqueDoItem, mensagemErroEstoque, quantoCabe, situacaoEstoque, ERRO_ESTOQUE_PREFIXO } from './estoque'

describe('estoqueDoItem', () => {
  it('sem controle = null (item funciona como hoje)', () => {
    expect(estoqueDoItem({ estoque_controlado: false, estoque_qtd: 5 })).toBeNull()
    expect(estoqueDoItem({})).toBeNull()
    expect(estoqueDoItem(null)).toBeNull()
  })
  it('com controle: quantidade e o que fazer ao zerar (padrão: esgotado)', () => {
    expect(estoqueDoItem({ estoque_controlado: true, estoque_qtd: 3, estoque_ao_zerar: 'esconder' })).toEqual({ qtd: 3, aoZerar: 'esconder' })
    expect(estoqueDoItem({ estoque_controlado: true, estoque_qtd: 0, estoque_ao_zerar: 'xyz' })).toEqual({ qtd: 0, aoZerar: 'esgotado' })
    expect(estoqueDoItem({ estoque_controlado: true, estoque_qtd: null })).toEqual({ qtd: 0, aoZerar: 'esgotado' })
  })
})

describe('situacaoEstoque', () => {
  it('livre, com estoque e cada modo ao zerar', () => {
    expect(situacaoEstoque(null)).toBe('livre')
    expect(situacaoEstoque({ qtd: 2, aoZerar: 'esconder' })).toBe('tem')
    expect(situacaoEstoque({ qtd: 0, aoZerar: 'esgotado' })).toBe('esgotado')
    expect(situacaoEstoque({ qtd: 0, aoZerar: 'esconder' })).toBe('esconder')
    expect(situacaoEstoque({ qtd: 0, aoZerar: 'encomenda' })).toBe('encomenda')
  })
})

describe('conferirEstoqueLinhas', () => {
  const itens = new Map([
    ['a', { nome: 'X-Burguer', estoque: { qtd: 2, aoZerar: 'esgotado' as const } }],
    ['b', { nome: 'Coca', estoque: null }],
    ['c', { nome: 'Bolo', estoque: { qtd: 0, aoZerar: 'encomenda' as const } }],
    ['d', { nome: 'Pudim', estoque: { qtd: 0, aoZerar: 'esconder' as const } }],
  ])
  it('dentro do estoque ou sem controle: ok', () => {
    expect(conferirEstoqueLinhas(itens, [{ itemId: 'a', quantidade: 2 }, { itemId: 'b', quantidade: 50 }])).toBeNull()
  })
  it('soma as linhas do mesmo item (tamanhos/complementos diferentes)', () => {
    expect(conferirEstoqueLinhas(itens, [{ itemId: 'a', quantidade: 1 }, { itemId: 'a', quantidade: 2 }])).toBe('Só restam 2 de "X-Burguer". Ajuste a quantidade.')
  })
  it('zerado: esgotou', () => {
    expect(conferirEstoqueLinhas(itens, [{ itemId: 'd', quantidade: 1 }])).toBe('"Pudim" esgotou.')
  })
  it('zerado em modo encomenda não bloqueia (vira encomenda)', () => {
    expect(conferirEstoqueLinhas(itens, [{ itemId: 'c', quantidade: 3 }])).toBeNull()
  })
})

describe('quantoCabe', () => {
  it('desconta o que já está na sacola; sem controle ou encomenda = sem limite', () => {
    expect(quantoCabe({ qtd: 5, aoZerar: 'esgotado' }, 2)).toBe(3)
    expect(quantoCabe({ qtd: 2, aoZerar: 'esgotado' }, 4)).toBe(0)
    expect(quantoCabe(null, 99)).toBeNull()
    expect(quantoCabe({ qtd: 0, aoZerar: 'encomenda' }, 1)).toBeNull()
  })
})

describe('conferirEstoqueEdicao', () => {
  const itens = new Map([
    ['a', { nome: 'X-Burguer', estoque: { qtd: 1, aoZerar: 'esgotado' as const } }],
    ['b', { nome: 'Coca', estoque: null }],
  ])
  it('aumento de quantidade acima do que sobrou é recusado antes de gravar', () => {
    expect(conferirEstoqueEdicao(itens, [{ itemId: 'a', delta: 2 }])).toBe('Só restam 1 de "X-Burguer". Ajuste a quantidade.')
  })
  it('soma aumento + item novo do mesmo produto', () => {
    expect(conferirEstoqueEdicao(itens, [{ itemId: 'a', delta: 1 }, { itemId: 'a', delta: 1 }])).toBe('Só restam 1 de "X-Burguer". Ajuste a quantidade.')
  })
  it('o que um cancelamento libera vale para outra linha do mesmo item', () => {
    expect(conferirEstoqueEdicao(itens, [{ itemId: 'a', delta: -2 }, { itemId: 'a', delta: 3 }])).toBeNull()
  })
  it('diminuir, item sem controle ou dentro do estoque: ok', () => {
    expect(conferirEstoqueEdicao(itens, [{ itemId: 'a', delta: -1 }, { itemId: 'b', delta: 50 }, { itemId: 'a', delta: 1 }])).toBeNull()
  })
})

describe('mensagemErroEstoque', () => {
  it('lê o erro do gatilho do banco', () => {
    expect(mensagemErroEstoque(`${ERRO_ESTOQUE_PREFIXO}Só restam 1 de "X". Ajuste a quantidade.`)).toBe('Só restam 1 de "X". Ajuste a quantidade.')
    expect(mensagemErroEstoque('outro erro')).toBeNull()
    expect(mensagemErroEstoque(undefined)).toBeNull()
  })
})

describe('colunasEstoque', () => {
  it('desligar mantém a quantidade guardada; ligar grava inteiro ≥ 0', () => {
    expect(colunasEstoque(null)).toEqual({ estoque_controlado: false })
    expect(colunasEstoque({ qtd: 7.9, aoZerar: 'encomenda' })).toEqual({ estoque_controlado: true, estoque_qtd: 7, estoque_ao_zerar: 'encomenda' })
    expect(colunasEstoque({ qtd: -3, aoZerar: 'esgotado' })).toEqual({ estoque_controlado: true, estoque_qtd: 0, estoque_ao_zerar: 'esgotado' })
  })
  it('sem qtd: não sobrescreve a quantidade (vendas durante a edição)', () => {
    expect(colunasEstoque({ aoZerar: 'esconder' })).toEqual({ estoque_controlado: true, estoque_ao_zerar: 'esconder' })
  })
})
