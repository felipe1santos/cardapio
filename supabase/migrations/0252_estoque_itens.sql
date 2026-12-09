-- 0252 — Estoque por item do cardápio — 09/12/2026 (pedido do dono).
--
-- No cadastro do item: "Controlar estoque" (desligado = tudo como antes), quantidade e o que acontece ao zerar:
--   'esgotado'  → aparece apagado com o selo "Esgotado" e não pode ser pedido;
--   'esconder'  → some da vitrine até repor;
--   'encomenda' → vira item por encomenda (data escolhida pelo cliente); zerado, nada mais é descontado.
--
-- A baixa é feita AQUI, no banco, porque pedido nasce por quatro caminhos (criarPedido — vitrine/PDV antigo/
-- mesa/robô —, comanda_lancar — PDV —, importação iFood/99Food e edição de pedido) e todos gravam pedido_itens.
--   - linha nova: trava a linha do item (FOR UPDATE), confere e desconta. Sem estoque suficiente o INSERT falha com
--     'estoque_insuficiente:<frase>' — o criarPedido apaga o pedido e o comanda_lancar desfaz tudo. Pedido de app
--     (iFood/99Food: origem_detalhe com externoId, que a vitrine nunca grava) NUNCA é recusado: desconta até zero.
--   - quantidade mudou (edição): desconta ou devolve a diferença.
--   - linha cancelada, pedido cancelado (inclusive Pix que expirou) ou linha apagada: devolve o que foi baixado.
-- pedido_itens.estoque_baixado guarda QUANTO foi baixado daquela linha: devolve exatamente isso, uma vez só.
-- Só os gatilhos mexem nessa coluna (gravação direta de fora é ignorada).
--
-- Aditiva: todo item atual fica estoque_controlado = false (comportamento de hoje); nenhuma linha existente muda.
-- Rollback: docs/rollback/0252_estoque_itens.down.sql

alter table public.itens_cardapio
  add column if not exists estoque_controlado boolean not null default false,
  add column if not exists estoque_qtd integer,
  add column if not exists estoque_ao_zerar text not null default 'esgotado';
alter table public.itens_cardapio drop constraint if exists itens_cardapio_estoque_check;
alter table public.itens_cardapio add constraint itens_cardapio_estoque_check check (
  (estoque_qtd is null or estoque_qtd >= 0)
  and estoque_ao_zerar in ('esgotado', 'esconder', 'encomenda')
);
comment on column public.itens_cardapio.estoque_controlado is 'Estoque (0252): ligado = a quantidade baixa a cada pedido.';
comment on column public.itens_cardapio.estoque_qtd is 'Estoque (0252): unidades disponíveis agora (gatilhos de pedido_itens baixam e devolvem).';
comment on column public.itens_cardapio.estoque_ao_zerar is 'Estoque (0252): esgotado | esconder | encomenda — o que a vitrine faz com o item zerado.';

alter table public.pedido_itens
  add column if not exists estoque_baixado integer not null default 0;
comment on column public.pedido_itens.estoque_baixado is 'Estoque (0252): unidades baixadas do item por esta linha (devolvidas no cancelamento).';

-- ─── baixar: trava o item, confere e desconta. Devolve quanto baixou. ─────────────────────────────────────────
create or replace function public.estoque_baixar(p_item uuid, p_pedido uuid, p_qtd integer)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  it record;
  v_externo boolean;
  v_baixa integer;
begin
  if p_item is null or coalesce(p_qtd, 0) <= 0 then return 0; end if;
  select id, nome, estoque_controlado, estoque_qtd, estoque_ao_zerar into it
    from public.itens_cardapio where id = p_item for update;
  if not found or not it.estoque_controlado or it.estoque_qtd is null then return 0; end if;
  -- Zerado em modo encomenda: é vendido como encomenda, sem baixa.
  if it.estoque_qtd <= 0 and it.estoque_ao_zerar = 'encomenda' then return 0; end if;
  if it.estoque_qtd < p_qtd then
    select coalesce(p.origem_detalhe ? 'externoId', false) into v_externo from public.pedidos p where p.id = p_pedido;
    if not coalesce(v_externo, false) then
      raise exception using errcode = 'P0001', message = 'estoque_insuficiente:' || case
        when it.estoque_qtd <= 0 then format('"%s" esgotou.', it.nome)
        else format('Só restam %s de "%s". Ajuste a quantidade.', it.estoque_qtd, it.nome) end;
    end if;
  end if;
  v_baixa := least(p_qtd, it.estoque_qtd);
  if v_baixa > 0 then
    update public.itens_cardapio set estoque_qtd = estoque_qtd - v_baixa where id = p_item;
  end if;
  return v_baixa;
