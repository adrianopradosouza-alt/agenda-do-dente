-- Teste da Hotmart (rodar num banco de teste novo, depois das migrações).
-- A, B, D = donos de consultório, C = administrador da plataforma.
\set ON_ERROR_STOP 1
create or replace function pg_temp.as_user(p uuid, p_email text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p, 'email', p_email)::text, false);
  execute 'set role authenticated';
end $$;
-- Administrador da plataforma entra com a senha e com o código do aplicativo (migração 20261231000021).
create or replace function pg_temp.as_admin(p uuid, p_email text, p_code_age interval default '1 minute') returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p, 'email', p_email, 'aal', 'aal2', 'amr', json_build_array(
    json_build_object('method', 'totp', 'timestamp', extract(epoch from now() - p_code_age)::bigint),
    json_build_object('method', 'password', 'timestamp', extract(epoch from now() - interval '30 days')::bigint)))::text, false);
  execute 'set role authenticated';
end $$;
create or replace function pg_temp.expect_error(p_sql text, p_code text, p_label text) returns void language plpgsql as $$
begin
  begin execute p_sql; exception when others then
    if sqlerrm not like '%' || p_code || '%' then raise exception 'FALHOU: % (erro inesperado: %)', p_label, sqlerrm; end if;
    raise notice 'OK %', p_label; return;
  end;
  raise exception 'FALHOU: % deveria dar erro', p_label;
end $$;
create or replace function pg_temp.ok(p boolean, p_label text) returns void language plpgsql as $$
begin
  if p is not true then raise exception 'FALHOU: %', p_label; end if;
  raise notice 'OK %', p_label;
end $$;
create or replace function pg_temp.notify(p_event text, p_tx text, p_email text, p_extra jsonb default '{}', p_token text default 'hottok-de-teste-123') returns text language sql as $$
  select public.hotmart_notify(p_token, p_event, jsonb_build_object('product_id', '777', 'transaction', p_tx, 'buyer_email', p_email,
    'amount_cents', 59880, 'method', 'pix', 'paid_on', current_date) || p_extra);
$$;
\set a '00000000-0000-0000-0000-00000000000a'
\set b '00000000-0000-0000-0000-00000000000b'
\set c '00000000-0000-0000-0000-00000000000c'
\set d '00000000-0000-0000-0000-00000000000d'
insert into auth.users (id, email, email_confirmed_at) values
  (:'a', 'hot-a@x.com', now()), (:'b', 'Hot-B@x.com', now()), (:'c', 'admin@x.com', now()), (:'d', 'hot-d@x.com', null)
  on conflict (id) do update set email = excluded.email, email_confirmed_at = excluded.email_confirmed_at;
insert into public.platform_admins values (:'c') on conflict do nothing;
insert into auth.mfa_factors (id, user_id, factor_type, status, secret, created_at, updated_at)
  values ('00000000-0000-0000-0000-0000000000f1', :'c', 'totp', 'verified', 'X', now(), now()) on conflict do nothing;

select pg_temp.as_user(:'a', 'hot-a@x.com');
select public.create_clinic('Hotmart A', 'Dra. Ana') as c1 \gset
select pg_temp.expect_error('select public.admin_hotmart()', 'not_allowed', 'dono não abre a configuração');
select pg_temp.expect_error($q$select public.admin_hotmart_save('1', 'xxxxxxxxxxxxxxxxxxxx')$q$, 'not_allowed', 'dono não configura');
select pg_temp.expect_error(format($q$select public.admin_hotmart_link('HP1', %L)$q$, :'c1'), 'not_allowed', 'dono não vincula compra');
select pg_temp.expect_error('select * from public.hotmart_purchases', 'permission denied', 'dono não lê as compras');
select pg_temp.expect_error('select * from public.platform_hotmart', 'permission denied', 'dono não lê a configuração');
select pg_temp.expect_error(format($q$select public.hotmart_apply('HP1', %L)$q$, :'c1'), 'permission denied', 'dono não libera a si mesmo');
select pg_temp.expect_error('select public.platform_void_payment(gen_random_uuid())', 'permission denied', 'dono não cancela pagamento');
reset role;

set role anon;
select pg_temp.ok(pg_temp.notify('PURCHASE_APPROVED', 'HP0', 'hot-a@x.com') = 'nao_configurado', 'sem configuração, nada acontece');
select pg_temp.expect_error('select public.admin_hotmart()', 'permission denied', 'visitante não abre a configuração');
select pg_temp.expect_error(format($q$select public.hotmart_apply('HP1', %L)$q$, :'c1'), 'permission denied', 'visitante não libera acesso');
reset role;

