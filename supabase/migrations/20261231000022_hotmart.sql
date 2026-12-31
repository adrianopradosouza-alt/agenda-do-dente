-- Agenda do Dente: assinatura anual vendida pela Hotmart, com liberação automática.
--
-- A Hotmart avisa o endereço /api/hotmart quando um pagamento é aprovado ou devolvido. O acesso só é liberado
-- depois do aviso de pagamento aprovado. Boleto gerado, Pix pendente e cartão recusado não liberam nada.
-- O sistema não usa a chave de serviço do Supabase: hotmart_notify() é pública, mas só age com o código secreto
-- (hottok) da conta da Hotmart, cadastrado em /admin/hotmart. O banco guarda só o resumo dele, que não dá para reverter.
--
-- Pode ser rodado mais de uma vez sem problema. Como ligar: docs/hotmart.md.

-- ---------------------------------------------------------------------------
-- Tabelas (sem políticas: só as funções abaixo leem e gravam)
-- ---------------------------------------------------------------------------
create table if not exists public.platform_hotmart (
  id boolean primary key default true check (id),
  token_hash bytea,
  -- O hottok vale para a conta inteira da Hotmart. O produto evita que a venda de outro produto libere acesso aqui.
  product_id text check (product_id ~ '^[0-9]{1,20}$'),
  updated_at timestamptz not null default now(),
  last_event text,
  last_result text,
  last_product text,
  last_event_at timestamptz
);
alter table public.platform_hotmart enable row level security;
revoke all on public.platform_hotmart from anon, authenticated;

create table if not exists public.hotmart_purchases (
  transaction text primary key check (char_length(transaction) between 1 and 60),
  status text not null check (status in ('approved', 'refunded')),
  buyer_email text not null default '',
  buyer_name text,
  subscriber_code text,
  amount_cents int check (amount_cents between 1 and 10000000),
  method text not null default 'other' check (method in ('pix', 'card', 'boleto', 'transfer', 'cash', 'other')),
  paid_on date not null,
  -- Motivo para não liberar sozinho. Vazio: segue o caminho normal.
  review text check (review in ('renovacao_cedo', 'sem_valor')),
  clinic_id uuid references public.clinics(id) on delete set null,
  -- Preenchido quando a compra virou acesso. Nunca volta a ficar vazio, então a mesma compra não vale duas vezes.
  payment_id uuid references public.platform_payments(id),
  created_at timestamptz not null default now()
);
create index if not exists hotmart_purchases_waiting_idx on public.hotmart_purchases(buyer_email) where payment_id is null;
create index if not exists hotmart_purchases_subscriber_idx on public.hotmart_purchases(subscriber_code);
alter table public.hotmart_purchases enable row level security;
revoke all on public.hotmart_purchases from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Funções internas: ninguém chama de fora
-- ---------------------------------------------------------------------------

-- Cancela um pagamento e devolve a situação anterior. Usada pelo painel e pelo reembolso da Hotmart.
create or replace function public.platform_void_payment(p_payment uuid)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  p public.platform_payments;
  v_restored boolean := false;
begin
  select * into p from public.platform_payments where id = p_payment for update;
  if p.id is null or p.voided_at is not null then raise exception 'nao_encontrado'; end if;
  update public.platform_payments set voided_at = now() where id = p.id;

  if not exists (select 1 from public.platform_payments x
                 where x.clinic_id = p.clinic_id and x.voided_at is null and x.created_at > p.created_at) then
    update public.clinics
       set plan_status = p.previous_status, paid_until = p.previous_until
     where id = p.clinic_id and plan_status = 'active' and paid_until = p.covers_until;
    v_restored := found;
  else
    -- O pagamento seguinte passa a ter como "situação anterior" a de antes deste.
    update public.platform_payments
       set previous_status = p.previous_status, previous_until = p.previous_until
     where id = (select x.id from public.platform_payments x
                 where x.clinic_id = p.clinic_id and x.voided_at is null and x.created_at > p.created_at
                 order by x.created_at limit 1)
       and previous_until = p.covers_until;
  end if;
  return v_restored;
end;
$$;

