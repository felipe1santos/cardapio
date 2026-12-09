-- Rollback da 0252 (estoque por item). Voltar o CÓDIGO antes (ele lê as colunas novas).
-- Remove só os gatilhos e funções: as colunas ficam (sem gatilho elas não fazem nada) para não perder a contagem.
-- Para apagar as colunas também, descomentar o bloco final.
drop trigger if exists pedidos_estoque_cancelado on public.pedidos;
drop trigger if exists pedido_itens_estoque_apagado on public.pedido_itens;
drop trigger if exists pedido_itens_estoque_alterado on public.pedido_itens;
drop trigger if exists pedido_itens_estoque_novo on public.pedido_itens;
drop function if exists public.estoque_pedido_cancelado();
drop function if exists public.estoque_pedido_item_apagado();
drop function if exists public.estoque_pedido_item_alterado();
drop function if exists public.estoque_pedido_item_novo();
drop function if exists public.estoque_devolver(uuid, integer);
drop function if exists public.estoque_baixar(uuid, uuid, integer);

-- alter table public.pedido_itens drop column if exists estoque_baixado;
-- alter table public.itens_cardapio drop constraint if exists itens_cardapio_estoque_check;
-- alter table public.itens_cardapio drop column if exists estoque_ao_zerar, drop column if exists estoque_qtd, drop column if exists estoque_controlado;