end $$;
revoke all on function public.estoque_baixar(uuid, uuid, integer) from public, anon, authenticated;

-- ─── devolver: só se o controle continua ligado (desligado = a contagem foi abandonada) ───────────────────────
create or replace function public.estoque_devolver(p_item uuid, p_qtd integer)
returns void
language sql
security definer
set search_path = public
as $$
  update public.itens_cardapio set estoque_qtd = estoque_qtd + p_qtd
   where id = p_item and p_qtd > 0 and estoque_controlado and estoque_qtd is not null
$$;
revoke all on function public.estoque_devolver(uuid, integer) from public, anon, authenticated;

-- ─── pedido_itens: linha nova ─────────────────────────────────────────────────────────────────────────────────
create or replace function public.estoque_pedido_item_novo()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.estoque_baixado := 0;
  if new.item_id is null or new.cancelado_em is not null then return new; end if;
  new.estoque_baixado := public.estoque_baixar(new.item_id, new.pedido_id, new.quantidade);
  return new;
end $$;
revoke all on function public.estoque_pedido_item_novo() from public, anon, authenticated;

drop trigger if exists pedido_itens_estoque_novo on public.pedido_itens;
create trigger pedido_itens_estoque_novo
  before insert on public.pedido_itens
  for each row execute function public.estoque_pedido_item_novo();

-- ─── pedido_itens: quantidade mudou ou linha cancelada ────────────────────────────────────────────────────────
create or replace function public.estoque_pedido_item_alterado()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_delta integer;
  v_dev integer;
begin
  -- Gravação direta (fora de gatilho) não escolhe quanto foi baixado.
  if pg_trigger_depth() = 1 then new.estoque_baixado := old.estoque_baixado; end if;
  if old.cancelado_em is null and new.cancelado_em is not null then
    perform public.estoque_devolver(old.item_id, old.estoque_baixado);
    new.estoque_baixado := 0;
    return new;
  end if;
  if new.cancelado_em is null and new.item_id is not null and new.quantidade is distinct from old.quantidade then
    v_delta := new.quantidade - old.quantidade;
    if v_delta > 0 then
      new.estoque_baixado := new.estoque_baixado + public.estoque_baixar(new.item_id, new.pedido_id, v_delta);
    else
      v_dev := least(-v_delta, new.estoque_baixado);
      if v_dev > 0 then
        perform public.estoque_devolver(new.item_id, v_dev);
        new.estoque_baixado := new.estoque_baixado - v_dev;
      end if;
    end if;
  end if;
  return new;
end $$;
revoke all on function public.estoque_pedido_item_alterado() from public, anon, authenticated;

drop trigger if exists pedido_itens_estoque_alterado on public.pedido_itens;
create trigger pedido_itens_estoque_alterado
  before update of quantidade, cancelado_em, estoque_baixado on public.pedido_itens
  for each row execute function public.estoque_pedido_item_alterado();

-- ─── pedido_itens: linha apagada (pedido apagado em cascata) ──────────────────────────────────────────────────
create or replace function public.estoque_pedido_item_apagado()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.estoque_baixado > 0 then perform public.estoque_devolver(old.item_id, old.estoque_baixado); end if;
  return old;
end $$;
revoke all on function public.estoque_pedido_item_apagado() from public, anon, authenticated;

drop trigger if exists pedido_itens_estoque_apagado on public.pedido_itens;
create trigger pedido_itens_estoque_apagado
  after delete on public.pedido_itens
  for each row execute function public.estoque_pedido_item_apagado();

-- ─── pedidos: cancelado devolve tudo que as linhas baixaram ───────────────────────────────────────────────────
create or replace function public.estoque_pedido_cancelado()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  l record;
begin
  if new.status <> 'cancelado' or old.status = 'cancelado' then return new; end if;
  for l in select id, item_id, estoque_baixado from public.pedido_itens
            where pedido_id = new.id and estoque_baixado > 0 for update loop
    perform public.estoque_devolver(l.item_id, l.estoque_baixado);
    update public.pedido_itens set estoque_baixado = 0 where id = l.id;
  end loop;
  return new;
end $$;
revoke all on function public.estoque_pedido_cancelado() from public, anon, authenticated;

drop trigger if exists pedidos_estoque_cancelado on public.pedidos;
create trigger pedidos_estoque_cancelado
  after update of status on public.pedidos
  for each row execute function public.estoque_pedido_cancelado();