create or replace function public.admin_void_payment(p_payment uuid)
returns boolean
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_platform_admin() then raise exception 'not_allowed'; end if;
  return public.platform_void_payment(p_payment);
end;
$$;

-- Transforma a compra em 1 ano de acesso para o consultório.
-- p_new: consultório que acabou de ser criado; os dias de teste, que ele não usou, não entram na conta.
create or replace function public.hotmart_apply(p_transaction text, p_clinic uuid, p_new boolean default false)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  h public.hotmart_purchases;
  c public.clinics;
  v_until date;
  v_payment uuid;
begin
  select * into h from public.hotmart_purchases where transaction = p_transaction for update;
  if h.transaction is null or h.status <> 'approved' then raise exception 'compra_nao_encontrada'; end if;
  if h.payment_id is not null then raise exception 'compra_ja_usada'; end if;
  if h.amount_cents is null then raise exception 'valor_invalido'; end if;
  select * into c from public.clinics where id = p_clinic for update;
  if c.id is null then raise exception 'nao_encontrado'; end if;

  -- Soma a partir do fim do período atual, para o cliente não perder dias (igual ao registro manual).
  v_until := (greatest(h.paid_on, case when p_new then null
                                       when c.plan_status = 'trial' then c.trial_ends_on
                                       else c.paid_until end) + interval '1 year')::date;
  insert into public.platform_payments (clinic_id, clinic_name, plan, amount_cents, method, paid_on,
                                        covers_until, notes, previous_status, previous_until)
  values (c.id, c.name, 'yearly', h.amount_cents, h.method, h.paid_on,
          v_until, 'Hotmart ' || h.transaction, c.plan_status, c.paid_until)
  returning id into v_payment;
  update public.clinics set plan_status = 'active', paid_until = v_until where id = c.id;
  update public.hotmart_purchases set clinic_id = c.id, payment_id = v_payment, review = null where transaction = h.transaction;
end;
$$;

-- Consultório da compra: o da mesma assinatura (renovação) ou o de quem é dono(a) com o e-mail usado na Hotmart.
create or replace function public.hotmart_clinic_for(p_transaction text)
returns uuid
language sql stable security definer set search_path = ''
as $$
  select coalesce(
    (select o.clinic_id from public.hotmart_purchases o
      where o.subscriber_code = h.subscriber_code and o.transaction <> h.transaction and o.clinic_id is not null
      order by o.paid_on desc limit 1),
    (select m.clinic_id from auth.users u
      join public.clinic_members m on m.user_id = u.id and m.role = 'owner'
      where h.buyer_email <> '' and lower(u.email) = h.buyer_email and u.email_confirmed_at is not null
      order by m.created_at limit 1)
  )
  from public.hotmart_purchases h where h.transaction = p_transaction;
$$;

-- ---------------------------------------------------------------------------
-- Aviso da Hotmart
-- ---------------------------------------------------------------------------
create or replace function public.hotmart_notify(p_token text, p_event text, p_data jsonb)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  s public.platform_hotmart;
  h public.hotmart_purchases;
  v_tx text := upper(trim(coalesce(p_data ->> 'transaction', '')));
  v_cents int := (p_data ->> 'amount_cents')::int;
  v_paid date := coalesce((p_data ->> 'paid_on')::date, (now() at time zone 'America/Sao_Paulo')::date);
  v_subscriber text := nullif(trim(p_data ->> 'subscriber_code'), '');
  v_clinic uuid;
  v_result text;