select pg_temp.as_admin(:'c', 'admin@x.com');
select pg_temp.expect_error($q$select public.admin_hotmart_save('777', '')$q$, 'hotmart_sem_hottok', 'primeira vez exige o hottok');
select pg_temp.expect_error($q$select public.admin_hotmart_save('abc', 'hottok-de-teste-123')$q$, 'hotmart_produto_invalido', 'ID do produto é número');
select public.admin_hotmart_save('777', 'hottok-de-teste-123');
select public.admin_hotmart_save('777', '');
select pg_temp.ok((public.admin_hotmart()->'settings'->>'has_token')::boolean and public.admin_hotmart()::text not like '%hottok-de%', 'hottok salvo e nunca mostrado');
reset role;

set role anon;
select pg_temp.ok(pg_temp.notify('PURCHASE_APPROVED', 'HP1', 'hot-a@x.com', '{}', 'errado') = 'token_invalido', 'aviso falso recusado');
select pg_temp.ok(pg_temp.notify('PURCHASE_APPROVED', 'HP1', 'hot-a@x.com', '{}', null) = 'token_invalido', 'aviso sem código recusado');
select pg_temp.ok(pg_temp.notify('PURCHASE_APPROVED', 'HP1', 'hot-a@x.com', '{"product_id":"888"}') = 'outro_produto', 'venda de outro produto não libera');
select pg_temp.ok(pg_temp.notify('PURCHASE_BILLET_PRINTED', 'HP1', 'hot-a@x.com') = 'sem_efeito', 'boleto gerado não libera');
select pg_temp.ok(pg_temp.notify('PURCHASE_CANCELED', 'HP1', 'hot-a@x.com') = 'sem_efeito', 'cartão recusado não libera');
reset role;
select pg_temp.ok(plan_status = 'trial' and paid_until is null, 'até aqui, nada liberado') from clinics where id = :'c1';

set role anon;
select pg_temp.ok(pg_temp.notify('PURCHASE_APPROVED', 'HP1', ' HOT-A@x.com ', '{"subscriber_code":"S1"}') = 'liberado', 'pagamento aprovado libera');
select pg_temp.ok(pg_temp.notify('PURCHASE_APPROVED', 'HP1', 'hot-a@x.com', '{"subscriber_code":"S1"}') = 'repetido', 'aviso repetido não soma');
select pg_temp.ok(pg_temp.notify('PURCHASE_COMPLETE', 'HP1', 'hot-a@x.com', '{"subscriber_code":"S1"}') = 'repetido', 'fim da garantia não soma');
reset role;
select pg_temp.ok(plan_status = 'active' and paid_until = (trial_ends_on + interval '1 year')::date, '1 ano depois do teste') from clinics where id = :'c1';
select pg_temp.ok(count(*) = 1 and min(amount_cents) = 59880 and min(plan) = 'yearly', 'um pagamento no painel') from platform_payments where clinic_id = :'c1';

-- Parcela ou cobrança mensal não dá mais 1 ano; renovação anual, sim, mesmo com outro e-mail
set role anon;
select pg_temp.ok(pg_temp.notify('PURCHASE_APPROVED', 'HP2', 'hot-a@x.com', jsonb_build_object('subscriber_code', 'S1', 'paid_on', current_date + 30)) = 'conferir', 'cobrança 30 dias depois fica para conferir');
reset role;
delete from hotmart_purchases where transaction = 'HP2';
set role anon;
select pg_temp.ok(pg_temp.notify('PURCHASE_APPROVED', 'HP3', 'outro@x.com', jsonb_build_object('subscriber_code', 'S1', 'paid_on', current_date + 365)) = 'liberado', 'renovação anual libera pela assinatura');
reset role;
select pg_temp.ok(paid_until = (trial_ends_on + interval '1 year' + interval '1 year')::date, 'renovação soma 1 ano') from clinics where id = :'c1';
set role anon;
select pg_temp.ok(pg_temp.notify('PURCHASE_REFUNDED', 'HP3', 'outro@x.com') = 'acesso_encerrado', 'reembolso da renovação');
reset role;
select pg_temp.ok(plan_status = 'active' and paid_until = (trial_ends_on + interval '1 year')::date, 'volta ao vencimento anterior') from clinics where id = :'c1';
set role anon;
select pg_temp.ok(pg_temp.notify('PURCHASE_CHARGEBACK', 'HP1', 'hot-a@x.com') = 'acesso_encerrado', 'chargeback encerra');
select pg_temp.ok(pg_temp.notify('PURCHASE_REFUNDED', 'HP1', 'hot-a@x.com') = 'reembolso_registrado', 'segundo aviso não quebra');
select pg_temp.ok(pg_temp.notify('PURCHASE_APPROVED', 'HP1', 'hot-a@x.com') = 'repetido', 'aprovação atrasada não reabre');
select pg_temp.ok(pg_temp.notify('PURCHASE_REFUNDED', 'HP4', 'hot-a@x.com') = 'reembolso_registrado', 'reembolso antes da aprovação');
select pg_temp.ok(pg_temp.notify('PURCHASE_APPROVED', 'HP4', 'hot-a@x.com') = 'repetido', 'aprovação depois do reembolso não libera');
reset role;
select pg_temp.ok(plan_status = 'trial' and paid_until is null, 'acesso pago encerrado') from clinics where id = :'c1';

