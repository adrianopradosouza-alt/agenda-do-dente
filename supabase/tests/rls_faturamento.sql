-- Teste da divisão do faturamento (rodar num banco de teste novo, depois das migrações).
-- A = dona e dentista, B = recepção, C = outro consultório, D = admin que não é dentista, E = dentista.
\set ON_ERROR_STOP 1
create or replace function pg_temp.as_user(p uuid, p_email text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p, 'email', p_email)::text, false);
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
create or replace function pg_temp.expect_count(p_sql text, p_n int, p_label text) returns void language plpgsql as $$
declare n int; begin execute p_sql into n;
  if n <> p_n then raise exception 'FALHOU: % (esperado %, veio %)', p_label, p_n, n; end if;
  raise notice 'OK %', p_label; end $$;

\set a '00000000-0000-0000-0000-00000000000a'
\set b '00000000-0000-0000-0000-00000000000b'
\set c '00000000-0000-0000-0000-00000000000c'
\set d '00000000-0000-0000-0000-00000000000d'

\set e '00000000-0000-0000-0000-00000000000e'
select pg_temp.as_user(:'a', 'dono@x.com');
select public.create_clinic('Graf 1', 'Dra. Ana') as c1 \gset
insert into dentists (clinic_id, full_name, user_id, cro, cro_uf) values (:'c1', 'Dra. Ana', :'a', '12345', 'SP') returning id as d1 \gset
insert into dentists (clinic_id, full_name) values (:'c1', 'Dr. Davi') returning id as d2 \gset
insert into patients (clinic_id, full_name) values (:'c1', 'Maria') returning id as p1 \gset
select id as canal from clinic_procedures where name = 'Canal' \gset
select id as limp from clinic_procedures where name = 'Limpeza' \gset
select public.clinic_today(:'c1') as hoje \gset
delete from holidays;
-- Canal 900 (Dr. Davi) + Limpeza 100 (responsável, Dra. Ana), com desconto de 100: cada real pago se divide 90/10
select public.save_treatment_plan(null, :'p1', :'d1', jsonb_build_array(
  jsonb_build_object('procedure_id', :'canal', 'tooth', 36, 'sessions', 1, 'price_cents', 90000, 'dentist_id', :'d2'),
  jsonb_build_object('procedure_id', :'limp', 'sessions', 1, 'price_cents', 10000)), 10000, null) as plano \gset
select public.accept_plan_with_terms(:'plano', :'d1', 'Maria', :'hoje', 2, :'hoje');
select id as ch from charges \gset
select public.register_payment(:'ch', 'payment', 50000, :'hoje', 'pix', null);
-- Consulta sem plano (Dr. Davi) com o mesmo nome em minúsculas, e cobrança avulsa sem dentista
insert into appointments (clinic_id, dentist_id, patient_id, created_by, no_plan_reason, starts_at, ends_at)
  values (:'c1', :'d2', :'p1', auth.uid(), 'urgency', now(), now() + interval '30 min') returning id as a1 \gset