begin
  select * into s from public.platform_hotmart where id;
  if s.token_hash is null or s.product_id is null then return 'nao_configurado'; end if;
  if s.token_hash is distinct from sha256(convert_to(coalesce(p_token, ''), 'UTF8')) then return 'token_invalido'; end if;

  if s.product_id is distinct from p_data ->> 'product_id' then
    v_result := 'outro_produto';
  elsif p_event in ('PURCHASE_APPROVED', 'PURCHASE_COMPLETE') then
    if v_tx = '' then raise exception 'sem_transacao'; end if;
    insert into public.hotmart_purchases (transaction, status, buyer_email, buyer_name, subscriber_code, amount_cents, method, paid_on)
    values (v_tx, 'approved', lower(trim(coalesce(p_data ->> 'buyer_email', ''))), left(p_data ->> 'buyer_name', 200),
            v_subscriber, v_cents, coalesce(p_data ->> 'method', 'other'), v_paid)
    on conflict (transaction) do nothing;
    if not found then
      -- A Hotmart repete avisos, e o reembolso pode chegar antes da aprovação: nada muda.
      v_result := 'repetido';
    elsif v_cents is null then
      update public.hotmart_purchases set review = 'sem_valor' where transaction = v_tx;
      v_result := 'conferir';
    elsif exists (select 1 from public.hotmart_purchases o
                  where o.subscriber_code = v_subscriber and o.transaction <> v_tx and o.status = 'approved'
                    and o.paid_on > v_paid - 300) then
      -- Renovação anual não vem antes de 300 dias. Pode ser parcela ou plano mensal, que não dão direito a mais 1 ano.
      update public.hotmart_purchases set review = 'renovacao_cedo' where transaction = v_tx;
      v_result := 'conferir';
    else
      v_clinic := public.hotmart_clinic_for(v_tx);
      if v_clinic is null then
        v_result := 'aguardando_cadastro';
      else
        perform public.hotmart_apply(v_tx, v_clinic);
        v_result := 'liberado';
      end if;
    end if;
  elsif p_event in ('PURCHASE_REFUNDED', 'PURCHASE_CHARGEBACK') then
    if v_tx = '' then raise exception 'sem_transacao'; end if;
    insert into public.hotmart_purchases (transaction, status, buyer_email, buyer_name, subscriber_code, amount_cents, method, paid_on)
    values (v_tx, 'refunded', lower(trim(coalesce(p_data ->> 'buyer_email', ''))), left(p_data ->> 'buyer_name', 200),
            v_subscriber, v_cents, coalesce(p_data ->> 'method', 'other'), v_paid)
    on conflict (transaction) do nothing;
    select * into h from public.hotmart_purchases where transaction = v_tx for update;
    update public.hotmart_purchases set status = 'refunded' where transaction = v_tx;
    if h.status = 'approved' and exists (select 1 from public.platform_payments p where p.id = h.payment_id and p.voided_at is null) then
      perform public.platform_void_payment(h.payment_id);
      v_result := 'acesso_encerrado';
    else
      v_result := 'reembolso_registrado';
    end if;
  else
    v_result := 'sem_efeito';
  end if;

  update public.platform_hotmart
     set last_event = left(p_event, 60), last_result = v_result, last_product = left(p_data ->> 'product_id', 40), last_event_at = now()
   where id;
  return v_result;
end;
$$;

-- Comprou antes de ter conta: ao criar o consultório com o mesmo e-mail (já confirmado), a compra é aplicada.
create or replace function public.hotmart_on_new_owner()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_tx text;
begin
  for v_tx in
    select h.transaction from public.hotmart_purchases h
    join auth.users u on u.id = new.user_id and lower(u.email) = h.buyer_email and u.email_confirmed_at is not null
    where h.payment_id is null and h.status = 'approved' and h.review is null
    order by h.paid_on, h.created_at
  loop
    perform public.hotmart_apply(v_tx, new.clinic_id, true);
  end loop;
  return new;
end;
$$;
drop trigger if exists hotmart_new_owner on public.clinic_members;
create trigger hotmart_new_owner after insert on public.clinic_members
  for each row when (new.role = 'owner') execute function public.hotmart_on_new_owner();

