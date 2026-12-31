-- Teste da cobrança (rodar depois de rls_base.sql e rls_agenda.sql, e antes de rls_lgpd.sql, que apaga o consultório).
\set ON_ERROR_STOP 1
create or replace function pg_temp.as_user(p uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p)::text, false);
  execute 'set role authenticated';
end $$;
create or replace function pg_temp.expect_error(p_sql text, p_label text) returns void language plpgsql as $$
begin
  begin execute p_sql; exception when others then raise notice 'OK % (erro: %)', p_label, sqlerrm; return; end;
  raise exception 'FALHOU: % deveria dar erro', p_label;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select pg_temp.expect_error($q$update public.clinics set plan_status = 'active'$q$, 'dono do consultório não muda o próprio plano');
select pg_temp.expect_error($q$update public.clinics set paid_until = '2099-01-01'$q$, 'dono do consultório não muda o vencimento');
select pg_temp.expect_error($q$select * from public.admin_list_clinics()$q$, 'quem não é admin não lista consultórios');
update public.clinics set name = name where name = 'Agenda 1';
select 'OK dono ainda edita o nome';
reset role;
insert into public.platform_admins values ('00000000-0000-0000-0000-00000000000c') on conflict do nothing;
insert into auth.mfa_factors (id, user_id, factor_type, status, secret, created_at, updated_at)
  values ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-00000000000c', 'totp', 'verified', 'X', now(), now()) on conflict do nothing;
select id as c1 from public.clinics where name = 'Agenda 1' \gset
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select pg_temp.expect_error($q$select * from public.admin_list_clinics()$q$, 'admin só com a senha não lista consultórios');
-- O painel só abre com senha e código do aplicativo (migração 20261231000021).
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-00000000000c', 'aal', 'aal2', 'amr',
  json_build_array(json_build_object('method', 'totp', 'timestamp', extract(epoch from now())::bigint)))::text, false);
select count(*) > 1 as "OK admin vê todos os consultórios" from public.admin_list_clinics();
select public.admin_set_billing(:'c1', 'active', current_date, current_date + 30, 'Pix mensal');
reset role;
select plan_status = 'active' and paid_until = current_date + 30 as "OK admin libera consultório" from public.clinics where name = 'Agenda 1';