select public.register_payment(public.create_charge(:'p1', :'a1', 'limpeza', 7000, 1, :'hoje'), 'payment', 7000, :'hoje', 'cash', null);
select public.create_charge(:'p1', null, 'Escova', 3000, 1, :'hoje') as av \gset
select public.register_payment(:'av', 'payment', 3000, :'hoje', 'cash', null) as pgav \gset
select format($q$select coalesce((select (x->>'cents')::numeric::int from jsonb_array_elements(public.finance_breakdown(%L,%L,%L)->%%L) x where x->>'label' is not distinct from %%L), 0)$q$, :'c1', :'hoje', :'hoje') as parte \gset
select pg_temp.expect_count(format(:'parte', 'procedure', 'Canal'), 45000, 'plano repartido pelo valor das etapas');
select pg_temp.expect_count(format($q$select (x->>'cents')::numeric::int from jsonb_array_elements(public.finance_breakdown(%L,%L,%L)->'procedure') x where lower(x->>'label') = 'limpeza'$q$, :'c1', :'hoje', :'hoje'), 12000, 'mesmo procedimento, com ou sem plano, soma junto');
select pg_temp.expect_count(format(:'parte', 'dentist', 'Dr. Davi'), 52000, 'por dentista: etapa e consulta');
select pg_temp.expect_count(format(:'parte', 'dentist', 'Dra. Ana'), 5000, 'etapa sem dentista vai para o responsável do plano');
select pg_temp.expect_count(format(:'parte', 'dentist', null), 3000, 'cobrança avulsa fica sem dentista');
select format($q$select ((select sum((x->>'cents')::numeric) from jsonb_array_elements(b->%%L) x) - (select sum((x->>'cents')::numeric) from jsonb_array_elements(m->'received') x))::int from (select public.finance_breakdown(%L,%L,%L) b, public.finance_month(%L,%L) m) q$q$, :'c1', date_trunc('month', :'hoje'::date)::date, :'hoje', :'c1', :'hoje') as dif \gset
select pg_temp.expect_count(format(:'dif', 'procedure'), 0, 'por procedimento fecha com o que entrou');
select pg_temp.expect_count(format(:'dif', 'dentist'), 0, 'por dentista fecha com o que entrou');
select public.void_payment(:'pgav', 'engano');
select pg_temp.expect_count(format(:'parte', 'procedure', 'Escova'), 0, 'estornado não conta');
-- Plano alterado depois: o pagamento antigo continua dividido como antes
select jsonb_agg(jsonb_build_object('id', id, 'procedure_id', procedure_id, 'tooth', tooth, 'points', points, 'sessions', sessions, 'dentist_id', dentist_id,
  'price_cents', case when name = 'Limpeza' then 90000 else price_cents end) order by position) as itens from treatment_plan_items \gset
select public.save_treatment_plan(:'plano', :'p1', :'d1', :'itens', 0, null);
select public.accept_plan_with_terms(:'plano', :'d1', 'Maria', :'hoje', 1, :'hoje');
select pg_temp.expect_count(format(:'parte', 'procedure', 'Canal'), 45000, 'mudar o plano não altera a divisão do que já foi pago');
select public.register_payment(:'ch', 'payment', 20000, :'hoje', 'pix', null);
select pg_temp.expect_count(format(:'parte', 'procedure', 'Canal'), 55000, 'pagamento novo usa a versão nova');
select pg_temp.expect_count(format(:'dif', 'dentist'), 0, 'continua fechando com o que entrou');
select pg_temp.expect_count(format(:'dif', 'method'), 0, 'por forma de pagamento fecha com o que entrou');
-- Período: as duas pontas contam, fora delas não
select public.register_payment(:'av', 'payment', 1000, (:'hoje'::date - 40), 'debit', null);
select format($q$select coalesce((select sum((x->>'cents')::numeric)::int from jsonb_array_elements(public.finance_breakdown(%L, %L::date - %%s, %L::date - %%s)->'method') x), 0)$q$, :'c1', :'hoje', :'hoje') as per \gset
select pg_temp.expect_count(format(:'per', 40, 40), 1000, 'período de um dia só');
select pg_temp.expect_count(format(:'per', 40, 0), 78000, 'período maior soma tudo, com as duas pontas');
select pg_temp.expect_count(format(:'per', 39, 1), 0, 'período sem recebimentos vem vazio');
reset role;
insert into clinic_members (clinic_id, user_id, role, full_name, email) values (:'c1', :'b', 'reception', 'Bia', 'recep@x.com');
select pg_temp.as_user(:'b', 'recep@x.com');
select pg_temp.expect_error(format('select public.finance_breakdown(%L, current_date, current_date)', :'c1'), 'not_allowed', 'recepção não vê a divisão');
reset role;
select pg_temp.as_user(:'c', 'outro@x.com');
select pg_temp.expect_error(format('select public.finance_breakdown(%L, current_date, current_date)', :'c1'), 'not_allowed', 'outro consultório não vê a divisão');
reset role;
select 'TODOS OS TESTES DO GRÁFICO PASSARAM' as resultado;