-- Comprou com outro e-mail: o dono(a) ou administrador(a) informa o e-mail da compra e o código da transação.
create or replace function public.claim_hotmart_purchase(p_clinic uuid, p_email text, p_transaction text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  h public.hotmart_purchases;
begin
  if not public.has_clinic_role(p_clinic, array['owner','admin']::public.member_role[]) then raise exception 'not_allowed'; end if;
  select * into h from public.hotmart_purchases
   where transaction = upper(trim(p_transaction)) and buyer_email = lower(trim(p_email)) and buyer_email <> ''
   for update;
  if h.transaction is null then raise exception 'compra_nao_encontrada'; end if;
  if h.status = 'refunded' then raise exception 'compra_reembolsada'; end if;
  if h.payment_id is not null then
    if h.clinic_id = p_clinic then return; end if;
    raise exception 'compra_ja_usada';
  end if;
  if h.review is not null then raise exception 'compra_em_conferencia'; end if;
  perform public.hotmart_apply(h.transaction, p_clinic);
end;
$$;

-- ---------------------------------------------------------------------------
-- Painel do administrador da plataforma
-- ---------------------------------------------------------------------------
create or replace function public.admin_hotmart()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_platform_admin() then raise exception 'not_allowed'; end if;
  return jsonb_build_object(
    'settings', (select jsonb_build_object('product_id', s.product_id, 'has_token', s.token_hash is not null,
                                           'last_event', s.last_event, 'last_result', s.last_result,
                                           'last_product', s.last_product, 'last_event_at', s.last_event_at)
                 from public.platform_hotmart s where s.id),
    'purchases', coalesce((select jsonb_agg(jsonb_build_object(
        'transaction', h.transaction, 'status', h.status, 'buyer_email', h.buyer_email, 'buyer_name', h.buyer_name,
        'amount_cents', h.amount_cents, 'paid_on', h.paid_on, 'review', h.review, 'used', h.payment_id is not null,
        'clinic_id', h.clinic_id, 'clinic_name', c.name) order by h.created_at desc)
      from (select * from public.hotmart_purchases
            order by (status = 'approved' and payment_id is null) desc, created_at desc limit 100) h
      left join public.clinics c on c.id = h.clinic_id), '[]'::jsonb));
end;
$$;

-- p_token vazio mantém o que já estava salvo.
create or replace function public.admin_hotmart_save(p_product_id text, p_token text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_token text := nullif(trim(coalesce(p_token, '')), '');
begin
  if not public.is_platform_admin() then raise exception 'not_allowed'; end if;
  if trim(coalesce(p_product_id, '')) !~ '^[0-9]{1,20}$' then raise exception 'hotmart_produto_invalido'; end if;
  if v_token is null and not exists (select 1 from public.platform_hotmart where token_hash is not null) then
    raise exception 'hotmart_sem_hottok';
  end if;
  if char_length(v_token) < 16 then raise exception 'hotmart_hottok_invalido'; end if;
  insert into public.platform_hotmart (id, product_id, token_hash)
  values (true, trim(p_product_id), sha256(convert_to(v_token, 'UTF8')))
  on conflict (id) do update
    set product_id = excluded.product_id,
        token_hash = coalesce(excluded.token_hash, public.platform_hotmart.token_hash),
        updated_at = now();
end;
$$;

create or replace function public.admin_hotmart_link(p_transaction text, p_clinic uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_platform_admin() then raise exception 'not_allowed'; end if;
  perform public.hotmart_apply(p_transaction, p_clinic);
end;
$$;

-- ---------------------------------------------------------------------------
-- Permissões
-- ---------------------------------------------------------------------------
revoke all on function public.platform_void_payment(uuid) from public, anon, authenticated;
revoke all on function public.hotmart_apply(text, uuid, boolean) from public, anon, authenticated;
revoke all on function public.hotmart_clinic_for(text) from public, anon, authenticated;
revoke all on function public.hotmart_on_new_owner() from public, anon, authenticated;
revoke all on function public.hotmart_notify(text, text, jsonb) from public, authenticated;
revoke all on function public.claim_hotmart_purchase(uuid, text, text) from public, anon;
revoke all on function public.admin_void_payment(uuid) from public, anon;
revoke all on function public.admin_hotmart() from public, anon;
revoke all on function public.admin_hotmart_save(text, text) from public, anon;
revoke all on function public.admin_hotmart_link(text, uuid) from public, anon;
grant execute on function public.hotmart_notify(text, text, jsonb) to anon;
grant execute on function public.claim_hotmart_purchase(uuid, text, text) to authenticated;
grant execute on function public.admin_void_payment(uuid) to authenticated;
grant execute on function public.admin_hotmart() to authenticated;
grant execute on function public.admin_hotmart_save(text, text) to authenticated;
grant execute on function public.admin_hotmart_link(text, uuid) to authenticated;