-- Comprou antes de criar a conta
set role anon;
select pg_temp.ok(pg_temp.notify('PURCHASE_APPROVED', 'HP5', 'hot-b@x.com') = 'aguardando_cadastro', 'compra sem conta espera');
select pg_temp.ok(pg_temp.notify('PURCHASE_APPROVED', 'HP6', 'hot-d@x.com') = 'aguardando_cadastro', 'compra de quem não confirmou o e-mail espera');
select pg_temp.ok(pg_temp.notify('PURCHASE_APPROVED', 'HP7', 'pessoal@x.com') = 'aguardando_cadastro', 'compra com outro e-mail espera');
select pg_temp.ok(pg_temp.notify('PURCHASE_APPROVED', 'HP8', 'hot-a@x.com', '{"amount_cents":null}') = 'conferir', 'sem valor fica para conferir');
reset role;
select pg_temp.as_user(:'b', 'hot-b@x.com');
select public.create_clinic('Hotmart B', 'Dr. Beto') as c2 \gset
reset role;
select pg_temp.ok(plan_status = 'active' and paid_until = (current_date + interval '1 year')::date, 'conta nova já nasce paga, sem somar o teste') from clinics where id = :'c2';
select pg_temp.as_user(:'d', 'hot-d@x.com');
select public.create_clinic('Hotmart D', 'Dra. Duda') as c3 \gset
reset role;
select pg_temp.ok(plan_status = 'trial', 'e-mail não confirmado não recebe a compra') from clinics where id = :'c3';

-- Comprou com outro e-mail
select pg_temp.as_user(:'d', 'hot-d@x.com');
select pg_temp.expect_error(format($q$select public.claim_hotmart_purchase(%L, 'pessoal@x.com', 'HP99')$q$, :'c3'), 'compra_nao_encontrada', 'código errado');
select pg_temp.expect_error(format($q$select public.claim_hotmart_purchase(%L, 'chute@x.com', 'HP7')$q$, :'c3'), 'compra_nao_encontrada', 'código certo com e-mail errado');
select pg_temp.expect_error(format($q$select public.claim_hotmart_purchase(%L, 'hot-b@x.com', 'HP5')$q$, :'c3'), 'compra_ja_usada', 'compra de outro consultório');
select pg_temp.expect_error(format($q$select public.claim_hotmart_purchase(%L, 'hot-a@x.com', 'HP1')$q$, :'c3'), 'compra_reembolsada', 'compra devolvida');
select pg_temp.expect_error(format($q$select public.claim_hotmart_purchase(%L, 'hot-a@x.com', 'HP8')$q$, :'c3'), 'compra_em_conferencia', 'compra em conferência');
select pg_temp.expect_error(format($q$select public.claim_hotmart_purchase(%L, 'pessoal@x.com', 'HP7')$q$, :'c2'), 'not_allowed', 'não usa em consultório alheio');
select public.claim_hotmart_purchase(:'c3', 'Pessoal@x.com ', ' hp7');
select public.claim_hotmart_purchase(:'c3', 'pessoal@x.com', 'HP7');
reset role;
select pg_temp.ok(plan_status = 'active', 'compra com outro e-mail liberada') from clinics where id = :'c3';

-- Administrador vincula à mão, e a conta encerrada não devolve a compra
select pg_temp.as_admin(:'c', 'admin@x.com');
select public.admin_hotmart_link('HP6', :'c1');
select pg_temp.expect_error(format($q$select public.admin_hotmart_link('HP6', %L)$q$, :'c2'), 'compra_ja_usada', 'a mesma compra não vale duas vezes');
select pg_temp.expect_error(format($q$select public.admin_hotmart_link('HP8', %L)$q$, :'c1'), 'valor_invalido', 'sem valor, registre na ficha');
reset role;
select pg_temp.as_user(:'b', 'hot-b@x.com');
select public.delete_clinic(:'c2', 'Hotmart B');
select public.create_clinic('Hotmart B2', 'Dr. Beto') as c4 \gset
reset role;
select pg_temp.ok(plan_status = 'trial', 'compra usada não vale para outra conta') from clinics where id = :'c4';
select 'TODOS OS TESTES PASSARAM' as resultado;
