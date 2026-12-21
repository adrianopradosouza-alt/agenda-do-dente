-- Teste de isolamento (rodar num banco de teste com a migração aplicada).
-- Usuários: A = dono, B = recepção convidada, C = estranho.
\set ON_ERROR_STOP 1
create or replace function pg_temp.as_user(p uuid, p_email text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p, 'email', p_email)::text, false);
  execute 'set role authenticated';
end $$;
create or replace function pg_temp.expect_error(p_sql text, p_label text) returns void language plpgsql as $$
begin
  begin execute p_sql; exception when others then raise notice 'OK % (erro: %)', p_label, sqlerrm; return; end;
  raise exception 'FALHOU: % deveria dar erro', p_label;
end $$;
create or replace function pg_temp.expect_count(p_sql text, p_n int, p_label text) returns void language plpgsql as $$
declare n int; begin execute p_sql into n;
  if n <> p_n then raise exception 'FALHOU: % (esperado %, veio %)', p_label, p_n, n; end if;
  raise notice 'OK %', p_label; end $$;

select pg_temp.as_user('00000000-0000-0000-0000-00000000000a', 'dono@x.com');
select public.create_clinic('Clínica Sorriso', 'Dra. Ana') as clinic \gset
select pg_temp.expect_count('select count(*) from clinics', 1, 'dono vê seu consultório');
insert into clinic_invites (clinic_id, email, role, invited_by)
  values (:'clinic', 'recep@x.com', 'reception', '00000000-0000-0000-0000-00000000000a') returning token as tok \gset
select pg_temp.expect_error(format($q$insert into clinic_invites (clinic_id,email,role,invited_by) values (%L,'z@x.com','owner',%L)$q$, :'clinic', '00000000-0000-0000-0000-00000000000a'), 'convite como dono bloqueado');
select pg_temp.expect_error(format($q$delete from clinic_members where user_id=%L$q$, '00000000-0000-0000-0000-00000000000a'), 'dono não pode se remover');
reset role;

-- estranho
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c', 'outro@x.com');
select pg_temp.expect_count('select count(*) from clinics', 0, 'estranho não vê consultório');
select pg_temp.expect_count('select count(*) from clinic_members', 0, 'estranho não vê equipe');
select pg_temp.expect_count('select count(*) from clinic_invites', 0, 'estranho não vê convites');
select pg_temp.expect_error(format('select accept_invite(%L, %L)', :'tok', 'Intruso'), 'convite com e-mail errado recusado');
select pg_temp.expect_error(format($q$insert into clinic_invites (clinic_id,email,role,invited_by) values (%L,'z@x.com','admin',%L)$q$, :'clinic', '00000000-0000-0000-0000-00000000000c'), 'estranho não cria convite');
select pg_temp.expect_count(format('select count(*) from get_invite(%L)', :'tok'), 1, 'get_invite mostra dados mínimos');
reset role;

-- recepção aceita
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b', 'recep@x.com');
select public.accept_invite(:'tok', 'Bia');
select pg_temp.expect_error(format('select accept_invite(%L, %L)', :'tok', 'Bia'), 'convite não pode ser reutilizado');
select pg_temp.expect_count('select count(*) from clinic_members', 2, 'recepção vê equipe');
select pg_temp.expect_count('select count(*) from clinic_invites', 0, 'recepção não vê convites');
select pg_temp.expect_error($q$update clinic_members set role='admin' where user_id='00000000-0000-0000-0000-00000000000b'$q$, 'recepção não se promove');
select pg_temp.expect_count($q$with u as (update clinics set name='Hack' returning 1) select count(*) from u$q$, 0, 'recepção não edita consultório');
select pg_temp.expect_count($q$with u as (update clinic_members set full_name='Beatriz' where user_id='00000000-0000-0000-0000-00000000000b' returning 1) select count(*) from u$q$, 1, 'recepção edita o próprio nome');
reset role;

-- dono promove recepção a admin
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a', 'dono@x.com');
select pg_temp.expect_count($q$with u as (update clinic_members set role='admin' where user_id='00000000-0000-0000-0000-00000000000b' returning 1) select count(*) from u$q$, 1, 'dono promove a admin');
select pg_temp.expect_error($q$update clinic_members set role='owner' where user_id='00000000-0000-0000-0000-00000000000b'$q$, 'ninguém vira dono por update');
reset role;
select 'TODOS OS TESTES PASSARAM' as resultado;
